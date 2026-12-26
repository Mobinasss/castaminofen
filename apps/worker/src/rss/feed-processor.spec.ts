import { describe, expect, it, vi } from 'vitest';
import { feedTestHelpers } from './feed-processor';

describe('RSS normalization helpers', () => {
  it('parses integer, clock and ISO-8601 durations', () => {
    expect(feedTestHelpers.parseDuration('3723')).toBe(3723);
    expect(feedTestHelpers.parseDuration('03:25')).toBe(205);
    expect(feedTestHelpers.parseDuration('01:02:03')).toBe(3723);
    expect(feedTestHelpers.parseDuration('PT1H2M3S')).toBe(3723);
    expect(feedTestHelpers.parseDuration('not-a-duration')).toBeNull();
  });

  it('removes executable HTML and bounds the description', () => {
    expect(feedTestHelpers.sanitizeDescription('<p>Hello <b>world</b></p><script>alert(1)</script>'))
      .toBe('Hello world');
    expect(feedTestHelpers.sanitizeDescription(null)).toBeNull();
  });

  it('accepts only credential-free HTTP(S) URLs', () => {
    expect(feedTestHelpers.validateHttpUrl('https://cdn.example.com/audio.mp3')).toBe('https://cdn.example.com/audio.mp3');
    expect(feedTestHelpers.validateHttpUrl('javascript:alert(1)')).toBeNull();
    expect(feedTestHelpers.validateHttpUrl('https://user:pass@example.com/a')).toBeNull();
  });

  it('creates stable bounded slugs even for Persian titles', () => {
    expect(feedTestHelpers.createSlug('A New Episode', 'abcdef012345')).toBe('a-new-episode-abcdef0123');
    expect(feedTestHelpers.createSlug('قسمت جدید', 'abcdef012345')).toBe('audio-abcdef0123');
  });

  it('preserves discovery source identity when an RSS feed is imported', async () => {
    const query = vi.fn()
      .mockResolvedValueOnce({ rows: [{ provider: 'apple-podcasts', externalId: '123', externalUrl: 'https://example.com/podcast', feedUrl: 'https://example.com/feed.xml' }] })
      .mockResolvedValueOnce({ rows: [] });
    await feedTestHelpers.preserveSourceIdentity(
      { query } as never,
      { url: 'https://example.com/feed.xml', canonicalUrl: 'https://example.com/feed.xml', candidateId: 'candidate-1' },
      'podcast-1'
    );
    expect(query.mock.calls[1]?.[0]).toContain('INSERT INTO podcast_source_identities');
    expect(query.mock.calls[1]?.[1]).toEqual(expect.arrayContaining(['podcast-1', 'apple-podcasts', '123']));
  });

  it('creates a dedicated account for a podcast without a creator', async () => {
    const query = vi.fn()
      .mockResolvedValueOnce({ rows: [{ createdByUserId: null }] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] })
      .mockResolvedValueOnce({ rows: [] });

    await feedTestHelpers.ensurePodcastAccount(
      { query } as never,
      'podcast-1',
      'Podcast One'
    );

    expect(query.mock.calls[1]?.[0]).toContain('INSERT INTO users');
    expect(query.mock.calls[2]?.[0]).toContain('INSERT INTO user_profiles');
    expect(query.mock.calls[3]?.[0]).toContain('UPDATE podcasts');
    expect(query.mock.calls[3]?.[1]).toEqual(['podcast-1', expect.stringContaining('@podcasts.castaminofen.com')]);
  });
});
