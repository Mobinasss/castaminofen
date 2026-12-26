import { XMLParser } from 'fast-xml-parser';
import { safeHttpFetch, validatePublicHttpUrl } from './secure-http';

export interface ResolvedFeed {
  feedUrl: string;
  canonicalFeedUrl: string;
  title: string;
  description?: string | undefined;
  author?: string | undefined;
  language?: string | undefined;
  websiteUrl?: string | undefined;
  imageUrl?: string | undefined;
  episodeSamples: Array<{ title: string; description?: string | undefined }>;
  contentType?: string | undefined;
  etag?: string | undefined;
  lastModified?: string | undefined;
}

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: '@_',
  removeNSPrefix: false,
  trimValues: true,
  parseTagValue: false,
  processEntities: true
});

const text = (value: unknown): string | undefined => {
  if (value === undefined || value === null) return undefined;
  if (typeof value === 'string' || typeof value === 'number') return String(value).trim() || undefined;
  if (typeof value === 'object' && '#text' in value) return text((value as Record<string, unknown>)['#text']);
  return undefined;
};

const first = (value: unknown): unknown => Array.isArray(value) ? value[0] : value;
const attribute = (value: unknown, key: string): string | undefined =>
  value && typeof value === 'object' ? text((value as Record<string, unknown>)[`@_${key}`]) : undefined;

