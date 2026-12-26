import { Inject, BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { RedisCacheService } from '../common/security/redis-cache.service';
import { enqueueNotification } from '../notifications/notification-outbox';
import type { Prisma } from '../generated/prisma/client';
import type { CreateCommentDto, CreateDiscussionDto, CreateDiscussionReplyDto, CreateReportDto, UpdatePrivacyDto, CreateSocialPostDto } from './social.dto';

const profileSelect = { userId: true, displayName: true, handle: true, bio: true, avatarKey: true, coverKey: true, visibility: true, showActivity: true, showInterests: true, showSubscriptions: true, showPlaylists: true } as const;

@Injectable()
export class SocialService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService, @Inject(RedisCacheService) private readonly cache?: RedisCacheService) {}
  private get db(): PrismaService { return this.prisma; }

  private async assertNotBlocked(a: string, b: string) {
    const blocked = await this.db.userBlock.findFirst({ where: { OR: [{ blockerId: a, blockedId: b }, { blockerId: b, blockedId: a }] }, select: { blockerId: true } });
    if (blocked) throw new NotFoundException('Resource not found');
  }
  private async publicEpisode(episodeId: string) {
    const episode = await this.db.episode.findFirst({ where: { id: episodeId, status: 'PUBLISHED', podcast: { is: { status: 'PUBLISHED', visibility: 'PUBLIC', deletedAt: null } } }, select: { id: true, durationSeconds: true, audioUrl: true, sourceUpdatedAt: true } });
    if (!episode) throw new NotFoundException('Episode not found');
    return episode;
  }
  async publicCoverKey(handle: string) {
    const profile = await this.db.userProfile.findFirst({ where: { handle: handle.toLowerCase(), user: { is: { status: 'ACTIVE', deletedAt: null } } }, select: { coverKey: true, visibility: true } });
    if (!profile || profile.visibility === 'PRIVATE') throw new NotFoundException('Profile not found');
    return profile.coverKey as string | null;
  }
  async publicAvatarKey(handle: string) {
    const profile = await this.db.userProfile.findFirst({ where: { handle: handle.toLowerCase(), user: { is: { status: 'ACTIVE', deletedAt: null } } }, select: { avatarKey: true, visibility: true } });
    if (!profile || profile.visibility === 'PRIVATE') throw new NotFoundException('Profile not found');
    return profile.avatarKey as string | null;
  }
  /** پروفایل عمومی بر اساس شناسه؛ برای حساب‌هایی که هنوز handle ندارند. */
  async publicProfileById(userId: string) {
    const profile = await this.db.userProfile.findFirst({ where: { userId, user: { is: { status: 'ACTIVE', deletedAt: null } } }, select: profileSelect });
    if (!profile || profile.visibility === 'PRIVATE') throw new NotFoundException('Profile not found');
    const [followersCount, followingCount] = await Promise.all([
      this.db.userFollow.count({ where: { followingId: userId } }),
      this.db.userFollow.count({ where: { followerId: userId } })
    ]);
    return { profile, followersCount, followingCount };
  }

  async publicProfile(handle: string, viewerId?: string) {
    const profile = await this.db.userProfile.findFirst({ where: { handle: handle.toLowerCase(), user: { is: { status: 'ACTIVE', deletedAt: null } } }, select: profileSelect });
    if (!profile || (profile.visibility === 'PRIVATE' && profile.userId !== viewerId)) throw new NotFoundException('Profile not found');
    if (viewerId && viewerId !== profile.userId) await this.assertNotBlocked(viewerId, profile.userId);
    const [followersCount, followingCount, isFollowing, isFollowedBy] = await Promise.all([
      this.db.userFollow.count({ where: { followingId: profile.userId } }),
      this.db.userFollow.count({ where: { followerId: profile.userId } }),
      viewerId ? this.db.userFollow.findUnique({ where: { followerId_followingId: { followerId: viewerId, followingId: profile.userId } }, select: { followerId: true } }) : null,
      viewerId ? this.db.userFollow.findUnique({ where: { followerId_followingId: { followerId: profile.userId, followingId: viewerId } }, select: { followerId: true } }) : null
    ]);
    // داده‌های موردعلاقه فقط در صورت فعال بودن کنترل حریم خصوصی منتشر می‌شوند.
    const [interests, subscriptions, playlists, followedCreators] = await Promise.all([
      profile.showInterests ? this.db.userCategoryInterest.findMany({ where: { userId: profile.userId, category: { isActive: true } }, orderBy: [{ weight: 'desc' }, { updatedAt: 'desc' }], take: 30, select: { category: { select: { id: true, name: true, slug: true } } } }) : [],
      profile.showSubscriptions ? this.db.podcastSubscription.findMany({ where: { userId: profile.userId, podcast: { status: 'PUBLISHED', visibility: 'PUBLIC', deletedAt: null } }, orderBy: { createdAt: 'desc' }, take: 12, select: { podcast: { select: { id: true, title: true, slug: true, coverImageUrl: true, author: true, totalEpisodes: true } } } }) : [],
      profile.showPlaylists ? this.db.playlist.findMany({ where: { userId: profile.userId, visibility: 'PUBLIC' }, orderBy: { updatedAt: 'desc' }, take: 12, select: { id: true, title: true, slug: true, _count: { select: { items: true } } } }) : [],
      profile.showSubscriptions ? this.db.userFollow.findMany({ where: { followerId: profile.userId, following: { podcastsCreated: { some: { status: 'PUBLISHED', visibility: 'PUBLIC', deletedAt: null } } } }, orderBy: { createdAt: 'desc' }, take: 12, select: { following: { select: { id: true, profile: { select: { displayName: true, handle: true, avatarKey: true } }, podcastsCreated: { where: { status: 'PUBLISHED', visibility: 'PUBLIC', deletedAt: null }, take: 1, select: { id: true } } } } } }) : []
    ]);
    return { profile, followersCount, followingCount, isFollowing: Boolean(isFollowing), isFollowedBy: Boolean(isFollowedBy), interests: interests.map((x) => x.category), favoritePodcasts: subscriptions.map((x) => x.podcast), favoriteCreators: followedCreators.map((x) => x.following), publicPlaylists: playlists };
  }
  async myProfile(userId: string) { return this.db.userProfile.findUnique({ where: { userId }, select: { ...profileSelect, shareListeningActivity: true } }); }
  async myInterests(userId: string) {
    const [selected, available] = await Promise.all([
      this.db.userCategoryInterest.findMany({ where: { userId }, orderBy: [{ weight: 'desc' }, { updatedAt: 'desc' }], select: { category: { select: { id: true, name: true, slug: true } } } }),
      this.db.category.findMany({ where: { isActive: true }, orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }], select: { id: true, name: true, slug: true }, take: 200 })
    ]);
    return { selected: selected.map((x) => x.category), available };
  }
  async updateInterests(userId: string, categoryIds: string[]) {
    const uniqueIds = [...new Set(categoryIds)];
    if (uniqueIds.length !== categoryIds.length) throw new BadRequestException('Duplicate category IDs are not allowed');
    const active = await this.db.category.findMany({ where: { id: { in: uniqueIds }, isActive: true }, select: { id: true } });
    if (active.length !== uniqueIds.length) throw new BadRequestException('One or more categories are unavailable');
    await this.db.$transaction(async (tx) => {
      await tx.userCategoryInterest.deleteMany({ where: { userId } });
      if (uniqueIds.length) await tx.userCategoryInterest.createMany({ data: uniqueIds.map((categoryId, index) => ({ userId, categoryId, weight: uniqueIds.length - index })) });
      await tx.auditLog.create({ data: { actorUserId: userId, action: 'user.interests_updated', targetType: 'user', targetId: userId } });
    });
    return this.myInterests(userId);
  }
  async blockedUsers(userId: string, cursor?: string) {
    const rows = await this.db.userBlock.findMany({ where: { blockerId: userId }, take: 31, ...(cursor ? { cursor: { blockerId_blockedId: { blockerId: userId, blockedId: cursor } }, skip: 1 } : {}), orderBy: [{ createdAt: 'desc' }, { blockedId: 'desc' }], include: { blocked: { select: { id: true, profile: { select: profileSelect } } } } });
    const items = rows.slice(0, 30).map((row) => ({ id: row.blocked.id, profile: row.blocked.profile, blockedAt: row.createdAt }));
    return { items, nextCursor: rows.length > 30 ? rows[29]?.blockedId ?? null : null };
  }
  async updatePrivacy(userId: string, input: UpdatePrivacyDto) {
    if (input.visibility === undefined && input.showActivity === undefined && input.shareListeningActivity === undefined && input.showInterests === undefined && input.showSubscriptions === undefined && input.showPlaylists === undefined) throw new BadRequestException('No privacy settings supplied');
    return this.db.$transaction(async (tx) => {
      const updated = await tx.userProfile.update({ where: { userId }, data: input, select: { ...profileSelect, shareListeningActivity: true } });
      // با لغو رضایت، پست‌های حاصل از شنیدن قبلی نیز از فید خارج می‌شوند.
      if (input.shareListeningActivity === false) await tx.socialPost.updateMany({ where: { authorId: userId, activityType: 'LISTENING_ACTIVITY', deletedAt: null }, data: { deletedAt: new Date() } });
      return updated;
    }).then(async (updated) => {
      if (input.visibility !== undefined || input.showPlaylists !== undefined) await Promise.all(Array.from({ length: 40 }, (_, index) => this.cache?.delete(`social:trending-playlists:${index + 1}`)));
      return updated;
    });
  }
  async relationshipStatus(userId: string, targetId: string) {
    const [following, blockedByMe, blockedByThem] = await Promise.all([this.db.userFollow.findUnique({ where: { followerId_followingId: { followerId: userId, followingId: targetId } }, select: { followerId: true } }), this.db.userBlock.findUnique({ where: { blockerId_blockedId: { blockerId: userId, blockedId: targetId } }, select: { blockerId: true } }), this.db.userBlock.findUnique({ where: { blockerId_blockedId: { blockerId: targetId, blockedId: userId } }, select: { blockerId: true } })]);
    return { isFollowing: Boolean(following), blockedByMe: Boolean(blockedByMe), blockedByThem: Boolean(blockedByThem), isBlocked: Boolean(blockedByMe || blockedByThem) };
  }
  async followStatus(userId: string, targetId: string) {
    await this.assertNotBlocked(userId, targetId);
    const profile = await this.db.userProfile.findUnique({ where: { userId: targetId }, select: { visibility: true } });
    if (!profile || (profile.visibility === 'PRIVATE' && userId !== targetId)) throw new NotFoundException('Profile not found');
    const [following, followersCount, followingCount] = await Promise.all([this.db.userFollow.findUnique({ where: { followerId_followingId: { followerId: userId, followingId: targetId } }, select: { followerId: true } }), this.db.userFollow.count({ where: { followingId: targetId } }), this.db.userFollow.count({ where: { followerId: targetId } })]);
    return { isFollowing: Boolean(following), followersCount, followingCount };
  }
  async follow(userId: string, targetId: string) {
    if (userId === targetId) throw new BadRequestException('You cannot follow yourself');
    await this.assertNotBlocked(userId, targetId);
    const target = await this.db.user.findFirst({ where: { id: targetId, status: 'ACTIVE', deletedAt: null }, select: { id: true, profile: { select: { visibility: true } } } });
    if (!target?.profile) throw new NotFoundException('User not found');
    if (target.profile.visibility === 'PRIVATE') throw new ForbiddenException('This profile is private');
    try {
      await this.db.$transaction(async (tx) => {
        const follow = await tx.userFollow.create({ data: { followerId: userId, followingId: targetId } });
        await enqueueNotification(tx, { recipientId: targetId, actorId: userId, type: 'NEW_FOLLOWER', entityType: 'user', entityId: userId, dedupeKey: `follow:${userId}:${targetId}:${follow.createdAt.toISOString()}` });
      });
    } catch (e) { if ((e as { code?: string })?.code === 'P2002') throw new ConflictException('Already following'); throw e; }
    return { following: true };
  }
  async unfollow(userId: string, targetId: string) { await this.db.userFollow.deleteMany({ where: { followerId: userId, followingId: targetId } }); return { following: false }; }
  async followList(requesterId: string, userId: string, kind: 'followers' | 'following', cursor?: string) {
    await this.assertNotBlocked(requesterId, userId);
    const targetProfile = await this.db.userProfile.findUnique({ where: { userId }, select: { visibility: true } });
    if (!targetProfile || (targetProfile.visibility === 'PRIVATE' && requesterId !== userId)) throw new NotFoundException('Profile not found');
    const where: Prisma.UserFollowWhereInput = kind === 'followers'
      ? { followingId: userId, follower: { is: { profile: { is: { visibility: 'PUBLIC' } } } } }
      : { followerId: userId, following: { is: { profile: { is: { visibility: 'PUBLIC' } } } } };
    const blockedRows = await this.db.userBlock.findMany({ where: { OR: [{ blockerId: requesterId }, { blockedId: requesterId }] }, select: { blockerId: true, blockedId: true } });
    const blockedIds = new Set(blockedRows.flatMap((row) => [row.blockerId, row.blockedId]));
    const rows = await this.db.userFollow.findMany({ where, take: 31, ...(cursor ? { cursor: { followerId_followingId: { followerId: kind === 'followers' ? cursor : userId, followingId: kind === 'followers' ? userId : cursor } }, skip: 1 } : {}), orderBy: kind === 'followers' ? [{ createdAt: 'desc' }, { followerId: 'desc' }] : [{ createdAt: 'desc' }, { followingId: 'desc' }], include: { follower: { select: { id: true, profile: { select: profileSelect } } }, following: { select: { id: true, profile: { select: profileSelect } } } } });
    const people = rows.map((r) => kind === 'followers' ? r.follower : r.following).filter((p) => p?.profile && !blockedIds.has(p.id));
    return { items: people.slice(0, 30), nextCursor: rows.length > 30 ? (kind === 'followers' ? rows[29]?.followerId : rows[29]?.followingId) : null };
  }
  async block(userId: string, targetId: string) {
    if (userId === targetId) throw new BadRequestException('You cannot block yourself');
    const target = await this.db.user.findFirst({ where: { id: targetId, status: 'ACTIVE', deletedAt: null }, select: { id: true } });
    if (!target) throw new NotFoundException('User not found');
    await this.db.$transaction(async (tx) => {
      await tx.userBlock.upsert({ where: { blockerId_blockedId: { blockerId: userId, blockedId: targetId } }, create: { blockerId: userId, blockedId: targetId }, update: {} });
      await tx.userFollow.deleteMany({ where: { OR: [{ followerId: userId, followingId: targetId }, { followerId: targetId, followingId: userId }] } });
      await tx.directChatRequest.deleteMany({ where: { OR: [{ senderId: userId, recipientId: targetId }, { senderId: targetId, recipientId: userId }] } });
      await tx.auditLog.create({ data: { actorUserId: userId, action: 'user.blocked', targetType: 'user', targetId } });
    });
    return { blocked: true };
  }
  async unblock(userId: string, targetId: string) { const result = await this.db.userBlock.deleteMany({ where: { blockerId: userId, blockedId: targetId } }); if (result.count) await this.db.auditLog.create({ data: { actorUserId: userId, action: 'user.unblocked', targetType: 'user', targetId } }); return { blocked: false }; }

  /** خلاصه واکنش‌ها؛ endpoint عمومی فقط آمار را برمی‌گرداند و هویت کاربران را افشا نمی‌کند. */
  async episodeReactionSummary(episodeId: string, viewerId?: string) {
    await this.publicEpisode(episodeId);
    const [groups, mine] = await Promise.all([
      this.db.episodeReaction.groupBy({ by: ['reaction'], where: { episodeId }, _count: { _all: true } }),
      viewerId ? this.db.episodeReaction.findUnique({ where: { userId_episodeId: { userId: viewerId, episodeId } }, select: { reaction: true } }) : null
    ]);
    const counts = { LIKE: 0, LOVE: 0, INSIGHTFUL: 0, LAUGH: 0 };
    for (const row of groups) if (row.reaction in counts) counts[row.reaction as keyof typeof counts] = row._count._all;
    return { counts, total: Object.values(counts).reduce((sum, value) => sum + value, 0), myReaction: mine?.reaction ?? null };
  }

  async setEpisodeReaction(userId: string, episodeId: string, reaction: 'LIKE' | 'LOVE' | 'INSIGHTFUL' | 'LAUGH') {
    await this.publicEpisode(episodeId);
    await this.db.episodeReaction.upsert({
      where: { userId_episodeId: { userId, episodeId } },
      create: { userId, episodeId, reaction },
      update: { reaction }
    });
    return this.episodeReactionSummary(episodeId, userId);
  }

  async clearEpisodeReaction(userId: string, episodeId: string) {
    await this.publicEpisode(episodeId);
    await this.db.episodeReaction.deleteMany({ where: { userId, episodeId } });
    return this.episodeReactionSummary(episodeId, userId);
  }

  async listComments(episodeId: string, viewerId?: string, before?: string) {
    if (before && Number.isNaN(new Date(before).getTime())) throw new BadRequestException('Invalid comment cursor');
    const episode = await this.publicEpisode(episodeId);
    const rows = await this.db.episodeComment.findMany({
      where: { episodeId, parentId: null, deletedAt: null, ...(before ? { createdAt: { lt: new Date(before) } } : {}) },
      take: 50,
      orderBy: [{ timestampSeconds: 'asc' }, { createdAt: 'asc' }],
      include: {
        author: { select: { id: true, profile: { select: { displayName: true, handle: true, avatarKey: true } } } },
        _count: { select: { likes: true, replies: true } },
        likes: viewerId ? { where: { userId: viewerId }, select: { userId: true } } : false,
        replies: {
          where: { deletedAt: null }, take: 3, orderBy: { createdAt: 'asc' },
          include: {
            author: { select: { id: true, profile: { select: { displayName: true, handle: true, avatarKey: true } } } },
            _count: { select: { likes: true, replies: true } }
          }
        }
      }
    });
    return { items: rows.map((r) => ({ ...r, anchorCurrent: r.audioUrlSnapshot === episode.audioUrl && r.audioSourceUpdatedAt?.getTime?.() === episode.sourceUpdatedAt?.getTime?.(), likedByMe: Boolean(r.likes?.length), likes: undefined })), nextCursor: rows.length === 50 ? rows[49]?.createdAt : null };
  }
  async createComment(userId: string, episodeId: string, input: CreateCommentDto) {
    if (!input.body.trim()) throw new BadRequestException('Comment cannot be empty');
    const episode = await this.publicEpisode(episodeId);
    if (episode.durationSeconds !== null && input.timestampSeconds > episode.durationSeconds) throw new BadRequestException('Timestamp exceeds episode duration');
    let parentAuthorId: string | null = null;
    if (input.parentId) {
      const parent = await this.db.episodeComment.findFirst({ where: { id: input.parentId, episodeId, deletedAt: null }, select: { id: true, parentId: true, authorId: true, timestampSeconds: true, audioUrlSnapshot: true, audioSourceUpdatedAt: true } });
      if (!parent || parent.parentId) throw new BadRequestException('Replies can only be one level deep');
      await this.assertNotBlocked(userId, parent.authorId);
      if (parent.audioUrlSnapshot !== episode.audioUrl || parent.audioSourceUpdatedAt?.getTime?.() !== episode.sourceUpdatedAt?.getTime?.()) throw new BadRequestException('The parent comment belongs to an older audio source');
      input.timestampSeconds = parent.timestampSeconds; parentAuthorId = parent.authorId;
    }
    return this.db.$transaction(async (tx) => {
      const comment = await tx.episodeComment.create({ data: { episodeId, authorId: userId, timestampSeconds: input.timestampSeconds, audioUrlSnapshot: episode.audioUrl, audioSourceUpdatedAt: episode.sourceUpdatedAt, body: input.body.trim(), parentId: input.parentId ?? null }, include: { author: { select: { id: true, profile: { select: { displayName: true, handle: true, avatarKey: true } } } } } });
      if (parentAuthorId && parentAuthorId !== userId) await enqueueNotification(tx, { recipientId: parentAuthorId, actorId: userId, type: 'COMMENT_REPLY', entityType: 'comment', entityId: comment.id, dedupeKey: `comment-reply:${comment.id}` });
      return comment;
    });
  }
  async updateComment(userId: string, commentId: string, body: string) {
    if (!body.trim()) throw new BadRequestException('Comment cannot be empty');
    const row = await this.db.episodeComment.findUnique({ where: { id: commentId }, select: { authorId: true, deletedAt: true } });
    if (!row || row.deletedAt) throw new NotFoundException('Comment not found');
    if (row.authorId !== userId) throw new ForbiddenException();
    return this.db.episodeComment.update({ where: { id: commentId }, data: { body: body.trim() }, select: { id: true, body: true, timestampSeconds: true, updatedAt: true } });
  }
  async deleteComment(userId: string, commentId: string) {
    const row = await this.db.episodeComment.findUnique({ where: { id: commentId }, select: { authorId: true, deletedAt: true } });
    if (!row || row.deletedAt) throw new NotFoundException('Comment not found');
    if (row.authorId !== userId) throw new ForbiddenException();
    await this.db.episodeComment.update({ where: { id: commentId }, data: { deletedAt: new Date(), body: '[deleted]' } });
    return { deleted: true };
  }
  async likeComment(userId: string, commentId: string, like: boolean) {
    const comment = await this.db.episodeComment.findFirst({ where: { id: commentId, deletedAt: null, episode: { is: { status: 'PUBLISHED', podcast: { is: { status: 'PUBLISHED', visibility: 'PUBLIC', deletedAt: null } } } } }, select: { id: true, authorId: true } });
    if (!comment) throw new NotFoundException('Comment not found');
    await this.db.$transaction(async (tx) => {
      if (like) {
        await tx.episodeCommentLike.upsert({ where: { commentId_userId: { commentId, userId } }, create: { commentId, userId }, update: {} });
        if (comment.authorId !== userId) await enqueueNotification(tx, { recipientId: comment.authorId, actorId: userId, type: 'COMMENT_LIKE', entityType: 'comment', entityId: commentId, dedupeKey: `comment-like:${commentId}:${userId}` });
      } else {
        await tx.episodeCommentLike.deleteMany({ where: { commentId, userId } });
        if (comment.authorId !== userId) { await tx.notificationOutbox.updateMany({ where: { dedupeKey: `comment-like:${commentId}:${userId}`, status: { in: ['PENDING','RETRY'] } }, data: { status: 'DEAD', lastError: 'Cancelled because the source interaction was removed.' } }); await tx.socialNotification.deleteMany({ where: { recipientId: comment.authorId, actorId: userId, type: 'COMMENT_LIKE', entityType: 'comment', entityId: commentId } }); }
      }
    });
    return { liked: like };
  }
  async listDiscussions(episodeId: string) {
    const episode = await this.publicEpisode(episodeId);
    const rows = await this.db.episodeDiscussion.findMany({ where: { episodeId, deletedAt: null }, take: 50, orderBy: { createdAt: 'desc' }, include: { author: { select: { id: true, profile: { select: { displayName: true, handle: true, avatarKey: true } } } }, _count: { select: { replies: true } }, replies: { where: { parentId: null, deletedAt: null }, take: 3, orderBy: { createdAt: 'asc' }, include: { author: { select: { id: true, profile: { select: { displayName: true, handle: true, avatarKey: true } } } } } } } });
    return rows.map((r) => ({ ...r, anchorCurrent: r.audioUrlSnapshot === episode.audioUrl && r.audioSourceUpdatedAt?.getTime?.() === episode.sourceUpdatedAt?.getTime?.() }));
  }
  async discussionDetail(discussionId: string) {
    const item = await this.db.episodeDiscussion.findFirst({ where: { id: discussionId, deletedAt: null, episode: { is: { status: 'PUBLISHED', podcast: { is: { status: 'PUBLISHED', visibility: 'PUBLIC', deletedAt: null } } } } }, include: { author: { select: { id: true, profile: { select: { displayName: true, handle: true, avatarKey: true } } } }, replies: { where: { parentId: null, deletedAt: null }, take: 50, orderBy: { createdAt: 'asc' }, include: { author: { select: { id: true, profile: { select: { displayName: true, handle: true, avatarKey: true } } } }, children: { where: { deletedAt: null }, take: 20, orderBy: { createdAt: 'asc' }, include: { author: { select: { id: true, profile: { select: { displayName: true, handle: true, avatarKey: true } } } } } } } } } });
    if (!item) throw new NotFoundException('Discussion not found');
    return item;
  }
  async createDiscussion(userId: string, episodeId: string, input: CreateDiscussionDto) {
    if (!input.title.trim() || !input.body.trim()) throw new BadRequestException('Discussion title and body are required');
    const episode = await this.publicEpisode(episodeId);
    if (input.endSeconds !== undefined && input.endSeconds < input.startSeconds) throw new BadRequestException('Discussion end must be after its start');
    if (episode.durationSeconds !== null && (input.startSeconds > episode.durationSeconds || (input.endSeconds ?? 0) > episode.durationSeconds)) throw new BadRequestException('Discussion range exceeds episode duration');
    return this.db.episodeDiscussion.create({ data: { episodeId, authorId: userId, title: input.title.trim(), body: input.body.trim(), startSeconds: input.startSeconds, endSeconds: input.endSeconds ?? null, audioUrlSnapshot: episode.audioUrl, audioSourceUpdatedAt: episode.sourceUpdatedAt } });
  }
  async replyDiscussion(userId: string, discussionId: string, input: CreateDiscussionReplyDto) {
    if (!input.body.trim()) throw new BadRequestException('Reply cannot be empty');
    const discussion = await this.db.episodeDiscussion.findFirst({ where: { id: discussionId, deletedAt: null, episode: { is: { status: 'PUBLISHED', podcast: { is: { status: 'PUBLISHED', visibility: 'PUBLIC', deletedAt: null } } } } }, select: { id: true, authorId: true } });
    if (!discussion) throw new NotFoundException('Discussion not found');
    await this.assertNotBlocked(userId, discussion.authorId);
    if (input.parentId) { const parent = await this.db.discussionReply.findFirst({ where: { id: input.parentId, discussionId, deletedAt: null }, select: { id: true, parentId: true, authorId: true } }); if (!parent || parent.parentId) throw new BadRequestException('Replies can only be one level deep'); await this.assertNotBlocked(userId, parent.authorId); }
    return this.db.$transaction(async (tx) => {
      const reply = await tx.discussionReply.create({ data: { discussionId, authorId: userId, parentId: input.parentId ?? null, body: input.body.trim() } });
      if (discussion.authorId !== userId) await enqueueNotification(tx, { recipientId: discussion.authorId, actorId: userId, type: 'DISCUSSION_REPLY', entityType: 'discussion', entityId: discussionId, dedupeKey: `discussion-reply:${reply.id}` });
      return reply;
    });
  }
  async feed(userId: string, cursor?: string) {
    if (cursor && Number.isNaN(new Date(cursor).getTime())) throw new BadRequestException('Invalid feed cursor');
    const followed = await this.db.userFollow.findMany({ where: { followerId: userId }, select: { followingId: true } });
    const ids = followed.map((x) => x.followingId);
    const blocked = await this.db.userBlock.findMany({ where: { OR: [{ blockerId: userId }, { blockedId: userId }] }, select: { blockerId: true, blockedId: true } });
    const excluded = new Set(blocked.flatMap((b) => [b.blockerId, b.blockedId]));
    const allowed = ids.filter((id: string) => !excluded.has(id));
    const episodes = await this.db.episode.findMany({ where: { status: 'PUBLISHED', publishedAt: { not: null, ...(cursor ? { lt: new Date(cursor) } : {}) }, podcast: { is: { createdByUserId: { in: allowed }, status: 'PUBLISHED', visibility: 'PUBLIC', deletedAt: null, creator: { is: { profile: { is: { showActivity: true } } } } } } }, take: 31, orderBy: { publishedAt: 'desc' }, include: { podcast: { select: { id: true, title: true, slug: true, coverImageUrl: true } } } });
    return { items: episodes.slice(0, 30), nextCursor: episodes.length > 30 ? episodes[29]?.publishedAt : null };
  }
  private async createPostMentions(actorId: string, postId: string | null, body: string, commentId: string | null = null) {
    const handles = [...new Set([...body.matchAll(/@([a-zA-Z0-9_]{3,30})/g)].flatMap((match) => match[1] ? [match[1].toLowerCase()] : []))].slice(0, 20);
    if (!handles.length) return;
    const people = await this.db.user.findMany({ where: { status: 'ACTIVE', deletedAt: null, profile: { is: { handle: { in: handles }, visibility: 'PUBLIC' } } }, select: { id: true, profile: { select: { handle: true } } } });
    const candidates = people.filter((person) => person.id !== actorId);
    if (!candidates.length) return;
    const candidateIds = candidates.map((person) => person.id);
    const blocks = await this.db.userBlock.findMany({ where: { OR: [{ blockerId: actorId, blockedId: { in: candidateIds } }, { blockerId: { in: candidateIds }, blockedId: actorId }] }, select: { blockerId: true, blockedId: true } });
    const blocked = new Set(blocks.flatMap((item) => [item.blockerId, item.blockedId]));
    const eligible = candidates.filter((person) => !blocked.has(person.id));
    if (!eligible.length) return;
    await this.db.$transaction(async (tx) => {
      await tx.socialPostMention.createMany({ data: eligible.map((person) => ({ postId, commentId, actorId, mentionedUserId: person.id })), skipDuplicates: true });
      await tx.notificationOutbox.createMany({ data: eligible.map((person) => ({ eventType: postId ? 'POST_MENTION' : 'COMMENT_MENTION', dedupeKey: `mention:${postId ?? commentId}:${person.id}`, payload: { recipientId: person.id, actorId, type: postId ? 'POST_MENTION' : 'COMMENT_MENTION', entityType: postId ? 'post' : 'post_comment', entityId: postId ?? commentId! } })), skipDuplicates: true });
    });
  }
  private decodePostCursor(cursor?: string): { createdAt: Date; id: string } | undefined {
    if (!cursor) return undefined;
    try {
      const parsed = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8'));
      const createdAt = new Date(parsed.createdAt);
      if (!parsed.id || Number.isNaN(createdAt.getTime())) throw new Error('invalid');
      return { createdAt, id: parsed.id };
    } catch { throw new BadRequestException('Invalid social feed cursor'); }
  }
  private encodePostCursor(item: { id: string; createdAt: Date }) {
    return Buffer.from(JSON.stringify({ id: item.id, createdAt: item.createdAt.toISOString() })).toString('base64url');
  }
  private postInclude(viewerId?: string, repostUserIds: string[] = []) {
    return {
      author: { select: { id: true, profile: { select: { displayName: true, handle: true, avatarKey: true } } } },
      episode: { select: { id: true, title: true, durationSeconds: true, podcast: { select: { id: true, title: true, slug: true, coverImageUrl: true } } } },
      podcast: { select: { id: true, title: true, slug: true, coverImageUrl: true } },
      playlist: { select: { id: true, title: true, slug: true, description: true, userId: true, _count: { select: { items: true } } } },
      _count: { select: { likes: true, reposts: true, comments: true } },
      ...(viewerId ? { likes: { where: { userId: viewerId }, select: { userId: true } }, reposts: { where: { userId: { in: [...new Set([viewerId, ...repostUserIds])] } }, select: { userId: true, comment: true, user: { select: { id: true, profile: { select: { displayName: true, handle: true } } } } } }, saves: { where: { userId: viewerId }, select: { userId: true } } } : {})
    } satisfies Prisma.SocialPostInclude;
  }
  private async visiblePost(postId: string, viewerId: string) {
    const post = await this.db.socialPost.findFirst({ where: { id: postId, deletedAt: null, moderationHiddenAt: null, author: { is: { status: 'ACTIVE', deletedAt: null, OR: [{ id: viewerId }, { profile: { is: { showActivity: true, visibility: 'PUBLIC' } } }] } } }, include: this.postInclude(viewerId) });
    if (!post) throw new NotFoundException('Post not found');
    await this.assertNotBlocked(viewerId, post.authorId);
    if (post.visibility === 'FOLLOWERS' && post.authorId !== viewerId) {
      const relation = await this.db.userFollow.findUnique({ where: { followerId_followingId: { followerId: viewerId, followingId: post.authorId } }, select: { followerId: true } });
      if (!relation) throw new NotFoundException('Post not found');
    }
    return post;
  }
  async createPost(userId: string, input: CreateSocialPostDto) {
    const body = input.body.trim();
    if (!body) throw new BadRequestException('Post body cannot be empty');
    if ([input.episodeId, input.podcastId, input.playlistId].filter(Boolean).length > 1) throw new BadRequestException('Attach only one audio or playlist item per post');
    if (input.timestampSeconds !== undefined && !input.episodeId) throw new BadRequestException('A timestamp requires an attached episode');
    let episode: { id: string; durationSeconds: number | null; podcastId: string } | null = null;
    if (input.episodeId) {
      episode = await this.db.episode.findFirst({ where: { id: input.episodeId, status: 'PUBLISHED', podcast: { is: { status: 'PUBLISHED', visibility: 'PUBLIC', deletedAt: null } } }, select: { id: true, durationSeconds: true, podcastId: true } });
      if (!episode) throw new NotFoundException('Episode not found');
      if (input.timestampSeconds !== undefined && episode.durationSeconds !== null && input.timestampSeconds > episode.durationSeconds) throw new BadRequestException('Timestamp exceeds episode duration');
    } else if (input.podcastId) {
      const podcast = await this.db.podcast.findFirst({ where: { id: input.podcastId, status: 'PUBLISHED', visibility: 'PUBLIC', deletedAt: null }, select: { id: true } });
      if (!podcast) throw new NotFoundException('Podcast not found');
    } else if (input.playlistId) {
      const playlist = await this.db.playlist.findFirst({ where: { id: input.playlistId, userId, visibility: 'PUBLIC' }, select: { id: true } });
      if (!playlist) throw new NotFoundException('Public playlist not found');
    }
    const post = await this.db.socialPost.create({ data: { authorId: userId, body, episodeId: episode?.id ?? null, podcastId: episode?.podcastId ?? input.podcastId ?? null, playlistId: input.playlistId ?? null, activityType: input.playlistId ? 'PLAYLIST_SHARE' : episode ? 'EPISODE_SHARE' : input.podcastId ? 'PODCAST_SHARE' : 'POST', timestampSeconds: input.timestampSeconds ?? null, visibility: input.visibility ?? 'PUBLIC' }, include: this.postInclude(userId) });
    await this.createPostMentions(userId, post.id, body);
    return { ...post, isLiked: false, isReposted: false, isSaved: false };
  }
  async socialFeed(userId: string, cursor?: string) {
    const decoded = this.decodePostCursor(cursor);
    const [following, blocked] = await Promise.all([
      this.db.userFollow.findMany({ where: { followerId: userId }, select: { followingId: true } }),
      this.db.userBlock.findMany({ where: { OR: [{ blockerId: userId }, { blockedId: userId }] }, select: { blockerId: true, blockedId: true } })
    ]);
    const excluded = blocked.flatMap((b) => [b.blockerId, b.blockedId]);
    const followedIds = following.map((x) => x.followingId).filter((id: string) => !excluded.includes(id));
    const authorIds = [...new Set([userId, ...followedIds])];
    // Keep the feed include literal local to this query. The shared helper's
    // conditional return shape was being widened by Prisma's generated types,
    // which erased the nested repost.user payload at this call site.
    const feedInclude = {
      author: { select: { id: true, profile: { select: { displayName: true, handle: true, avatarKey: true } } } },
      episode: { select: { id: true, title: true, durationSeconds: true, podcast: { select: { id: true, title: true, slug: true, coverImageUrl: true } } } },
      podcast: { select: { id: true, title: true, slug: true, coverImageUrl: true } },
      playlist: { select: { id: true, title: true, slug: true, description: true, userId: true, _count: { select: { items: true } } } },
      _count: { select: { likes: true, reposts: true, comments: true } },
      likes: { where: { userId }, select: { userId: true } },
      reposts: {
        where: { userId: { in: [...new Set([userId, ...followedIds])] } },
        select: {
          userId: true,
          comment: true,
          user: { select: { id: true, profile: { select: { displayName: true, handle: true } } } }
        }
      },
      saves: { where: { userId }, select: { userId: true } }
    } as const satisfies Prisma.SocialPostInclude;
    const rows = await this.db.socialPost.findMany({
      where: {
        deletedAt: null, moderationHiddenAt: null,
        OR: [{ authorId: { in: authorIds } }, { reposts: { some: { userId: { in: followedIds } } } }],
        authorId: { notIn: excluded },
        author: { is: { status: 'ACTIVE', deletedAt: null, OR: [{ id: userId }, { profile: { is: { showActivity: true, visibility: 'PUBLIC' } } }] } },
        AND: [
          { OR: [{ visibility: 'PUBLIC' }, { visibility: 'FOLLOWERS', authorId: { in: authorIds } }] },
          ...(decoded ? [{ OR: [
            { createdAt: { lt: decoded.createdAt } },
            { createdAt: decoded.createdAt, id: { lt: decoded.id } }
          ] }] : [])
        ]
      }, take: 21, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], include: feedInclude
    });
    const items = rows.slice(0, 20).map((post) => ({ ...post, isLiked: Boolean(post.likes?.length), isReposted: Boolean(post.reposts?.some((repost) => repost.userId === userId)), repostedBy: (post.reposts ?? []).filter((repost) => repost.userId !== userId).map((repost) => ({ ...repost.user, comment: repost.comment })), isSaved: Boolean(post.saves?.length), likes: undefined, reposts: undefined, saves: undefined }));
    const lastPost = rows[19];
    return { items, nextCursor: lastPost ? this.encodePostCursor(lastPost) : null };
  }
  async profilePosts(viewerId: string | undefined, targetUserId: string, cursor?: string) {
    const profile = await this.db.userProfile.findUnique({ where: { userId: targetUserId }, select: { visibility: true, showActivity: true } });
    if (!profile || profile.visibility === 'PRIVATE' && viewerId !== targetUserId || !profile.showActivity && viewerId !== targetUserId) throw new NotFoundException('Profile activity not found');
    if (viewerId && viewerId !== targetUserId) await this.assertNotBlocked(viewerId, targetUserId);
    if (viewerId !== targetUserId && profile.visibility === 'PRIVATE') throw new NotFoundException('Profile activity not found');
    const decoded = this.decodePostCursor(cursor);
    const rows = await this.db.socialPost.findMany({ where: { authorId: targetUserId, deletedAt: null, moderationHiddenAt: null, ...(viewerId === targetUserId ? {} : { visibility: 'PUBLIC' }), ...(decoded ? { OR: [{ createdAt: { lt: decoded.createdAt } }, { createdAt: decoded.createdAt, id: { lt: decoded.id } }] } : {}) }, take: 21, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], include: this.postInclude(viewerId) });
    const items = rows.slice(0, 20).map((post) => ({ ...post, isLiked: Boolean(post.likes?.length), isReposted: Boolean(post.reposts?.some((x) => x.userId === viewerId)), isSaved: Boolean(post.saves?.length), likes: undefined, reposts: undefined, saves: undefined }));
    const lastPost = rows[19];
    return { items, nextCursor: lastPost ? this.encodePostCursor(lastPost) : null };
  }
  async visiblePostForController(userId: string, postId: string) { const post = await this.visiblePost(postId, userId); return { ...post, isLiked: Boolean(post.likes?.length), isReposted: Boolean(post.reposts?.some((x) => x.userId === userId)), isSaved: Boolean(post.saves?.length), likes: undefined, reposts: undefined, saves: undefined }; }
  async publicProfilePosts(handle: string, cursor?: string) { const profile = await this.db.userProfile.findFirst({ where: { handle: handle.toLowerCase(), visibility: 'PUBLIC', showActivity: true, user: { is: { status: 'ACTIVE', deletedAt: null } } }, select: { userId: true } }); if (!profile) throw new NotFoundException('Profile activity not found'); return this.profilePosts(undefined, profile.userId, cursor); }
  async updatePost(userId: string, postId: string, body: string) {
    const post = await this.db.socialPost.findFirst({ where: { id: postId, authorId: userId, deletedAt: null, moderationHiddenAt: null }, select: { id: true } });
    if (!post) throw new NotFoundException('Post not found');
    if (!body.trim()) throw new BadRequestException('Post body cannot be empty');
    const updated = await this.db.socialPost.update({ where: { id: postId }, data: { body: body.trim() }, include: this.postInclude(userId) });
    await this.db.socialPostMention.deleteMany({ where: { postId } });
    await this.createPostMentions(userId, postId, body);
    return updated;
  }
  async deletePost(userId: string, postId: string) {
    const result = await this.db.socialPost.updateMany({ where: { id: postId, authorId: userId, deletedAt: null, moderationHiddenAt: null }, data: { deletedAt: new Date() } });
    if (!result.count) throw new NotFoundException('Post not found');
    return { deleted: true };
  }
  async togglePostLike(userId: string, postId: string, active: boolean) {
    const post = await this.visiblePost(postId, userId);
    const count = await this.db.$transaction(async (tx) => {
      if (active) {
        await tx.socialPostLike.upsert({ where: { postId_userId: { postId, userId } }, create: { postId, userId }, update: {} });
        if (post.authorId !== userId) await enqueueNotification(tx, { recipientId: post.authorId, actorId: userId, type: 'POST_LIKE', entityType: 'post', entityId: postId, dedupeKey: `post-like:${postId}:${userId}` });
      } else {
        await tx.socialPostLike.deleteMany({ where: { postId, userId } });
        if (post.authorId !== userId) { await tx.notificationOutbox.updateMany({ where: { dedupeKey: `post-like:${postId}:${userId}`, status: { in: ['PENDING','RETRY'] } }, data: { status: 'DEAD', lastError: 'Cancelled because the source interaction was removed.' } }); await tx.socialNotification.deleteMany({ where: { recipientId: post.authorId, actorId: userId, entityType: 'post', entityId: postId, type: 'POST_LIKE' } }); }
      }
      return tx.socialPostLike.count({ where: { postId } });
    });
    return { active, count };
  }
  async togglePostRepost(userId: string, postId: string, active: boolean, comment?: string) {
    const post = await this.visiblePost(postId, userId);
    const count = await this.db.$transaction(async (tx) => {
      if (active) {
        await tx.socialPostRepost.upsert({ where: { postId_userId: { postId, userId } }, create: { postId, userId, comment: comment?.trim() || null }, update: { comment: comment?.trim() || null } });
        if (post.authorId !== userId) await enqueueNotification(tx, { recipientId: post.authorId, actorId: userId, type: 'POST_REPOST', entityType: 'post', entityId: postId, dedupeKey: `post-repost:${postId}:${userId}` });
      } else {
        await tx.socialPostRepost.deleteMany({ where: { postId, userId } });
        if (post.authorId !== userId) { await tx.notificationOutbox.updateMany({ where: { dedupeKey: `post-repost:${postId}:${userId}`, status: { in: ['PENDING','RETRY'] } }, data: { status: 'DEAD', lastError: 'Cancelled because the source interaction was removed.' } }); await tx.socialNotification.deleteMany({ where: { recipientId: post.authorId, actorId: userId, entityType: 'post', entityId: postId, type: 'POST_REPOST' } }); }
      }
      return tx.socialPostRepost.count({ where: { postId } });
    });
    return { active, count };
  }
  async createPostComment(userId: string, postId: string, body: string, parentId?: string) {
    const post = await this.visiblePost(postId, userId);
    if (!body.trim()) throw new BadRequestException('Comment cannot be empty');
    if (parentId) {
      const parent = await this.db.socialPostComment.findFirst({ where: { id: parentId, postId, deletedAt: null }, select: { id: true, parentId: true, authorId: true } });
      if (!parent || parent.parentId) throw new BadRequestException('Replies can only be one level deep');
      await this.assertNotBlocked(userId, parent.authorId);
    }
    const comment = await this.db.$transaction(async (tx) => {
      const created = await tx.socialPostComment.create({ data: { postId, authorId: userId, parentId: parentId ?? null, body: body.trim() }, include: { author: { select: { id: true, profile: { select: { displayName: true, handle: true, avatarKey: true } } } } } });
      if (post.authorId !== userId) await enqueueNotification(tx, { recipientId: post.authorId, actorId: userId, type: 'POST_COMMENT', entityType: 'post', entityId: postId, dedupeKey: `post-comment:${created.id}` });
      return created;
    });
    await this.createPostMentions(userId, null, body, comment.id);
    return { ...comment, myReaction: null, reactionCounts: {} };
  }
  async listPostComments(viewerId: string, postId: string) {
    await this.visiblePost(postId, viewerId);
    const blocks = await this.db.userBlock.findMany({ where: { OR: [{ blockerId: viewerId }, { blockedId: viewerId }] }, select: { blockerId: true, blockedId: true } });
    const blockedIds = [...new Set(blocks.flatMap((x) => [x.blockerId, x.blockedId]))];
    const rows = await this.db.socialPostComment.findMany({ where: { postId, parentId: null, deletedAt: null, moderationHiddenAt: null, authorId: { notIn: blockedIds } }, take: 50, orderBy: { createdAt: 'asc' }, include: { author: { select: { id: true, profile: { select: { displayName: true, handle: true, avatarKey: true } } } }, reactions: { select: { userId: true, reaction: true } }, replies: { where: { deletedAt: null, moderationHiddenAt: null, authorId: { notIn: blockedIds } }, take: 20, orderBy: { createdAt: 'asc' }, include: { author: { select: { id: true, profile: { select: { displayName: true, handle: true, avatarKey: true } } } }, reactions: { select: { userId: true, reaction: true } } } } } });
    return rows.map((row) => ({ ...row, myReaction: row.reactions.find((x) => x.userId === viewerId)?.reaction ?? null, reactionCounts: row.reactions.reduce<Record<string, number>>((acc, x) => ({ ...acc, [x.reaction]: (acc[x.reaction] ?? 0) + 1 }), {}), reactions: undefined, replies: row.replies.map((reply) => ({ ...reply, myReaction: reply.reactions.find((x) => x.userId === viewerId)?.reaction ?? null, reactionCounts: reply.reactions.reduce<Record<string, number>>((acc, x) => ({ ...acc, [x.reaction]: (acc[x.reaction] ?? 0) + 1 }), {}), reactions: undefined })) }));
  }

  async discoverFeed(userId: string, cursor?: string) {
    const decoded = this.decodePostCursor(cursor);
    const blocks = await this.db.userBlock.findMany({ where: { OR: [{ blockerId: userId }, { blockedId: userId }] }, select: { blockerId: true, blockedId: true } });
    const excluded = [...new Set(blocks.flatMap((x) => [x.blockerId, x.blockedId]))];
    const rows = await this.db.socialPost.findMany({
      where: { deletedAt: null, moderationHiddenAt: null, visibility: 'PUBLIC', authorId: { notIn: excluded }, author: { is: { status: 'ACTIVE', deletedAt: null, profile: { is: { visibility: 'PUBLIC', showActivity: true } } } }, ...(decoded ? { OR: [{ createdAt: { lt: decoded.createdAt } }, { createdAt: decoded.createdAt, id: { lt: decoded.id } }] } : {}) },
      take: 21, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], include: this.postInclude(userId)
    });
    const items = rows.slice(0, 20).map((post) => ({ ...post, isLiked: Boolean(post.likes?.length), isReposted: Boolean(post.reposts?.some((x) => x.userId === userId)), isSaved: Boolean(post.saves?.length), likes: undefined, reposts: undefined, saves: undefined }));
    const lastPost = rows[19];
    return { items, nextCursor: lastPost ? this.encodePostCursor(lastPost) : null };
  }
  async savedPosts(userId: string, cursor?: string) {
    const decoded = this.decodePostCursor(cursor);
    const rows = await this.db.socialPostSave.findMany({ where: { userId, ...(decoded ? { OR: [{ createdAt: { lt: decoded.createdAt } }, { createdAt: decoded.createdAt, postId: { lt: decoded.id } }] } : {}) }, take: 21, orderBy: [{ createdAt: 'desc' }, { postId: 'desc' }], select: { postId: true, createdAt: true } });
    const visible = await Promise.all(rows.slice(0, 20).map(async (row) => {
      try {
        const post = await this.visiblePost(row.postId, userId);
        return { ...post, isLiked: Boolean(post.likes?.length), isReposted: Boolean(post.reposts?.some((x) => x.userId === userId)), isSaved: true, likes: undefined, reposts: undefined, saves: undefined };
      } catch { return null; }
    }));
    const items = visible.filter((post): post is NonNullable<typeof post> => post !== null);
    const lastRow = rows[19];
    return { items, nextCursor: lastRow ? this.encodePostCursor({ id: lastRow.postId, createdAt: lastRow.createdAt }) : null };
  }
  async savePost(userId: string, postId: string, active: boolean) {
    await this.visiblePost(postId, userId);
    if (active) await this.db.socialPostSave.upsert({ where: { postId_userId: { postId, userId } }, create: { postId, userId }, update: {} });
    else await this.db.socialPostSave.deleteMany({ where: { postId, userId } });
    return { saved: active };
  }
  async reactToPostComment(userId: string, commentId: string, reaction: 'LIKE'|'LOVE'|'LAUGH'|'INSIGHTFUL' | null) {
    const comment = await this.db.socialPostComment.findFirst({ where: { id: commentId, deletedAt: null, moderationHiddenAt: null, post: { is: { deletedAt: null, moderationHiddenAt: null } } }, select: { id: true, postId: true, authorId: true } });
    if (!comment) throw new NotFoundException('Comment not found');
    await this.visiblePost(comment.postId, userId);
    await this.assertNotBlocked(userId, comment.authorId);
    if (reaction) await this.db.socialPostCommentReaction.upsert({ where: { commentId_userId: { commentId, userId } }, create: { commentId, userId, reaction }, update: { reaction } });
    else await this.db.socialPostCommentReaction.deleteMany({ where: { commentId, userId } });
    const counts = await this.db.socialPostCommentReaction.groupBy({ by: ['reaction'], where: { commentId }, _count: { _all: true } });
    return { myReaction: reaction, counts: Object.fromEntries(counts.map((x) => [x.reaction, x._count._all])) };
  }
  async updatePostComment(userId: string, commentId: string, body: string) {
    if (!body.trim()) throw new BadRequestException('Comment cannot be empty');
    const row = await this.db.socialPostComment.findFirst({ where: { id: commentId, authorId: userId, deletedAt: null, moderationHiddenAt: null }, select: { id: true } });
    if (!row) throw new NotFoundException('Comment not found');
    const updated = await this.db.socialPostComment.update({ where: { id: commentId }, data: { body: body.trim() } });
    await this.db.socialPostMention.deleteMany({ where: { commentId } });
    await this.createPostMentions(userId, null, body, commentId);
    return updated;
  }
  async deletePostComment(userId: string, commentId: string) {
    const row = await this.db.socialPostComment.findFirst({ where: { id: commentId, authorId: userId, deletedAt: null, moderationHiddenAt: null }, select: { id: true } });
    if (!row) throw new NotFoundException('Comment not found');
    await this.db.socialPostComment.update({ where: { id: commentId }, data: { deletedAt: new Date(), body: '[deleted]' } });
    await this.db.socialPostMention.deleteMany({ where: { commentId } });
    return { deleted: true };
  }
  async shareListeningHistory(userId: string, historyId: string, body?: string) {
    const profile = await this.db.userProfile.findUnique({ where: { userId }, select: { shareListeningActivity: true, visibility: true, showActivity: true } });
    if (!profile?.shareListeningActivity) throw new ForbiddenException('Enable explicit listening-activity sharing in privacy settings first');
    if (profile.visibility !== 'PUBLIC' || !profile.showActivity) throw new ForbiddenException('Make your profile activity visible before sharing a listening event');
    const history = await this.db.listeningHistory.findFirst({ where: { id: historyId, userId, episode: { is: { status: 'PUBLISHED', podcast: { is: { status: 'PUBLISHED', visibility: 'PUBLIC', deletedAt: null } } } } }, select: { id: true, episodeId: true, episode: { select: { title: true, durationSeconds: true, podcast: { select: { title: true } } } } } });
    if (!history) throw new NotFoundException('Listening history item not found');
    const safeBody = body?.trim().slice(0, 2000) || `I listened to ${history.episode.title}`;
    const post = await this.db.socialPost.create({ data: { authorId: userId, body: safeBody, episodeId: history.episodeId, activityType: 'LISTENING_ACTIVITY', visibility: 'PUBLIC' }, include: this.postInclude(userId) });
    await this.createPostMentions(userId, post.id, safeBody);
    return { ...post, isLiked: false, isReposted: false, isSaved: false };
  }
  async sharePlaylist(userId: string, playlistId: string, body?: string) {
    return this.createPost(userId, { body: body?.trim() || 'Sharing my playlist', playlistId } as CreateSocialPostDto);
  }
  /**
   * Recommendation endpoints intentionally use only public profiles and explicitly
   * published/public catalogue entities. Private interests are never read as a
   * candidate signal; a user's own interests are used only for that user's feed.
   */
  async recommendedUsers(userId: string, limit = 12) {
    const safeLimit = Math.min(30, Math.max(1, Number.isFinite(limit) ? Math.trunc(limit) : 12));
    const [myInterests, follows, blocks] = await Promise.all([
      this.db.userCategoryInterest.findMany({ where: { userId }, select: { categoryId: true, weight: true } }),
      this.db.userFollow.findMany({ where: { followerId: userId }, select: { followingId: true } }),
      this.db.userBlock.findMany({ where: { OR: [{ blockerId: userId }, { blockedId: userId }] }, select: { blockerId: true, blockedId: true } })
    ]);
    const interestWeights = new Map<string, number>(myInterests.map((x) => [x.categoryId, x.weight]));
    const excluded = [...new Set([userId, ...follows.map((x) => x.followingId), ...blocks.flatMap((x) => [x.blockerId, x.blockedId])])];
    const candidates = await this.db.userProfile.findMany({
      where: { visibility: 'PUBLIC', showInterests: true, handle: { not: null }, userId: { notIn: excluded }, user: { is: { status: 'ACTIVE', deletedAt: null } } },
      take: 200,
      select: { userId: true, displayName: true, handle: true, bio: true, avatarKey: true, user: { select: { _count: { select: { followers: true } }, categoryInterests: { where: { category: { isActive: true } }, select: { categoryId: true, weight: true } } } } }
    });
    const ranked = candidates.map((candidate) => {
      const shared = candidate.user.categoryInterests.filter((interest) => interestWeights.has(interest.categoryId));
      const score = shared.reduce((sum: number, item) => sum + Math.min(10, interestWeights.get(item.categoryId) ?? 1), 0);
      return { user: { id: candidate.userId, displayName: candidate.displayName, handle: candidate.handle, bio: candidate.bio, avatarKey: candidate.avatarKey, followersCount: candidate.user._count.followers }, score, sharedInterests: shared.length, reason: shared.length ? 'SHARED_INTERESTS' : 'COMMUNITY_ACTIVITY' };
    }).sort((a, b) => b.score - a.score || b.user.followersCount - a.user.followersCount).slice(0, safeLimit);
    return { items: ranked, explanation: { algorithm: 'shared-public-interests-v1', signals: ['shared public interest categories', 'public follower count as tie-breaker'], excludedSignals: ['private profile data', 'private listening history', 'private interests', 'messages'], controls: ['profile visibility', 'show interests'] } };
  }

  async recommendedPodcasts(userId: string, limit = 12) {
    const safeLimit = Math.min(30, Math.max(1, Number.isFinite(limit) ? Math.trunc(limit) : 12));
    const [interests, subscriptions] = await Promise.all([
      this.db.userCategoryInterest.findMany({ where: { userId }, select: { categoryId: true, weight: true } }),
      this.db.podcastSubscription.findMany({ where: { userId }, select: { podcastId: true } })
    ]);
    const weights = new Map<string, number>(interests.map((x) => [x.categoryId, x.weight]));
    const subscribed = subscriptions.map((x) => x.podcastId);
    const candidates = await this.db.podcast.findMany({
      where: { status: 'PUBLISHED', visibility: 'PUBLIC', deletedAt: null, id: { notIn: subscribed }, ...(weights.size ? { categories: { some: { categoryId: { in: [...weights.keys()] } } } } : {}) },
      take: 100, orderBy: [{ isFeatured: 'desc' }, { totalEpisodes: 'desc' }, { publishedAt: 'desc' }],
      select: { id: true, title: true, slug: true, author: true, coverImageUrl: true, description: true, totalEpisodes: true, categories: { select: { categoryId: true, category: { select: { name: true, slug: true } } } }, _count: { select: { subscriptions: true } } }
    });
    const items = candidates.map((podcast) => {
      const shared = podcast.categories.filter((c) => weights.has(c.categoryId));
      const score = shared.reduce((sum: number, c) => sum + (weights.get(c.categoryId) ?? 1), 0) + Math.min(5, podcast._count.subscriptions / 20);
      return { ...podcast, score, reason: shared.length ? 'MATCHING_INTERESTS' : 'POPULAR', matchedCategories: shared.map((c) => c.category) };
    }).sort((a, b) => b.score - a.score).slice(0, safeLimit);
    return { items, explanation: { algorithm: 'interest-and-public-popularity-v1', signals: ['your selected interests', 'public subscription count'], excludedSignals: ['other users private data', 'private listening history'], controls: ['edit your interests', 'remove podcast subscriptions'] } };
  }

  async trendingPlaylists(limit = 20) {
    const safeLimit = Math.min(40, Math.max(1, Number.isFinite(limit) ? Math.trunc(limit) : 20));
    const cacheKey = `social:trending-playlists:${safeLimit}`;
    const cached = await this.cache?.get<unknown[]>(cacheKey);
    if (cached) return cached;
    const rows = await this.db.playlist.findMany({
      where: { visibility: 'PUBLIC', user: { is: { status: 'ACTIVE', deletedAt: null, profile: { is: { visibility: 'PUBLIC', showPlaylists: true } } } } },
      take: 100, orderBy: { updatedAt: 'desc' },
      select: { id: true, title: true, slug: true, description: true, updatedAt: true, user: { select: { id: true, profile: { select: { displayName: true, handle: true, avatarKey: true } } } }, _count: { select: { items: true, socialPosts: { where: { visibility: 'PUBLIC', deletedAt: null, moderationHiddenAt: null } } } } }
    });
    const ranked = rows.map((row) => ({ ...row, popularityScore: row._count.items + row._count.socialPosts * 3 }))
      .sort((a, b) => b.popularityScore - a.popularityScore || b.updatedAt.getTime() - a.updatedAt.getTime()).slice(0, safeLimit);
    await this.cache?.set(cacheKey, ranked, 60);
    return ranked;
  }

  async trendingPosts(userId: string, limit = 20) {
    const safeLimit = Math.min(40, Math.max(1, Number.isFinite(limit) ? Math.trunc(limit) : 20));
    const blocks = await this.db.userBlock.findMany({ where: { OR: [{ blockerId: userId }, { blockedId: userId }] }, select: { blockerId: true, blockedId: true } });
    const excluded = [...new Set(blocks.flatMap((x) => [x.blockerId, x.blockedId]))];
    const rows = await this.db.socialPost.findMany({
      where: { visibility: 'PUBLIC', deletedAt: null, moderationHiddenAt: null, authorId: { notIn: excluded }, author: { is: { status: 'ACTIVE', deletedAt: null, profile: { is: { visibility: 'PUBLIC', showActivity: true } } } } },
      take: 100, orderBy: { createdAt: 'desc' }, include: { ...this.postInclude(userId), _count: { select: { likes: true, reposts: true, comments: true } } }
    });
    return rows.map((post) => ({ ...post, popularityScore: post._count.likes + post._count.reposts * 2 + post._count.comments * 2, isLiked: Boolean(post.likes?.length), isReposted: Boolean(post.reposts?.some((x) => x.userId === userId)), isSaved: Boolean(post.saves?.length), likes: undefined, reposts: undefined, saves: undefined }))
      .sort((a, b) => b.popularityScore - a.popularityScore || b.createdAt.getTime() - a.createdAt.getTime()).slice(0, safeLimit);
  }

  async searchSocial(userId: string, query: string, limit = 10) {
    const q = query.trim().slice(0, 80);
    if (q.length < 2) throw new BadRequestException('Search query must contain at least 2 characters');
    const safeLimit = Math.min(20, Math.max(1, Number.isFinite(limit) ? Math.trunc(limit) : 10));
    const blocks = await this.db.userBlock.findMany({ where: { OR: [{ blockerId: userId }, { blockedId: userId }] }, select: { blockerId: true, blockedId: true } });
    const excluded = [...new Set([userId, ...blocks.flatMap((x) => [x.blockerId, x.blockedId])])];
    const [users, groups] = await Promise.all([
      this.db.userProfile.findMany({ where: { visibility: 'PUBLIC', handle: { not: null }, userId: { notIn: excluded }, user: { is: { status: 'ACTIVE', deletedAt: null } }, OR: [{ displayName: { contains: q, mode: 'insensitive' } }, { handle: { contains: q.toLowerCase(), mode: 'insensitive' } }] }, take: safeLimit, select: { userId: true, displayName: true, handle: true, bio: true, avatarKey: true } }),
      this.db.communityGroup.findMany({ where: { visibility: 'PUBLIC', archivedAt: null, OR: [{ name: { contains: q, mode: 'insensitive' } }, { description: { contains: q, mode: 'insensitive' } }] }, take: safeLimit, orderBy: { createdAt: 'desc' }, select: { id: true, slug: true, name: true, description: true, category: { select: { id: true, name: true, slug: true } }, _count: { select: { members: { where: { status: 'ACTIVE' } } } } } })
    ]);
    return { users: users.map((x) => ({ id: x.userId, displayName: x.displayName, handle: x.handle, bio: x.bio, avatarKey: x.avatarKey })), groups };
  }

  async popularCategories() {
    return this.db.category.findMany({ where: { isActive: true }, take: 50, orderBy: [{ sortOrder: 'asc' }, { name: 'asc' }], select: { id: true, name: true, slug: true, description: true, _count: { select: { podcasts: true, groups: { where: { visibility: 'PUBLIC', archivedAt: null } } } } } });
  }

  async notifications(userId: string, unreadOnly = false) { return this.db.socialNotification.findMany({ where: { recipientId: userId, ...(unreadOnly ? { readAt: null } : {}) }, take: 50, orderBy: { createdAt: 'desc' }, include: { actor: { select: { id: true, profile: { select: { displayName: true, handle: true, avatarKey: true } } } } } }); }
  async markNotificationRead(userId: string, id: string) { const result = await this.db.socialNotification.updateMany({ where: { id, recipientId: userId, readAt: null }, data: { readAt: new Date() } }); return { updated: result.count === 1 }; }
  async report(userId: string, input: CreateReportDto) {
    if (input.targetType === 'USER' && input.targetId === userId) throw new BadRequestException('You cannot report yourself');
    const targetExists = input.targetType === 'POST' ? await this.db.socialPost.findFirst({ where: { id: input.targetId, deletedAt: null, moderationHiddenAt: null }, select: { id: true } })
      : input.targetType === 'POST_COMMENT' ? await this.db.socialPostComment.findFirst({ where: { id: input.targetId, deletedAt: null, moderationHiddenAt: null }, select: { id: true } })
      : input.targetType === 'USER'
      ? await this.db.user.findFirst({ where: { id: input.targetId, status: 'ACTIVE', deletedAt: null }, select: { id: true } })
      : input.targetType === 'COMMENT' ? await this.db.episodeComment.findFirst({ where: { id: input.targetId, deletedAt: null }, select: { id: true } })
      : input.targetType === 'DISCUSSION' ? await this.db.episodeDiscussion.findFirst({ where: { id: input.targetId, deletedAt: null }, select: { id: true } })
      : await this.db.discussionReply.findFirst({ where: { id: input.targetId, deletedAt: null }, select: { id: true } });
    if (!targetExists) throw new NotFoundException('Report target not found');
    const existing = await this.db.moderationReport.findFirst({ where: { reporterId: userId, targetType: input.targetType, targetId: input.targetId, status: { in: ['PENDING', 'REVIEWING'] } }, select: { id: true } });
    if (existing) throw new ConflictException('You already have an open report for this item');
    return this.db.$transaction(async (tx) => { const report = await tx.moderationReport.create({ data: { reporterId: userId, targetType: input.targetType, targetId: input.targetId, reason: input.reason.trim(), details: input.details?.trim() || null }, select: { id: true, status: true, createdAt: true } }); await tx.auditLog.create({ data: { actorUserId: userId, action: 'moderation.report_submitted', targetType: input.targetType.toLowerCase(), targetId: input.targetId, metadata: { reportId: report.id, reason: input.reason.trim() } } }); return report; });
  }
}
