import { createHash } from 'node:crypto';
import type { DiscoveryProviderResult, DiscoverySearchOptions, PodcastDiscoveryProvider } from '../types';

interface PodcastIndexItem {
  id?: number;
  title?: string;
  author?: string;
  description?: string;
  url?: string;
  link?: string;
  image?: string;
  language?: string;
}

export class PodcastIndexProvider implements PodcastDiscoveryProvider {
  readonly key = 'podcast-index';
  constructor(private readonly apiKey: string, private readonly apiSecret: string, private readonly baseUrl = 'https://api.podcastindex.org') {}

  async search(options: DiscoverySearchOptions): Promise<DiscoveryProviderResult> {
    if (!this.apiKey || !this.apiSecret) throw new Error('Podcast Index credentials are not configured');
    const url = new URL('/api/1.0/search/byterm', this.baseUrl);
    url.searchParams.set('q', options.term);
    url.searchParams.set('max', String(Math.max(1, Math.min(1000, options.limit ?? 100))));
    const epoch = Math.floor(Date.now() / 1000).toString();
    const signature = createHash('sha1').update(this.apiKey + this.apiSecret + epoch).digest('hex');
    const response = await fetch(url, {
      signal: AbortSignal.timeout(20_000),
      headers: {
        'X-Auth-Key': this.apiKey,
        'X-Auth-Date': epoch,
        Authorization: `Bearer ${this.apiKey}`,
        'X-Auth-Signature': signature,
        accept: 'application/json'
      }
    });
    if (!response.ok) throw new Error(`Podcast Index returned HTTP ${response.status}`);
    const body = await response.json() as { feeds?: PodcastIndexItem[] };
    if (!Array.isArray(body.feeds)) throw new Error('Podcast Index returned an invalid response');
    return {
      candidates: body.feeds.flatMap((item): DiscoveryProviderResult['candidates'] => {
        if (!item.id || !item.title) return [];
        return [{
          externalId: String(item.id),
          externalUrl: item.link,
          feedUrl: item.url,
          title: item.title,
          author: item.author,
          description: item.description,
          websiteUrl: item.link,
          imageUrl: item.image,
          language: item.language,
          provider: this.key,
          raw: item as unknown as Record<string, unknown>
        }];
      })
    };
  }

  async healthCheck() {
    try {
      await this.search({ term: 'پادکست', limit: 1 });
      return { healthy: true };
    } catch (error) {
      return { healthy: false, message: error instanceof Error ? error.message : 'Unknown provider error' };
    }
  }
}
