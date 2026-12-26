import { createHash, randomUUID } from 'node:crypto';
import { argon2id, hash } from 'argon2';
import { XMLParser } from 'fast-xml-parser';
import type { Pool, PoolClient } from 'pg';
import { safeHttpFetch } from '../discovery/secure-http';

const parser = new XMLParser({
  ignoreAttributes: false, attributeNamePrefix: '@_', removeNSPrefix: false,
  trimValues: true, parseTagValue: false, processEntities: true
});
const text = (value: unknown): string | null => {
  if (value === undefined || value === null) return null;
  if (typeof value === 'string' || typeof value === 'number') return String(value).trim() || null;
  if (typeof value === 'object' && '#text' in value) return text((value as Record<string, unknown>)['#text']);
  return null;
};
const first = (value: unknown): unknown => Array.isArray(value) ? value[0] : value;
const cleanHtml = (value: unknown): string | null => {
  const raw = text(value);
  if (!raw) return null;
  return raw.replace(/<script\b[^>]*>[\s\S]*?<\/script>/gi, '')
    .replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '')
    .replace(/<[^>]+>/g, ' ').replace(/&nbsp;/gi, ' ').replace(/&amp;/gi, '&')
    .replace(/&lt;/gi, '<').replace(/&gt;/gi, '>').replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'").replace(/\s+/g, ' ').trim().slice(0, 20000) || null;
};
const attr = (value: unknown, key: string): string | null =>
  value && typeof value === 'object' ? text((value as Record<string, unknown>)[`@_${key}`]) : null;
const slug = (value: string, suffix: string) => {
  const base = value.normalize('NFKD').toLowerCase().replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 90);
  return `${base || 'audio'}-${suffix.slice(0, 10)}`;
};
const digest = (value: string) => createHash('sha256').update(value).digest('hex');
const dateValue = (value: unknown): Date | null => {
  const raw = text(value); if (!raw) return null;
  const date = new Date(raw); return Number.isNaN(date.getTime()) ? null : date;
};
const duration = (value: unknown): number | null => {
  const raw = text(value); if (!raw) return null;
  if (/^\d+$/.test(raw)) return Number(raw);
  const parts = raw.split(':').map(Number);
  if (parts.length >= 2 && parts.length <= 3 && parts.every(Number.isFinite))
    return parts.reduce((total, part) => total * 60 + part, 0);
  const iso = raw.match(/^PT(?:(\d+)H)?(?:(\d+)M)?(?:(\d+)S)?$/i);
  return iso ? Number(iso[1] ?? 0) * 3600 + Number(iso[2] ?? 0) * 60 + Number(iso[3] ?? 0) : null;
};
const safeHttpUrl = (value: unknown): string | null => {
  const raw = text(value);
  if (!raw) return null;
  try {
    const parsed = new URL(raw);
    if (!['http:', 'https:'].includes(parsed.protocol) || parsed.username || parsed.password) return null;
    return parsed.toString().slice(0, 2048);
  } catch { return null; }
};
const pickImage = (value: unknown): string | null => {
  if (typeof value === 'string') return value;
  return attr(value, 'href') ?? text(value);
};

export const feedTestHelpers = {
  sanitizeDescription: cleanHtml,
  parseDuration: duration,
  validateHttpUrl: safeHttpUrl,
  createSlug: slug,
  preserveSourceIdentity,
  ensurePodcastAccount
};

export interface FeedJob { url: string; canonicalUrl: string; source?: string; candidateId?: string; }

async function preserveSourceIdentity(client: PoolClient, job: FeedJob, podcastId: string): Promise<void> {
  if (!job.candidateId) return;
  const identity = await client.query<{ provider: string; externalId: string; externalUrl: string | null; feedUrl: string | null }>(
    `SELECT s.key AS provider,d."externalId",d."externalUrl",d."feedUrl"
     FROM discovered_podcasts d JOIN discovery_sources s ON s.id=d."sourceId"
     WHERE d.id=$1`,
    [job.candidateId]
  );
  const row = identity.rows[0];
  if (!row?.externalId) return;
  await client.query(
    `INSERT INTO podcast_source_identities ("id","podcastId","provider","externalId","externalUrl","feedUrl","createdAt","updatedAt")
     VALUES ($1,$2,$3,$4,$5,$6,now(),now())
     ON CONFLICT ("provider","externalId") DO UPDATE SET
       "podcastId"=EXCLUDED."podcastId","externalUrl"=EXCLUDED."externalUrl","feedUrl"=EXCLUDED."feedUrl","updatedAt"=now()`,
    [randomUUID(), podcastId, row.provider, row.externalId, row.externalUrl, row.feedUrl]
  );
}

