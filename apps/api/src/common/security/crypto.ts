import { createHash, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';

export function createOpaqueToken(bytes = 48): string {
  return randomBytes(bytes).toString('base64url');
}

export function sha256(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

export function hashIpAddress(ip: string | undefined): string | null {
  if (!ip) return null;
  const secret = process.env.IP_HASH_SECRET ?? process.env.JWT_ACCESS_SECRET;
  if (!secret || secret.length < 32) return null;
  return createHmac('sha256', secret).update(ip).digest('hex');
}

export function safeEqual(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  return a.length === b.length && timingSafeEqual(a, b);
}
