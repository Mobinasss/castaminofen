import type { Pool } from 'pg';
import type { DiscoveryCandidate } from './types';
import { normalizeFeedUrl } from './rss-resolver';

export interface DuplicateMatch {
  candidateId?: string | undefined;
  podcastId?: string | undefined;
  confidence: number;
  reasons: string[];
}

const normalizeTitle = (value: string): string =>
  value.normalize('NFKC').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim();

const similarity = (left: string, right: string): number => {
  const a = new Set(normalizeTitle(left).split(' ').filter(Boolean));
  const b = new Set(normalizeTitle(right).split(' ').filter(Boolean));
  if (a.size === 0 || b.size === 0) return 0;
  let intersection = 0;
  for (const token of a) if (b.has(token)) intersection += 1;
  return intersection / Math.max(a.size, b.size);
};

const hostname = (value?: string): string | undefined => {
  if (!value) return undefined;
  try {
    return new URL(value).hostname.toLowerCase();
  } catch {
    return undefined;
  }
};

export async function detectDuplicate(pool: Pool, candidateId: string, candidate: DiscoveryCandidate): Promise<DuplicateMatch | null> {
  const canonicalFeed = candidate.feedUrl ? normalizeFeedUrl(candidate.feedUrl) : undefined;
  const source = await pool.query<{ key: string }>(
    `SELECT s.key FROM discovery_sources s JOIN discovered_podcasts d ON d."sourceId"=s.id WHERE d.id=$1`,
    [candidateId]
  );
  const provider = source.rows[0]?.key ?? candidate.provider;
  const matches: DuplicateMatch[] = [];
  if (canonicalFeed) {
    const feedMatch = await pool.query<{ podcastId: string; candidateId?: string }>(
      `SELECT f."podcastId", NULL::text AS "candidateId" FROM podcast_feeds f WHERE f."canonicalUrl"=$1
       UNION ALL
       SELECT d."podcastId", d.id AS "candidateId" FROM discovered_podcasts d
       WHERE d."canonicalFeedUrl"=$1 AND d.id<>$2 AND d."podcastId" IS NOT NULL
       LIMIT 1`,
      [canonicalFeed, candidateId]
    );
    const row = feedMatch.rows[0];
    if (row) matches.push({ podcastId: row.podcastId, candidateId: row.candidateId, confidence: 95, reasons: ['exact-canonical-feed'] });
  }
  if (candidate.externalId) {
    const identity = await pool.query<{ podcastId: string }>(
      `SELECT "podcastId" FROM podcast_source_identities WHERE provider=$1 AND "externalId"=$2 LIMIT 1`,
      [provider, candidate.externalId]
    );
    const row = identity.rows[0];
    if (row) matches.push({ podcastId: row.podcastId, confidence: 95, reasons: ['exact-platform-id'] });
  }
  const metadata = await pool.query<{ id: string; title: string; author: string | null; websiteUrl: string | null }>(
    `SELECT id,title,author,"websiteUrl" FROM podcasts
     WHERE "deletedAt" IS NULL
       AND (lower(title)=lower($1)
         OR ($2<>'' AND author IS NOT NULL AND lower(author)=lower($2))
         OR ($3<>'' AND "websiteUrl" IS NOT NULL AND "websiteUrl" ILIKE '%' || $3 || '%'))
     LIMIT 200`,
    [candidate.title, candidate.author ?? '', hostname(candidate.websiteUrl) ?? '']
  );
  for (const podcast of metadata.rows) {
    const titleSimilarity = similarity(candidate.title, podcast.title);
    const authorSimilarity = candidate.author && podcast.author ? similarity(candidate.author, podcast.author) : 0;
    const sameWebsite = hostname(candidate.websiteUrl) !== undefined && hostname(candidate.websiteUrl) === hostname(podcast.websiteUrl ?? undefined);
    if (titleSimilarity >= 0.9 && authorSimilarity >= 0.8) {
      matches.push({ podcastId: podcast.id, confidence: 82, reasons: ['similar-title-and-author'] });
    } else if (sameWebsite && titleSimilarity >= 0.8) {
      matches.push({ podcastId: podcast.id, confidence: 78, reasons: ['same-website-and-similar-title'] });
    } else if (titleSimilarity >= 0.95) {
      matches.push({ podcastId: podcast.id, confidence: 55, reasons: ['similar-title'] });
    }
  }
  if (matches.length === 0) return null;
  return matches.sort((left, right) => right.confidence - left.confidence)[0] ?? null;
}
