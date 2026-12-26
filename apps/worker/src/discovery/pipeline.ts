import { createHash, randomUUID } from 'node:crypto';
import type { Queue } from 'bullmq';
import type { Pool } from 'pg';
import feeds from '../data/rss-sources.json';
import { classifyPersian } from './classification';
import { detectDuplicate } from './duplicate-detection';
import { ApplePodcastsProvider } from './providers/apple-podcasts';
import { PodcastIndexProvider } from './providers/podcast-index';
import { SeedRssProvider } from './providers/seed-rss';
import { ShenotoProvider } from './providers/shenoto';
import { DotcastProvider } from './providers/dotcast';
import { resolveFeed, normalizeFeedUrl } from './rss-resolver';
import type { DiscoveryCandidate, DiscoverySearchOptions, DiscoverySourceConfiguration, PodcastDiscoveryProvider } from './types';

export interface DiscoveryJob {
  runId?: string;
  sourceId?: string;
  incremental?: boolean;
}

interface DiscoverySourceRow {
  id: string;
  key: string;
  name: string;
  providerType: 'APPLE_PODCASTS' | 'PODCAST_INDEX' | 'SEED_RSS' | 'MANUAL' | 'SHENOTO' | 'DOTCAST';
  enabled: boolean;
  configuration: DiscoverySourceConfiguration;
}

type CandidateStatus = 'DISCOVERED' | 'VALIDATING' | 'CLASSIFYING' | 'REVIEW' | 'APPROVED' | 'IMPORTED' | 'REJECTED' | 'DUPLICATE' | 'FAILED';
type CandidateOutcome = 'approved' | 'review' | 'rejected' | 'duplicate' | 'imported' | 'failed';

const defaultTerms = [
  'پادکست', 'فارسی', 'داستان', 'تاریخ', 'علم', 'تکنولوژی', 'کتاب',
  'روانشناسی', 'اقتصاد', 'فرهنگ', 'موسیقی', 'آموزش', 'فلسفه', 'هنر',
  'سلامت', 'کسب و کار'
];

const boundedNumber = (value: unknown, fallback: number, minimum: number, maximum: number): number => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? Math.max(minimum, Math.min(maximum, parsed)) : fallback;
};

const providerFor = (source: DiscoverySourceRow): PodcastDiscoveryProvider => {
  if (source.providerType === 'APPLE_PODCASTS') {
    if (process.env.APPLE_PODCASTS_DISCOVERY_ENABLED === 'false') throw new Error('Apple Podcasts discovery is disabled');
    return new ApplePodcastsProvider();
  }
  if (source.providerType === 'PODCAST_INDEX') {
    if (process.env.PODCAST_INDEX_DISCOVERY_ENABLED !== 'true') throw new Error('Podcast Index discovery is disabled');
    const config = source.configuration;
    const apiKey = config.apiKey ?? process.env.PODCAST_INDEX_API_KEY ?? '';
    const apiSecret = config.apiSecret ?? process.env.PODCAST_INDEX_API_SECRET ?? '';
    return new PodcastIndexProvider(apiKey, apiSecret);
  }
  if (source.providerType === 'SHENOTO') {
    if (process.env.SHENOTO_DISCOVERY_ENABLED === 'false') throw new Error('Shenoto discovery is disabled');
    const config = source.configuration;
    const searchUrlTemplate = config.searchUrlTemplate ?? process.env.SHENOTO_DISCOVERY_SEARCH_URL_TEMPLATE;
    const feedOverrides = config.feedOverrides && typeof config.feedOverrides === 'object'
      ? Object.fromEntries(Object.entries(config.feedOverrides).filter((entry): entry is [string, string] => typeof entry[1] === 'string'))
      : undefined;
    return new ShenotoProvider({
      ...(searchUrlTemplate ? { searchUrlTemplate } : {}),
      ...(config.catalogUrl ? { catalogUrl: config.catalogUrl } : {}),
      channelUrls: Array.isArray(config.channelUrls) ? config.channelUrls.filter((url): url is string => typeof url === 'string') : [],
      ...(feedOverrides ? { feedOverrides } : {})
    });
  }
  if (source.providerType === 'DOTCAST') {
    if (process.env.DOTCAST_DISCOVERY_ENABLED === 'false') throw new Error('Dotcast discovery is disabled');
    const config = source.configuration;
    const searchUrlTemplate = config.searchUrlTemplate ?? process.env.DOTCAST_DISCOVERY_SEARCH_URL_TEMPLATE;
    const feedOverrides = config.feedOverrides && typeof config.feedOverrides === 'object'
      ? Object.fromEntries(Object.entries(config.feedOverrides).filter((entry): entry is [string, string] => typeof entry[1] === 'string'))
      : undefined;
    return new DotcastProvider({
      ...(searchUrlTemplate ? { searchUrlTemplate } : {}),
      catalogUrls: Array.isArray(config.catalogUrls) ? config.catalogUrls.filter((url): url is string => typeof url === 'string') : [],
      podcastUrls: Array.isArray(config.podcastUrls) ? config.podcastUrls.filter((url): url is string => typeof url === 'string') : [],
      ...(feedOverrides ? { feedOverrides } : {})
    });
  }
  if (source.providerType === 'SEED_RSS' || source.providerType === 'MANUAL') {
    const configured = Array.isArray(source.configuration.feeds)
      ? source.configuration.feeds.filter((url): url is string => typeof url === 'string')
      : [];
    const feedRows = configured.length > 0
      ? configured.map((url) => ({ url, canonicalUrl: normalizeFeedUrl(url) }))
      : (feeds as Array<{ url: string; canonicalUrl: string }>);
    return new SeedRssProvider(feedRows);
  }
  throw new Error(`Unsupported discovery provider type: ${source.providerType}`);
};

