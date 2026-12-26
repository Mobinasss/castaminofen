import { Inject, Controller, Get, Req, ServiceUnavailableException, UnauthorizedException, NotFoundException } from '@nestjs/common';
import type { Request } from 'express';
import { timingSafeEqual } from 'node:crypto';
import { monitorEventLoopDelay } from 'node:perf_hooks';
import { PrismaService } from '../database/prisma.service';
import { RedisThrottlerStorage } from '../common/security/redis-throttler.storage';
import { AvatarStorageService } from '../social/avatar-storage.service';

const eventLoopDelay = monitorEventLoopDelay({ resolution: 20 });
eventLoopDelay.enable();

@Controller('health')
export class HealthController {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService, @Inject(RedisThrottlerStorage) private readonly redis: RedisThrottlerStorage, @Inject(AvatarStorageService) private readonly storage: AvatarStorageService) {}

  @Get('live')
  live() { return { status: 'ok', service: 'api', timestamp: new Date().toISOString() }; }

  /** Metrics endpoint is disabled unless an explicit high-entropy token is configured. */
  @Get('metrics') metrics(@Req() request: Request) {
    const expected = process.env.API_METRICS_TOKEN;
    if (!expected) throw new NotFoundException();
    const supplied = request.header('x-metrics-token') ?? '';
    const a = Buffer.from(expected); const b = Buffer.from(supplied);
    if (a.length !== b.length || !timingSafeEqual(a, b)) throw new UnauthorizedException();
    const memory = process.memoryUsage();
    const cpu = process.cpuUsage();
    return { service: 'api', uptimeSeconds: Math.floor(process.uptime()), nodeVersion: process.version, cpuMicros: { user: cpu.user, system: cpu.system }, eventLoopDelayMs: { mean: Number.isFinite(eventLoopDelay.mean) ? eventLoopDelay.mean / 1e6 : 0, p95: eventLoopDelay.percentile(95) / 1e6, max: eventLoopDelay.max / 1e6 }, memoryBytes: { rss: memory.rss, heapUsed: memory.heapUsed, heapTotal: memory.heapTotal, external: memory.external }, timestamp: new Date().toISOString() };
  }

  @Get('ready')
  async ready() {
    const [database, redis, objectStorage] = await Promise.allSettled([this.prisma.$queryRaw`SELECT 1`, this.redis.ping(), this.storage.checkConnectivity()]);
    const checks = { database: database.status === 'fulfilled' ? 'ok' : 'unavailable', redis: redis.status === 'fulfilled' ? 'ok' : 'unavailable', objectStorage: objectStorage.status === 'fulfilled' ? 'ok' : 'unavailable' };
    if (database.status === 'rejected' || redis.status === 'rejected' || objectStorage.status === 'rejected') throw new ServiceUnavailableException({ status: 'not_ready', checks });
    return { status: 'ready', checks, timestamp: new Date().toISOString() };
  }
}
