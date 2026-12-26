import { Injectable, type OnApplicationShutdown } from '@nestjs/common';
import Redis from 'ioredis';

@Injectable()
export class RedisCacheService implements OnApplicationShutdown {
  private readonly redis = new Redis(process.env.REDIS_URL ?? 'redis://localhost:6390', {
    maxRetriesPerRequest: 1, enableOfflineQueue: false,
    connectTimeout: 5000, retryStrategy: (attempt) => Math.min(attempt * 250, 2000)
  });

  constructor() {
    this.redis.on('error', (error) => process.stderr.write(`${JSON.stringify({ service: 'api-redis-cache', error: error.message })}\n`));
  }

  async get<T>(key: string): Promise<T | null> {
    try {
      const value = await this.redis.get(`castaminofen:cache:${key}`);
      return value ? JSON.parse(value) as T : null;
    } catch { return null; }
  }

  async delete(key: string): Promise<void> {
    try { await this.redis.del(`castaminofen:cache:${key}`); } catch { /* Cache invalidation failure does not alter source data. */ }
  }

  async set<T>(key: string, value: T, ttlSeconds: number): Promise<void> {
    try { await this.redis.set(`castaminofen:cache:${key}`, JSON.stringify(value), 'EX', Math.max(1, Math.trunc(ttlSeconds))); }
    catch { /* Cache is an optimization; the database remains the source of truth. */ }
  }

  async onApplicationShutdown(): Promise<void> {
    this.redis.disconnect();
  }
}
