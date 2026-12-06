import Redis from 'ioredis';

export const REDIS = 'REDIS';
export const redisUrl = () => process.env.REDIS_URL ?? 'redis://localhost:6379';

/** Connection options for BullMQ (it manages its own connections). */
export function bullConnection() {
  const u = new URL(redisUrl());
  return { host: u.hostname, port: Number(u.port || 6379), password: u.password || undefined };
}

export const redisProvider = { provide: REDIS, useFactory: () => new Redis(redisUrl()) };
