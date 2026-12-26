import { ServiceUnavailableException } from '@nestjs/common';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { HealthController } from './health.controller';

describe('HealthController readiness', () => {
  const queryRaw = vi.fn();
  const redisPing = vi.fn();
  const storageCheck = vi.fn();
  let controller: HealthController;

  beforeEach(() => {
    vi.clearAllMocks();
    queryRaw.mockResolvedValue([{ result: 1 }]);
    redisPing.mockResolvedValue(true);
    storageCheck.mockResolvedValue(true);
    controller = new HealthController(
      { $queryRaw: queryRaw } as never,
      { ping: redisPing } as never,
      { checkConnectivity: storageCheck } as never,
    );
  });

  it('reports ready only when database, Redis and object storage are healthy', async () => {
    const result = await controller.ready();
    expect(result.status).toBe('ready');
    expect(result.checks).toEqual({ database: 'ok', redis: 'ok', objectStorage: 'ok' });
    expect(queryRaw).toHaveBeenCalledOnce();
    expect(redisPing).toHaveBeenCalledOnce();
    expect(storageCheck).toHaveBeenCalledOnce();
  });

  it('fails readiness when object storage is unavailable', async () => {
    storageCheck.mockRejectedValueOnce(new Error('bucket unavailable'));
    await expect(controller.ready()).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('fails readiness when Redis is unavailable', async () => {
    redisPing.mockRejectedValueOnce(new Error('redis unavailable'));
    await expect(controller.ready()).rejects.toBeInstanceOf(ServiceUnavailableException);
  });

  it('fails readiness when PostgreSQL is unavailable', async () => {
    queryRaw.mockRejectedValueOnce(new Error('database unavailable'));
    await expect(controller.ready()).rejects.toBeInstanceOf(ServiceUnavailableException);
  });
});
