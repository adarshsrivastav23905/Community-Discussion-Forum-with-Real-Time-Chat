import { BadRequestException, ForbiddenException, Injectable, Logger, NotFoundException, OnModuleInit } from '@nestjs/common';
import { MsgType } from '@prisma/client';
import { PrismaService } from '../common/prisma.service';
import { slugify } from '../common/slug';
import { NotifyService } from '../notify/notify.service';

type Actor = { sub: string; role: string; username: string };
const USER = { select: { id: true, username: true, name: true, avatarUrl: true } };

@Injectable()
export class ChatService implements OnModuleInit {
  private log = new Logger('Chat');
  constructor(private prisma: PrismaService, private notify: NotifyService) {}

  async onModuleInit() {
    // Make sure a default public channel always exists.
    await this.prisma.room
      .upsert({ where: { slug: 'general' }, update: {}, create: { kind: 'CHANNEL', name: '#general', slug: 'general' } })
      .catch((e) => this.log.warn(`could not ensure #general: ${e.message}`));
  }

  async rooms(userId: string) {
    const [channels, dms] = await Promise.all([
      this.prisma.room.findMany({ where: { kind: 'CHANNEL' }, orderBy: { slug: 'asc' } }),
      this.prisma.room.findMany({
        where: { kind: 'DM', members: { some: { userId } } },
        include: { members: { include: { user: USER } } },
      }),
    ]);
    await this.prisma.roomMember.createMany({
      data: channels.map((room) => ({ roomId: room.id, userId, lastReadAt: new Date() })),
      skipDuplicates: true,
    });
    await this.prisma.roomMember.updateMany({
      where: { userId, lastReadAt: null, roomId: { in: channels.map((room) => room.id) } },
      data: { lastReadAt: new Date() },
    });
    const channelMemberships = await this.prisma.roomMember.findMany({ where: { userId }, select: { roomId: true, lastReadAt: true } });
    const lastReadByRoom = new Map(channelMemberships.map((m) => [m.roomId, m.lastReadAt]));
    const channelResults = await Promise.all(channels.map(async (room) => ({
      id: room.id, kind: room.kind, name: room.name, slug: room.slug, topic: room.topic, peer: null,
      unreadCount: await this.unreadCount(room.id, userId, lastReadByRoom.get(room.id)),
    })));
    const dmResults = await Promise.all(dms.map(async (room) => {
      const mine = room.members.find((m) => m.userId === userId);
      return {
        id: room.id, kind: room.kind, name: null, slug: null, topic: room.topic,
        peer: room.members.find((m) => m.userId !== userId)?.user ?? null,
        peerReadAt: room.members.find((m) => m.userId !== userId)?.lastReadAt ?? null,
        unreadCount: await this.unreadCount(room.id, userId, mine?.lastReadAt),
      };
    }));
    return [...channelResults, ...dmResults];
  }

  private unreadCount(roomId: string, userId: string, lastReadAt?: Date | null) {
    return this.prisma.message.count({
      where: { roomId, authorId: { not: userId }, ...(lastReadAt ? { createdAt: { gt: lastReadAt } } : {}) },
    });
  }

  /** Channels are public; DMs require membership. Used by REST and by the WS gateway before joining a socket room. */
  async assertAccess(userId: string, roomId: string) {
    const room = await this.prisma.room.findUnique({ where: { id: roomId }, include: { members: { select: { userId: true } } } });
    if (!room) throw new NotFoundException('Room not found');
    if (room.kind === 'DM' && !room.members.some((m) => m.userId === userId)) throw new ForbiddenException('Not a member of this conversation');
    if (room.kind === 'CHANNEL') {
      await this.prisma.roomMember.upsert({
        where: { roomId_userId: { roomId, userId } },
        update: {},
        create: { roomId, userId, lastReadAt: new Date() },
      });
    }
    return room;
  }

  async getRoom(userId: string, roomId: string) {
    const r = await this.assertAccess(userId, roomId);
    return { id: r.id, kind: r.kind, name: r.name, slug: r.slug, topic: r.topic };
  }

