import { createHash, randomUUID } from 'node:crypto';
import { BadRequestException, Inject, Injectable, NotFoundException, type OnModuleDestroy } from '@nestjs/common';
import { Queue } from 'bullmq';
import IORedis from 'ioredis';
import type { Prisma } from '../generated/prisma/client';
import {
  DiscoveryDecisionType,
  DiscoveryRunStatus,
  DiscoverySourceType,
  DiscoveredPodcastStatus,
} from '../generated/prisma/enums';
import { PrismaService } from '../database/prisma.service';
import type {
  CandidateQueryDto, CreateDiscoverySourceDto, ManualDiscoveryDto,
  MergeDuplicateDto, ReclassifyDto, UpdateDiscoverySourceDto
} from './discovery.dto';

interface DiscoveryQueueJob {
  runId: string;
  sourceId?: string | undefined;
}

interface FeedQueueJob {
  url: string;
  canonicalUrl: string;
  source: string;
  candidateId?: string | undefined;
}

export interface ProviderEpisodeStorage {
  provider: string;
  episodeCount: number;
  exactSizeEpisodeCount: number;
  durationEstimatedEpisodeCount: number;
  unestimatedEpisodeCount: number;
  knownSizeBytes: string;
  estimatedSizeBytes: string;
  downloadSizeBytes: string;
}

@Injectable()
export class DiscoveryService implements OnModuleDestroy {
  private readonly connection: IORedis;
  private readonly discoveryQueue: Queue<DiscoveryQueueJob>;
  private readonly rssQueue: Queue<FeedQueueJob>;

  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {
    const redisUrl = process.env.REDIS_URL ?? 'redis://localhost:6390';
    this.connection = new IORedis(redisUrl, { maxRetriesPerRequest: null });
    this.discoveryQueue = new Queue<DiscoveryQueueJob>('podcast-discovery', { connection: this.connection });
    this.rssQueue = new Queue<FeedQueueJob>('rss-import', { connection: this.connection });
  }

  async onModuleDestroy(): Promise<void> {
    await Promise.all([this.discoveryQueue.close(), this.rssQueue.close()]);
    await this.connection.quit();
  }

  async overview() {
    const [candidateCounts, sourceCount, failedFeeds, recentRuns, importedPodcasts] = await Promise.all([
      this.prisma.discoveredPodcast.groupBy({
        by: ['status'],
        _count: { _all: true }
      }),
      this.prisma.discoverySource.count({ where: { enabled: true } }),
      this.prisma.feedSyncRun.count({ where: { status: 'FAILED' } }),
      this.prisma.discoveryRun.findMany({
        orderBy: { createdAt: 'desc' },
        take: 10,
        select: { id: true, status: true, startedAt: true, finishedAt: true, candidatesFound: true, candidatesApproved: true, candidatesReviewed: true, errorMessage: true }
      }),
      this.prisma.discoveredPodcast.count({ where: { status: DiscoveredPodcastStatus.IMPORTED } })
    ]);
    const count = (status: DiscoveredPodcastStatus) =>
      candidateCounts.find((item) => item.status === status)?._count._all ?? 0;
    return {
      totalDiscovered: candidateCounts.reduce((sum, item) => sum + item._count._all, 0),
      confirmedPersian: count(DiscoveredPodcastStatus.APPROVED) + count(DiscoveredPodcastStatus.IMPORTED),
      importedPodcasts,
      pendingReviews: count(DiscoveredPodcastStatus.REVIEW),
      rejectedCandidates: count(DiscoveredPodcastStatus.REJECTED),
      duplicateCandidates: count(DiscoveredPodcastStatus.DUPLICATE),
      failedFeeds,
      enabledSources: sourceCount,
      recentRuns
    };
  }

  async sources() {
    const sources = await this.prisma.discoverySource.findMany({
      orderBy: { key: 'asc' },
      select: {
        id: true, key: true, name: true, providerType: true, enabled: true,
        lastRunAt: true, lastSuccessAt: true, lastError: true, createdAt: true, updatedAt: true,
        configuration: true,
        _count: { select: { candidates: true, sourceRuns: true } }
      }
    });
    return sources.map((source) => ({ ...source, configuration: this.sanitizeConfiguration(source.configuration) }));
  }