const configValue = (source: DiscoverySourceRow): DiscoverySourceConfiguration =>
  source.configuration && typeof source.configuration === 'object' ? source.configuration : {};

async function persistCandidate(pool: Pool, source: DiscoverySourceRow, runId: string, candidate: DiscoveryCandidate): Promise<{ id: string; status: CandidateStatus }> {
  const result = await pool.query<{ id: string; status: CandidateStatus }>(
    `INSERT INTO discovered_podcasts
      ("id","sourceId","discoveryRunId","title","author","description","websiteUrl","feedUrl","canonicalFeedUrl","imageUrl","externalId","externalUrl","language","status","firstDiscoveredAt","lastDiscoveredAt","createdAt","updatedAt")
     VALUES ($1,$2,$3,$4,$5,$6,$7,NULL,NULL,$8,$9,$10,$11,'DISCOVERED',now(),now(),now(),now())
     ON CONFLICT ("sourceId","externalId") DO UPDATE SET
       "title"=EXCLUDED."title","author"=EXCLUDED."author","description"=EXCLUDED."description",
       "websiteUrl"=COALESCE(EXCLUDED."websiteUrl",discovered_podcasts."websiteUrl"),"feedUrl"=COALESCE(EXCLUDED."feedUrl",discovered_podcasts."feedUrl"),"canonicalFeedUrl"=COALESCE(EXCLUDED."canonicalFeedUrl",discovered_podcasts."canonicalFeedUrl"),
       "imageUrl"=EXCLUDED."imageUrl","externalUrl"=EXCLUDED."externalUrl","language"=EXCLUDED."language",
       "lastDiscoveredAt"=now(),"updatedAt"=now()
     RETURNING id,status`,
    [randomUUID(), source.id, runId, candidate.title.slice(0, 180), candidate.author?.slice(0, 180) ?? null,
      candidate.description ?? null, candidate.websiteUrl ?? null, candidate.feedUrl ?? null,
      candidate.feedUrl ? normalizeFeedUrl(candidate.feedUrl) : null, candidate.imageUrl ?? null,
      candidate.externalId, candidate.externalUrl ?? null, candidate.language ?? null]
  );
  const row = result.rows[0];
  if (!row) throw new Error('Candidate persistence failed');
  return row;
}

