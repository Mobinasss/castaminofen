import type { DiscoveryProviderResult, DiscoverySearchOptions, PodcastDiscoveryProvider } from '../types';

interface AppleResult {
  collectionId?: number;
  collectionName?: string;
  artistName?: string;
  feedUrl?: string;
  collectionViewUrl?: string;
  artworkUrl600?: string;
  artworkUrl100?: string;
  primaryGenreName?: string;
  country?: string;
}

export class ApplePodcastsProvider implements PodcastDiscoveryProvider {
  readonly key = 'apple-podcasts';
  constructor(private readonly baseUrl = 'https://itunes.apple.com/search') {}

  async search(options: DiscoverySearchOptions): Promise<DiscoveryProviderResult> {
    const limit = Math.max(1, Math.min(200, options.limit ?? 50));
    const url = new URL(this.baseUrl);
    url.searchParams.set('term', options.term);
    url.searchParams.set('media', 'podcast');
    url.searchParams.set('entity', 'podcast');
    url.searchParams.set('limit', String(limit));
    url.searchParams.set('offset', String(((options.page ?? 1) - 1) * limit));
    if (options.country) url.searchParams.set('country', options.country);
    const response = await fetch(url, { signal: AbortSignal.timeout(20_000), headers: { accept: 'application/json' } });
    if (!response.ok) throw new Error(`Apple Podcasts returned HTTP ${response.status}`);
    const body = await response.json() as { results?: AppleResult[] };
    if (!Array.isArray(body.results)) throw new Error('Apple Podcasts returned an invalid response');
    const candidates = body.results.flatMap((item): DiscoveryProviderResult['candidates'] => {
        if (!item.collectionId || !item.collectionName) return [];
        return [{
          externalId: String(item.collectionId),
          externalUrl: item.collectionViewUrl,
          feedUrl: item.feedUrl,
          title: item.collectionName,
          author: item.artistName,
          description: item.primaryGenreName,
          imageUrl: item.artworkUrl600 ?? item.artworkUrl100,
          language: item.country ? 'und' : undefined,
          provider: this.key,
          raw: item as unknown as Record<string, unknown>
        }];
      });
    return {
      candidates,
      ...(body.results.length === limit ? { nextPage: (options.page ?? 1) + 1 } : {})
    };
  }

  async healthCheck() {
    const result = await this.search({ term: 'پادکست', limit: 1 });
    return { healthy: result.candidates.length >= 0 };
  }
}
