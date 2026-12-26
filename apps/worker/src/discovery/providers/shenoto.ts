import { safeHttpFetch, validatePublicHttpUrl } from '../secure-http';
import type { DiscoveryCandidate, DiscoveryProviderResult, DiscoverySearchOptions, PodcastDiscoveryProvider } from '../types';

const SHENOTO_HOSTS = new Set(['shenoto.com', 'www.shenoto.com', 'shenoto.net', 'www.shenoto.net']);
const clean = (value: unknown): string | undefined => typeof value === 'string' || typeof value === 'number'
  ? String(value).replace(/<[^>]*>/g, ' ').replace(/&amp;/gi, '&').replace(/&quot;/gi, '"').replace(/&#39;/gi, "'").replace(/\s+/g, ' ').trim().slice(0, 20_000) || undefined
  : undefined;
const pick = (record: Record<string, unknown>, keys: string[]): string | undefined => {
  for (const key of keys) {
    const value = clean(record[key]);
    if (value) return value;
  }
  return undefined;
};
const safeCandidateUrl = (value: string | undefined, base?: string): string | undefined => {
  if (!value) return undefined;
  try { return validatePublicHttpUrl(base ? new URL(value, base).toString() : value).toString(); } catch { return undefined; }
};
const meta = (html: string, key: string): string | undefined => {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const patterns = [
    new RegExp(`<meta\\b[^>]*(?:property|name)=["']${escaped}["'][^>]*content=["']([^"']*)["'][^>]*>`, 'i'),
    new RegExp(`<meta\\b[^>]*content=["']([^"']*)["'][^>]*(?:property|name)=["']${escaped}["'][^>]*>`, 'i')
  ];
  for (const pattern of patterns) { const value = html.match(pattern)?.[1]; if (value) return clean(value); }
  return undefined;
};
const alternateFeed = (html: string, base: string): string | undefined => {
  for (const tag of html.match(/<link\b[^>]*>/gi) ?? []) {
    const rel = tag.match(/\brel=["']([^"']+)["']/i)?.[1]?.toLowerCase() ?? '';
    const type = tag.match(/\btype=["']([^"']+)["']/i)?.[1]?.toLowerCase() ?? '';
    const href = tag.match(/\bhref=["']([^"']+)["']/i)?.[1];
    if (rel.split(/\s+/).includes('alternate') && /rss|atom|xml/.test(type) && href) return safeCandidateUrl(href, base);
  }
  const embedded = html.match(/(?:rssUrl|rss_url|feedUrl|feed_url|data-feed-url)[\"'\s:=]+[\"']?(https?:[^\"'\s<>]+)/i)?.[1];
  if (embedded) return safeCandidateUrl(embedded.replaceAll('\\/', '/'), base);
  const publicShenotoFeed = html.match(/https?:\/\/(?:www\.)?shenoto\.(?:net|com)\/(?:service\/api\/)?feed\/[a-z0-9._~%-]+/i)?.[0];
  if (publicShenotoFeed) return safeCandidateUrl(publicShenotoFeed, base);
  for (const tag of html.match(/<a\b[^>]*>/gi) ?? []) {
    const href = tag.match(/\bhref=["']([^"']+)["']/i)?.[1];
    if (href && /(?:\.rss(?:$|[?#])|\.xml(?:$|[?#])|\/(?:service\/api\/)?feed\/(?:$|[^?#/]+))/i.test(href)) return safeCandidateUrl(href, base);
  }
  return undefined;
};

interface ShenotoPageMetadata {
  title?: string;
  author?: string;
  description?: string;
  imageUrl?: string;
  canonicalUrl?: string;
  feedUrl?: string;
  language?: string;
}

export function parseShenotoChannelPage(html: string, pageUrl: string): ShenotoPageMetadata {
  const canonicalHref = html.match(/<link\b[^>]*rel=["']canonical["'][^>]*href=["']([^"']+)["']/i)?.[1];
  const jsonLd: Record<string, unknown>[] = [];
  for (const script of html.matchAll(/<script\b[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi)) {
    try {
      const parsed = JSON.parse(script[1] ?? 'null') as unknown;
      const visit = (value: unknown, depth = 0): void => {
        if (depth > 4 || !value || typeof value !== 'object') return;
        if (Array.isArray(value)) { value.forEach((item) => visit(item, depth + 1)); return; }
        const record = value as Record<string, unknown>;
        jsonLd.push(record);
        Object.values(record).forEach((item) => visit(item, depth + 1));
      };
      visit(parsed);
    } catch { /* Ignore malformed structured data and keep the HTML metadata path. */ }
  }
  const structured = jsonLd.find((record) => Boolean(pick(record, ['name', 'headline'])));
  const title = meta(html, 'og:title') ?? clean(html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1]) ?? clean(html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1]) ?? pick(structured ?? {}, ['name', 'headline']);
  const description = meta(html, 'og:description') ?? meta(html, 'description') ?? pick(structured ?? {}, ['description', 'abstract']);
  const structuredImage = structured?.image && typeof structured.image === 'object'
    ? pick(structured.image as Record<string, unknown>, ['url', 'contentUrl'])
    : clean(structured?.image);
  const imageUrl = safeCandidateUrl(meta(html, 'og:image') ?? structuredImage, pageUrl);
  const candidateCanonical = safeCandidateUrl(canonicalHref, pageUrl);
  const canonicalUrl = candidateCanonical && SHENOTO_HOSTS.has(new URL(candidateCanonical).hostname.toLowerCase()) ? candidateCanonical : pageUrl;
  const structuredAuthor = structured?.author && typeof structured.author === 'object'
    ? pick(structured.author as Record<string, unknown>, ['name'])
    : clean(structured?.author);
  const author = meta(html, 'article:author') ?? meta(html, 'author') ?? structuredAuthor;
  const rawLanguage = meta(html, 'og:locale') ?? html.match(/<html\b[^>]*\blang=[\"']([^\"']+)[\"']/i)?.[1] ?? pick(structured ?? {}, ['inLanguage']);
  const rawPageLanguage = rawLanguage?.split(/[-_]/)[0]?.toLowerCase();
  const persianVisibleText = `${title ?? ''} ${description ?? ''}`;
  const language = /[پچژگک]/.test(persianVisibleText) ? 'fa' : rawPageLanguage;
  const feedUrl = alternateFeed(html, pageUrl);
  return {
    ...(title ? { title } : {}), ...(author ? { author } : {}),
    ...(description ? { description } : {}), ...(imageUrl ? { imageUrl } : {}),
    canonicalUrl, ...(feedUrl ? { feedUrl } : {}),
    ...(language && /^[a-z]{2,3}$/.test(language) ? { language } : {})
  };
}

function flattenRecords(value: unknown, depth = 0): Record<string, unknown>[] {
  if (depth > 5 || !value || typeof value !== 'object') return [];
  if (Array.isArray(value)) return value.flatMap((item) => flattenRecords(item, depth + 1));
  const record = value as Record<string, unknown>;
  const hasName = Boolean(pick(record, ['title', 'name', 'channel_title', 'channelTitle']));
  const hasIdentity = Boolean(pick(record, ['slug', 'channel_slug', 'channelSlug', 'channel_id', 'channelId', 'id', 'url', 'link', 'channel_url', 'channelUrl']));
  const own = hasName && hasIdentity ? [record] : [];
  return [...own, ...Object.values(record).flatMap((item) => flattenRecords(item, depth + 1))];
}

function fromSearchRecord(record: Record<string, unknown>, term: string, feedOverrides: Record<string, string> = {}): DiscoveryCandidate | undefined {
  const title = pick(record, ['title', 'name', 'channel_title', 'channelTitle']);
  const slug = pick(record, ['slug', 'channel_slug', 'channelSlug']);
  const declaredType = pick(record, ['kind', 'type', 'entity', 'item_type', 'itemType'])?.toLowerCase();
  if (declaredType && !/(podcast|channel|show|series)/.test(declaredType)) return undefined;
  const rawChannelUrl = pick(record, ['channel_url', 'channelUrl', 'url', 'link', 'permalink']);
  const candidateUrl = safeCandidateUrl(rawChannelUrl);
  const isChannelUrl = Boolean(candidateUrl && SHENOTO_HOSTS.has(new URL(candidateUrl).hostname.toLowerCase()) && /\/channel\/podcast\//i.test(new URL(candidateUrl).pathname));
  const explicitChannelId = pick(record, ['channel_id', 'channelId']);
  if (!title || (!slug && !explicitChannelId && !isChannelUrl)) return undefined;
  const id = explicitChannelId ?? pick(record, ['id', 'uuid']) ?? slug;
  if (!id) return undefined;
  const externalUrl = isChannelUrl ? candidateUrl : undefined;
  const websiteUrl = safeCandidateUrl(pick(record, ['website', 'website_url', 'websiteUrl', 'web_url']));
  const channelUrl = externalUrl ?? (slug ? `https://shenoto.net/channel/podcast/${encodeURIComponent(slug)}` : undefined);
  const feedUrl = safeCandidateUrl(pick(record, ['feed_url', 'feedUrl', 'rss_url', 'rssUrl', 'rss', 'feed']) ?? feedOverrides[String(id)] ?? (slug ? feedOverrides[slug] : undefined));
  return {
    externalId: String(id), externalUrl: channelUrl, websiteUrl: websiteUrl ?? channelUrl,
    feedUrl, ...(slug ? { feedCandidates: inferredShenotoFeedCandidates(slug) } : {}), title, author: pick(record, ['author', 'creator', 'owner', 'publisher']),
    description: pick(record, ['description', 'summary', 'bio', 'about']),
    imageUrl: safeCandidateUrl(pick(record, ['image', 'image_url', 'imageUrl', 'cover', 'cover_url', 'avatar'])),
    language: pick(record, ['language', 'lang']), provider: 'shenoto',
    raw: { ...record, searchTerm: term }
  };
}

function channelSlug(url: string): string {
  const segment = new URL(url).pathname.split('/').filter(Boolean).at(-1) ?? url;
  try { return decodeURIComponent(segment); } catch { return segment; }
}

function inferredShenotoFeedCandidates(slug: string): string[] {
  const encoded = encodeURIComponent(slug);
  return [
    `https://shenoto.net/feed/${encoded}`,
    `https://shenoto.net/service/api/feed/${encoded}`,
    `https://shenoto.com/feed/${encoded}`,
    `https://shenoto.com/service/api/feed/${encoded}`
  ];
}

function extractChannelUrls(html: string, baseUrl: string): string[] {
  const urls = new Set<string>();
  for (const tag of html.match(/<a\b[^>]*>/gi) ?? []) {
    const href = tag.match(/\bhref=["']([^"']+)["']/i)?.[1];
    if (!href || !/\/channel\/podcast\//i.test(href)) continue;
    const url = safeCandidateUrl(href, baseUrl);
    if (url && SHENOTO_HOSTS.has(new URL(url).hostname.toLowerCase())) urls.add(url);
  }
  return [...urls];
}

export interface ShenotoProviderConfiguration {
  searchUrlTemplate?: string;
  catalogUrl?: string;
  channelUrls?: string[];
  feedOverrides?: Record<string, string>;
}

export class ShenotoProvider implements PodcastDiscoveryProvider {
  readonly key = 'shenoto';
  private readonly inspectedChannelUrls = new Set<string>();
  constructor(private readonly configuration: ShenotoProviderConfiguration = {}) {}

  async search(options: DiscoverySearchOptions): Promise<DiscoveryProviderResult> {
    const limit = Math.max(1, Math.min(100, options.limit ?? 50));
    const candidates: DiscoveryCandidate[] = [];

    const seen = new Set<string>();
    const add = (candidate: DiscoveryCandidate | undefined) => {
      if (!candidate || seen.has(candidate.externalId)) return;
      seen.add(candidate.externalId); candidates.push(candidate);
    };

    const channelUrls = [...(this.configuration.channelUrls ?? [])];
    if (!this.configuration.searchUrlTemplate && channelUrls.length === 0) {
      const catalogUrl = safeCandidateUrl(this.configuration.catalogUrl ?? 'https://shenoto.net/');
      if (!catalogUrl || !SHENOTO_HOSTS.has(new URL(catalogUrl).hostname.toLowerCase())) {
        throw new Error('Shenoto catalogUrl must point to a public Shenoto website');
      }
      const catalog = await safeHttpFetch(catalogUrl, { timeoutMs: 20_000, maxResponseBytes: 4 * 1024 * 1024, maxRedirects: 4, headers: { accept: 'text/html,application/xhtml+xml' } });
      if (catalog.status < 200 || catalog.status >= 300) throw new Error(`Shenoto catalog returned HTTP ${catalog.status}`);
      for (const href of extractChannelUrls(catalog.body.toString('utf8'), catalog.url)) channelUrls.push(href);
    }

    for (const channelUrl of channelUrls) {
      const safeUrl = safeCandidateUrl(channelUrl);
      if (safeUrl && this.inspectedChannelUrls.has(safeUrl)) continue;
      if (!safeUrl) continue;
      const host = new URL(safeUrl).hostname.toLowerCase();
      if (!SHENOTO_HOSTS.has(host)) continue;
      const response = await safeHttpFetch(safeUrl, { timeoutMs: 20_000, maxResponseBytes: 2 * 1024 * 1024, maxRedirects: 4, headers: { accept: 'text/html,application/xhtml+xml' } });
      if (response.status < 200 || response.status >= 300) continue;
      const metadata = parseShenotoChannelPage(response.body.toString('utf8'), response.url);
      this.inspectedChannelUrls.add(safeUrl);
      if (!metadata.title) continue;
      const slug = channelSlug(metadata.canonicalUrl ?? response.url);
      add({ externalId: slug, externalUrl: metadata.canonicalUrl ?? response.url, websiteUrl: metadata.canonicalUrl ?? response.url,
        feedUrl: metadata.feedUrl ?? safeCandidateUrl(this.configuration.feedOverrides?.[slug] ?? this.configuration.feedOverrides?.[response.url]), feedCandidates: inferredShenotoFeedCandidates(slug), title: metadata.title, author: metadata.author, description: metadata.description,
        imageUrl: metadata.imageUrl, language: metadata.language, provider: this.key, raw: { channelUrl: response.url, metadata } });
      if (candidates.length >= limit) break;
    }

    if (this.configuration.searchUrlTemplate) {
      const template = this.configuration.searchUrlTemplate;
      if (!template.includes('{query}')) throw new Error('Shenoto searchUrlTemplate must contain {query}');
      const urlString = template.replaceAll('{query}', encodeURIComponent(options.term))
        .replaceAll('{page}', String(options.page ?? 1)).replaceAll('{limit}', String(limit));
      const searchUrl = validatePublicHttpUrl(urlString);
      const response = await safeHttpFetch(searchUrl.toString(), { timeoutMs: 20_000, maxResponseBytes: 4 * 1024 * 1024, maxRedirects: 4, headers: { accept: 'application/json,text/html' } });
      if (response.status < 200 || response.status >= 300) throw new Error(`Shenoto search returned HTTP ${response.status}`);
      const body = response.body.toString('utf8');
      if (/json/i.test(response.headers['content-type'] ?? '') || /^[\s]*[\[{]/.test(body)) {
        let parsed: unknown;
        try { parsed = JSON.parse(body); } catch { throw new Error('Shenoto search returned invalid JSON'); }
        for (const record of flattenRecords(parsed)) add(fromSearchRecord(record, options.term, this.configuration.feedOverrides));
      } else {
        for (const href of body.match(/(?:href|data-href)=["']([^"']*\/channel\/podcast\/[^"']+)["']/gi) ?? []) {
          const value = href.match(/["']([^"']+)["']/)?.[1];
          const url = safeCandidateUrl(value, response.url);
          if (!url || !SHENOTO_HOSTS.has(new URL(url).hostname.toLowerCase())) continue;
          const page = await safeHttpFetch(url, { timeoutMs: 20_000, maxResponseBytes: 2 * 1024 * 1024, maxRedirects: 4, headers: { accept: 'text/html' } });
          if (page.status < 200 || page.status >= 300) continue;
          const metadata = parseShenotoChannelPage(page.body.toString('utf8'), page.url);
          if (!metadata.title) continue;
          const slug = channelSlug(metadata.canonicalUrl ?? page.url);
          add({ externalId: slug, externalUrl: metadata.canonicalUrl ?? page.url, websiteUrl: metadata.canonicalUrl ?? page.url,
            feedUrl: metadata.feedUrl ?? safeCandidateUrl(this.configuration.feedOverrides?.[slug] ?? this.configuration.feedOverrides?.[page.url]), feedCandidates: inferredShenotoFeedCandidates(slug), title: metadata.title, author: metadata.author, description: metadata.description,
            imageUrl: metadata.imageUrl, language: metadata.language, provider: this.key, raw: { searchTerm: options.term, metadata } });
          if (candidates.length >= limit) break;
        }
      }
    }
    return { candidates: candidates.slice(0, limit), ...(candidates.length >= limit ? { nextPage: (options.page ?? 1) + 1 } : {}) };
  }

  async healthCheck() {
    return { healthy: true };
  }
}
