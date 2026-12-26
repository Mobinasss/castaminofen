import Redis from 'ioredis';
import { Injectable, type OnApplicationShutdown } from '@nestjs/common';
import type { ThrottlerStorage } from '@nestjs/throttler';
type RedisThrottlerRecord = { totalHits: number; timeToExpire: number; isBlocked: boolean; timeToBlockExpire: number };

const INCREMENT_SCRIPT = `
local activeBlock = redis.call('EXISTS', KEYS[2])
local blockedMarker = redis.call('EXISTS', KEYS[3])
if activeBlock == 1 then
  local hits = tonumber(redis.call('GET', KEYS[1]) or '0')
  return { hits, math.max(0, redis.call('PTTL', KEYS[1])), 1, math.max(0, redis.call('PTTL', KEYS[2])) }
end
-- Once a block expires, reset the window and allow the next request, matching
-- Nest Throttler's block-reset behavior instead of extending the block forever.
if blockedMarker == 1 then
  redis.call('DEL', KEYS[3])
  redis.call('SET', KEYS[1], '1', 'PX', ARGV[1])
  return { 1, tonumber(ARGV[1]), 0, 0 }
end
local hits = redis.call('INCR', KEYS[1])
if hits == 1 then redis.call('PEXPIRE', KEYS[1], ARGV[1]) end
local ttl = redis.call('PTTL', KEYS[1])
if hits > tonumber(ARGV[2]) then
  redis.call('SET', KEYS[2], '1', 'PX', ARGV[3])
  redis.call('SET', KEYS[3], '1', 'PX', ARGV[1])
  return { hits, math.max(0, ttl), 1, math.max(0, redis.call('PTTL', KEYS[2])) }
end
return { hits, math.max(0, ttl), 0, 0 }
`;

/** Atomic, cross-instance throttler storage. Redis is required: no process-local fallback. */
@Injectable()
export class RedisThrottlerStorage implements ThrottlerStorage, OnApplicationShutdown {
  private readonly redis: Redis;

  constructor() {
    this.redis = new Redis(process.env.REDIS_URL ?? 'redis://localhost:6390', {
      maxRetriesPerRequest: 1,
      enableOfflineQueue: false,
      connectTimeout: 5000,
      retryStrategy: (attempt) => Math.min(attempt * 250, 2000)
    });
    this.redis.on('error', (error) => process.stderr.write(`${JSON.stringify({ service: 'api-redis-throttler', error: error.message })}\n`));
  }

  async ping(): Promise<boolean> { return (await this.redis.ping()) === 'PONG'; }

  async increment(key: string, ttl: number, limit: number, blockDuration: number, throttlerName: string): Promise<RedisThrottlerRecord> {
    const safeTtl = Math.max(1, Math.trunc(ttl));
    const safeBlockDuration = Math.max(1, Math.trunc(blockDuration || ttl));
    const redisKey = `castaminofen:throttle:${throttlerName}:${key}`;
    const result = await this.redis.eval(INCREMENT_SCRIPT, 3, redisKey, `${redisKey}:blocked`, `${redisKey}:blocked-marker`, safeTtl, limit, safeBlockDuration) as [number, number, number, number];
    return {
      totalHits: Number(result[0]),
      timeToExpire: Math.ceil(Number(result[1]) / 1000),
      isBlocked: Number(result[2]) === 1,
      timeToBlockExpire: Math.ceil(Number(result[3]) / 1000)
    };
  }

  async onApplicationShutdown(): Promise<void> {
    this.redis.disconnect();
  }
}
