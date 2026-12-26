import { beforeEach, describe, expect, it, vi } from 'vitest';
import { hash, argon2id } from 'argon2';
import { AuthService } from './auth.service';

const request = { ip: '127.0.0.1', headers: { 'user-agent': 'Castaminofen test client' } } as never;

describe('AuthService login', () => {
  let service: AuthService;
  let prisma: {
    user: { findUnique: ReturnType<typeof vi.fn>; update: ReturnType<typeof vi.fn> };
    auditLog: { create: ReturnType<typeof vi.fn> };
    accountSession: { create: ReturnType<typeof vi.fn> };
    $transaction: ReturnType<typeof vi.fn>;
  };
  let jwt: { signAccessToken: ReturnType<typeof vi.fn> };
  let passwordHash: string;

  beforeEach(async () => {
    process.env.JWT_ACCESS_SECRET = 'test-secret-that-is-long-enough-for-hs256-2026';
    passwordHash = await hash('correct-horse-battery-2026', { type: argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 });
    const userUpdate = vi.fn().mockResolvedValue({});
    const auditCreate = vi.fn().mockResolvedValue({});
    const sessionCreate = vi.fn().mockResolvedValue({ id: 'session_1', expiresAt: new Date(Date.now() + 1000 * 60 * 60) });
    prisma = {
      user: { findUnique: vi.fn(), update: userUpdate },
      auditLog: { create: auditCreate },
      accountSession: { create: sessionCreate },
      $transaction: vi.fn(async (callback: (client: unknown) => Promise<unknown>) => callback({ user: { update: userUpdate }, auditLog: { create: auditCreate }, accountSession: { create: sessionCreate } }))
    };
    jwt = { signAccessToken: vi.fn().mockResolvedValue('signed-access-token') };
    service = new AuthService(prisma as never, jwt as never);
  });

  it('creates a session for a valid active account', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'user_1', email: 'listener@example.com', emailNormalized: 'listener@example.com', passwordHash,
      status: 'ACTIVE', deletedAt: null, emailVerifiedAt: null
    });
    const result = await service.login({ email: 'Listener@Example.com', password: 'correct-horse-battery-2026' }, request);
    expect(result.accessToken).toBe('signed-access-token');
    expect(result.refreshToken).toBeTruthy();
    expect(result.user.id).toBe('user_1');
    expect(prisma.accountSession.create).toHaveBeenCalledOnce();
    expect(prisma.user.update).toHaveBeenCalledOnce();
    expect(prisma.auditLog.create).toHaveBeenCalledOnce();
  });

  it('does not disclose whether an email exists when credentials are invalid', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    await expect(service.login({ email: 'missing@example.com', password: 'bad-password' }, request))
      .rejects.toThrow('Email or password is incorrect');
    expect(prisma.accountSession.create).not.toHaveBeenCalled();
  });

  it('rejects suspended accounts even when the password is correct', async () => {
    prisma.user.findUnique.mockResolvedValue({
      id: 'user_1', email: 'listener@example.com', passwordHash, status: 'SUSPENDED', deletedAt: null
    });
    await expect(service.login({ email: 'listener@example.com', password: 'correct-horse-battery-2026' }, request))
      .rejects.toThrow('This account is unavailable');
    expect(prisma.accountSession.create).not.toHaveBeenCalled();
  });
});

describe('AuthService refresh-token rotation', () => {
  it('consumes the current token and persists only a hash for the replacement', async () => {
    const { sha256 } = await import('../common/security/crypto');
    const rawToken = 'current-refresh-token-with-high-entropy';
    const token = {
      id: 'refresh_1', sessionId: 'session_1', familyId: 'family_1', tokenHash: sha256(rawToken),
      consumedAt: null, revokedAt: null, expiresAt: new Date(Date.now() + 60_000),
      session: { userId: 'user_1', revokedAt: null, expiresAt: new Date(Date.now() + 60_000), user: { email: 'listener@example.com' } }
    };
    const tx = {
      refreshToken: {
        findUnique: vi.fn().mockResolvedValue(token),
        updateMany: vi.fn().mockResolvedValue({ count: 1 }),
        create: vi.fn().mockResolvedValue({ id: 'refresh_2' }),
        update: vi.fn().mockResolvedValue({})
      },
      accountSession: { update: vi.fn().mockResolvedValue({}) },
      auditLog: { create: vi.fn().mockResolvedValue({}) }
    };
    const prisma = { $transaction: vi.fn(async (callback: (client: typeof tx) => Promise<unknown>) => callback(tx)) };
    const jwt = { signAccessToken: vi.fn().mockResolvedValue('new-access-token') };
    const service = new AuthService(prisma as never, jwt as never);
    const result = await service.refresh(rawToken, request);
    expect(result.accessToken).toBe('new-access-token');
    expect(result.refreshToken).not.toBe(rawToken);
    expect(tx.refreshToken.create).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ tokenHash: expect.any(String), familyId: 'family_1' })
    }));
    expect(tx.refreshToken.updateMany).toHaveBeenCalledOnce();
    expect(tx.auditLog.create).toHaveBeenCalledOnce();
  });

  it('revokes the entire family when a consumed refresh token is replayed', async () => {
    const replayed = {
      id: 'refresh_old', sessionId: 'session_1', familyId: 'family_1', consumedAt: new Date(),
      revokedAt: null, expiresAt: new Date(Date.now() + 60_000),
      session: { userId: 'user_1', revokedAt: null, expiresAt: new Date(Date.now() + 60_000), user: { email: 'listener@example.com' } }
    };
    const tx = {
      refreshToken: { findUnique: vi.fn().mockResolvedValue(replayed), updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
      accountSession: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
      auditLog: { create: vi.fn().mockResolvedValue({}) }
    };
    const prisma = { $transaction: vi.fn(async (callback: (client: typeof tx) => Promise<unknown>) => callback(tx)) };
    const service = new AuthService(prisma as never, { signAccessToken: vi.fn() } as never);
    await expect(service.refresh('replayed-refresh-token', request)).rejects.toThrow('Refresh token reuse detected');
    expect(tx.accountSession.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { familyId: 'family_1', revokedAt: null }, data: expect.objectContaining({ revokeReason: 'refresh_reuse_detected' })
    }));
    expect(tx.refreshToken.updateMany).toHaveBeenCalledOnce();
    expect(tx.auditLog.create).toHaveBeenCalledOnce();
  });
});
