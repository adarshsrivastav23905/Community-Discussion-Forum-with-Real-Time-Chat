import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { Queue, Worker } from 'bullmq';
import { bullConnection } from '../common/redis';
import { PrismaService } from '../common/prisma.service';
import { ModerationService } from '../moderation/moderation.service';
import { NotifyService } from '../notify/notify.service';

@Injectable()
export class DigestService implements OnModuleInit, OnModuleDestroy {
  private log = new Logger('Digest');
  private queue?: Queue;
  private worker?: Worker;
  private digestTimer?: NodeJS.Timeout;
  private triageTimer?: NodeJS.Timeout;
  private runner: 'bullmq' | 'timer' = 'timer';
  private lastDigestAt: Date | null = null;
  private lastTriageAt: Date | null = null;

  constructor(private prisma: PrismaService, private moderation: ModerationService, private notify: NotifyService) {}

  async onModuleInit() {
    if (process.env.DISABLE_JOBS === 'true') return;
    if (!process.env.REDIS_URL) {
      this.startFallback();
      return;
    }
    try {
      const connection = bullConnection();
      this.queue = new Queue('digest', { connection });
      this.worker = new Worker('digest', async (job) => job.name === 'triage' || job.data?.type === 'triage' ? this.runTriage() : this.run(), { connection });
      this.worker.on('failed', (_job, err) => this.log.error(`background job failed: ${err.message}`));
      await this.queue.add('daily', {}, { repeat: { pattern: process.env.DIGEST_CRON ?? '0 9 * * *' }, jobId: 'daily-digest' });
      await this.queue.add('triage', {}, { repeat: { every: 10 * 60 * 1000 }, jobId: 'moderation-triage' });
      this.runner = 'bullmq';
    } catch (e: any) {
      this.log.warn(`BullMQ unavailable, using in-process timers: ${e.message}`);
      await this.worker?.close().catch(() => undefined);
      await this.queue?.close().catch(() => undefined);
      this.worker = undefined;
      this.queue = undefined;
      this.startFallback();
    }
  }

  async onModuleDestroy() {
    if (this.digestTimer) clearTimeout(this.digestTimer);
    if (this.triageTimer) clearInterval(this.triageTimer);
    await this.worker?.close();
    await this.queue?.close();
  }

  /** Top posts from the last 24h -> one in-app notification per user (email/push would hook in here). */
  async run() {
    const since = new Date(Date.now() - 24 * 3600 * 1000);
    const top = await this.prisma.post.findMany({
      where: { hidden: false, createdAt: { gte: since } },
      orderBy: [{ score: 'desc' }, { createdAt: 'desc' }],
      take: 5,
      select: { id: true, title: true, score: true },
    });
    if (!top.length) return { sent: 0 };
    const users = await this.prisma.user.findMany({ where: { banned: false, digestOptIn: true }, select: { id: true } });
    await Promise.all(users.map((u) => this.notify.create(u.id, 'digest', { posts: top })));
    this.lastDigestAt = new Date();
    this.log.log(`digest queued for ${users.length} opted-in users (email stub: not sent)`);
    return { sent: users.length };
  }

  async runTriage() {
    const result = await this.moderation.triage();
    this.lastTriageAt = new Date();
    return result;
  }

  async triggerDigest() {
    if (this.queue) return this.queue.add('manual', {});
    return this.run();
  }

  async triggerTriage() {
    if (this.queue) return this.queue.add('manual-triage', { type: 'triage' });
    return this.runTriage();
  }

  status() {
    return { runner: this.runner, lastDigestAt: this.lastDigestAt, lastTriageAt: this.lastTriageAt };
  }

  private startFallback() {
    this.runner = 'timer';
    const now = new Date();
    const next = new Date(now);
    next.setHours(9, 0, 0, 0);
    if (next <= now) next.setDate(next.getDate() + 1);
    this.digestTimer = setTimeout(() => {
      this.run().catch((e) => this.log.error(`digest failed: ${e.message}`));
      this.digestTimer = setInterval(() => this.run().catch((e) => this.log.error(`digest failed: ${e.message}`)), 24 * 60 * 60 * 1000);
    }, next.getTime() - now.getTime());
    this.triageTimer = setInterval(() => this.runTriage().catch((e) => this.log.error(`triage failed: ${e.message}`)), 10 * 60 * 1000);
  }
}
