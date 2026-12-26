import { safeHttpFetch, validatePublicHttpUrl } from '../secure-http';
import type { DiscoveryCandidate, DiscoveryProviderResult, DiscoverySearchOptions, PodcastDiscoveryProvider } from '../types';

const DOTCAST_HOSTS = new Set(['dotcast.org', 'www.dotcast.org', 'api.dotcast.org']);

const clean = (value: string | undefined): string | undefined => value
  ? value.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, ' ')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<').replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"').replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ').trim().slice(0, 20_000) || undefined
  : undefined;

const safeUrl = (value: string | undefined, base?: string): string | undefined => {
  if (!value) return undefined;
  try {
    const url = validatePublicHttpUrl(base ? new URL(value, base).toString() : value);
    return url.toString();
  } catch { return undefined; }
};

const meta = (html: string, key: string): string | undefined => {
  const escaped = key.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  for (const pattern of [
    new RegExp(`<meta\\b[^>]*(?:property|name)=["']${escaped}["'][^>]*content=["']([^"']*)["'][^>]*>`, 'i'),
    new RegExp(`<meta\\b[^>]*content=["']([^"']*)["'][^>]*(?:property|name)=["']${escaped}["'][^>]*>`, 'i')
  ]) {
    const value = html.match(pattern)?.[1];
    if (value) return clean(value);
  }
  return undefined;
};

const anchorAttributes = (tag: string): { href?: string | undefined; text?: string | undefined } => ({
  href: tag.match(/\bhref=["']([^"']+)["']/i)?.[1],
  text: clean(tag.replace(/^<a\b[^>]*>/i, '').replace(/<\/a>$/i, ''))
});