export async function recordObservation(pool: Pool, runId: string, candidateId: string, status: CandidateStatus): Promise<void> {
  await pool.query(
    `INSERT INTO discovery_run_candidates ("discoveryRunId","candidateId","status","observedAt")
     VALUES ($1,$2,$3,now())
     ON CONFLICT ("discoveryRunId","candidateId") DO UPDATE SET "status"=EXCLUDED."status","observedAt"=now()`,
    [runId, candidateId, status]
  );
  await pool.query(
    `UPDATE discovery_runs SET
       "candidatesFound"=(SELECT count(*)::int FROM discovery_run_candidates WHERE "discoveryRunId"=$1),
       "candidatesApproved"=(SELECT count(*)::int FROM discovery_run_candidates WHERE "discoveryRunId"=$1 AND status IN ('APPROVED','IMPORTED')),
       "candidatesRejected"=(SELECT count(*)::int FROM discovery_run_candidates WHERE "discoveryRunId"=$1 AND status='REJECTED'),
       "candidatesReviewed"=(SELECT count(*)::int FROM discovery_run_candidates WHERE "discoveryRunId"=$1 AND status='REVIEW')
     WHERE id=$1`,
    [runId]
  );
}

export async function withCandidateLock<T>(pool: Pool, key: string, operation: () => Promise<T>): Promise<T> {
  const client = await pool.connect();
  let acquired = false;
  try {
    await client.query('SELECT pg_advisory_lock(hashtextextended($1, 0))', [key]);
    acquired = true;
    return await operation();
  } finally {
    try {
      if (acquired) await client.query('SELECT pg_advisory_unlock(hashtextextended($1, 0))', [key]);
    } finally {
      client.release();
    }
  }
}