async function ensurePodcastAccount(client: PoolClient | Pool, podcastId: string, displayName: string): Promise<void> {
  const current = await client.query<{ createdByUserId: string | null }>(
    `SELECT "createdByUserId" FROM podcasts WHERE id=$1`,
    [podcastId]
  );
  if (current.rows[0]?.createdByUserId) return;

  const accountId = randomUUID();
  const suffix = digest(podcastId).slice(0, 20);
  const email = `podcast-${podcastId}@podcasts.castaminofen.com`.toLowerCase();
  const handle = `podcast-${suffix}`;
  const passwordHash = await hash(randomUUID(), { type: argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 });
  await client.query(
    `INSERT INTO users ("id","email","emailNormalized","passwordHash","status","emailVerifiedAt","passwordChangedAt","createdAt","updatedAt")
     VALUES ($1,$2,$3,$4,'ACTIVE',now(),now(),now(),now())
     ON CONFLICT ("emailNormalized") DO NOTHING`,
    [accountId, email, email, passwordHash]
  );
  await client.query(
    `INSERT INTO user_profiles ("userId","displayName","handle","visibility","locale","timezone","createdAt","updatedAt")
     SELECT id,$1,$2,'PUBLIC','fa','UTC',now(),now() FROM users WHERE "emailNormalized"=$3
     ON CONFLICT ("userId") DO NOTHING`,
    [displayName.slice(0, 80), handle, email]
  );
  await client.query(
    `UPDATE podcasts SET "createdByUserId"=(SELECT id FROM users WHERE "emailNormalized"=$2),"updatedAt"=now()
     WHERE id=$1 AND "createdByUserId" IS NULL`,
    [podcastId, email]
  );
}

