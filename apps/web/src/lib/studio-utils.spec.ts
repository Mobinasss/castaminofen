import { describe, expect, it } from 'vitest';
import { SLUG_RE, fallbackSlug, isHttpUrl, slugify } from './studio-utils';

describe('studio utils', () => {
  it('builds ASCII slugs that satisfy the API pattern', () => {
    expect(slugify('Hello, World! 2026')).toBe('hello-world-2026');
    expect(SLUG_RE.test(slugify('  Episode #1 — Intro  '))).toBe(true);
  });
  it('returns an empty slug for Persian-only titles instead of an invalid one', () => {
    expect(slugify('قسمت اول')).toBe('');
    expect(SLUG_RE.test(fallbackSlug('episode'))).toBe(true);
  });
  it('accepts only http(s) URLs', () => {
    expect(isHttpUrl('https://cdn.example.com/a.mp3')).toBe(true);
    expect(isHttpUrl('javascript:alert(1)')).toBe(false);
    expect(isHttpUrl('not a url')).toBe(false);
  });
});
