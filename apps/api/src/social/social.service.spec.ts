import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { SocialService } from './social.service';

describe('SocialService', () => {
  it('resolves a public profile by user ID when no handle exists', async () => {
    const profile = { userId: 'listener-1', displayName: 'Listener', handle: null, visibility: 'PUBLIC' };
    const prisma = {
      userProfile: { findFirst: vi.fn().mockResolvedValue(profile) },
      userFollow: { count: vi.fn().mockResolvedValueOnce(4).mockResolvedValueOnce(2) }
    };
    const service = new SocialService(prisma as never);
    const result = await service.publicProfileById('listener-1');
    expect(result.profile).toEqual(profile);
    expect(result.followersCount).toBe(4);
    expect(result.followingCount).toBe(2);
    expect(prisma.userProfile.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: 'listener-1', user: { is: { status: 'ACTIVE', deletedAt: null } } } }));
  });

  it('does not expose private profiles through ID-based profile lookup', async () => {
    const prisma = { userProfile: { findFirst: vi.fn().mockResolvedValue({ userId: 'private-user', visibility: 'PRIVATE' }) } };
    const service = new SocialService(prisma as never);
    await expect(service.publicProfileById('private-user')).rejects.toBeInstanceOf(NotFoundException);
  });
  it('ranks public people using only the viewer selected interests and excludes private candidates', async () => {
    const prisma = {
      userCategoryInterest: { findMany: vi.fn().mockResolvedValue([{ categoryId: 'cat-1', weight: 5 }]) },
      userFollow: { findMany: vi.fn().mockResolvedValue([{ followingId: 'followed-user' }]) },
      userBlock: { findMany: vi.fn().mockResolvedValue([{ blockerId: 'viewer', blockedId: 'blocked-user' }]) },
      userProfile: { findMany: vi.fn().mockResolvedValue([{ userId: 'public-user', displayName: 'Public', handle: 'public', bio: null, avatarKey: null, user: { _count: { followers: 2, socialPosts: 1 }, categoryInterests: [{ categoryId: 'cat-1', weight: 3 }] } }]) }
    };
    const service = new SocialService(prisma as never);
    const result = await service.recommendedUsers('viewer');
    expect(result.items[0]?.user.id).toBe('public-user');
    expect(result.items[0]?.sharedInterests).toBe(1);
    expect(prisma.userProfile.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: expect.objectContaining({ visibility: 'PUBLIC', showInterests: true, userId: { notIn: expect.arrayContaining(['viewer', 'followed-user', 'blocked-user']) } }) }));
    expect(result.explanation.excludedSignals).toContain('private listening history');
  });

  it('rejects social search queries shorter than two characters', async () => {
    const service = new SocialService({} as never);
    await expect(service.searchSocial('viewer', 'x')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('returns recommendation controls and does not include listening history as a signal', async () => {
    const prisma = {
      userCategoryInterest: { findMany: vi.fn().mockResolvedValue([]) },
      podcastSubscription: { findMany: vi.fn().mockResolvedValue([]) },
      podcast: { findMany: vi.fn().mockResolvedValue([]) }
    };
    const service = new SocialService(prisma as never);
    const result = await service.recommendedPodcasts('viewer');
    expect(result.items).toEqual([]);
    expect(result.explanation.signals).toEqual(['your selected interests', 'public subscription count']);
    expect(result.explanation.excludedSignals).toContain('private listening history');
  });

  it('rejects self-follow without touching persistence', async () => {
    const service = new SocialService({} as never);
    await expect(service.follow('same-user', 'same-user')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects a timestamp beyond the episode duration', async () => {
    const prisma = { episode: { findFirst: vi.fn().mockResolvedValue({ id: 'ep-1', durationSeconds: 120 }) } };
    const service = new SocialService(prisma as never);
    await expect(service.createComment('user-1', 'ep-1', { timestampSeconds: 121, body: 'Too late' })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects an invalid discussion time range', async () => {
    const prisma = { episode: { findFirst: vi.fn().mockResolvedValue({ id: 'ep-1', durationSeconds: 600 }) } };
    const service = new SocialService(prisma as never);
    await expect(service.createDiscussion('user-1', 'ep-1', { title: 'A topic', body: 'Discuss this', startSeconds: 90, endSeconds: 45 })).rejects.toBeInstanceOf(BadRequestException);
  });


  it('marks comments stale when the episode audio source revision changes', async () => {
    const previousRevision = new Date('2026-01-01T00:00:00.000Z');
    const currentRevision = new Date('2026-02-01T00:00:00.000Z');
    const prisma = {
      episode: { findFirst: vi.fn().mockResolvedValue({ id: 'ep-1', durationSeconds: 600, audioUrl: 'https://cdn.test/new.mp3', sourceUpdatedAt: currentRevision }) },
      episodeComment: { findMany: vi.fn().mockResolvedValue([{ id: 'comment-1', audioUrlSnapshot: 'https://cdn.test/old.mp3', audioSourceUpdatedAt: previousRevision, likes: [] }]) }
    };
    const service = new SocialService(prisma as never);
    const result = await service.listComments('ep-1');
    expect(result.items[0]?.anchorCurrent).toBe(false);
  });

  it('does not permit replies deeper than one level', async () => {
    const prisma = {
      episode: { findFirst: vi.fn().mockResolvedValue({ id: 'ep-1', durationSeconds: 600 }) },
      episodeComment: { findFirst: vi.fn().mockResolvedValue({ id: 'parent', parentId: 'root', authorId: 'other' }) }
    };
    const service = new SocialService(prisma as never);
    await expect(service.createComment('user-1', 'ep-1', { timestampSeconds: 30, body: 'Nested', parentId: 'parent' })).rejects.toBeInstanceOf(BadRequestException);
  });
  it('rejects whitespace-only social posts before persistence', async () => {
    const prisma = { socialPost: { create: vi.fn() } };
    const service = new SocialService(prisma as never);
    await expect(service.createPost('user-1', { body: '   ' })).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.socialPost.create).not.toHaveBeenCalled();
  });

  it('requires an episode when a post timestamp is supplied', async () => {
    const service = new SocialService({} as never);
    await expect(service.createPost('user-1', { body: 'A thought', timestampSeconds: 30 })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects attaching both a podcast and an episode to one post', async () => {
    const service = new SocialService({} as never);
    await expect(service.createPost('user-1', { body: 'A thought', episodeId: 'ep-1', podcastId: 'pod-1' })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('rejects timestamps beyond the attached episode duration', async () => {
    const prisma = { episode: { findFirst: vi.fn().mockResolvedValue({ id: 'ep-1', durationSeconds: 120, podcastId: 'pod-1' }) } };
    const service = new SocialService(prisma as never);
    await expect(service.createPost('user-1', { body: 'Listen here', episodeId: 'ep-1', timestampSeconds: 121 })).rejects.toBeInstanceOf(BadRequestException);
  });

  it('uses a stable compound cursor for social feed pagination', async () => {
    const createdAt = new Date('2026-12-14T10:00:00.000Z');
    const prisma = {
      userFollow: { findMany: vi.fn().mockResolvedValue([{ followingId: 'creator-1' }]) },
      userBlock: { findMany: vi.fn().mockResolvedValue([]) },
      socialPost: { findMany: vi.fn().mockResolvedValue(Array.from({ length: 21 }, (_, i) => ({ id: `post-${i}`, createdAt, likes: [], reposts: [], _count: { likes: 0, reposts: 0, comments: 0 } }))) }
    };
    const service = new SocialService(prisma as never);
    const first = await service.socialFeed('listener-1');
    expect(first.items).toHaveLength(20);
    expect(first.nextCursor).toBeTruthy();
    await service.socialFeed('listener-1', first.nextCursor!);
    const secondWhere = prisma.socialPost.findMany.mock.calls[1]?.[0]?.where;
    expect(secondWhere.AND).toBeDefined();
  });

  it('returns aggregate episode reactions without exposing reacting users', async () => {
    const prisma = {
      episode: { findFirst: vi.fn().mockResolvedValue({ id: 'ep-1', durationSeconds: 100, audioUrl: null, sourceUpdatedAt: null }) },
      episodeReaction: {
        groupBy: vi.fn().mockResolvedValue([{ reaction: 'LIKE', _count: { _all: 3 } }, { reaction: 'LOVE', _count: { _all: 2 } }]),
        findUnique: vi.fn().mockResolvedValue({ reaction: 'LOVE' })
      }
    };
    const service = new SocialService(prisma as never);
    const result = await service.episodeReactionSummary('ep-1', 'user-1');
    expect(result.counts).toEqual({ LIKE: 3, LOVE: 2, INSIGHTFUL: 0, LAUGH: 0 });
    expect(result.total).toBe(5);
    expect(result.myReaction).toBe('LOVE');
    expect(prisma.episodeReaction.groupBy).toHaveBeenCalledWith(expect.objectContaining({ by: ['reaction'], where: { episodeId: 'ep-1' } }));
  });

  it('upserts a single reaction per user and episode', async () => {
    const prisma = {
      episode: { findFirst: vi.fn().mockResolvedValue({ id: 'ep-1', durationSeconds: 100, audioUrl: null, sourceUpdatedAt: null }) },
      episodeReaction: {
        upsert: vi.fn().mockResolvedValue({}),
        groupBy: vi.fn().mockResolvedValue([{ reaction: 'INSIGHTFUL', _count: { _all: 1 } }]),
        findUnique: vi.fn().mockResolvedValue({ reaction: 'INSIGHTFUL' })
      }
    };
    const service = new SocialService(prisma as never);
    const result = await service.setEpisodeReaction('user-1', 'ep-1', 'INSIGHTFUL');
    expect(prisma.episodeReaction.upsert).toHaveBeenCalledWith(expect.objectContaining({
      where: { userId_episodeId: { userId: 'user-1', episodeId: 'ep-1' } },
      create: { userId: 'user-1', episodeId: 'ep-1', reaction: 'INSIGHTFUL' },
      update: { reaction: 'INSIGHTFUL' }
    }));
    expect(result.myReaction).toBe('INSIGHTFUL');
  });

  it('rejects duplicate interest category IDs before opening a transaction', async () => {
    const prisma = { $transaction: vi.fn() };
    const service = new SocialService(prisma as never);
    await expect(service.updateInterests('user-1', ['cat-1', 'cat-1'])).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('rejects inactive or unknown interest categories', async () => {
    const prisma = { category: { findMany: vi.fn().mockResolvedValue([{ id: 'cat-1' }]) }, $transaction: vi.fn() };
    const service = new SocialService(prisma as never);
    await expect(service.updateInterests('user-1', ['cat-1', 'cat-2'])).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('stores at most one reaction per user and social comment', async () => {
    const prisma = {
      socialPostComment: { findFirst: vi.fn().mockResolvedValue({ id: 'comment-1', postId: 'post-1', authorId: 'author-1' }) },
      socialPost: { findFirst: vi.fn().mockResolvedValue({ id: 'post-1', authorId: 'author-1', visibility: 'PUBLIC', likes: [], reposts: [], saves: [] }) },
      userBlock: { findFirst: vi.fn().mockResolvedValue(null) },
      socialPostCommentReaction: { upsert: vi.fn().mockResolvedValue({}), groupBy: vi.fn().mockResolvedValue([{ reaction: 'LOVE', _count: { _all: 1 } }]) }
    };
    const service = new SocialService(prisma as never);
    const result = await service.reactToPostComment('listener-1', 'comment-1', 'LOVE');
    expect(prisma.socialPostCommentReaction.upsert).toHaveBeenCalledWith(expect.objectContaining({ where: { commentId_userId: { commentId: 'comment-1', userId: 'listener-1' } }, update: { reaction: 'LOVE' } }));
    expect(result.counts).toEqual({ LOVE: 1 });
  });

  it('keeps listening history private until the listener explicitly opts in', async () => {
    const prisma = { userProfile: { findUnique: vi.fn().mockResolvedValue({ shareListeningActivity: false }) }, listeningHistory: { findFirst: vi.fn() }, socialPost: { create: vi.fn() } };
    const service = new SocialService(prisma as never);
    await expect(service.shareListeningHistory('listener-1', 'history-1')).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.listeningHistory.findFirst).not.toHaveBeenCalled();
    expect(prisma.socialPost.create).not.toHaveBeenCalled();
  });

  it('rejects a post with multiple attached content types', async () => {
    const service = new SocialService({} as never);
    await expect(service.createPost('listener-1', { body: 'Share', episodeId: 'episode-1', playlistId: 'playlist-1' })).rejects.toBeInstanceOf(BadRequestException);
  });

});
