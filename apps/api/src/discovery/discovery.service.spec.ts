import { describe, expect, it, vi } from 'vitest';

const queueAdd = vi.hoisted(() => vi.fn().mockResolvedValue(undefined));

vi.mock('ioredis', () => ({
  default: vi.fn().mockImplementation(() => ({ quit: vi.fn().mockResolvedValue(undefined) }))
}));
vi.mock('bullmq', () => ({
  Queue: vi.fn().mockImplementation(() => ({
    add: queueAdd,
    close: vi.fn().mockResolvedValue(undefined)
  }))
}));

import { DiscoveryService } from './discovery.service';
import {
  DiscoverySourceType,
  DiscoveredPodcastStatus,
  PersianLanguageClassification
} from '../generated/prisma/enums';

describe('DiscoveryService', () => {
  it('paginates candidates at the database level with filters and search', async () => {
    const prisma = {
      discoveredPodcast: {
        findMany: vi.fn().mockResolvedValue([{ id: 'candidate-1' }]),
        count: vi.fn().mockResolvedValue(51)
      }
    };
    const service = new DiscoveryService(prisma as never);
    await expect(service.candidates({
      page: 2,
      pageSize: 50,
      q: 'فارسی',
      status: DiscoveredPodcastStatus.REVIEW,
      classification: PersianLanguageClassification.DEFINITE_PERSIAN
    })).resolves.toMatchObject({
      items: [{ id: 'candidate-1' }],
      page: 2,
      pageSize: 50,
      total: 51,
      totalPages: 2
    });
    expect(prisma.discoveredPodcast.findMany).toHaveBeenCalledWith(expect.objectContaining({
      skip: 50,
      take: 50,
      where: expect.objectContaining({
        status: DiscoveredPodcastStatus.REVIEW,
        languageClassification: PersianLanguageClassification.DEFINITE_PERSIAN,
        OR: expect.any(Array)
      })
    }));
    expect(prisma.discoveredPodcast.count).toHaveBeenCalledWith({
      where: expect.objectContaining({ status: DiscoveredPodcastStatus.REVIEW })
    });
  });

  it('forces review-queue status while preserving pagination', async () => {
    const prisma = {
      discoveredPodcast: {
        findMany: vi.fn().mockResolvedValue([]),
        count: vi.fn().mockResolvedValue(0)
      }
    };
    const service = new DiscoveryService(prisma as never);
    await expect(service.reviewQueue({ page: 1, pageSize: 25 })).resolves.toMatchObject({
      totalPages: 0
    });
    expect(prisma.discoveredPodcast.findMany).toHaveBeenCalledWith(expect.objectContaining({
      skip: 0,
      take: 25,
      where: { status: DiscoveredPodcastStatus.REVIEW }
    }));
  });

  it('applies duplicate criteria together with search and filters', async () => {
    const prisma = {
      discoveredPodcast: {
        findMany: vi.fn().mockResolvedValue([]),
        count: vi.fn().mockResolvedValue(0)
      }
    };
    const service = new DiscoveryService(prisma as never);
    await service.duplicates({ page: 1, pageSize: 25, q: 'test', sourceId: 'source-1' });
    expect(prisma.discoveredPodcast.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        AND: [
          expect.objectContaining({
            sourceId: 'source-1',
            OR: expect.any(Array)
          }),
          {
            OR: [
              { status: DiscoveredPodcastStatus.DUPLICATE },
              { duplicateOfId: { not: null } }
            ]
          }
        ]
      }
    }));
  });

  it('returns real discovery overview counts', async () => {
    const prisma = {
      discoveredPodcast: {
        groupBy: vi.fn().mockResolvedValue([
          { status: 'APPROVED', _count: { _all: 2 } },
          { status: 'IMPORTED', _count: { _all: 3 } },
          { status: 'REVIEW', _count: { _all: 4 } },
          { status: 'REJECTED', _count: { _all: 1 } },
          { status: 'DUPLICATE', _count: { _all: 2 } }
        ]),
        count: vi.fn().mockResolvedValue(3)
      },
      discoverySource: { count: vi.fn().mockResolvedValue(2) },
      feedSyncRun: { count: vi.fn().mockResolvedValue(1) },
      discoveryRun: { findMany: vi.fn().mockResolvedValue([]) }
    };
    const service = new DiscoveryService(prisma as never);
    await expect(service.overview()).resolves.toMatchObject({
      totalDiscovered: 12,
      confirmedPersian: 5,
      importedPodcasts: 3,
      pendingReviews: 4,
      rejectedCandidates: 1,
      duplicateCandidates: 2,
      failedFeeds: 1,
      enabledSources: 2
    });
  });

  it('adds provider episode counts and download-size estimates to source analytics', async () => {
    const prisma = {
      discoverySource: {
        findMany: vi.fn().mockResolvedValue([
          { id: 'source-1', key: 'apple-podcasts', name: 'Apple Podcasts', _count: { candidates: 3, sourceRuns: 2 } },
          { id: 'source-2', key: 'dotcast', name: 'Dotcast', _count: { candidates: 1, sourceRuns: 1 } }
        ])
      },
      $queryRaw: vi.fn().mockResolvedValue([{
        provider: 'apple-podcasts',
        episodeCount: 12,
        exactSizeEpisodeCount: 8,
        durationEstimatedEpisodeCount: 3,
        unestimatedEpisodeCount: 1,
        knownSizeBytes: '800000000',
        estimatedSizeBytes: '48000000',
        downloadSizeBytes: '848000000'
      }])
    };
    const service = new DiscoveryService(prisma as never);

    await expect(service.sourceAnalytics()).resolves.toEqual([
      expect.objectContaining({
        key: 'apple-podcasts',
        episodeStorage: expect.objectContaining({
          episodeCount: 12,
          exactSizeEpisodeCount: 8,
          durationEstimatedEpisodeCount: 3,
          unestimatedEpisodeCount: 1,
          downloadSizeBytes: '848000000'
        })
      }),
      expect.objectContaining({
        key: 'dotcast',
        episodeStorage: expect.objectContaining({
          episodeCount: 0,
          downloadSizeBytes: '0'
        })
      })
    ]);
    expect(prisma.$queryRaw).toHaveBeenCalledOnce();
  });

  it('records approval without queueing import when a validated RSS feed is missing', async () => {
    queueAdd.mockClear();
    const tx = {
      discoveredPodcast: { update: vi.fn().mockResolvedValue({ id: 'candidate-1', status: 'APPROVED' }) },
      discoveryDecision: { create: vi.fn().mockResolvedValue({}) },
      auditLog: { create: vi.fn().mockResolvedValue({}) }
    };
    const prisma = {
      discoveredPodcast: { findUnique: vi.fn().mockResolvedValue({ id: 'candidate-1', feedUrl: null, canonicalFeedUrl: null }) },
      $transaction: vi.fn(async (callback: (db: typeof tx) => Promise<unknown>) => callback(tx))
    };
    const service = new DiscoveryService(prisma as never);

    await expect(service.approve('actor-1', 'candidate-1')).resolves.toMatchObject({ status: 'APPROVED' });
    expect(tx.discoveredPodcast.update).toHaveBeenCalledWith({
      where: { id: 'candidate-1' },
      data: { status: 'APPROVED' }
    });
    expect(queueAdd).not.toHaveBeenCalled();
  });

  it('searches merge targets by title, author, or slug while excluding deleted podcasts', async () => {
    const findMany = vi.fn().mockResolvedValue([]);
    const service = new DiscoveryService({ podcast: { findMany } } as never);

    await expect(service.searchMergeTargets('  shenoto  ')).resolves.toEqual([]);
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: {
        deletedAt: null,
        OR: [
          { title: { contains: 'shenoto', mode: 'insensitive' } },
          { author: { contains: 'shenoto', mode: 'insensitive' } },
          { slug: { contains: 'shenoto', mode: 'insensitive' } }
        ]
      },
      take: 20
    }));
    await service.searchMergeTargets('x');
    expect(findMany).toHaveBeenCalledOnce();
  });

  it('returns lightweight progress data for polling and reports unknown runs', async () => {
    const findUnique = vi.fn().mockResolvedValueOnce({
      id: 'run-1', status: 'RUNNING', candidatesFound: 12, errorMessage: null
    }).mockResolvedValueOnce(null);
    const service = new DiscoveryService({ discoveryRun: { findUnique } } as never);

    await expect(service.runProgress('run-1')).resolves.toMatchObject({
      id: 'run-1', status: 'RUNNING', candidatesFound: 12
    });
    expect(findUnique).toHaveBeenCalledWith({
      where: { id: 'run-1' },
      select: { id: true, status: true, candidatesFound: true, errorMessage: true }
    });
    await expect(service.runProgress('missing')).rejects.toThrow('Discovery run not found');
  });

  it('rejects provider credentials in API configuration', async () => {
      const service = new DiscoveryService({} as never);
      await expect(service.createSource({
        key: 'test-source',
        name: 'Test',
        providerType: DiscoverySourceType.APPLE_PODCASTS,
        configuration: { apiKey: 'secret' }
      })).rejects.toThrow('server-side environment variables');
  });

    it('sanitizes configuration returned to administrators', async () => {
      const prisma = {
        discoverySource: {
          findMany: vi.fn().mockResolvedValue([
            {
              id: 'source-1',
              key: 'test',
              name: 'Test',
              providerType: 'APPLE_PODCASTS',
              enabled: true,
              configuration: { terms: ['پادکست'], apiKey: 'secret', nested: { apiSecret: 'secret2' } },
              _count: { candidates: 0, sourceRuns: 0 }
            }
          ])
        }
      };
      const service = new DiscoveryService(prisma as never);
      await expect(service.sources()).resolves.toEqual([
        expect.objectContaining({
          configuration: { terms: ['پادکست'], nested: {} }
        })
      ]);
    });

    it('safely merges relationships without deleting the source podcast', async () => {
      const tx = {
        podcastSourceIdentity: { findMany: vi.fn().mockResolvedValue([]), upsert: vi.fn() },
        episode: {
          findMany: vi.fn().mockResolvedValue([]),
          findFirst: vi.fn(),
          update: vi.fn(),
          count: vi.fn().mockResolvedValueOnce(0).mockResolvedValueOnce(0)
        },
        podcastFeed: {
          findMany: vi.fn()
            .mockResolvedValueOnce([{ id: 'feed-1', canonicalUrl: 'https://example.com/feed' }])
            .mockResolvedValueOnce([]),
          update: vi.fn().mockResolvedValue({})
        },
        podcastCategory: { findMany: vi.fn().mockResolvedValue([]), createMany: vi.fn() },
        podcastTag: { findMany: vi.fn().mockResolvedValue([]), createMany: vi.fn() },
        podcast: { update: vi.fn().mockResolvedValue({}) },
        discoveredPodcast: { update: vi.fn().mockResolvedValue({}) },
        discoveryDecision: { create: vi.fn().mockResolvedValue({}) },
        auditLog: { create: vi.fn().mockResolvedValue({}) }
      };
      const prisma = {
        discoveredPodcast: { findUnique: vi.fn().mockResolvedValue({ podcastId: 'source-podcast' }) },
        podcast: { findUnique: vi.fn().mockResolvedValue({ id: 'target-podcast' }) },
        $transaction: vi.fn(async (callback: (db: typeof tx) => Promise<unknown>) => callback(tx))
      };
      const service = new DiscoveryService(prisma as never);
      await expect(service.merge('actor-1', 'candidate-1', {
        targetPodcastId: 'target-podcast',
        reason: 'Confirmed duplicate'
      })).resolves.toEqual({ merged: true, targetPodcastId: 'target-podcast' });
      expect(tx.podcastFeed.update).toHaveBeenCalledWith({
        where: { id: 'feed-1' },
        data: { podcastId: 'target-podcast' }
      });
      expect(tx.podcast.update).toHaveBeenCalledTimes(2);
    });

    it('keeps the episode data from the most recently successful source feed when duplicate episodes conflict', async () => {
      const olderFeedDate = new Date('2026-01-01T00:00:00Z');
      const newerFeedDate = new Date('2026-02-01T00:00:00Z');
      const tx = {
        podcastSourceIdentity: { findMany: vi.fn().mockResolvedValue([]), upsert: vi.fn() },
        podcastFeed: {
          findMany: vi.fn()
            .mockResolvedValueOnce([{
              id: 'source-feed', canonicalUrl: 'https://source.example/feed.xml',
              lastSuccessAt: newerFeedDate, lastFetchedAt: newerFeedDate, createdAt: olderFeedDate
            }])
            .mockResolvedValueOnce([{
              canonicalUrl: 'https://target.example/feed.xml',
              lastSuccessAt: olderFeedDate, lastFetchedAt: olderFeedDate, createdAt: olderFeedDate
            }]),
          update: vi.fn().mockResolvedValue({})
        },
        episode: {
          findMany: vi.fn().mockResolvedValue([{
            id: 'source-episode', guid: 'same-guid', title: 'Updated episode',
            description: 'Latest description', audioUrl: 'https://source.example/latest.mp3',
            audioMimeType: 'audio/mpeg', audioFileSize: BigInt(42_000_000), durationSeconds: 2400,
            imageUrl: null, publishedAt: null, sourceUpdatedAt: newerFeedDate
          }]),
          findFirst: vi.fn().mockResolvedValue({ id: 'target-episode' }),
          update: vi.fn().mockResolvedValue({}),
          count: vi.fn().mockResolvedValueOnce(0).mockResolvedValueOnce(1)
        },
        podcastCategory: { findMany: vi.fn().mockResolvedValue([]), createMany: vi.fn() },
        podcastTag: { findMany: vi.fn().mockResolvedValue([]), createMany: vi.fn() },
        podcast: { update: vi.fn().mockResolvedValue({}) },
        discoveredPodcast: { update: vi.fn().mockResolvedValue({}) },
        discoveryDecision: { create: vi.fn().mockResolvedValue({}) },
        auditLog: { create: vi.fn().mockResolvedValue({}) }
      };
      const prisma = {
        discoveredPodcast: { findUnique: vi.fn().mockResolvedValue({ podcastId: 'source-podcast' }) },
        podcast: { findUnique: vi.fn().mockResolvedValue({ id: 'target-podcast' }) },
        $transaction: vi.fn(async (callback: (db: typeof tx) => Promise<unknown>) => callback(tx))
      };
      const service = new DiscoveryService(prisma as never);

      await service.merge('actor-1', 'candidate-1', { targetPodcastId: 'target-podcast' });

      expect(tx.episode.update).toHaveBeenCalledWith({
        where: { id: 'target-episode' },
        data: {
          title: 'Updated episode',
          description: 'Latest description',
          audioUrl: 'https://source.example/latest.mp3',
          audioMimeType: 'audio/mpeg',
          audioFileSize: BigInt(42_000_000),
          durationSeconds: 2400,
          sourceUpdatedAt: newerFeedDate
        }
      });
    });

    it('queues approved candidates into the existing RSS importer with candidate provenance', async () => {
      const tx = {
        discoveredPodcast: { update: vi.fn().mockResolvedValue({ id: 'candidate-1', status: 'APPROVED' }) },
        discoveryDecision: { create: vi.fn().mockResolvedValue({}) },
        auditLog: { create: vi.fn().mockResolvedValue({}) }
      };
      const prisma = {
        discoveredPodcast: {
          findUnique: vi.fn().mockResolvedValue({
            id: 'candidate-1',
            feedUrl: 'https://example.com/feed.xml',
            canonicalFeedUrl: 'https://example.com/feed.xml',
            source: { key: 'apple-podcasts' }
          })
        },
        $transaction: vi.fn(async (callback: (db: typeof tx) => Promise<unknown>) => callback(tx))
      };
      const service = new DiscoveryService(prisma as never);
      await service.approve('actor-1', 'candidate-1', 'Confirmed Persian');
      const rssCall = queueAdd.mock.calls.find((call) => call[0] === 'sync-feed');
      expect(rssCall?.[1]).toMatchObject({ candidateId: 'candidate-1', source: 'apple-podcasts' });
    });
  });