export async function processFeed(pool: Pool, job: FeedJob): Promise<Record<string, number | string>> {
  const client = await pool.connect();
  let runId: string | null = null;
  try {
    const podcastId = randomUUID();
    const feedId = randomUUID();
    let prior = await client.query(
      `SELECT f.*, p.id AS "existingPodcastId" FROM podcast_feeds f JOIN podcasts p ON p.id=f."podcastId" WHERE f."canonicalUrl"=$1 FOR UPDATE`,
      [job.canonicalUrl]
    );
    const headers: Record<string, string> = { 'user-agent': 'CastaminofenRSS/1.0 (+https://castaminofen.com)', accept: 'application/rss+xml, application/atom+xml, application/xml, text/xml;q=0.9, */*;q=0.8' };
    if (prior.rows[0]?.etag) headers['if-none-match'] = prior.rows[0].etag;
    if (prior.rows[0]?.lastModified) headers['if-modified-since'] = prior.rows[0].lastModified;
    const response = await safeHttpFetch(job.url, {
      headers,
      timeoutMs: Number(process.env.PODCAST_DISCOVERY_REQUEST_TIMEOUT_MS ?? 25_000),
      maxResponseBytes: Number(process.env.PODCAST_DISCOVERY_MAX_FEED_SIZE_BYTES ?? 20 * 1024 * 1024),
      maxRedirects: 5
    });
    if (response.status === 304 && prior.rows[0]) {
      await client.query('BEGIN');
      await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [job.canonicalUrl]);
      prior = await client.query(
        `SELECT f.*, p.id AS "existingPodcastId" FROM podcast_feeds f JOIN podcasts p ON p.id=f."podcastId" WHERE f."canonicalUrl"=$1 FOR UPDATE`,
        [job.canonicalUrl]
      );
      runId = randomUUID();
      await client.query(`INSERT INTO feed_sync_runs ("id","feedId","status","startedAt","finishedAt","httpStatus") VALUES ($1,$2,'SUCCEEDED',now(),now(),304)`,
        [runId, prior.rows[0].id]);
      await client.query(`UPDATE podcast_feeds SET "lastFetchedAt"=now(),"lastSuccessAt"=now(),"nextFetchAt"=now()+interval '6 hours',"lastHttpStatus"=304,"lastError"=NULL,"updatedAt"=now() WHERE id=$1`, [prior.rows[0].id]);
      if (job.candidateId) {
        await client.query(
          `UPDATE discovered_podcasts SET "podcastId"=$2,status='IMPORTED',"importedAt"=now(),"updatedAt"=now() WHERE id=$1`,
          [job.candidateId,prior.rows[0].existingPodcastId]
        );
        await preserveSourceIdentity(client, job, prior.rows[0].existingPodcastId);
      }
      await client.query('COMMIT');
      return { status: 'not-modified', episodesSeen: 0, episodesAdded: 0, episodesUpdated: 0 };
    }
    if (response.status < 200 || response.status >= 300) throw new Error(`RSS endpoint returned HTTP ${response.status}`);
    const contentType = response.headers['content-type'] ?? '';
    const body = response.body.toString('utf8');
    if (!body.trim().startsWith('<')) throw new Error(`Feed response is not XML (${contentType || 'unknown content type'})`);
    const document = parser.parse(body);
    const channelValue = first(document?.rss?.channel ?? document?.['rdf:RDF']?.channel ?? document?.feed);
    if (!channelValue || typeof channelValue !== 'object') throw new Error('Unsupported or malformed RSS/Atom document');
    const channel = channelValue as Record<string, unknown>;
    const isAtom = Boolean(document?.feed);
    const feedTitle = text(channel.title) ?? new URL(job.url).hostname;
    const feedDescription = cleanHtml(channel.description ?? channel.subtitle);
    const authorValue = channel.author;
    const authorRecord = authorValue && typeof authorValue === 'object' && !Array.isArray(authorValue) ? authorValue as Record<string, unknown> : undefined;
    const feedAuthor = text(channel['itunes:author'] ?? authorRecord?.name ?? authorValue);
    const imageValue = channel.image;
    const imageRecord = imageValue && typeof imageValue === 'object' && !Array.isArray(imageValue) ? imageValue as Record<string, unknown> : undefined;
    const image = safeHttpUrl(pickImage(channel['itunes:image']) ?? text(imageRecord?.url) ?? text(channel.logo) ?? text(channel.icon));
    const podcastExplicit = /yes|true|explicit/i.test(text(channel['itunes:explicit']) ?? '');
    const fallbackLanguage = /[\u0600-\u06FF]/.test(`${feedTitle} ${feedDescription ?? ''}`) ? 'fa' : 'und';
    const language = (text(channel.language) ?? fallbackLanguage).slice(0, 12);
    const website = safeHttpUrl(attr(channel.link, 'href') ?? channel.link);
    const categoryNodes = [channel['itunes:category'], channel.category].flatMap(value => Array.isArray(value) ? value : value ? [value] : []);
    const categoryNames = [...new Set(categoryNodes.map(value => attr(value, 'text') ?? text(value)).filter((value): value is string => Boolean(value)))].slice(0, 8);
    const stablePodcastSlug = slug(feedTitle, digest(job.canonicalUrl));
    await client.query('BEGIN');
    await client.query('SELECT pg_advisory_xact_lock(hashtextextended($1, 0))', [job.canonicalUrl]);
    prior = await client.query(
      `SELECT f.*, p.id AS "existingPodcastId" FROM podcast_feeds f JOIN podcasts p ON p.id=f."podcastId" WHERE f."canonicalUrl"=$1 FOR UPDATE`,
      [job.canonicalUrl]
    );
    let currentPodcastId = prior.rows[0]?.existingPodcastId as string | undefined;
    if (!currentPodcastId) {
      currentPodcastId = podcastId;
      await client.query(
        `INSERT INTO podcasts ("id","title","slug","description","language","author","websiteUrl","coverImageUrl","status","visibility","isExplicit","publishedAt","createdAt","updatedAt")
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,'PUBLISHED','PUBLIC',$9,now(),now(),now())`,
        [currentPodcastId, feedTitle.slice(0,180), stablePodcastSlug, feedDescription, language, feedAuthor, website, image, podcastExplicit]
      );
    } else {
      await client.query(
        `UPDATE podcasts SET "title"=$2,"description"=COALESCE($3,"description"),"language"=$4,"author"=COALESCE($5,"author"),
         "websiteUrl"=COALESCE($6,"websiteUrl"),"coverImageUrl"=COALESCE($7,"coverImageUrl"),
         "status"='PUBLISHED',"visibility"='PUBLIC',"isExplicit"=$8,"publishedAt"=COALESCE("publishedAt",now()),"updatedAt"=now() WHERE id=$1`,
        [currentPodcastId, feedTitle.slice(0,180), feedDescription, language, feedAuthor, website, image, podcastExplicit]
      );
    }
    await ensurePodcastAccount(client, currentPodcastId, feedTitle);
    await preserveSourceIdentity(client, job, currentPodcastId);
    const normalizedCategories = categoryNames.length ? categoryNames : (language.toLowerCase().startsWith('fa') ? ['فارسی'] : []);
    for (const categoryName of normalizedCategories) {
      const knownCategorySlugs: Record<string,string> = { 'فارسی':'persian', 'technology':'technology', 'فناوری':'technology', 'culture':'culture-art', 'فرهنگ و هنر':'culture-art', 'history':'history', 'تاریخ':'history', 'science':'science', 'علم و دانش':'science', 'business':'business', 'کسب‌وکار':'business', 'lifestyle':'lifestyle', 'سبک زندگی':'lifestyle', 'news':'news-analysis', 'اخبار و تحلیل':'news-analysis', 'storytelling':'storytelling', 'روایت و داستان':'storytelling' };
      const categorySlug = knownCategorySlugs[categoryName.toLowerCase()] ?? slug(categoryName, digest(categoryName)).slice(0,120);
      const categoryResult = await client.query(
        `INSERT INTO categories ("id","name","slug","sortOrder","isActive","createdAt","updatedAt")
         VALUES ($1,$2,$3,100,true,now(),now())
         ON CONFLICT ("slug") DO UPDATE SET "name"=EXCLUDED."name","updatedAt"=now()
         RETURNING id`,
        [randomUUID(),categoryName.slice(0,100),categorySlug]
      );
      const categoryId = categoryResult.rows[0]?.id as string | undefined;
      if (categoryId) await client.query(`INSERT INTO podcast_categories ("podcastId","categoryId") VALUES ($1,$2) ON CONFLICT DO NOTHING`,
        [currentPodcastId,categoryId]);
    }
    let currentFeedId = prior.rows[0]?.id as string | undefined;
    if (!currentFeedId) {
      currentFeedId = feedId;
      await client.query(
        `INSERT INTO podcast_feeds ("id","podcastId","url","canonicalUrl","etag","lastModified","createdAt","updatedAt")
         VALUES ($1,$2,$3,$4,$5,$6,now(),now())`,
        [currentFeedId,currentPodcastId,job.url,job.canonicalUrl,response.headers.etag,response.headers['last-modified']]
      );
    } else {
      await client.query(`UPDATE podcast_feeds SET "url"=$2,"etag"=$3,"lastModified"=$4,"updatedAt"=now() WHERE id=$1`,
        [currentFeedId,job.url,response.headers.etag,response.headers['last-modified']]);
    }
    runId = randomUUID();
    await client.query(`INSERT INTO feed_sync_runs ("id","feedId","status","startedAt") VALUES ($1,$2,'RUNNING',now())`, [runId,currentFeedId]);
    const rawItems: unknown = isAtom ? (channel.entry ?? []) : (channel.item ?? []);
    const items: unknown[] = Array.isArray(rawItems) ? rawItems : rawItems ? [rawItems] : [];
    let added = 0, updated = 0;
    for (const itemValue of items) {
      if (!itemValue || typeof itemValue !== 'object' || Array.isArray(itemValue)) continue;
      const item = itemValue as Record<string, unknown>;
      const enclosure = first(item.enclosure);
      const atomLinks: unknown[] = isAtom ? (Array.isArray(item.link) ? item.link : item.link ? [item.link] : []) : [];
      const atomEnclosure = atomLinks.find((entry) => attr(entry,'rel') === 'enclosure');
      const audioUrl = safeHttpUrl(attr(enclosure,'url') ?? (isAtom ? attr(atomEnclosure,'href') : null));
      const guid = text(item.guid) ?? text(item.id) ?? audioUrl ?? text(item.link);
      const title = (text(item.title) ?? 'Untitled episode').slice(0,300);
      if (!guid) continue;
      const canonicalGuid = guid.slice(0,2048);
      const episodeDescription = cleanHtml(item['content:encoded'] ?? item.description ?? item.summary ?? item.content);
      const itemImage = safeHttpUrl(pickImage(item['itunes:image']) ?? pickImage(item.image) ?? image);
      const pubDate = dateValue(item.pubDate ?? item.published ?? item.updated ?? item['dc:date']);
      const seconds = duration(item['itunes:duration'] ?? item.duration);
      const size = attr(enclosure,'length');
      const episodeSlug = slug(title, digest(`${currentPodcastId}:${canonicalGuid}`));
      const result = await client.query(
        `INSERT INTO episodes ("id","podcastId","guid","title","slug","description","audioUrl","audioMimeType","audioFileSize","durationSeconds","imageUrl","isExplicit","status","publishedAt","sourceUpdatedAt","createdAt","updatedAt")
         VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'PUBLISHED',$13,$14,now(),now())
         ON CONFLICT ("podcastId","guid") DO UPDATE SET
          "title"=EXCLUDED."title","description"=EXCLUDED."description","audioUrl"=COALESCE(EXCLUDED."audioUrl",episodes."audioUrl"),
          "audioMimeType"=COALESCE(EXCLUDED."audioMimeType",episodes."audioMimeType"),
          "audioFileSize"=COALESCE(EXCLUDED."audioFileSize",episodes."audioFileSize"),
          "durationSeconds"=COALESCE(EXCLUDED."durationSeconds",episodes."durationSeconds"),
          "imageUrl"=COALESCE(EXCLUDED."imageUrl",episodes."imageUrl"),
          "publishedAt"=COALESCE(EXCLUDED."publishedAt",episodes."publishedAt"),
          "sourceUpdatedAt"=EXCLUDED."sourceUpdatedAt","updatedAt"=now()
         RETURNING (xmax=0) AS inserted`,
        [randomUUID(),currentPodcastId,canonicalGuid,title,episodeSlug,episodeDescription,audioUrl,
          attr(enclosure,'type'),size && /^\d+$/.test(size) ? BigInt(size).toString() : null,seconds,itemImage,
          /yes|true|explicit/i.test(text(item['itunes:explicit']) ?? ''),pubDate,pubDate]
      );
      if (result.rows[0]?.inserted) added++; else updated++;
    }
    await client.query(`UPDATE podcasts SET "totalEpisodes"=(SELECT count(*)::int FROM episodes WHERE "podcastId"=$1 AND status='PUBLISHED'),"updatedAt"=now() WHERE id=$1`, [currentPodcastId]);
    await client.query(
      `UPDATE podcast_feeds SET "lastFetchedAt"=now(),"lastSuccessAt"=now(),"nextFetchAt"=now()+interval '6 hours',"lastHttpStatus"=$2,"lastError"=NULL,"updatedAt"=now() WHERE id=$1`,
      [currentFeedId,response.status]
    );
    await client.query(
      `UPDATE feed_sync_runs SET "status"='SUCCEEDED',"finishedAt"=now(),"httpStatus"=$2,"episodesSeen"=$3,"episodesAdded"=$4,"episodesUpdated"=$5 WHERE id=$1`,
      [runId,response.status,items.length,added,updated]
    );
    if (job.candidateId) {
      await client.query(
        `UPDATE discovered_podcasts SET "podcastId"=$2,status='IMPORTED',"importedAt"=now(),"updatedAt"=now() WHERE id=$1`,
        [job.candidateId,currentPodcastId]
      );
    }
    await client.query('COMMIT');
    return { status:'success', episodesSeen:items.length, episodesAdded:added, episodesUpdated:updated };
  } catch (error) {
    await client.query('ROLLBACK').catch(() => undefined);
    const message = (error instanceof Error ? error.message : 'Unknown feed error').slice(0,1000);
    try {
      const sourceTitle = new URL(job.url).hostname.slice(0,180);
      const sourceSlug = `source-${digest(job.canonicalUrl).slice(0,16)}`;
      const placeholderPodcastId = randomUUID();
      await pool.query(
        `INSERT INTO podcasts ("id","title","slug","language","status","visibility","createdAt","updatedAt")
         VALUES ($1,$2,$3,'fa','DRAFT','PRIVATE',now(),now()) ON CONFLICT ("slug") DO NOTHING`,
        [placeholderPodcastId,sourceTitle,sourceSlug]
      );
      const podcastRow = await pool.query(`SELECT id FROM podcasts WHERE "slug"=$1`,[sourceSlug]);
      await ensurePodcastAccount(pool, podcastRow.rows[0].id as string, sourceTitle);
      const placeholderFeedId = randomUUID();
      const feedRow = await pool.query(
        `INSERT INTO podcast_feeds ("id","podcastId","url","canonicalUrl","lastFetchedAt","nextFetchAt","lastError","createdAt","updatedAt")
         VALUES ($1,$2,$3,$4,now(),now()+interval '30 minutes',$5,now(),now())
         ON CONFLICT ("canonicalUrl") DO UPDATE SET "lastFetchedAt"=now(),"nextFetchAt"=now()+interval '30 minutes',"lastError"=EXCLUDED."lastError","updatedAt"=now()
         RETURNING id`,
        [placeholderFeedId,podcastRow.rows[0].id,job.url,job.canonicalUrl,message]
      );
      const failedFeedId = feedRow.rows[0]?.id as string | undefined;
      if (failedFeedId) await pool.query(
        `INSERT INTO feed_sync_runs ("id","feedId","status","startedAt","finishedAt","errorMessage","createdAt")
         VALUES ($1,$2,'FAILED',now(),now(),$3,now())`,
        [randomUUID(),failedFeedId,message.slice(0,2000)]
      );
    } catch { /* Keep the original queue failure as the source of truth. */ }
    throw error;
  } finally {
    client.release();
  }
}
