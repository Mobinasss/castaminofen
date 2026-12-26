import { describe, expect, it } from 'vitest';
import { normalizeFeedUrl, parseFeedDocument } from './rss-resolver';

describe('RSS resolver', () => {
  it('normalizes tracking parameters without removing required query parameters', () => {
    expect(normalizeFeedUrl('HTTPS://Example.COM/feed/?utm_source=x&token=abc')).toBe('https://example.com/feed?token=abc');
  });

  it('parses a valid RSS podcast and episode sample', () => {
    const feed = parseFeedDocument(`
      <rss><channel>
        <title>پادکست فارسی</title>
        <description>توضیحات فارسی</description>
        <language>fa</language>
        <item><title>قسمت اول</title><description>توضیحات قسمت</description><enclosure url="https://cdn.example/audio.mp3" type="audio/mpeg"/></item>
      </channel></rss>
    `, 'https://example.com/feed');
    expect(feed?.title).toBe('پادکست فارسی');
    expect(feed?.episodeSamples[0]?.title).toBe('قسمت اول');
  });

  it('rejects XML without a podcast channel', () => {
    expect(parseFeedDocument('<root><item/></root>', 'https://example.com/feed')).toBeNull();
  });

  it('accepts guid-only items supported by the existing RSS importer', () => {
    const feed = parseFeedDocument(`
      <rss><channel>
        <title>Podcast</title>
        <item><guid>episode-1</guid><description>Episode description</description></item>
      </channel></rss>
    `, 'https://example.com/feed');
    expect(feed?.episodeSamples[0]?.title).toBe('Untitled episode');
  });
});