const cleanHtml = (value: unknown): string | undefined => {
  const raw = text(value);
  if (!raw) return undefined;
  return raw.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<').replace(/&gt;/gi, '>')
    .replace(/&quot;/gi, '"').replace(/&#39;/gi, "'")
    .replace(/\s+/g, ' ').trim().slice(0, 20_000) || undefined;
};

const safeUrl = (value: unknown): string | undefined => {
  const raw = text(value);
  if (!raw) return undefined;
  try {
    return validatePublicHttpUrl(raw).toString();
  } catch {
    return undefined;
  }
};

export function normalizeFeedUrl(value: string): string {
  const url = validatePublicHttpUrl(value);
  const tracking = ['utm_source', 'utm_medium', 'utm_campaign', 'utm_term', 'utm_content', 'fbclid', 'gclid'];
  for (const key of tracking) url.searchParams.delete(key);
  url.hostname = url.hostname.toLowerCase();
  if (url.pathname !== '/') url.pathname = url.pathname.replace(/\/+$/, '');
  return url.toString();
}

export function parseFeedDocument(xml: string, feedUrl: string): ResolvedFeed | null {
  let document: Record<string, unknown>;
  try {
    document = parser.parse(xml) as Record<string, unknown>;
  } catch {
    return null;
  }
  const rss = document.rss && typeof document.rss === 'object' ? document.rss as Record<string, unknown> : undefined;
  const rdf = document['rdf:RDF'] && typeof document['rdf:RDF'] === 'object' ? document['rdf:RDF'] as Record<string, unknown> : undefined;
  const atom = document.feed && typeof document.feed === 'object' ? document.feed as Record<string, unknown> : undefined;
  const channelValue = first(rss?.channel ?? rdf?.channel ?? atom);
  if (!channelValue || typeof channelValue !== 'object') return null;
  const channel = channelValue as Record<string, unknown>;
  const title = text(channel.title);
  if (!title) return null;
  const itemsValue = atom ? channel.entry : channel.item;
  const items = Array.isArray(itemsValue) ? itemsValue : itemsValue ? [itemsValue] : [];
  if (items.length === 0) return null;
  const validItems = items.filter((item) => {
    if (!item || typeof item !== 'object') return false;
    const record = item as Record<string, unknown>;
    const enclosure = first(record.enclosure);
    const links = atom ? (Array.isArray(record.link) ? record.link : record.link ? [record.link] : []) : [];
    const atomEnclosure = links.find((entry) => attribute(entry, 'rel') === 'enclosure');
    const audioUrl = safeUrl(attribute(enclosure, 'url') ?? attribute(atomEnclosure, 'href'));
    const guid = text(record.guid ?? record.id) ?? audioUrl ?? text(record.link);
    return Boolean(guid);
  });
  if (validItems.length === 0) return null;
  const episodeSamples = validItems.slice(0, 20).flatMap((item): Array<{ title: string; description?: string | undefined }> => {
    if (!item || typeof item !== 'object') return [];
    const record = item as Record<string, unknown>;
    const episodeTitle = text(record.title) ?? 'Untitled episode';
    return [{ title: episodeTitle, description: cleanHtml(record['content:encoded'] ?? record.description ?? record.summary ?? record.content) }];
  });
  if (episodeSamples.length === 0) return null;
  const authorRecord = channel.author && typeof channel.author === 'object' && !Array.isArray(channel.author)
    ? channel.author as Record<string, unknown>
    : undefined;
  const imageRecord = channel.image && typeof channel.image === 'object' && !Array.isArray(channel.image)
    ? channel.image as Record<string, unknown>
    : undefined;
  return {
    feedUrl,
    canonicalFeedUrl: normalizeFeedUrl(feedUrl),
    title,
    description: cleanHtml(channel.description ?? channel.subtitle),
    author: text(channel['itunes:author'] ?? authorRecord?.name ?? channel.author),
    language: text(channel.language ?? channel['itunes:language']),
    websiteUrl: safeUrl(attribute(channel.link, 'href') ?? channel.link),
    imageUrl: safeUrl(attribute(channel['itunes:image'], 'href') ?? text(imageRecord?.url) ?? text(channel.logo) ?? text(channel.icon)),
    episodeSamples
  };
}

const alternateFeedUrls = (html: string, baseUrl: string): string[] => {
  const urls: string[] = [];
  const pattern = /<link\b[^>]*>/gi;
  for (const match of html.match(pattern) ?? []) {
    const rel = match.match(/\brel=["']([^"']+)["']/i)?.[1]?.toLowerCase() ?? '';
    const type = match.match(/\btype=["']([^"']+)["']/i)?.[1]?.toLowerCase() ?? '';
    const href = match.match(/\bhref=["']([^"']+)["']/i)?.[1];
    if (!rel.includes('alternate') || !/(rss|atom|xml)/i.test(type) || !href) continue;
    try {
      urls.push(new URL(href, baseUrl).toString());
    } catch {
      continue;
    }
  }
  return [...new Set(urls)];
};

export async function resolveFeed(initialUrl: string): Promise<ResolvedFeed> {
  const initial = validatePublicHttpUrl(initialUrl).toString();
  const timeoutMs = Number(process.env.PODCAST_DISCOVERY_REQUEST_TIMEOUT_MS ?? 20_000);
  const maxResponseBytes = Number(process.env.PODCAST_DISCOVERY_MAX_FEED_SIZE_BYTES ?? 20 * 1024 * 1024);
  const response = await safeHttpFetch(initial, { timeoutMs, maxResponseBytes, maxRedirects: 5 });
  if (response.status < 200 || response.status >= 300) throw new Error(`Feed endpoint returned HTTP ${response.status}`);
  const contentType = response.headers['content-type'] ?? '';
  const body = response.body.toString('utf8');
  const parsed = parseFeedDocument(body, response.url);
  if (parsed) return { ...parsed, contentType, etag: response.headers.etag, lastModified: response.headers['last-modified'] };
  if (!/<(?:html|!doctype)/i.test(body)) throw new Error('Response is not a valid podcast RSS/Atom document');
  const alternates = alternateFeedUrls(body, response.url);
  if (alternates.length === 0) {
    throw new Error('HTML page did not expose a recognized RSS/Atom alternate link');
  }
  const alternateFailures: string[] = [];
  for (const candidate of alternates) {
    try {
      const feedResponse = await safeHttpFetch(candidate, { timeoutMs, maxResponseBytes, maxRedirects: 5 });
      if (feedResponse.status < 200 || feedResponse.status >= 300) {
        alternateFailures.push(`${candidate} returned HTTP ${feedResponse.status}`);
        continue;
      }
      const feed = parseFeedDocument(feedResponse.body.toString('utf8'), feedResponse.url);
      if (feed) return {
        ...feed,
        contentType: feedResponse.headers['content-type'],
        etag: feedResponse.headers.etag,
        lastModified: feedResponse.headers['last-modified']
      };
      alternateFailures.push(`${candidate} did not contain a valid podcast RSS/Atom document`);
    } catch (error) {
      alternateFailures.push(`${candidate}: ${error instanceof Error ? error.message : 'request failed'}`);
    }
  }
  throw new Error(`Found ${alternates.length} alternate feed link(s), but none validated: ${alternateFailures.join('; ')}`.slice(0, 1800));
}