  async createSource(dto: CreateDiscoverySourceDto) {
    this.assertNoSecrets(dto.configuration);
    const source = await this.prisma.discoverySource.create({
      data: {
        key: dto.key,
        name: dto.name,
        providerType: dto.providerType,
        enabled: dto.enabled ?? true,
        configuration: dto.configuration as never
      },
      select: {
        id: true, key: true, name: true, providerType: true, enabled: true,
        lastRunAt: true, lastSuccessAt: true, lastError: true, createdAt: true, updatedAt: true,
        configuration: true
      }
    });
    return { ...source, configuration: this.sanitizeConfiguration(source.configuration) };
  }

  async updateSource(id: string, dto: UpdateDiscoverySourceDto) {
    const existingSource = await this.prisma.discoverySource.findUnique({ where: { id } });
    if (!existingSource) throw new NotFoundException('Discovery source not found');
    this.assertNoSecrets(dto.configuration);
    const data: Prisma.DiscoverySourceUpdateInput = {};
    if (dto.name !== undefined) data.name = dto.name;
    if (dto.enabled !== undefined) data.enabled = dto.enabled;
    if (dto.configuration !== undefined) data.configuration = dto.configuration as never;
    const updatedSource = await this.prisma.discoverySource.update({
      where: { id },
      data,
      select: {
        id: true, key: true, name: true, providerType: true, enabled: true,
        lastRunAt: true, lastSuccessAt: true, lastError: true, createdAt: true, updatedAt: true,
        configuration: true
      }
    });
    return { ...updatedSource, configuration: this.sanitizeConfiguration(updatedSource.configuration) };
  }

  async deleteSource(id: string) {
    const source = await this.prisma.discoverySource.findUnique({ where: { id } });
    if (!source) throw new NotFoundException('Discovery source not found');
    await this.prisma.discoverySource.delete({ where: { id } });
    return { deleted: true };
  }

  async runDiscovery(sourceId?: string) {
    if (sourceId) {
      const source = await this.prisma.discoverySource.findUnique({ where: { id: sourceId } });
      if (!source) throw new NotFoundException('Discovery source not found');
    }
    const run = await this.prisma.discoveryRun.create({
      data: { id: randomUUID(), status: DiscoveryRunStatus.QUEUED }
    });
    await this.discoveryQueue.add('discovery-run', { runId: run.id, sourceId }, {
      jobId: `discovery-api-${run.id}`,
      attempts: 5,
      backoff: { type: 'exponential', delay: 60_000 },
      removeOnComplete: 100,
      removeOnFail: 1000
    });
    return run;
  }

  async sourceHistory(id: string) {
    return this.prisma.discoverySourceRun.findMany({
      where: { sourceId: id },
      orderBy: { startedAt: 'desc' },
      take: 100,
      include: { discoveryRun: true }
    });
  }

  async searchMergeTargets(query: string) {
    const search = query.trim().slice(0, 100);
    if (search.length < 2) return [];
    return this.prisma.podcast.findMany({
      where: {
        deletedAt: null,
        OR: [
          { title: { contains: search, mode: 'insensitive' } },
          { author: { contains: search, mode: 'insensitive' } },
          { slug: { contains: search, mode: 'insensitive' } }
        ]
      },
      orderBy: { title: 'asc' },
      take: 20,
      select: { id: true, title: true, author: true, slug: true }
    });
  }

  async candidates(query: CandidateQueryDto) {
    const { page, pageSize } = this.pagination(query);
    const where = this.candidateWhere(query);
    const [items, total] = await Promise.all([
      this.prisma.discoveredPodcast.findMany({
        where,
        orderBy: { lastDiscoveredAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          source: { select: { id: true, key: true, name: true, providerType: true, enabled: true } },
          podcast: true,
          duplicates: true
        }
      }),
      this.prisma.discoveredPodcast.count({ where })
    ]);
    return { items, page, pageSize, total, totalPages: Math.ceil(total / pageSize) };
  }

  async candidate(id: string) {
    const item = await this.prisma.discoveredPodcast.findUnique({
      where: { id },
      include: {
        source: { select: { id: true, key: true, name: true, providerType: true, enabled: true } },
        discoveryRun: true,
        podcast: true,
        duplicateOf: true,
        duplicates: true,
        languageAssessments: { orderBy: { assessedAt: 'desc' }, take: 20 },
        decisions: { orderBy: { createdAt: 'desc' }, take: 50, include: { actor: { select: { id: true, email: true } } } }
      }
    });
    if (!item) throw new NotFoundException('Discovered podcast not found');
    return item;
  }

