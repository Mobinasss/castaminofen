import { describe, expect, it } from 'vitest';
import { createOpaqueToken, safeEqual, sha256 } from './crypto';

describe('security primitives', () => {
  it('creates high-entropy URL-safe opaque tokens', () => {
    const first = createOpaqueToken();
    const second = createOpaqueToken();
    expect(first).toMatch(/^[A-Za-z0-9_-]+$/);
    expect(first.length).toBeGreaterThanOrEqual(60);
    expect(first).not.toBe(second);
  });

  it('hashes token material with SHA-256', () => {
    expect(sha256('abc')).toBe('ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad');
  });

  it('compares equal-length values safely and rejects mismatched lengths', () => {
    expect(safeEqual('same-token', 'same-token')).toBe(true);
    expect(safeEqual('same-token', 'other-token')).toBe(false);
    expect(safeEqual('a', 'longer')).toBe(false);
  });
});
