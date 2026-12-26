import { Inject, BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { argon2id, hash } from 'argon2';
import type { Prisma } from '../generated/prisma/client';
import { PrismaService } from '../database/prisma.service';
import { validateTypographySettings } from '../catalog/typography-settings';
import { SocialFeatureService } from '../social/social-feature.service';
import type { SocialFeatureKey } from '../social/social-feature.service';

@Injectable()
export class AdminService {
  constructor(
    @Inject(PrismaService) private readonly prisma: PrismaService,
    @Inject(SocialFeatureService) private readonly socialFeaturesService: SocialFeatureService
  ) {}
  async getAdminIdentity(userId: string) {
    const user = await this.prisma.user.findFirst({
      where: { id: userId, status: 'ACTIVE', deletedAt: null },
      select: { id: true, email: true, profile: { select: { displayName: true, handle: true } }, globalRoles: { where: { role: { is: { scope: 'GLOBAL' } } }, select: { role: { select: { key: true, name: true } } } } }
    });
    if (!user) throw new NotFoundException('Administrator account not found');
    const roles = user.globalRoles.map((assignment) => assignment.role.key);
    const grant = await this.prisma.platformSetting.findUnique({ where: { key: 'ui.sectionHeadingAccess' }, select: { value: true } });
    const allowedUserIds = Array.isArray(grant?.value) ? grant.value.filter((id): id is string => typeof id === 'string') : [];
    return { id: user.id, email: user.email, profile: user.profile, roles, canManageAppearance: roles.some((role) => role === 'SUPER_ADMIN' || role === 'PLATFORM_ADMIN') || allowedUserIds.includes(user.id) };
  }
  async overview() {
    const [users, activeUsers, podcasts, publishedPodcasts, episodes, publishedEpisodes, pendingReports, organizations, recentUsers] = await Promise.all([
      this.prisma.user.count({ where: { deletedAt: null } }), this.prisma.user.count({ where: { status: 'ACTIVE', deletedAt: null } }),
      this.prisma.podcast.count({ where: { deletedAt: null } }), this.prisma.podcast.count({ where: { status: 'PUBLISHED', deletedAt: null } }),
      this.prisma.episode.count(), this.prisma.episode.count({ where: { status: 'PUBLISHED' } }),
      this.prisma.moderationReport.count({ where: { status: { in: ['PENDING', 'REVIEWING'] } } }),
      this.prisma.creatorOrganization.count({ where: { deletedAt: null } }),
      this.prisma.user.findMany({ where: { deletedAt: null }, orderBy: { createdAt: 'desc' }, take: 6, select: { id: true, email: true, status: true, createdAt: true, profile: { select: { displayName: true, handle: true } } } })
    ]);
    return { counts: { users, activeUsers, podcasts, publishedPodcasts, episodes, publishedEpisodes, pendingReports, organizations }, recentUsers };
  }
  async listUsers(page = 1, query?: string) {
    const take = 25, skip = (Math.max(1, page) - 1) * take;
    const where = { deletedAt: null, ...(query ? { OR: [{ email: { contains: query, mode: 'insensitive' as const } }, { profile: { is: { displayName: { contains: query, mode: 'insensitive' as const } } } }] } : {}) };
    const [items, total] = await Promise.all([this.prisma.user.findMany({ where, orderBy: { createdAt: 'desc' }, skip, take, select: { id: true, email: true, status: true, emailVerifiedAt: true, lastLoginAt: true, createdAt: true, profile: { select: { displayName: true, handle: true, avatarKey: true } }, globalRoles: { select: { role: { select: { key: true, name: true } } } } } }), this.prisma.user.count({ where })]);
    return { items, page, pageSize: take, total };
  }
  async listPodcastAccounts(page = 1, query?: string) {
    const take = 25, skip = (Math.max(1, page) - 1) * take;
    const normalized = query?.trim();
    const where = {
      deletedAt: null,
      podcastsCreated: { some: { deletedAt: null } },
      ...(normalized ? { OR: [
        { email: { contains: normalized, mode: 'insensitive' as const } },
        { profile: { is: { displayName: { contains: normalized, mode: 'insensitive' as const } } } },
        { podcastsCreated: { some: { title: { contains: normalized, mode: 'insensitive' as const }, deletedAt: null } } }
      ] } : {})
    };
    const [items, total] = await Promise.all([
      this.prisma.user.findMany({
        where,
        orderBy: { updatedAt: 'desc' },
        skip,
        take,
        select: {
          id: true, email: true, status: true, emailVerifiedAt: true, createdAt: true, updatedAt: true,
          profile: { select: { displayName: true, handle: true } },
          podcastsCreated: { where: { deletedAt: null }, select: { id: true, title: true, slug: true } }
        }
      }),
      this.prisma.user.count({ where })
    ]);
    return { items, page, pageSize: take, total };
  }
  async updatePodcastAccount(actorId: string, userId: string, input: { displayName?: string; email?: string; password?: string; status?: 'ACTIVE' | 'SUSPENDED' }) {
    const target = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null, podcastsCreated: { some: { deletedAt: null } } },
      select: { id: true, email: true, emailNormalized: true, status: true, profile: { select: { displayName: true } } }
    });
    if (!target) throw new NotFoundException('Podcast account not found');
    const displayName = input.displayName?.trim();
    const email = input.email?.trim();
    const password = input.password;
    if (!displayName && !email && !password && !input.status) throw new BadRequestException('No account changes were provided');
    if (displayName === '') throw new BadRequestException('Display name cannot be empty');
    if (email === '') throw new BadRequestException('Email cannot be empty');
    const emailNormalized = email?.toLowerCase();
    if (emailNormalized && emailNormalized !== target.emailNormalized) {
      const existing = await this.prisma.user.findUnique({ where: { emailNormalized }, select: { id: true } });
      if (existing && existing.id !== userId) throw new BadRequestException('Email is already in use');
    }
    const data: Prisma.UserUpdateInput = {};
    if (displayName) data.profile = { update: { displayName } };
    if (emailNormalized) data.email = email!;
    if (emailNormalized) data.emailNormalized = emailNormalized;
    if (emailNormalized) data.emailVerifiedAt = new Date();
    if (password) {
      data.passwordHash = await hash(password, { type: argon2id, memoryCost: 19456, timeCost: 2, parallelism: 1 });
      data.passwordChangedAt = new Date();
    }
    if (input.status) data.status = input.status;
    const updated = await this.prisma.$transaction(async (tx) => {
      const item = await tx.user.update({
        where: { id: userId },
        data,
        select: { id: true, email: true, status: true, profile: { select: { displayName: true, handle: true } } }
      });
      if (input.status === 'SUSPENDED') {
        await tx.accountSession.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date(), revokeReason: 'admin_podcast_account_suspension' } });
      }
      await tx.auditLog.create({
        data: {
          actorUserId: actorId,
          action: 'admin.podcast_account_updated',
          targetType: 'podcast_account',
          targetId: userId,
          metadata: {
            changed: {
              displayName: Boolean(displayName),
              email: Boolean(emailNormalized),
              password: Boolean(password),
              status: input.status ?? null
            }
          }
        }
      });
      return item;
    });
    return updated;
  }
  async deletePodcastAccount(actorId: string, userId: string) {
    const target = await this.prisma.user.findFirst({
      where: { id: userId, deletedAt: null, podcastsCreated: { some: { deletedAt: null } } },
      select: { id: true, status: true }
    });
    if (!target) throw new NotFoundException('Podcast account not found');
    await this.prisma.$transaction(async (tx) => {
      await tx.user.update({ where: { id: userId }, data: { status: 'DELETED', deletedAt: new Date() } });
      await tx.accountSession.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date(), revokeReason: 'admin_podcast_account_deleted' } });
      await tx.auditLog.create({
        data: {
          actorUserId: actorId,
          action: 'admin.podcast_account_deleted',
          targetType: 'podcast_account',
          targetId: userId,
          metadata: { previousStatus: target.status }
        }
      });
    });
    return { deleted: true };
  }
  async setUserStatus(actorId: string, userId: string, status: 'ACTIVE' | 'SUSPENDED', reason?: string) {
    if (actorId === userId) throw new BadRequestException('Administrators cannot change their own account status');
    const [actorAssignments, target] = await Promise.all([
      this.prisma.userRole.findMany({
        where: { userId: actorId, role: { is: { scope: 'GLOBAL' } } },
        select: { role: { select: { key: true } } },
      }),
      this.prisma.user.findFirst({
        where: { id: userId, deletedAt: null },
        select: { id: true, status: true, globalRoles: { select: { role: { select: { key: true, scope: true } } } } },
      }),
    ]);
    if (!target) throw new NotFoundException('User not found');
    const actorRoles = new Set(actorAssignments.map((assignment) => assignment.role.key));
    const targetGlobalRoles = new Set(target.globalRoles.filter((assignment) => assignment.role.scope === 'GLOBAL').map((assignment) => assignment.role.key));
    if ((targetGlobalRoles.has('SUPER_ADMIN') || targetGlobalRoles.has('PLATFORM_ADMIN')) && !actorRoles.has('SUPER_ADMIN')) {
      throw new ForbiddenException('Only a Super Admin can change the status of a platform administrator');
    }
    const user = await this.prisma.$transaction(async (tx) => {
      const updated = await tx.user.update({ where: { id: userId }, data: { status }, select: { id: true, email: true, status: true } });
      if (status === 'SUSPENDED') await tx.accountSession.updateMany({ where: { userId, revokedAt: null }, data: { revokedAt: new Date(), revokeReason: 'admin_suspension' } });
      await tx.auditLog.create({ data: { actorUserId: actorId, action: status === 'SUSPENDED' ? 'admin.user_suspended' : 'admin.user_reactivated', targetType: 'user', targetId: userId, metadata: { previousStatus: target.status, reason: reason ?? null } } });
      return updated;
    });
    return user;
  }
  async podcastOptions(query = '') {
    const normalized = query.trim().slice(0, 100);
    return this.prisma.podcast.findMany({
      where: {
        status: 'PUBLISHED', visibility: 'PUBLIC', deletedAt: null,
        episodes: { some: { status: 'PUBLISHED', publishedAt: { lte: new Date() } } },
        ...(normalized ? { OR: [
          { title: { contains: normalized, mode: 'insensitive' as const } },
          { slug: { contains: normalized, mode: 'insensitive' as const } },
          { author: { contains: normalized, mode: 'insensitive' as const } }
        ] } : {})
      },
      orderBy: [{ title: 'asc' }],
      take: 500,
      select: { id: true, title: true, slug: true, coverImageUrl: true, author: true }
    });
  }
  async listPodcasts(page = 1, status?: string) {
    const take = 25, skip = (Math.max(1, page) - 1) * take;
    const where = { deletedAt: null, ...(status && ['DRAFT','PUBLISHED','ARCHIVED'].includes(status) ? { status: status as 'DRAFT'|'PUBLISHED'|'ARCHIVED' } : {}) };
    const [items, total] = await Promise.all([this.prisma.podcast.findMany({ where, orderBy: { updatedAt: 'desc' }, skip, take, select: { id: true, title: true, slug: true, status: true, isFeatured: true, publishedAt: true, createdAt: true, creator: { select: { id: true, email: true, profile: { select: { displayName: true } } } }, _count: { select: { episodes: true } } } }), this.prisma.podcast.count({ where })]);
    return { items, page, pageSize: take, total };
  }
  async moderatePodcast(actorId: string, id: string, status: 'DRAFT'|'PUBLISHED'|'ARCHIVED', reason?: string) {
    const current = await this.prisma.podcast.findFirst({ where: { id, deletedAt: null }, select: { id: true, status: true } });
    if (!current) throw new NotFoundException('Podcast not found');
    return this.prisma.$transaction(async (tx) => {
      const item = await tx.podcast.update({ where: { id }, data: { status, ...(status === 'PUBLISHED' ? { publishedAt: new Date() } : {}) }, select: { id: true, title: true, status: true, publishedAt: true } });
      await tx.auditLog.create({ data: { actorUserId: actorId, action: 'admin.podcast_moderated', targetType: 'podcast', targetId: id, metadata: { previousStatus: current.status, status, reason: reason ?? null } } });
      return item;
    });
  }
  async setFeatured(actorId: string, id: string, featured: boolean) {
    const current = await this.prisma.podcast.findFirst({ where: { id, deletedAt: null }, select: { id: true } });
    if (!current) throw new NotFoundException('Podcast not found');
    const item = await this.prisma.podcast.update({ where: { id }, data: { isFeatured: featured }, select: { id: true, title: true, isFeatured: true } });
    await this.prisma.auditLog.create({ data: { actorUserId: actorId, action: featured ? 'admin.podcast_featured' : 'admin.podcast_unfeatured', targetType: 'podcast', targetId: id } });
    return item;
  }
  async listEpisodes(page = 1, status?: string) {
    const take = 25, skip = (Math.max(1, page) - 1) * take;
    const where = status && ['DRAFT','PUBLISHED','PROCESSING','FAILED'].includes(status) ? { status: status as 'DRAFT'|'PUBLISHED'|'PROCESSING'|'FAILED' } : {};
    const [items, total] = await Promise.all([this.prisma.episode.findMany({ where, orderBy: { updatedAt: 'desc' }, skip, take, select: { id: true, title: true, status: true, publishedAt: true, createdAt: true, podcast: { select: { id: true, title: true } } } }), this.prisma.episode.count({ where })]);
    return { items, page, pageSize: take, total };
  }
  async moderateEpisode(actorId: string, id: string, status: 'DRAFT'|'PUBLISHED'|'FAILED', reason?: string) {
    const current = await this.prisma.episode.findUnique({
      where: { id },
      select: { id:true,status:true,podcastId:true,audioUrl:true,podcast:{select:{status:true,visibility:true,deletedAt:true}} }
    });
    if (!current) throw new NotFoundException('Episode not found');
    if (status === 'PUBLISHED') {
      if (!current.audioUrl) throw new BadRequestException('An audio URL is required before publishing an episode');
      if (current.podcast.deletedAt || current.podcast.status !== 'PUBLISHED' || current.podcast.visibility !== 'PUBLIC') {
        throw new BadRequestException('The podcast must be published and public before episodes can be published');
      }
      if (current.audioUrl.startsWith('/api/v1/catalog/episodes/')) {
        const confirmed = await this.prisma.podcastMediaUpload.findFirst({
          where:{podcastId:current.podcastId,episodeId:id,kind:'episode-audio',usedAt:{not:null}},
          select:{id:true}
        });
        if (!confirmed) throw new BadRequestException('Episode audio must be confirmed by the server before it can be published');
      }
    }
    return this.prisma.$transaction(async (tx) => {
      const item = await tx.episode.update({ where: { id }, data: { status, ...(status === 'PUBLISHED' ? { publishedAt: new Date() } : {}) }, select: { id: true, title: true, status: true } });
      if (current.status !== 'PUBLISHED' && status === 'PUBLISHED') {
        await tx.podcast.update({where:{id:current.podcastId},data:{totalEpisodes:{increment:1}}});
      } else if (current.status === 'PUBLISHED' && status !== 'PUBLISHED') {
        await tx.podcast.update({where:{id:current.podcastId},data:{totalEpisodes:{decrement:1}}});
      }
      await tx.auditLog.create({ data: { actorUserId: actorId, action: 'admin.episode_moderated', targetType: 'episode', targetId: id, metadata: { previousStatus: current.status, status, reason: reason ?? null } } });
      return item;
    });
  }
  async listReports(page = 1, status?: string) {
    const take = 25, skip = (Math.max(1, page) - 1) * take;
    const where = status && ['PENDING','REVIEWING','RESOLVED','DISMISSED'].includes(status) ? { status: status as 'PENDING'|'REVIEWING'|'RESOLVED'|'DISMISSED' } : {};
    const db = this.prisma;
    const [items, total] = await Promise.all([db.moderationReport.findMany({ where, orderBy: { createdAt: 'desc' }, skip, take, include: { reporter: { select: { id: true, email: true, profile: { select: { displayName: true } } } }, moderator: { select: { id: true, email: true } } } }), db.moderationReport.count({ where })]);
    // متن مکالمه فقط در صف گزارش‌های مدیران و فقط برای مکالمه‌ای که صریحاً گزارش شده بارگذاری می‌شود.
    const enriched = await Promise.all(items.map(async (item) => {
      if (item.targetType !== 'CONVERSATION') return item;
      const conversation = await db.directConversation.findUnique({ where: { id: item.targetId }, select: { members: { include: { user: { select: { id: true, profile: { select: { displayName: true } } } } } } } });
      const messages = await db.directMessage.findMany({ where: { conversationId: item.targetId }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 20, select: { id: true, senderId: true, body: true, createdAt: true } });
      return { ...item, conversationContext: { participants: conversation?.members.map((member) => ({ id: member.user.id, displayName: member.user.profile?.displayName ?? 'Listener' })) ?? [], messages: messages.reverse().map((message) => ({ ...message, body: message.body.slice(0, 1200) })) } };
    }));
    return { items: enriched, page, pageSize: take, total };
  }
  async updateReport(actorId: string, id: string, status: 'REVIEWING'|'RESOLVED'|'DISMISSED', resolutionNote?: string) {
    const report = await this.prisma.moderationReport.findUnique({ where: { id }, select: { id: true, status: true } });
    if (!report) throw new NotFoundException('Report not found');
    return this.prisma.$transaction(async (tx) => {
      const item = await tx.moderationReport.update({ where: { id }, data: { status, moderatorId: actorId, resolutionNote: resolutionNote?.trim() || null, reviewedAt: status === 'REVIEWING' ? null : new Date() } });
      await tx.auditLog.create({ data: { actorUserId: actorId, action: 'admin.report_updated', targetType: 'moderation_report', targetId: id, metadata: { previousStatus: report.status, status, resolutionNote: resolutionNote ?? null } } });
      return item;
    });
  }
  async moderateSocialPost(actorId: string, postId: string, action: 'HIDE'|'RESTORE', reason?: string) {
    const db = this.prisma;
    const post = await db.socialPost.findUnique({ where: { id: postId }, select: { id: true, moderationHiddenAt: true } });
    if (!post) throw new NotFoundException('Social post not found');
    const moderationHiddenAt = action === 'HIDE' ? (post.moderationHiddenAt ?? new Date()) : null;
    const updated = await db.socialPost.update({ where: { id: postId }, data: { moderationHiddenAt }, select: { id: true, moderationHiddenAt: true } });
    await this.prisma.auditLog.create({ data: { actorUserId: actorId, action: action === 'HIDE' ? 'moderation.social_post_hidden' : 'moderation.social_post_restored', targetType: 'social_post', targetId: postId, metadata: { reason: reason?.trim() || null } } });
    return updated;
  }
  async moderateSocialPostComment(actorId: string, commentId: string, action: 'HIDE'|'RESTORE', reason?: string) {
    const db = this.prisma;
    const comment = await db.socialPostComment.findUnique({ where: { id: commentId }, select: { id: true, moderationHiddenAt: true } });
    if (!comment) throw new NotFoundException('Social post comment not found');
    const moderationHiddenAt = action === 'HIDE' ? (comment.moderationHiddenAt ?? new Date()) : null;
    const updated = await db.socialPostComment.update({ where: { id: commentId }, data: { moderationHiddenAt }, select: { id: true, moderationHiddenAt: true } });
    await this.prisma.auditLog.create({ data: { actorUserId: actorId, action: action === 'HIDE' ? 'moderation.social_comment_hidden' : 'moderation.social_comment_restored', targetType: 'social_post_comment', targetId: commentId, metadata: { reason: reason?.trim() || null } } });
    return updated;
  }
  async auditLogs(page = 1) {
    const take = 50, skip = (Math.max(1, page) - 1) * take;
    const [items, total] = await Promise.all([this.prisma.auditLog.findMany({ where: { OR: [{ action: { startsWith: 'admin.' } }, { action: { startsWith: 'moderation.' } }, { action: { startsWith: 'group.' } }] }, orderBy: { createdAt: 'desc' }, skip, take, select: { id: true, action: true, targetType: true, targetId: true, metadata: true, createdAt: true, actor: { select: { id: true, email: true, profile: { select: { displayName: true } } } } } }), this.prisma.auditLog.count({ where: { OR: [{ action: { startsWith: 'admin.' } }, { action: { startsWith: 'moderation.' } }, { action: { startsWith: 'group.' } }] } })]);
    return { items, page, pageSize: take, total };
  }
  async settings(userId: string) {
    const assignments = await this.prisma.userRole.findMany({ where: { userId, role: { scope: 'GLOBAL' } }, select: { role: { select: { key: true } } } });
    const roles = new Set(assignments.map((item) => item.role.key));
    const isAdmin = roles.has('SUPER_ADMIN');
    return this.prisma.platformSetting.findMany({ where: isAdmin ? {} : { key: 'ui.sectionHeading' }, orderBy: { key: 'asc' } });
  }
  async socialFeatures() {
    return this.socialFeaturesService.allStatus();
  }
  async networkResilience() {
    const setting = await this.prisma.platformSetting.findUnique({ where: { key: 'network.resilience.mode' } });
    const mode = setting?.value === 'RESILIENT' || setting?.value === 'ISOLATED' ? setting.value : 'NORMAL';
    return { mode, updatedAt: setting?.updatedAt?.toISOString() ?? null, updatedBy: setting?.updatedBy ?? null };
  }
  async updateNetworkResilience(actorId: string, mode: 'NORMAL' | 'RESILIENT' | 'ISOLATED', reason?: string) {
    const current = await this.networkResilience();
    await this.prisma.platformSetting.upsert({
      where: { key: 'network.resilience.mode' },
      create: { key: 'network.resilience.mode', value: mode as never, updatedBy: actorId },
      update: { value: mode as never, updatedBy: actorId }
    });
    await this.prisma.auditLog.create({
      data: {
        actorUserId: actorId,
        action: 'admin.network_resilience_updated',
        targetType: 'platform_setting',
        targetId: 'network.resilience.mode',
        metadata: { previous: current.mode, current: mode, reason: reason?.trim() || null }
      }
    });
    return this.networkResilience();
  }
  async updateSocialFeature(actorId: string, input: { key: string; enabled: boolean; reason?: string; unavailable?: unknown; confirm?: boolean }) {
    const master = input.key === 'social.interactions.enabled';
    const match = master ? null : /^social\.([a-z_]+)\.enabled$/.exec(input.key);
    if (!master && (!match?.[1] || !Object.prototype.hasOwnProperty.call(await this.socialFeatureKeys(), match[1]))) {
      throw new BadRequestException('Unsupported social feature key');
    }
    if (!input.enabled && !master && !input.confirm) {
      throw new BadRequestException('Confirm is required when disabling a social feature');
    }
    const key = master ? 'social.interactions.enabled' : input.key;
    const current = await this.prisma.platformSetting.findUnique({ where: { key }, select: { value: true } });
    const previous = typeof current?.value === 'boolean' ? current.value : true;
    if (previous === input.enabled && master) {
      // Master switch has no separate state change; unavailable settings may still be updated below.
    }
    await this.prisma.platformSetting.upsert({
      where: { key },
      create: { key, value: input.enabled as never, updatedBy: actorId },
      update: { value: input.enabled as never, updatedBy: actorId }
    });
    if (!master && input.unavailable && typeof input.unavailable === 'object') {
      const unavailableKey = input.key.replace(/\.enabled$/, '.unavailable');
      await this.prisma.platformSetting.upsert({
        where: { key: unavailableKey },
        create: { key: unavailableKey, value: input.unavailable as never, updatedBy: actorId },
        update: { value: input.unavailable as never, updatedBy: actorId }
      });
    }
    await this.prisma.auditLog.create({
      data: {
        actorUserId: actorId,
        action: 'admin.social_feature_updated',
        targetType: 'platform_setting',
        targetId: key,
        metadata: { previous, current: input.enabled, reason: input.reason?.trim() || null }
      }
    });
    this.socialFeaturesService.invalidate();
    return this.socialFeaturesService.allStatus();
  }
  private async socialFeatureKeys(): Promise<Record<string, boolean>> {
    const all = await this.socialFeaturesService.allStatus();
    return Object.fromEntries(all.features.map((item) => [item.key, true]));
  }
  async sectionHeadingAccess() {
    const [grant, users] = await Promise.all([
      this.prisma.platformSetting.findUnique({ where: { key: 'ui.sectionHeadingAccess' }, select: { value: true } }),
      this.prisma.user.findMany({ where: { status: 'ACTIVE', deletedAt: null, globalRoles: { none: { role: { is: { key: { in: ['SUPER_ADMIN', 'PLATFORM_ADMIN'] }, scope: 'GLOBAL' } } } } }, orderBy: { createdAt: 'desc' }, take: 200, select: { id: true, email: true, profile: { select: { displayName: true } } } })
    ]);
    const userIds = Array.isArray(grant?.value) ? [...new Set(grant.value.filter((id): id is string => typeof id === 'string'))] : [];
    return { userIds, users };
  }
  async updateSectionHeadingAccess(actorId: string, userIds: string[]) {
    const validIds = [...new Set(userIds.filter((id) => typeof id === 'string' && id.length > 0))].slice(0, 200);
    const eligible = await this.prisma.user.findMany({ where: { id: { in: validIds }, status: 'ACTIVE', deletedAt: null, globalRoles: { none: { role: { is: { key: { in: ['SUPER_ADMIN', 'PLATFORM_ADMIN'] }, scope: 'GLOBAL' } } } } }, select: { id: true } });
    const safeIds = eligible.map((user) => user.id);
    await this.prisma.platformSetting.upsert({ where: { key: 'ui.sectionHeadingAccess' }, create: { key: 'ui.sectionHeadingAccess', value: safeIds as never, updatedBy: actorId }, update: { value: safeIds as never, updatedBy: actorId } });
    await this.prisma.auditLog.create({ data: { actorUserId: actorId, action: 'admin.section_heading_access_updated', targetType: 'platform_setting', targetId: 'ui.sectionHeadingAccess', metadata: { grantedUserCount: safeIds.length } } });
    return { userIds: safeIds };
  }
  async updateSetting(actorId: string, key: string, value: unknown) {
    if (!/^[a-z][a-zA-Z0-9_.-]{1,119}$/.test(key)) throw new BadRequestException('Invalid setting key');
    const assignments = await this.prisma.userRole.findMany({ where: { userId: actorId, role: { scope: 'GLOBAL' } }, select: { role: { select: { key: true } } } });
    const roles = new Set(assignments.map((item) => item.role.key));
    if (!roles.has('SUPER_ADMIN') && !roles.has('PLATFORM_ADMIN')) {
      const grant = await this.prisma.platformSetting.findUnique({ where: { key: 'ui.sectionHeadingAccess' }, select: { value: true } });
      const allowedUserIds = Array.isArray(grant?.value) ? grant.value.filter((id): id is string => typeof id === 'string') : [];
      if (!['ui.sectionHeading', 'ui.pageSections'].includes(key) || !allowedUserIds.includes(actorId)) throw new ForbiddenException('You cannot update this platform setting');
    } else if (roles.has('PLATFORM_ADMIN') && !roles.has('SUPER_ADMIN') && !['ui.sectionHeading', 'ui.pageSections', 'ui.typography'].includes(key) && !key.startsWith('social.') && key !== 'network.resilience.mode') {
      throw new ForbiddenException('Platform administrators can only update appearance settings');
    }
    if (key === 'ui.typography') value = validateTypographySettings(value);
    if (key === 'ui.pageSections') {
      const record = value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
      if (!roles.has('SUPER_ADMIN') && !roles.has('PLATFORM_ADMIN')) {
        const widgets = record.communityWidgets && typeof record.communityWidgets === 'object' && !Array.isArray(record.communityWidgets)
          ? record.communityWidgets as Record<string, unknown>
          : {};
        const onlineUsers = widgets.onlineUsers && typeof widgets.onlineUsers === 'object' && !Array.isArray(widgets.onlineUsers)
          ? widgets.onlineUsers as Record<string, unknown>
          : {};
        const current = await this.prisma.platformSetting.findUnique({ where: { key }, select: { value: true } });
        const currentValue = current?.value && typeof current.value === 'object' && !Array.isArray(current.value)
          ? current.value as Record<string, unknown>
          : {};
        const currentWidgets = currentValue.communityWidgets && typeof currentValue.communityWidgets === 'object' && !Array.isArray(currentValue.communityWidgets)
          ? currentValue.communityWidgets as Record<string, unknown>
          : {};
        const currentOnlineUsers = currentWidgets.onlineUsers && typeof currentWidgets.onlineUsers === 'object' && !Array.isArray(currentWidgets.onlineUsers)
          ? currentWidgets.onlineUsers as Record<string, unknown>
          : {};
        const currentEnabled = typeof currentOnlineUsers.enabled === 'boolean' ? currentOnlineUsers.enabled : false;
        if (typeof onlineUsers.enabled !== 'boolean' || onlineUsers.enabled !== currentEnabled) {
          throw new ForbiddenException('Only a platform administrator can change online user visibility');
        }
      }
      const allowedPages = new Set(['home','explore','library','profile','community','groups','messages','dashboard','studio','search','podcasts','episodes','playlists','creators']);
      const normalizeSection = (input: unknown, defaultPosition: 'top'|'after-hero'|'bottom') => {
        const item = input && typeof input === 'object' && !Array.isArray(input) ? input as Record<string, unknown> : {};
        if (typeof item.enabled !== 'boolean') throw new BadRequestException('Section enabled must be boolean');
        if (!Array.isArray(item.pages) || item.pages.some((page) => typeof page !== 'string' || !allowedPages.has(page))) throw new BadRequestException('Invalid page section destinations');
        const position = item.position ?? defaultPosition;
        if (!['top','after-hero','bottom'].includes(String(position))) throw new BadRequestException('Invalid page section position');
        if (position === 'after-hero' && item.pages.some((page) => page !== 'home')) throw new BadRequestException('After-hero placement is only supported on the home page');
        return { enabled: item.enabled, pages: [...new Set(item.pages as string[])].slice(0, 14), position };
      };
      value = {
        ranking: normalizeSection(record.ranking, 'after-hero'),
        latest: normalizeSection(record.latest, 'bottom'),
        latestLimit: typeof record.latestLimit === 'number' ? Math.max(4, Math.min(20, Math.floor(record.latestLimit))) : 10,
        latestIntervalMs: typeof record.latestIntervalMs === 'number' ? Math.max(3000, Math.min(20000, Math.floor(record.latestIntervalMs))) : 6000,
        autoRotate: record.autoRotate === true,
        communityWidgets: (() => {
          const widgets = record.communityWidgets && typeof record.communityWidgets === 'object' && !Array.isArray(record.communityWidgets) ? record.communityWidgets as Record<string, unknown> : {};
          const normalizeWidget = (key: string, fallback: { enabled: boolean; pages: string[]; position: string; limit: number; cardStyle: string }) => {
            const item = widgets[key] && typeof widgets[key] === 'object' && !Array.isArray(widgets[key]) ? widgets[key] as Record<string, unknown> : {};
            const pages = Array.isArray(item.pages) ? [...new Set(item.pages.filter((page): page is string => typeof page === 'string' && ['home','explore','community'].includes(page)))].slice(0, 3) : fallback.pages;
            let position = ['top','after-hero','bottom'].includes(String(item.position)) ? String(item.position) : fallback.position;
            if (position === 'after-hero' && pages.some((page) => page !== 'home')) position = 'top';
            const cardStyle = ['compact','comfortable','detailed'].includes(String(item.cardStyle)) ? String(item.cardStyle) : fallback.cardStyle;
            return { enabled: typeof item.enabled === 'boolean' ? item.enabled : fallback.enabled, pages, position, limit: typeof item.limit === 'number' ? Math.max(3, Math.min(20, Math.floor(item.limit))) : fallback.limit, cardStyle };
          };
          return {
            onlineUsers: normalizeWidget('onlineUsers', { enabled: false, pages: ['community'], position: 'top', limit: 8, cardStyle: 'compact' }),
            activeUsers: normalizeWidget('activeUsers', { enabled: false, pages: ['explore'], position: 'bottom', limit: 8, cardStyle: 'compact' }),
            recentDiscussions: normalizeWidget('recentDiscussions', { enabled: true, pages: ['community'], position: 'bottom', limit: 6, cardStyle: 'comfortable' })
          };
        })()
      };
    }
    if (key === 'ui.sectionHeading') {
      const record = value && typeof value === 'object' && !Array.isArray(value) ? value as Record<string, unknown> : {};
      const style = record.style;
      if (typeof style !== 'string' || !['minimal', 'underline', 'glass', 'editorial', 'marker'].includes(style)) throw new BadRequestException('Unsupported section heading style');
      value = { style };
    }
    const setting = await this.prisma.platformSetting.upsert({ where: { key }, create: { key, value: value as never, updatedBy: actorId }, update: { value: value as never, updatedBy: actorId } });
    await this.prisma.auditLog.create({ data: { actorUserId: actorId, action: 'admin.setting_updated', targetType: 'platform_setting', targetId: key } });
    return setting;
  }
}
