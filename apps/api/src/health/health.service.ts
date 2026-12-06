import { Inject, Injectable } from '@nestjs/common';
import Redis from 'ioredis';
import { MeiliSearch } from 'meilisearch';
import { PrismaService } from '../common/prisma.service';
import { REDIS } from '../common/redis';
import { DigestService } from '../jobs/digest.service';

@Injectable()
export class HealthService {
  private meili = new MeiliSearch({ host: process.env.MEILI_HOST ?? 'http://localhost:7700', apiKey: process.env.MEILI_KEY || undefined });

  constructor(private prisma: PrismaService, @Inject(REDIS) private redis: Redis, private jobs: DigestService) {}

  private async probe(fn: () => Promise<unknown>) {
    let timer: ReturnType<typeof setTimeout> | undefined;
    try {
      await Promise.race([
        fn(),
        new Promise((_, reject) => { timer = setTimeout(() => reject(new Error('timeout')), 1500); }),
      ]);
      return 'up';
    } catch {
      return 'unavailable';
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  async check() {
    const [postgres, redis, meilisearch] = await Promise.all([
      this.probe(() => this.prisma.$queryRaw`SELECT 1`),
      this.probe(() => this.redis.ping()),
      this.probe(() => this.meili.health()),
    ]);
    return {
      status: postgres === 'up' ? 'ok' : 'error',
      services: { postgres, redis, meilisearch },
      searchBackend: meilisearch === 'up' ? 'meilisearch' : 'postgres',
      storageBackend: process.env.STORAGE_DRIVER === 's3' ? 's3' : 'local',
      jobRunner: this.jobs.status().runner,
    };
  }
}
