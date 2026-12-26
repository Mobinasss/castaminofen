import { beforeEach, describe, expect, it } from 'vitest';
import { jwtVerify } from 'jose';
import { JwtService } from './jwt.service';

describe('JwtService', () => {
  beforeEach(() => { process.env.JWT_ACCESS_SECRET = 'test-secret-that-is-long-enough-for-hs256-2026'; });

  it('issues a short-lived access JWT with strict issuer and audience', async () => {
    const token = await new JwtService().signAccessToken('user_1', 'session_1');
    const { payload, protectedHeader } = await jwtVerify(token, new TextEncoder().encode(process.env.JWT_ACCESS_SECRET), {
      issuer: 'castaminofen-api', audience: 'castaminofen-web', algorithms: ['HS256']
    });
    expect(protectedHeader.alg).toBe('HS256');
    expect(payload.sub).toBe('user_1');
    expect(payload.sid).toBe('session_1');
    expect(payload.email).toBeUndefined();
    expect(Number(payload.exp) - Number(payload.iat)).toBe(600);
  });

  it('refuses weak signing secrets', async () => {
    process.env.JWT_ACCESS_SECRET = 'weak';
    await expect(new JwtService().signAccessToken('u', 's')).rejects.toThrow('at least 32 bytes');
  });
});