async function processCandidateLocked(pool: Pool, queue: Queue, source: DiscoverySourceRow, runId: string, candidate: DiscoveryCandidate): Promise<CandidateOutcome> {
  const persisted = await persistCandidate(pool, source, runId, candidate);
  const candidateId = persisted.id;
  const terminalStatuses = new Set<CandidateStatus>(['APPROVED', 'IMPORTED', 'REVIEW', 'REJECTED', 'DUPLICATE']);
  if (terminalStatuses.has(persisted.status) && !((source.providerType === 'SHENOTO' || source.providerType === 'DOTCAST') && persisted.status === 'REVIEW')) {
    await recordObservation(pool, runId, candidateId, persisted.status);
    return persisted.status.toLowerCase() as CandidateOutcome;
  }
  try {
    await pool.query(`UPDATE discovered_podcasts SET status='VALIDATING',"lastError"=NULL,"updatedAt"=now() WHERE id=$1`, [candidateId]);
    let resolved: Awaited<ReturnType<typeof resolveFeed>>;
    try {
      const targets = source.providerType === 'SHENOTO' || source.providerType === 'DOTCAST'
        ? [...new Set([candidate.feedUrl, ...(candidate.feedCandidates ?? []), candidate.websiteUrl, candidate.externalUrl]
          .filter((value): value is string => Boolean(value)))]
        : [candidate.feedUrl ?? candidate.websiteUrl ?? candidate.externalUrl ?? ''];
      if (targets.length === 0) throw new Error('No public RSS URL was exposed by this provider');
      const failures: string[] = [];
      let feed: Awaited<ReturnType<typeof resolveFeed>> | undefined;
      for (const target of targets) {
        try {
          feed = await resolveFeed(target);
          break;
        } catch (error) {
          failures.push(`${target}: ${error instanceof Error ? error.message : 'Unknown resolution error'}`);
        }
      }
      if (!feed) {
        const detail = failures.length ? failures.join(' | ') : 'No public RSS URL was exposed by the provider';
        throw new Error(`RSS resolution failed after ${failures.length} attempt(s): ${detail}`.slice(0, 1900));
      }
      resolved = feed;
    } catch (error) {
      if (source.providerType === 'SHENOTO' || source.providerType === 'DOTCAST') {
        const message = (error instanceof Error ? error.message : 'No public RSS feed found').slice(0, 1600);
        const metadataClassification = classifyPersian({
          // A page locale is not RSS language metadata. Do not award the RSS-language
          // weight when no feed has been validated.
          language: undefined,
          title: candidate.title,
          description: candidate.description,
          episodeSamples: []
        });
        const inferredLanguage = metadataClassification.classification === 'DEFINITE_PERSIAN' ||
          metadataClassification.classification === 'LIKELY_PERSIAN'
          ? 'fa'
          : candidate.language ?? null;
        await pool.query(
          `UPDATE discovered_podcasts SET status='REVIEW',"lastError"=$2,"language"=$3,
             "languageScore"=$4,"languageClassification"=$5,"languageEvidence"=$6::jsonb,"updatedAt"=now()
           WHERE id=$1`,
          [candidateId, `${source.providerType === 'SHENOTO' ? 'Shenoto channel' : 'Dotcast listing'} discovered; RSS not validated: ${message}`,
            inferredLanguage, metadataClassification.score, metadataClassification.classification, JSON.stringify(metadataClassification)]
        );
        await pool.query(
          `INSERT INTO podcast_language_assessments
            ("id","candidateId","language","score","classification","evidence","assessedAt")
           VALUES ($1,$2,$3,$4,$5,$6::jsonb,now())`,
          [randomUUID(), candidateId, inferredLanguage ?? 'und', metadataClassification.score,
            metadataClassification.classification, JSON.stringify(metadataClassification)]
        );
        await recordObservation(pool, runId, candidateId, 'REVIEW');
        return 'review';
      }
      throw error;
    }
    await pool.query(`UPDATE discovered_podcasts SET status='CLASSIFYING',"updatedAt"=now() WHERE id=$1`, [candidateId]);
    const autoApproveThreshold = boundedNumber(process.env.PODCAST_DISCOVERY_AUTO_APPROVE_THRESHOLD, 85, 30, 100);
    const reviewThreshold = Math.min(autoApproveThreshold, boundedNumber(process.env.PODCAST_DISCOVERY_REVIEW_THRESHOLD, 60, 30, 100));
    const classification = classifyPersian({
      language: resolved.language ?? candidate.language,
      title: resolved.title,
      description: resolved.description,
      episodeSamples: resolved.episodeSamples,
      categories: []
    }, {
      definiteThreshold: autoApproveThreshold,
      likelyThreshold: reviewThreshold,
      uncertainThreshold: 30
    });
    const duplicate = await detectDuplicate(pool, candidateId, {
      ...candidate,
      title: resolved.title,
      author: resolved.author ?? candidate.author,
      description: resolved.description ?? candidate.description,
      websiteUrl: resolved.websiteUrl ?? candidate.websiteUrl,
      imageUrl: resolved.imageUrl ?? candidate.imageUrl,
      feedUrl: resolved.feedUrl,
      language: resolved.language ?? candidate.language
    });
    let status: 'APPROVED' | 'REVIEW' | 'REJECTED' | 'DUPLICATE' = 'REJECTED';
    if (duplicate && duplicate.confidence >= 90) status = 'DUPLICATE';
    else if (classification.score >= autoApproveThreshold) status = 'APPROVED';
    else if (classification.score >= reviewThreshold) status = 'REVIEW';
    await pool.query(
      `UPDATE discovered_podcasts SET
         "title"=$2,"author"=$3,"description"=$4,"websiteUrl"=$5,"feedUrl"=$6,"canonicalFeedUrl"=$7,
         "imageUrl"=$8,"language"=$9,"languageScore"=$10,"languageClassification"=$11,
         "languageEvidence"=$12::jsonb,"status"=$13,"podcastId"=$14,"duplicateOfId"=$15,
         "lastError"=NULL,"updatedAt"=now()
       WHERE id=$1`,
      [candidateId, resolved.title.slice(0, 180), resolved.author?.slice(0, 180) ?? candidate.author ?? null,
        resolved.description ?? candidate.description ?? null, resolved.websiteUrl ?? candidate.websiteUrl ?? null,
        resolved.feedUrl, resolved.canonicalFeedUrl, resolved.imageUrl ?? candidate.imageUrl ?? null,
        resolved.language ?? candidate.language ?? null, classification.score, classification.classification,
        JSON.stringify(classification), status, duplicate?.podcastId ?? null, duplicate?.candidateId ?? null]
    );
    await pool.query(
      `INSERT INTO podcast_language_assessments
        ("id","candidateId","language","score","classification","evidence","assessedAt")
       VALUES ($1,$2,$3,$4,$5,$6::jsonb,now())`,
      [randomUUID(), candidateId, resolved.language ?? candidate.language ?? 'und', classification.score,
        classification.classification, JSON.stringify(classification)]
    );
    if (duplicate?.podcastId) {
      await pool.query(
        `INSERT INTO podcast_source_identities ("id","podcastId","provider","externalId","externalUrl","feedUrl","createdAt","updatedAt")
         VALUES ($1,$2,$3,$4,$5,$6,now(),now())
         ON CONFLICT ("provider","externalId") DO UPDATE SET "externalUrl"=EXCLUDED."externalUrl","feedUrl"=EXCLUDED."feedUrl","updatedAt"=now()`,
        [randomUUID(), duplicate.podcastId, source.key, candidate.externalId, candidate.externalUrl ?? null, resolved.feedUrl]
      );
    }
    if (status === 'APPROVED') {
      const hash = createHash('sha256').update(resolved.canonicalFeedUrl).digest('hex').slice(0, 32);
      await queue.add('sync-feed', {
        url: resolved.feedUrl,
        canonicalUrl: resolved.canonicalFeedUrl,
        source: source.key,
        candidateId
      }, {
        jobId: `rss-${hash}`,
        attempts: 5,
        backoff: { type: 'exponential', delay: 30_000 },
        removeOnComplete: true,
        removeOnFail: 1000
      });
    }
    await recordObservation(pool, runId, candidateId, status);
    return status.toLowerCase() as CandidateOutcome;
  } catch (error) {
    const message = (error instanceof Error ? error.message : 'Unknown discovery error').slice(0, 2000);
    await pool.query(`UPDATE discovered_podcasts SET status='FAILED',"lastError"=$2,"updatedAt"=now() WHERE id=$1`, [candidateId, message]);
    await recordObservation(pool, runId, candidateId, 'FAILED');
    return 'failed';
  }
}