  async runs() {
    return this.prisma.discoveryRun.findMany({
      orderBy: { createdAt: 'desc' },
      take: 100,
      include: {
        sourceRuns: {
          include: {
            source: { select: { id: true, key: true, name: true, providerType: true, enabled: true } }
          }
        }
      }
    });
  }

  async runProgress(id: string) {
    const run = await this.prisma.discoveryRun.findUnique({
      where: { id },
      select: {
        id: true,
        status: true,
        candidatesFound: true,
        errorMessage: true
      }
    });
    if (!run) throw new NotFoundException('Discovery run not found');
    return run;
  }

  async runDetail(id: string) {
    const run = await this.prisma.discoveryRun.findUnique({
      where: { id },
      include: {
        sourceRuns: {
          include: {
            source: { select: { id: true, key: true, name: true, providerType: true, enabled: true } }
          }
        },
        candidateObservations: {
          include: {
            candidate: {
              include: {
                source: { select: { id: true, key: true, name: true, providerType: true, enabled: true } }
              }
            }
          }
        }
      }
    });
    if (!run) throw new NotFoundException('Discovery run not found');
    return run;
  }

  async reviewQueue(query: CandidateQueryDto) {
    return this.candidates({ ...query, status: DiscoveredPodcastStatus.REVIEW });
  }

  async approve(actorId: string, id: string, reason?: string) {
    const candidate = await this.prisma.discoveredPodcast.findUnique({
      where: { id },
      include: { source: { select: { key: true } } }
    });
    if (!candidate) throw new NotFoundException('Discovered podcast not found');
    const hasValidatedFeed = Boolean(candidate.feedUrl && candidate.canonicalFeedUrl);
    const updated = await this.decision(
      actorId,
      id,
      DiscoveryDecisionType.APPROVED,
      DiscoveredPodcastStatus.APPROVED,
      reason,
      !hasValidatedFeed
    );
    if (!candidate.feedUrl || !candidate.canonicalFeedUrl) return updated;
    const hash = createHash('sha256').update(candidate.canonicalFeedUrl).digest('hex').slice(0, 32);
    await this.rssQueue.add('sync-feed', {
      url: candidate.feedUrl,
      canonicalUrl: candidate.canonicalFeedUrl,
      source: candidate.source.key,
      candidateId: id
    }, {
      jobId: `rss-${hash}`,
      attempts: 5,
      backoff: { type: 'exponential', delay: 30_000 },
      removeOnComplete: true,
      removeOnFail: 1000
    });
    return updated;
  }

  async reject(actorId: string, id: string, reason?: string) {
    return this.decision(actorId, id, DiscoveryDecisionType.REJECTED, DiscoveredPodcastStatus.REJECTED, reason);
  }

