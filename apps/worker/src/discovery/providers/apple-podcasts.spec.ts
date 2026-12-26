import { afterEach, describe, expect, it, vi } from 'vitest';
import { ApplePodcastsProvider } from './apple-podcasts';

describe('Apple Podcasts provider', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('normalizes search results', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({
      results: [{ collectionId: 123, collectionName: 'Persian podcast', artistName: 'Author', feedUrl: 'https://example.com/feed.xml', artworkUrl600: 'https://example.com/image.jpg' }]
    }), { status: 200, headers: { 'content-type': 'application/json' } })));
    const provider = new ApplePodcastsProvider();
    const result = await provider.search({ term: 'پادکست', limit: 1 });
    expect(result.candidates[0]?.externalId).toBe('123');
    expect(result.candidates[0]?.feedUrl).toBe('https://example.com/feed.xml');
    expect(result.nextPage).toBe(2);
    const requestUrl = vi.mocked(fetch).mock.calls[0]?.[0];
    expect(String(requestUrl)).toContain('offset=0');
  });

  it('rejects invalid provider responses', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(JSON.stringify({ unexpected: true }), { status: 200 })));
    await expect(new ApplePodcastsProvider().search({ term: 'پادکست' })).rejects.toThrow('invalid response');
  });
});