const extractFeedUrl = (html: string, pageUrl: string): string | undefined => {
  for (const tag of html.match(/<link\b[^>]*>/gi) ?? []) {
    const rel = tag.match(/\brel=["']([^"']+)["']/i)?.[1]?.toLowerCase() ?? '';
    const type = tag.match(/\btype=["']([^"']+)["']/i)?.[1]?.toLowerCase() ?? '';
    const href = tag.match(/\bhref=["']([^"']+)["']/i)?.[1];
    if (rel.split(/\s+/).includes('alternate') && /rss|atom|xml/.test(type) && href) {
      const feed = safeUrl(href, pageUrl);
      if (feed) return feed;
    }
  }
  for (const tag of html.match(/<a\b[^>]*>[\s\S]*?<\/a>/gi) ?? []) {
    const { href, text } = anchorAttributes(tag);
    if (!href || !/(?:^|\s)(?:فید|rss|feed)(?:\s|$)/i.test(text ?? '') &&
      !/(?:\.rss(?:$|[?#])|\.xml(?:$|[?#])|\/feed(?:$|[/?#]))/i.test(href)) continue;
    const feed = safeUrl(href, pageUrl);
    if (feed) return feed;
  }
  const embedded = html.match(/(?:rssUrl|rss_url|feedUrl|feed_url|data-feed-url)["'\s:=]+["']?(https?:[^"'\s<>]+)/i)?.[1];
  return embedded ? safeUrl(embedded.replaceAll('\\/', '/'), pageUrl) : undefined;
};

export interface DotcastPageMetadata {
  title?: string;
  author?: string;
  description?: string;
  imageUrl?: string;
  canonicalUrl?: string;
  feedUrl?: string;
  language?: string;
}

export function parseDotcastPodcastPage(html: string, pageUrl: string): DotcastPageMetadata {
  const title = meta(html, 'og:title') ??
    clean(html.match(/<h1\b[^>]*>([\s\S]*?)<\/h1>/i)?.[1]) ??
    clean(html.match(/<title\b[^>]*>([\s\S]*?)<\/title>/i)?.[1]);
  const description = meta(html, 'og:description') ?? meta(html, 'description');
  const canonicalHref = html.match(/<link\b[^>]*rel=["']canonical["'][^>]*href=["']([^"']+)["']/i)?.[1];
  const canonicalCandidate = safeUrl(canonicalHref, pageUrl);
  const canonicalUrl = canonicalCandidate && DOTCAST_HOSTS.has(new URL(canonicalCandidate).hostname.toLowerCase())
    ? canonicalCandidate
    : pageUrl;
  const imageUrl = safeUrl(meta(html, 'og:image'), pageUrl);
  const author = meta(html, 'author') ?? meta(html, 'article:author');
  const rawLanguage = meta(html, 'og:locale') ?? html.match(/<html\b[^>]*\blang=["']([^"']+)["']/i)?.[1];
  const language = rawLanguage?.split(/[-_]/)[0]?.toLowerCase();
  const feedUrl = extractFeedUrl(html, pageUrl);
  // Dotcast's public listing pages are Persian-first; do not treat a generic
  // or conflicting HTML locale as authoritative when the visible metadata is Persian.
  const visibleText = `${title ?? ''} ${description ?? ''}`;
  const persianEvidence = /[پچژگک]/.test(visibleText);
  return {
    ...(title ? { title } : {}),
    ...(author ? { author } : {}),
    ...(description ? { description } : {}),
    ...(imageUrl ? { imageUrl } : {}),
    canonicalUrl,
    ...(feedUrl ? { feedUrl } : {}),
    ...(persianEvidence ? { language: 'fa' } : language && /^[a-z]{2,3}$/.test(language) ? { language } : {})
  };
}

function isPodcastPageUrl(value: string, baseUrl: string): string | undefined {
  const url = safeUrl(value, baseUrl);
  if (!url) return undefined;
  const parsed = new URL(url);
  if (!DOTCAST_HOSTS.has(parsed.hostname.toLowerCase())) return undefined;
  const path = parsed.pathname.replace(/\/+$/, '');
  if (!path || path === '/' || /^\/(?:podcasters?|assets?|static|login|register|about|contact|privacy|terms)(?:\/|$)/i.test(path) || /^\/p\/?$/i.test(path)) return undefined;
  if (/\.(?:css|js|png|jpe?g|webp|svg|ico|woff2?)$/i.test(path)) return undefined;
  return parsed.toString();
}

function extractPodcastUrls(html: string, baseUrl: string): string[] {
  const urls = new Set<string>();
  for (const tag of html.match(/<a\b[^>]*>/gi) ?? []) {
    const href = tag.match(/\bhref=["']([^"']+)["']/i)?.[1];
    if (!href) continue;
    const url = isPodcastPageUrl(href, baseUrl);
    if (url) urls.add(url);
  }
  return [...urls];
}

function inferredDotcastFeedCandidates(canonicalUrl: string): string[] {
  const segment = new URL(canonicalUrl).pathname.split('/').filter(Boolean).at(-1);
  if (!segment) return [];
  let slug: string;
  try { slug = decodeURIComponent(segment); } catch { slug = segment; }
  // Dotcast's public podcast feeds use the feed.dotcast.org/{show-id}.xml form.
  return [`https://feed.dotcast.org/${encodeURIComponent(slug)}.xml`];
}

export interface DotcastProviderConfiguration {
  catalogUrls?: string[];
  podcastUrls?: string[];
  searchUrlTemplate?: string;
  feedOverrides?: Record<string, string>;
}

export class DotcastProvider implements PodcastDiscoveryProvider {
  readonly key = 'dotcast';

  constructor(private readonly configuration: DotcastProviderConfiguration = {}) {}

  async search(options: DiscoverySearchOptions): Promise<DiscoveryProviderResult> {
    const limit = Math.max(1, Math.min(100, options.limit ?? 50));
    const catalogUrls = this.configuration.catalogUrls?.length
      ? this.configuration.catalogUrls
      : ['https://api.dotcast.org/'];
    const pageUrls = new Set<string>();
    for (const value of this.configuration.podcastUrls ?? []) {
      const url = isPodcastPageUrl(value, 'https://dotcast.org/');
      if (url) pageUrls.add(url);
    }

    if (this.configuration.searchUrlTemplate) {
      if (!this.configuration.searchUrlTemplate.includes('{query}')) {
        throw new Error('Dotcast searchUrlTemplate must contain {query}');
      }
      const searchUrl = validatePublicHttpUrl(this.configuration.searchUrlTemplate
        .replaceAll('{query}', encodeURIComponent(options.term))
        .replaceAll('{page}', String(options.page ?? 1))
        .replaceAll('{limit}', String(limit)));
      const response = await safeHttpFetch(searchUrl.toString(), {
        timeoutMs: 20_000, maxResponseBytes: 4 * 1024 * 1024, maxRedirects: 4,
        headers: { accept: 'text/html,application/xhtml+xml' }
      });
      if (response.status < 200 || response.status >= 300) {
        throw new Error(`Dotcast search returned HTTP ${response.status}`);
      }
      for (const url of extractPodcastUrls(response.body.toString('utf8'), response.url)) pageUrls.add(url);
    } else {
      for (const catalogUrl of catalogUrls) {
        const safeCatalogUrl = safeUrl(catalogUrl);
        if (!safeCatalogUrl || !DOTCAST_HOSTS.has(new URL(safeCatalogUrl).hostname.toLowerCase())) {
          throw new Error('Dotcast catalog URL must point to dotcast.org');
        }
        const response = await safeHttpFetch(safeCatalogUrl, {
          timeoutMs: 20_000, maxResponseBytes: 4 * 1024 * 1024, maxRedirects: 4,
          headers: { accept: 'text/html,application/xhtml+xml' }
        });
        if (response.status < 200 || response.status >= 300) {
          throw new Error(`Dotcast catalog returned HTTP ${response.status}`);
        }
        for (const url of extractPodcastUrls(response.body.toString('utf8'), response.url)) pageUrls.add(url);
      }
    }

    const candidates: DiscoveryCandidate[] = [];
    const seenExternalIds = new Set<string>();
    for (const pageUrl of pageUrls) {
      const response = await safeHttpFetch(pageUrl, {
        timeoutMs: 20_000, maxResponseBytes: 3 * 1024 * 1024, maxRedirects: 4,
        headers: { accept: 'text/html,application/xhtml+xml' }
      });
      if (response.status < 200 || response.status >= 300) continue;
      const metadata = parseDotcastPodcastPage(response.body.toString('utf8'), response.url);
      if (!metadata.title) continue;
      const canonical = metadata.canonicalUrl ?? response.url;
      const slug = new URL(canonical).pathname.split('/').filter(Boolean).join('/');
      const externalId = slug || canonical;
      if (seenExternalIds.has(externalId)) continue;
      seenExternalIds.add(externalId);
      candidates.push({
        externalId,
        externalUrl: canonical,
        websiteUrl: canonical,
        feedUrl: metadata.feedUrl ?? safeUrl(this.configuration.feedOverrides?.[externalId] ?? this.configuration.feedOverrides?.[slug]),
        feedCandidates: inferredDotcastFeedCandidates(canonical),
        title: metadata.title,
        author: metadata.author,
        description: metadata.description,
        imageUrl: metadata.imageUrl,
        language: metadata.language,
        provider: this.key,
        raw: { pageUrl: response.url, metadata }
      });
      if (candidates.length >= limit) break;
    }
    return {
      candidates,
      ...(this.configuration.searchUrlTemplate && candidates.length >= limit ? { nextPage: (options.page ?? 1) + 1 } : {})
    };
  }

  async healthCheck() {
    try {
      const result = await this.search({ term: 'پادکست', limit: 1 });
      return { healthy: result.candidates.length >= 0 };
    } catch (error) {
      return { healthy: false, message: error instanceof Error ? error.message : 'Unknown Dotcast error' };
    }
  }
}
