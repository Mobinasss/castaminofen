import type { DiscoveryProviderResult, DiscoverySearchOptions, PodcastDiscoveryProvider } from '../types';

export class SeedRssProvider implements PodcastDiscoveryProvider {
  readonly key = 'seed-rss';
  constructor(private readonly feeds: Array<{ url: string; canonicalUrl: string }>) {}

  async search(options: DiscoverySearchOptions): Promise<DiscoveryProviderResult> {
    const page = Math.max(1, options.page ?? 1);
    const limit = Math.max(1, options.limit ?? 50);
    const start = (page - 1) * limit;
    const slice = this.feeds.slice(start, start + limit);
    return {
      candidates: slice.map((feed) => ({
        externalId: feed.canonicalUrl,
        externalUrl: feed.canonicalUrl,
        feedUrl: feed.url,
        title: new URL(feed.canonicalUrl).hostname,
        provider: this.key
      })),
      nextPage: start + limit < this.feeds.length ? page + 1 : undefined
    };
  }
}
