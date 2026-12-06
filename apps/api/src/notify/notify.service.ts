import { Inject, Injectable, Logger } from '@nestjs/common';
import { createHmac } from 'crypto';
import Redis from 'ioredis';
import { extractMentions } from '../common/mentions';
import { PrismaService } from '../common/prisma.service';
import { REDIS } from '../common/redis';

export const WEBHOOK_EVENTS = ['post.created', 'comment.created', 'message.created', 'flag.created'];

@Injectable()
export class NotifyService {
  private log = new Logger('Notify');
  constructor(private prisma: PrismaService, @Inject(REDIS) private redis: Redis) {}

  /** Persist a notification and push it to the user's sockets via the Redis `notify` channel (consumed by apps/ws). */
  async create(userId: string, kind: string, payload: Record<string, any>) {
    const notification = await this.prisma.notification.create({ data: { userId, kind, payload } });
    await this.redis.publish('notify', JSON.stringify({ userId, notification })).catch((e) => this.log.warn(e.message));
    return notification;
  }

  async revokeSockets(userId: string, reason: string) {
    await this.redis.publish('socket-kick', JSON.stringify({ userId, reason }))
      .catch((e) => this.log.warn(`socket revocation publish failed: ${e.message}`));
  }

  async broadcastRoom(event: string, roomId: string, data: Record<string, unknown>) {
    await this.redis.publish('socket-broadcast', JSON.stringify({ event, roomId, data }))
      .catch((e) => this.log.warn(`room event publish failed: ${e.message}`));
  }

  /** Notify every @mentioned user (except the actor). Returns the ids that were notified. */
  async mentions(text: string, actor: { id: string; username: string }, payload: Record<string, any>) {
    const names = extractMentions(text).filter((n) => n !== actor.username.toLowerCase());
    if (!names.length) return [] as string[];
    const users = await this.prisma.user.findMany({
      where: { banned: false, OR: names.map((n) => ({ username: { equals: n, mode: 'insensitive' as const } })) },
      select: { id: true },
    });
    await Promise.all(users.map((u) => this.create(u.id, 'mention', { ...payload, by: actor.username })));
    return users.map((u) => u.id);
  }

  /** Fire-and-forget webhook delivery with an HMAC signature header. */
  async emit(event: string, data: Record<string, any>) {
    const hooks = await this.prisma.webhook.findMany({ where: { active: true, events: { has: event } } })
      .catch((e) => { this.log.warn(`webhook lookup failed: ${e.message}`); return []; });
    for (const h of hooks) {
      const body = JSON.stringify({ event, data, ts: Date.now() });
      const sig = createHmac('sha256', h.secret).update(body).digest('hex');
      fetch(h.url, {
        method: 'POST',
        headers: { 'content-type': 'application/json', 'x-forum-event': event, 'x-forum-signature': `sha256=${sig}` },
        body,
        signal: AbortSignal.timeout(5000),
      }).catch((e) => this.log.warn(`webhook ${h.url} failed: ${e.message}`));
    }
  }
}