export async function processCandidate(pool: Pool, queue: Queue, source: DiscoverySourceRow, runId: string, candidate: DiscoveryCandidate): Promise<CandidateOutcome> {
  return withCandidateLock(pool, `discovery-candidate:${source.id}:${candidate.externalId}`, () =>
    processCandidateLocked(pool, queue, source, runId, candidate)
  );
}

async function processSource(pool: Pool, queue: Queue, source: DiscoverySourceRow, runId: string, incremental: boolean): Promise<{ found: number; approved: number; review: number; rejected: number; duplicate: number; imported: number; failed: number }> {
  const provider = providerFor(source);
  const config = configValue(source);
  const configuredTerms = Array.isArray(config.terms)
    ? config.terms.filter((term): term is string => typeof term === 'string' && term.trim().length > 0)
    : [];
  const isCatalogCrawler = source.providerType === 'SHENOTO' || source.providerType === 'DOTCAST';
  const hasCustomSearch = source.providerType === 'SHENOTO'
    ? Boolean(config.searchUrlTemplate ?? process.env.SHENOTO_DISCOVERY_SEARCH_URL_TEMPLATE)
    : source.providerType === 'DOTCAST'
      ? Boolean(config.searchUrlTemplate ?? process.env.DOTCAST_DISCOVERY_SEARCH_URL_TEMPLATE)
      : false;
  const terms = isCatalogCrawler && !hasCustomSearch
    ? ['پادکست']
    : (configuredTerms.length ? configuredTerms : (isCatalogCrawler ? ['پادکست'] : defaultTerms));
  const limit = Math.floor(boundedNumber(config.limit, 50, 1, 200));
  const maxPages = incremental
    ? 1
    : Math.floor(boundedNumber(config.maxPages ?? process.env.PODCAST_DISCOVERY_MAX_PAGES, 3, 1, 10));
  const counts = { found: 0, approved: 0, review: 0, rejected: 0, duplicate: 0, imported: 0, failed: 0 };
  for (const term of terms) {
    for (let page = 1; page <= maxPages; page += 1) {
      const options: DiscoverySearchOptions = { term, page, limit, country: config.country, incremental };
      const result = await provider.search(options);
      counts.found += result.candidates.length;
      for (const candidate of result.candidates) {
        const outcome = await processCandidate(pool, queue, source, runId, candidate);
        counts[outcome] += 1;
      }
      if (result.candidates.length === 0 || result.nextPage === undefined) break;
    }
  }
  return counts;
}