  async messages(userId: string, roomId: string, before?: string, limit = 50) {
    await this.assertAccess(userId, roomId);
    const parsedBefore = before ? new Date(before) : null;
    if (parsedBefore && Number.isNaN(parsedBefore.getTime())) throw new BadRequestException('Invalid message cursor');
    const rows = await this.prisma.message.findMany({
      where: { roomId, ...(parsedBefore ? { createdAt: { lt: parsedBefore } } : {}) },
      orderBy: { createdAt: 'desc' },
      take: Math.min(Math.max(limit, 1), 50) + 1,
      include: { author: USER },
    });
    const hasMore = rows.length > Math.min(Math.max(limit, 1), 50);
    const items = (hasMore ? rows.slice(0, -1) : rows).reverse();
    return { items, nextCursor: hasMore ? items[0]?.createdAt.toISOString() ?? null : null };
  }

  async markRead(userId: string, roomId: string) {
    await this.assertAccess(userId, roomId);
    const readAt = new Date();
    await this.prisma.roomMember.update({
      where: { roomId_userId: { roomId, userId } },
      data: { lastReadAt: readAt },
    });
    await this.notify.broadcastRoom('message:read', roomId, { roomId, userId, readAt: readAt.toISOString() });
    return { roomId, readAt: readAt.toISOString() };
  }

  async send(actor: Actor, roomId: string, dto: { text?: string; type?: MsgType; fileUrl?: string; clientId?: string }) {
    const room = await this.assertAccess(actor.sub, roomId);
    const text = dto.text?.trim();
    if (!text && !dto.fileUrl) throw new BadRequestException('Message is empty');
    const existing = dto.clientId
      ? await this.prisma.message.findFirst({ where: { roomId, authorId: actor.sub, clientId: dto.clientId }, include: { author: USER } })
      : null;
    const msg = existing ?? await this.prisma.message.create({
      data: { roomId, authorId: actor.sub, text, type: dto.type ?? (dto.fileUrl ? 'FILE' : 'TEXT'), fileUrl: dto.fileUrl, clientId: dto.clientId },
      include: { author: USER },
    });

    const snippet = (text ?? 'sent an attachment').slice(0, 120);
    const payload = { roomId, messageId: msg.id, by: actor.username, snippet };
    if (!existing && room.kind === 'DM') {
      for (const m of room.members.filter((m) => m.userId !== actor.sub)) {
        const membership = await this.prisma.roomMember.findUnique({ where: { roomId_userId: { roomId, userId: m.userId } } });
        if (!membership?.lastReadAt || membership.lastReadAt < msg.createdAt) {
          await this.notify.create(m.userId, 'dm', payload).catch(() => null);
        }
      }
    } else if (!existing && text) {
      await this.notify.mentions(text, { id: actor.sub, username: actor.username }, { ...payload, channel: room.slug }).catch(() => []);
    }
    if (!existing) this.notify.emit('message.created', { id: msg.id, roomId, author: actor.username }).catch(() => null);
    return msg;
  }

  async openDm(actor: Actor, otherId: string) {
    if (otherId === actor.sub) throw new BadRequestException('You cannot message yourself');
    const other = await this.prisma.user.findFirst({ where: { id: otherId, banned: false }, select: { id: true, username: true, name: true, avatarUrl: true } });
    if (!other) throw new NotFoundException('User not found');
    const dmKey = [actor.sub, otherId].sort().join(':');
    const room = await this.prisma.room.upsert({
      where: { dmKey },
      update: {},
      create: { kind: 'DM', dmKey, members: { create: [{ userId: actor.sub, lastReadAt: new Date() }, { userId: otherId, lastReadAt: new Date() }] } },
    });
    return { id: room.id, kind: room.kind, name: null, slug: null, peer: other };
  }

  async createChannel(name: string, topic?: string) {
    const slug = slugify(name);
    if (!slug) throw new BadRequestException('Invalid channel name');
    if (await this.prisma.room.findUnique({ where: { slug } })) throw new BadRequestException('Channel already exists');
    const users = await this.prisma.user.findMany({ where: { banned: false }, select: { id: true } });
    const r = await this.prisma.room.create({
      data: {
        kind: 'CHANNEL', name: `#${slug}`, slug, topic,
        members: { create: users.map((user) => ({ userId: user.id, lastReadAt: new Date() })) },
      },
    });
    return { id: r.id, kind: r.kind, name: r.name, slug: r.slug, topic: r.topic, peer: null, unreadCount: 0 };
  }
}