  private async decision(actorId: string, id: string, type: DiscoveryDecisionType, status: DiscoveredPodcastStatus, reason?: string, preserveLastError = false) {
    const candidate = await this.prisma.discoveredPodcast.findUnique({ where: { id } });
    if (!candidate) throw new NotFoundException('Discovered podcast not found');
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.discoveredPodcast.update({
        where: { id },
        data: { status, ...(preserveLastError ? {} : { lastError: null }) }
      });
      await tx.discoveryDecision.create({
        data: { id: randomUUID(), candidateId: id, actorUserId: actorId, type, reason: reason ?? null }
      });
      await tx.auditLog.create({
        data: { actorUserId: actorId, action: `discovery.candidate_${type.toLowerCase()}`, targetType: 'discovered_podcast', targetId: id, metadata: { reason: reason ?? null } }
      });
      return updated;
    });
  }

  async reclassify(actorId: string, id: string, dto: ReclassifyDto) {
    const candidate = await this.prisma.discoveredPodcast.findUnique({ where: { id } });
    if (!candidate) throw new NotFoundException('Discovered podcast not found');
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.discoveredPodcast.update({
        where: { id },
        data: {
          languageClassification: dto.classification,
          languageScore: dto.score ?? candidate.languageScore,
          status: DiscoveredPodcastStatus.REVIEW
        }
      });
      await tx.discoveryDecision.create({
        data: { id: randomUUID(), candidateId: id, actorUserId: actorId, type: DiscoveryDecisionType.RECLASSIFIED, reason: dto.reason ?? null, metadata: { classification: dto.classification, score: dto.score ?? null } }
      });
      await tx.auditLog.create({
        data: { actorUserId: actorId, action: 'discovery.candidate_reclassified', targetType: 'discovered_podcast', targetId: id, metadata: { classification: dto.classification, score: dto.score ?? null, reason: dto.reason ?? null } }
      });
      return updated;
    });
  }

  async duplicates(query: CandidateQueryDto) {
    const { page, pageSize } = this.pagination(query);
    const where: Prisma.DiscoveredPodcastWhereInput = {
      AND: [
        this.candidateWhere(query),
        { OR: [{ status: DiscoveredPodcastStatus.DUPLICATE }, { duplicateOfId: { not: null } }] }
      ]
    };
    const [items, total] = await Promise.all([
      this.prisma.discoveredPodcast.findMany({
        where,
        orderBy: { lastDiscoveredAt: 'desc' },
        skip: (page - 1) * pageSize,
        take: pageSize,
        include: {
          source: { select: { id: true, key: true, name: true, providerType: true, enabled: true } },
          podcast: true,
          duplicateOf: true
        }
      }),
      this.prisma.discoveredPodcast.count({ where })
    ]);
    return { items, page, pageSize, total, totalPages: Math.ceil(total / pageSize) };
  }

  private pagination(query: CandidateQueryDto) {
    return {
      page: Math.max(1, query.page ?? 1),
      pageSize: Math.max(1, Math.min(100, query.pageSize ?? 25))
    };
  }

  private candidateWhere(query: CandidateQueryDto): Prisma.DiscoveredPodcastWhereInput {
    const where: Prisma.DiscoveredPodcastWhereInput = {};
    if (query.status) where.status = query.status;
    if (query.classification) where.languageClassification = query.classification;
    if (query.sourceId) where.sourceId = query.sourceId;
    if (query.imported === true) where.status = DiscoveredPodcastStatus.IMPORTED;
    if (query.imported === false) where.NOT = { status: DiscoveredPodcastStatus.IMPORTED };
    if (query.q) {
      where.OR = [
        { title: { contains: query.q, mode: 'insensitive' } },
        { author: { contains: query.q, mode: 'insensitive' } },
        { description: { contains: query.q, mode: 'insensitive' } }
      ];
    }
    return where;
  }

  async merge(actorId: string, id: string, dto: MergeDuplicateDto) {
    const candidate = await this.prisma.discoveredPodcast.findUnique({ where: { id } });
    if (!candidate?.podcastId) throw new BadRequestException('Candidate is not linked to a source podcast');
    const target = await this.prisma.podcast.findUnique({ where: { id: dto.targetPodcastId } });
    if (!target) throw new NotFoundException('Target podcast not found');
    if (candidate.podcastId === dto.targetPodcastId) throw new BadRequestException('Source and target podcasts are identical');
    return this.prisma.$transaction(async (tx) => {
      const sourcePodcastId = candidate.podcastId;
      if (!sourcePodcastId) throw new BadRequestException('Candidate is not linked to a source podcast');
      const identities = await tx.podcastSourceIdentity.findMany({ where: { podcastId: sourcePodcastId } });
      for (const identity of identities) {
        await tx.podcastSourceIdentity.upsert({
          where: { provider_externalId: { provider: identity.provider, externalId: identity.externalId } },
          create: { id: randomUUID(), podcastId: dto.targetPodcastId, provider: identity.provider, externalId: identity.externalId, externalUrl: identity.externalUrl, feedUrl: identity.feedUrl },
          update: { podcastId: dto.targetPodcastId, externalUrl: identity.externalUrl, feedUrl: identity.feedUrl }
        });
      }
      const [sourceFeeds, targetFeeds, sourceCategories, sourceTags] = await Promise.all([
        tx.podcastFeed.findMany({
          where: { podcastId: sourcePodcastId },
          select: { id: true, canonicalUrl: true, lastSuccessAt: true, createdAt: true }
        }),
        tx.podcastFeed.findMany({
          where: { podcastId: dto.targetPodcastId },
          select: { canonicalUrl: true, lastSuccessAt: true, createdAt: true }
        }),
        tx.podcastCategory.findMany({ where: { podcastId: sourcePodcastId }, select: { categoryId: true } }),
        tx.podcastTag.findMany({ where: { podcastId: sourcePodcastId }, select: { tagId: true } })
      ]);
      const feedFreshness = (feeds: Array<{ lastSuccessAt: Date | null; createdAt: Date }>) => {
        const successfulSyncs = feeds.flatMap((feed) => feed.lastSuccessAt ? [feed.lastSuccessAt.getTime()] : []);
        const timestamps = successfulSyncs.length
          ? successfulSyncs
          : feeds.map((feed) => feed.createdAt?.getTime() ?? 0);
        return Math.max(0, ...timestamps);
      };
      const preferSourceFeed = feedFreshness(sourceFeeds) > feedFreshness(targetFeeds);
      const sourceEpisodes = await tx.episode.findMany({
        where: { podcastId: sourcePodcastId },
        select: {
          id: true, guid: true, title: true, description: true, audioUrl: true, audioMimeType: true,
          audioFileSize: true, durationSeconds: true, imageUrl: true, publishedAt: true, sourceUpdatedAt: true
        }
      });
      for (const episode of sourceEpisodes) {
        const targetEpisode = await tx.episode.findFirst({
          where: { podcastId: dto.targetPodcastId, guid: episode.guid },
          select: { id: true }
        });
        if (!targetEpisode) {
          await tx.episode.update({ where: { id: episode.id }, data: { podcastId: dto.targetPodcastId } });
        } else if (preferSourceFeed) {
          await tx.episode.update({
            where: { id: targetEpisode.id },
            data: {
              title: episode.title,
              ...(episode.description !== null ? { description: episode.description } : {}),
              ...(episode.audioUrl !== null ? { audioUrl: episode.audioUrl } : {}),
              ...(episode.audioMimeType !== null ? { audioMimeType: episode.audioMimeType } : {}),
              ...(episode.audioFileSize !== null ? { audioFileSize: episode.audioFileSize } : {}),
              ...(episode.durationSeconds !== null ? { durationSeconds: episode.durationSeconds } : {}),
              ...(episode.imageUrl !== null ? { imageUrl: episode.imageUrl } : {}),
              ...(episode.publishedAt !== null ? { publishedAt: episode.publishedAt } : {}),
              ...(episode.sourceUpdatedAt !== null ? { sourceUpdatedAt: episode.sourceUpdatedAt } : {})
            }
          });
        }
      }
      const targetFeedUrls = new Set(targetFeeds.map((feed) => feed.canonicalUrl));
      for (const feed of sourceFeeds) {
        if (!targetFeedUrls.has(feed.canonicalUrl)) {
          await tx.podcastFeed.update({ where: { id: feed.id }, data: { podcastId: dto.targetPodcastId } });
          targetFeedUrls.add(feed.canonicalUrl);
        }
      }
      if (sourceCategories.length) {
        await tx.podcastCategory.createMany({
          data: sourceCategories.map((category) => ({ podcastId: dto.targetPodcastId, categoryId: category.categoryId })),
          skipDuplicates: true
        });
      }
      if (sourceTags.length) {
        await tx.podcastTag.createMany({
          data: sourceTags.map((tag) => ({ podcastId: dto.targetPodcastId, tagId: tag.tagId })),
          skipDuplicates: true
        });
      }
      const [sourceEpisodeCount, targetEpisodeCount] = await Promise.all([
        tx.episode.count({ where: { podcastId: sourcePodcastId, status: 'PUBLISHED' } }),
        tx.episode.count({ where: { podcastId: dto.targetPodcastId, status: 'PUBLISHED' } })
      ]);
      await tx.podcast.update({ where: { id: sourcePodcastId }, data: { totalEpisodes: sourceEpisodeCount } });
      await tx.podcast.update({ where: { id: dto.targetPodcastId }, data: { totalEpisodes: targetEpisodeCount } });
      await tx.discoveredPodcast.update({ where: { id }, data: { podcastId: dto.targetPodcastId, status: DiscoveredPodcastStatus.DUPLICATE } });
      await tx.discoveryDecision.create({
        data: { id: randomUUID(), candidateId: id, actorUserId: actorId, type: DiscoveryDecisionType.MERGED, reason: dto.reason ?? null, metadata: { sourcePodcastId, targetPodcastId: dto.targetPodcastId } }
      });
      await tx.auditLog.create({
        data: { actorUserId: actorId, action: 'discovery.duplicate_merged', targetType: 'discovered_podcast', targetId: id, metadata: { sourcePodcastId, targetPodcastId: dto.targetPodcastId, reason: dto.reason ?? null } }
      });
      return { merged: true, targetPodcastId: dto.targetPodcastId };
    });
  }

  async resolveDuplicate(actorId: string, id: string, reason?: string) {
    const candidate = await this.prisma.discoveredPodcast.findUnique({ where: { id } });
    if (!candidate) throw new NotFoundException('Discovered podcast not found');
    return this.prisma.$transaction(async (tx) => {
      const updated = await tx.discoveredPodcast.update({ where: { id }, data: { duplicateOfId: null, podcastId: null, status: DiscoveredPodcastStatus.DISCOVERED } });
      await tx.discoveryDecision.create({
        data: { id: randomUUID(), candidateId: id, actorUserId: actorId, type: DiscoveryDecisionType.MARKED_SEPARATE, reason: reason ?? null }
      });
      await tx.auditLog.create({
        data: { actorUserId: actorId, action: 'discovery.duplicate_marked_separate', targetType: 'discovered_podcast', targetId: id, metadata: { reason: reason ?? null } }
      });
      return updated;
    });
  }

  async languageAnalytics() {
    return this.prisma.discoveredPodcast.groupBy({
      by: ['languageClassification'],
      _count: { _all: true }
    });
  }

  async sourceAnalytics() {
    const [sources, storage] = await Promise.all([
      this.prisma.discoverySource.findMany({
        orderBy: { key: 'asc' },
        select: {
          id: true, key: true, name: true, providerType: true, enabled: true,
          _count: { select: { candidates: true, sourceRuns: true } }
        }
      }),
      this.prisma.$queryRaw<ProviderEpisodeStorage[]>`
        WITH provider_podcasts AS (
          SELECT DISTINCT source_identity.provider, source_identity."podcastId"
          FROM podcast_source_identities AS source_identity
          JOIN podcasts AS podcast ON podcast.id = source_identity."podcastId"
          WHERE podcast."deletedAt" IS NULL
        ),
        provider_episodes AS (
          SELECT provider_podcasts.provider, episode.id, episode."audioFileSize", episode."durationSeconds"
          FROM provider_podcasts
          JOIN episodes AS episode ON episode."podcastId" = provider_podcasts."podcastId"
          WHERE episode.status = 'PUBLISHED' AND episode."audioUrl" IS NOT NULL
        )
        SELECT
          provider,
          COUNT(*)::int AS "episodeCount",
          COUNT("audioFileSize")::int AS "exactSizeEpisodeCount",
          COUNT(*) FILTER (WHERE "audioFileSize" IS NULL AND "durationSeconds" IS NOT NULL)::int AS "durationEstimatedEpisodeCount",
          COUNT(*) FILTER (WHERE "audioFileSize" IS NULL AND "durationSeconds" IS NULL)::int AS "unestimatedEpisodeCount",
          COALESCE(SUM("audioFileSize"), 0)::text AS "knownSizeBytes",
          COALESCE(SUM(
            CASE WHEN "audioFileSize" IS NULL AND "durationSeconds" IS NOT NULL
              THEN "durationSeconds"::bigint * 16000 ELSE 0 END
          ), 0)::text AS "estimatedSizeBytes",
          (COALESCE(SUM("audioFileSize"), 0) + COALESCE(SUM(
            CASE WHEN "audioFileSize" IS NULL AND "durationSeconds" IS NOT NULL
              THEN "durationSeconds"::bigint * 16000 ELSE 0 END
          ), 0))::text AS "downloadSizeBytes"
        FROM provider_episodes
        GROUP BY provider
      `
    ]);
    const storageByProvider = new Map(storage.map((stats) => [stats.provider, stats]));
    return sources.map((source) => ({
      ...source,
      episodeStorage: storageByProvider.get(source.key) ?? {
        provider: source.key,
        episodeCount: 0,
        exactSizeEpisodeCount: 0,
        durationEstimatedEpisodeCount: 0,
        unestimatedEpisodeCount: 0,
        knownSizeBytes: '0',
        estimatedSizeBytes: '0',
        downloadSizeBytes: '0'
      }
    }));
  }

  async discoveryAnalytics() {
    return this.prisma.discoveryRun.findMany({
      orderBy: { createdAt: 'desc' },
      take: 90,
      select: { id: true, status: true, startedAt: true, finishedAt: true, sourcesAttempted: true, candidatesFound: true, candidatesApproved: true, candidatesReviewed: true, candidatesRejected: true, errorMessage: true }
    });
  }

  async feedHealth() {
    return this.prisma.podcastFeed.findMany({
      orderBy: { lastFetchedAt: 'desc' },
      take: 200,
      include: { podcast: { select: { id: true, title: true } }, syncRuns: { orderBy: { createdAt: 'desc' }, take: 10 } }
    });
  }

  async syncFeed(id: string) {
    const feed = await this.prisma.podcastFeed.findUnique({ where: { id }, include: { podcast: true } });
    if (!feed) throw new NotFoundException('Podcast feed not found');
    const hash = createHash('sha256').update(feed.canonicalUrl).digest('hex').slice(0, 32);
    await this.rssQueue.add('sync-feed', {
      url: feed.url,
      canonicalUrl: feed.canonicalUrl,
      source: 'admin'
    }, {
      jobId: `rss-${hash}`,
      attempts: 5,
      backoff: { type: 'exponential', delay: 30_000 },
      removeOnComplete: true,
      removeOnFail: 1000
    });
    return { queued: true, feedId: feed.id };
  }

  async manual(dto: ManualDiscoveryDto) {
    const url = dto.feedUrl ?? dto.websiteUrl ?? dto.externalUrl;
    if (!url) throw new BadRequestException('A feed, website, or external URL is required');
    let source = await this.prisma.discoverySource.findUnique({ where: { key: 'manual-discovery' } });
    const existingConfig = source?.configuration && typeof source.configuration === 'object' && !Array.isArray(source.configuration)
      ? source.configuration as Record<string, unknown>
      : {};
    const feeds = Array.isArray(existingConfig.feeds)
      ? existingConfig.feeds.filter((item): item is string => typeof item === 'string')
      : [];
    const configuration = { terms: ['manual'], feeds: [...new Set([...feeds, url])] };
    if (!source) {
      source = await this.prisma.discoverySource.create({
        data: { key: 'manual-discovery', name: 'Manual discovery', providerType: DiscoverySourceType.MANUAL, enabled: true, configuration: configuration as never }
      });
    } else {
      source = await this.prisma.discoverySource.update({ where: { id: source.id }, data: { configuration: configuration as never } });
    }
    return this.runDiscovery(source.id);
  }

  private assertNoSecrets(configuration?: Record<string, unknown>): void {
    const secretKey = /(api.?key|api.?secret|secret|password|token|authorization)/i;
    const containsSecret = (value: unknown): boolean => {
      if (Array.isArray(value)) return value.some(containsSecret);
      if (!value || typeof value !== 'object') return false;
      return Object.entries(value).some(([key, nested]) => secretKey.test(key) || containsSecret(nested));
    };
    if (configuration && containsSecret(configuration)) {
      throw new BadRequestException('Provider credentials must be configured through server-side environment variables');
    }
  }

  private sanitizeConfiguration(value: unknown): Record<string, unknown> {
    const secretKey = /(api.?key|api.?secret|secret|password|token|authorization)/i;
    const sanitize = (nested: unknown): unknown => {
      if (Array.isArray(nested)) return nested.map(sanitize);
      if (!nested || typeof nested !== 'object') return nested;
      return Object.fromEntries(Object.entries(nested)
        .filter(([key]) => !secretKey.test(key))
        .map(([key, item]) => [key, sanitize(item)]));
    };
    const sanitized = sanitize(value);
    return sanitized && typeof sanitized === 'object' && !Array.isArray(sanitized)
      ? sanitized as Record<string, unknown>
      : {};
  }
}
