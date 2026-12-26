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
import { DotcastProvider, parseDotcastPodcastPage } from './dotcast';

const response = (url: string, body: string) => ({
  url, status: 200, headers: { 'content-type': 'text/html' }, body: Buffer.from(body)
});

describe('Dotcast discovery provider', () => {
  beforeEach(() => vi.clearAllMocks());

  it('parses Persian listing metadata and an explicitly labelled feed link', () => {
    const parsed = parseDotcastPodcastPage(`
      <html lang="en"><head>
        <meta property="og:title" content="پادکست نمونه">
        <meta property="og:description" content="شرح فارسی برای این پادکست">
        <link rel="canonical" href="https://dotcast.org/sample-show/">
      </head><body><a href="https://feeds.example.org/show.xml">وب‌سایت</a>
      <a href="https://feeds.example.org/show.xml">فید</a></body></html>`,
      'https://dotcast.org/sample-show/');
    expect(parsed.title).toBe('پادکست نمونه');
    expect(parsed.description).toContain('شرح فارسی');
    expect(parsed.language).toBe('fa');
    expect(parsed.feedUrl).toBe('https://feeds.example.org/show.xml');
  });

  it('discovers podcast pages linked from the public Dotcast catalog', async () => {
    vi.mocked(safeHttpFetch)
      .mockResolvedValueOnce(response('https://dotcast.org/', '<a href="/psychopod/">سایکوپاد</a>'))
      .mockResolvedValueOnce(response('https://dotcast.org/psychopod/',
        '<html><meta property="og:title" content="پادکست روانشناسی سایکوپاد"><meta property="og:description" content="شرح فارسی"><a href="https://feeds.example.org/psychopod.xml">فید</a></html>'));
    const provider = new DotcastProvider({ catalogUrls: ['https://dotcast.org/'] });
    const result = await provider.search({ term: 'پادکست', page: 1, limit: 20 });
    expect(result.candidates).toHaveLength(1);
    expect(result.candidates[0]).toMatchObject({
      externalId: 'psychopod',
      title: 'پادکست روانشناسی سایکوپاد',
      provider: 'dotcast',
      language: 'fa',
      feedUrl: 'https://feeds.example.org/psychopod.xml'
    });
  });

  it('probes Dotcast public feed host using the listing slug without persisting it as a validated feed', async () => {
    vi.mocked(safeHttpFetch)
      .mockResolvedValueOnce(response('https://api.dotcast.org/', '<a href="/Amifar">AmiFar</a>'))
      .mockResolvedValueOnce(response('https://api.dotcast.org/Amifar',
        '<meta property="og:title" content="AmiFar | امیرحسین فرزانه">'));
    const provider = new DotcastProvider({ catalogUrls: ['https://api.dotcast.org/'] });
    const result = await provider.search({ term: 'پادکست', limit: 10 });
    expect(result.candidates[0]?.feedUrl).toBeUndefined();
    expect(result.candidates[0]?.feedCandidates).toEqual(['https://feed.dotcast.org/Amifar.xml']);
  });

  it('keeps a Dotcast listing candidate even when no public feed link is exposed', async () => {
    vi.mocked(safeHttpFetch)
      .mockResolvedValueOnce(response('https://dotcast.org/', '<a href="/sample/">نمونه</a>'))
      .mockResolvedValueOnce(response('https://dotcast.org/sample/', '<meta property="og:title" content="پادکست بدون فید">'));
    const provider = new DotcastProvider({ catalogUrls: ['https://dotcast.org/'] });
    const result = await provider.search({ term: 'پادکست', limit: 10 });
    expect(result.candidates[0]?.feedUrl).toBeUndefined();
    expect(result.candidates[0]?.title).toBe('پادکست بدون فید');
  });

  it('rejects catalog URLs outside the official Dotcast hosts', async () => {
    const provider = new DotcastProvider({ catalogUrls: ['https://attacker.example/'] });
    await expect(provider.search({ term: 'پادکست' })).rejects.toThrow('Dotcast catalog URL must point to dotcast.org');
    expect(safeHttpFetch).not.toHaveBeenCalled();
  });
});