export async function upsertSourceRun(pool: Pool, runId: string, sourceId: string): Promise<string> {
  const result = await pool.query<{ id: string }>(
    `INSERT INTO discovery_source_runs ("id","discoveryRunId","sourceId","status","startedAt")
     VALUES ($1,$2,$3,'RUNNING',now())
     ON CONFLICT ("discoveryRunId","sourceId") DO UPDATE SET
       status='RUNNING',"startedAt"=now(),"finishedAt"=NULL,"errorMessage"=NULL
     RETURNING id`,
    [randomUUID(), runId, sourceId]
  );
  const id = result.rows[0]?.id;
  if (!id) throw new Error('Discovery source-run persistence failed');
  return id;
}

export async function processDiscoveryRun(pool: Pool, queue: Queue, job: DiscoveryJob): Promise<void> {
  let runId = job.runId;
  if (!runId) {
    const created = await pool.query<{ id: string }>(
      `INSERT INTO discovery_runs ("id","status","createdAt") VALUES ($1,'QUEUED',now()) RETURNING id`,
      [randomUUID()]
    );
    runId = created.rows[0]?.id;
    if (!runId) throw new Error('Discovery run creation failed');
  }
  await pool.query(`UPDATE discovery_runs SET status='RUNNING',"startedAt"=COALESCE("startedAt",now()) WHERE id=$1`, [runId]);

  try {
    const sourceRows = await pool.query<DiscoverySourceRow>(
      `SELECT id,key,name,"providerType",enabled,configuration FROM discovery_sources
       WHERE enabled=true AND ($1::text IS NULL OR id=$1) ORDER BY key`,
      [job.sourceId ?? null]
    );
    let sourceError = '';
    for (const [sourceIndex, source] of sourceRows.rows.entries()) {
      await pool.query(`UPDATE discovery_runs SET "sourcesAttempted"=$2 WHERE id=$1`, [runId, sourceIndex + 1]);
      const sourceRunId = await upsertSourceRun(pool, runId, source.id);
      try {
        const counts = await processSource(pool, queue, source, runId, job.incremental ?? false);
        await pool.query(
          `UPDATE discovery_source_runs SET status='SUCCEEDED',"finishedAt"=now(),"candidatesFound"=$2 WHERE id=$1`,
          [sourceRunId, counts.found]
        );
        await pool.query(
          `UPDATE discovery_sources SET "lastRunAt"=now(),"lastSuccessAt"=now(),"lastError"=NULL,"updatedAt"=now() WHERE id=$1`,
          [source.id]
        );
      } catch (error) {
        const message = (error instanceof Error ? error.message : 'Unknown source error').slice(0, 2000);
        sourceError = message;
        await pool.query(
          `UPDATE discovery_source_runs SET status='FAILED',"finishedAt"=now(),"errorMessage"=$2 WHERE id=$1`,
          [sourceRunId, message]
        );
        await pool.query(
          `UPDATE discovery_sources SET "lastRunAt"=now(),"lastError"=$2,"updatedAt"=now() WHERE id=$1`,
          [source.id, message]
        );
      }
    }
    const counts = await pool.query<{ found: number; approved: number; review: number; rejected: number }>(
      `SELECT count(*)::int AS found,
         count(*) FILTER (WHERE status IN ('APPROVED','IMPORTED'))::int AS approved,
         count(*) FILTER (WHERE status='REVIEW')::int AS review,
         count(*) FILTER (WHERE status='REJECTED')::int AS rejected
       FROM discovery_run_candidates WHERE "discoveryRunId"=$1`,
      [runId]
    );
    const row = counts.rows[0] ?? { found: 0, approved: 0, review: 0, rejected: 0 };
    await pool.query(
      `UPDATE discovery_runs SET status=$2,"finishedAt"=now(),"sourcesAttempted"=$3,
         "candidatesFound"=$4,"candidatesApproved"=$5,"candidatesRejected"=$6,"candidatesReviewed"=$7,
         "errorMessage"=$8 WHERE id=$1`,
      [runId, sourceError ? 'FAILED' : 'SUCCEEDED', sourceRows.rowCount ?? 0, row.found, row.approved,
        row.rejected, row.review, sourceError || null]
    );
  } catch (error) {
    const message = (error instanceof Error ? error.message : 'Unknown discovery run error').slice(0, 2000);
    await pool.query(
      `UPDATE discovery_runs SET status='FAILED',"finishedAt"=now(),"errorMessage"=$2 WHERE id=$1 AND status='RUNNING'`,
      [runId, message]
    ).catch(() => undefined);
    throw error;
  }
}
