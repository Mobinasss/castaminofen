import { describe, expect, it } from 'vitest';
import { extractProfileLinks } from './profile-links';

describe('extractProfileLinks', () => {
  it('returns unique http(s) links from a bio', () => {
    expect(extractProfileLinks('Hello https://castaminofen.com and https://castaminofen.com/about.')).toEqual([
      'https://castaminofen.com',
      'https://castaminofen.com/about',
    ]);
  });

  it('returns an empty list when no links exist', () => {
    expect(extractProfileLinks('Just a listener.')).toEqual([]);
  });
});
