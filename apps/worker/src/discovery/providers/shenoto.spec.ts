import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('../secure-http', () => ({
  safeHttpFetch: vi.fn(),
  validatePublicHttpUrl: (value: string) => {
    const url = new URL(value);
    if (!['http:', 'https:'].includes(url.protocol)) throw new Error('Invalid protocol');
    return url;
  }
}));

import { safeHttpFetch } from '../secure-http';
import { parseShenotoChannelPage, ShenotoProvider } from './shenoto';

const response = (url: string, body: string, contentType = 'text/html') => ({
  url, status: 200, headers: { 'content-type': contentType }, body: Buffer.from(body)
});

describe('Shenoto discovery provider', () => {
  beforeEach(() => vi.clearAllMocks());

  it('extracts public channel metadata and an alternate RSS URL from the channel page', () => {
    const parsed = parseShenotoChannelPage(`
      <html><head>
        <meta property="og:title" content="پادکست نمونه">
        <meta property="og:description" content="توضیحات برنامه">
        <meta property="og:image" content="https://cdn.example.org/cover.jpg">
        <link rel="canonical" href="https://shenoto.net/channel/podcast/sample">
        <link rel="alternate" type="application/rss+xml" href="https://feeds.example.org/sample.xml">
      </head></html>`, 'https://shenoto.net/channel/podcast/sample');
    expect(parsed.title).toBe('پادکست نمونه');
    expect(parsed.description).toBe('توضیحات برنامه');
    expect(parsed.feedUrl).toBe('https://feeds.example.org/sample.xml');
    expect(parsed.canonicalUrl).toBe('https://shenoto.net/channel/podcast/sample');
  });

  it('extracts Shenoto public feed links embedded in channel episode descriptions', () => {
    const parsed = parseShenotoChannelPage('<meta property="og:title" content="پادکست فوتپاد"><p>فید پادکست https://shenoto.net/feed/footpod</p>',
      'https://shenoto.net/channel/podcast/footpod');
    expect(parsed.feedUrl).toBe('https://shenoto.net/feed/footpod');
  });

  it('recognizes the public Shenoto service API feed URL pattern', () => {
    const parsed = parseShenotoChannelPage(
      '<meta property="og:title" content="پادکست نمونه"><a href="https://shenoto.net/service/api/feed/runyoupodcast">RSS</a>',
      'https://shenoto.net/channel/podcast/runyou'
    );
    expect(parsed.feedUrl).toBe('https://shenoto.net/service/api/feed/runyoupodcast');
  });

  it('reads JSON-LD channel metadata and embedded feed URLs', () => {
    const parsed = parseShenotoChannelPage(`
      <script type="application/ld+json">{"@type":"PodcastSeries","name":"کانال ساختاریافته","description":"توضیح ساختاریافته","author":{"name":"سازنده"}}</script>
      <script>window.__channel = {"rssUrl":"https:\\/\\/feeds.example.org\\/channel.xml"};</script>`,
      'https://shenoto.net/channel/podcast/structured');
    expect(parsed.title).toBe('کانال ساختاریافته');
    expect(parsed.author).toBe('سازنده');
    expect(parsed.feedUrl).toBe('https://feeds.example.org/channel.xml');
  });

  it('prefers Persian channel metadata over a conflicting generic page locale', () => {
    const parsed = parseShenotoChannelPage(
      '<html lang="en"><meta property="og:title" content="پادکست فارسی"><meta property="og:description" content="شرح فارسی برنامه">',
      'https://shenoto.net/channel/podcast/persian'
    );
    expect(parsed.language).toBe('fa');
  });

  it('discovers and stores a channel even when the page does not expose an RSS feed', async () => {
    vi.mocked(safeHttpFetch).mockResolvedValue(response('https://shenoto.net/channel/podcast/sample',
      '<html lang="fa-IR"><meta property="og:title" content="کانال بدون RSS"><meta property="og:description" content="شرح کانال"></html>'));
    const provider = new ShenotoProvider({ channelUrls: ['https://shenoto.net/channel/podcast/sample'] });
    const result = await provider.search({ term: 'پادکست', page: 1, limit: 20 });
    expect(result.candidates).toHaveLength(1);
    expect(result.candidates[0]).toMatchObject({ title: 'کانال بدون RSS', provider: 'shenoto', language: 'fa' });
    expect(result.candidates[0]?.feedUrl).toBeUndefined();
    expect(result.candidates[0]?.feedCandidates).toContain('https://shenoto.net/feed/sample');
    expect(result.candidates[0]?.feedCandidates).toContain('https://shenoto.net/service/api/feed/sample');
  });

  it('applies creator-provided RSS overrides by channel slug', async () => {
    vi.mocked(safeHttpFetch).mockResolvedValue(response('https://shenoto.net/channel/podcast/sample',
      '<meta property="og:title" content="کانال دارای Feed دستی">'));
    const provider = new ShenotoProvider({
      channelUrls: ['https://shenoto.net/channel/podcast/sample'],
      feedOverrides: { sample: 'https://feeds.example.org/manual.xml' }
    });
    const result = await provider.search({ term: 'پادکست', page: 1, limit: 20 });
    expect(result.candidates[0]?.feedUrl).toBe('https://feeds.example.org/manual.xml');
  });

  it('maps public search JSON records and their feed URL', async () => {
    vi.mocked(safeHttpFetch).mockResolvedValue(response('https://api.example.org/search?q=test', JSON.stringify({
      items: [
        { id: 41, kind: 'episode', title: 'قسمت مستقل که نباید کانال شود' },
        { id: 42, kind: 'podcast', title: 'پادکست جستجو', slug: 'search-show', description: 'شرح', rss_url: 'https://feeds.example.org/show.xml' }
      ]
    }), 'application/json'));
    const provider = new ShenotoProvider({ searchUrlTemplate: 'https://api.example.org/search?q={query}&page={page}&limit={limit}' });
    const result = await provider.search({ term: 'test', page: 2, limit: 10 });
    expect(result.candidates[0]).toMatchObject({
      externalId: '42', title: 'پادکست جستجو', feedUrl: 'https://feeds.example.org/show.xml',
      externalUrl: 'https://shenoto.net/channel/podcast/search-show'
    });
  });

  it('uses the public Shenoto catalog when no custom search endpoint or channel list is configured', async () => {
    vi.mocked(safeHttpFetch)
      .mockResolvedValueOnce(response('https://shenoto.net/', '<a href="/channel/podcast/example">Example</a>'))
      .mockResolvedValueOnce(response('https://shenoto.net/channel/podcast/example', '<meta property="og:title" content="Example podcast">'));
    const provider = new ShenotoProvider();
    await expect(provider.healthCheck()).resolves.toMatchObject({ healthy: true });
    await expect(provider.search({ term: 'پادکست' })).resolves.toMatchObject({ candidates: [{ title: 'Example podcast', provider: 'shenoto' }] });
    expect(safeHttpFetch).toHaveBeenCalledWith('https://shenoto.net/', expect.any(Object));
  });
});
