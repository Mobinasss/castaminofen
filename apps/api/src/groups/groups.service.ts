import { Inject, BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { createHash, randomBytes } from 'node:crypto';
import { PrismaService } from '../database/prisma.service';
import type { Prisma } from '../generated/prisma/client';
import type { CreateGroupDto, CreateGroupInviteDto, UpdateGroupDto } from './groups.dto';

@Injectable()
export class GroupsService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}
  private get db(): PrismaService { return this.prisma; }
  private async groupAccess(userId: string, groupId: string, roles?: Array<'OWNER' | 'ADMIN' | 'MODERATOR' | 'MEMBER'>, client: PrismaService | Prisma.TransactionClient = this.db) {
    const group = await client.communityGroup.findFirst({ where: { id: groupId, archivedAt: null }, include: { members: { where: { userId, status: 'ACTIVE' }, select: { role: true } }, category: { select: { id: true, name: true, slug: true } } } });
    if (!group || (group.visibility === 'PRIVATE' && !group.members.length)) throw new NotFoundException('Group not found');
    const membership = group.members[0];
    if (roles && (!membership || !roles.includes(membership.role))) throw new ForbiddenException('Insufficient group permissions');
    return { group, membership };
  }
  async publicPodcastGroup(podcastId: string) { const group = await this.db.communityGroup.findFirst({ where: { podcastId, visibility: 'PUBLIC', archivedAt: null }, select: { id: true, name: true, slug: true, _count: { select: { members: { where: { status: 'ACTIVE' } } } } } }); return group; }
  async discover(userId: string, cursor?: string, categoryId?: string) {
    let decoded: { createdAt: Date; id: string } | undefined;
    if (cursor) { try { const value = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')); const createdAt = new Date(value.createdAt); if (!value.id || Number.isNaN(createdAt.getTime())) throw new Error('invalid cursor'); decoded = { createdAt, id: value.id }; } catch { throw new BadRequestException('Invalid group cursor'); } }
    const rows = await this.db.communityGroup.findMany({
      where: { visibility: 'PUBLIC', archivedAt: null, ...(categoryId ? { categoryId } : {}), ...(decoded ? { OR: [{ createdAt: { lt: decoded.createdAt } }, { createdAt: decoded.createdAt, id: { lt: decoded.id } }] } : {}) },
      take: 31, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      include: { _count: { select: { members: { where: { status: 'ACTIVE' } }, posts: { where: { deletedAt: null, hiddenAt: null } } } }, members: { where: { userId, status: 'ACTIVE' }, select: { role: true } }, podcast: { select: { id: true, title: true, slug: true, coverImageUrl: true } }, category: { select: { id: true, name: true, slug: true } } }
    });
    const items = rows.slice(0,30).map((g) => ({ id: g.id, slug: g.slug, name: g.name, description: g.description, coverImageUrl: g.coverImageUrl, visibility: g.visibility, podcastId: g.podcastId, podcast: g.podcast, category: g.category, createdAt: g.createdAt, _count: g._count, isMember: !!g.members.length, myRole: g.members[0]?.role ?? null }));
    const last = items[items.length - 1];
    return { items, nextCursor: rows.length > 30 && last ? Buffer.from(JSON.stringify({ createdAt: last.createdAt.toISOString(), id: last.id })).toString('base64url') : null };
  }
  async mine(userId: string) {
    const rows = await this.db.communityGroup.findMany({ where: { archivedAt: null, members: { some: { userId, status: 'ACTIVE' } } }, orderBy: { updatedAt: 'desc' }, take: 100, include: { _count: { select: { members: { where: { status: 'ACTIVE' } }, posts: { where: { deletedAt: null, hiddenAt: null } } } }, members: { where: { userId }, select: { role: true } }, podcast: { select: { id: true, title: true, slug: true, coverImageUrl: true } }, category: { select: { id: true, name: true, slug: true } } } });
    return rows.map((g) => ({ id: g.id, slug: g.slug, name: g.name, description: g.description, coverImageUrl: g.coverImageUrl, visibility: g.visibility, podcastId: g.podcastId, podcast: g.podcast, category: g.category, createdAt: g.createdAt, _count: g._count, myRole: g.members[0]?.role }));
  }
  async create(userId: string, input: CreateGroupDto) {
    const name = input.name.trim(); if (!name) throw new BadRequestException('Group name is required');
    if (input.categoryId) { const category = await this.db.category.findFirst({ where: { id: input.categoryId, isActive: true }, select: { id: true } }); if (!category) throw new NotFoundException('Category not found'); }
    if (input.podcastId) { const podcast = await this.db.podcast.findFirst({ where: { id: input.podcastId, status: 'PUBLISHED', visibility: 'PUBLIC', deletedAt: null }, select: { id: true } }); if (!podcast) throw new NotFoundException('Podcast not found'); const linked = await this.db.communityGroup.findUnique({ where: { podcastId: input.podcastId }, select: { id: true } }); if (linked) throw new ConflictException('A community group already exists for this podcast'); }
    const slugBase = name.toLowerCase().normalize('NFKD').replace(/[^a-z0-9؀-ۿ]+/g,'-').replace(/^-|-$/g,'').slice(0,70) || 'group';
    const slug = `${slugBase}-${randomBytes(4).toString('hex')}`;
    try { return await this.db.$transaction(async (tx) => { const group = await tx.communityGroup.create({ data: { slug, name, description: input.description?.trim() ?? null, rules: input.rules?.trim() ?? null, visibility: input.visibility ?? 'PUBLIC', ownerId: userId, podcastId: input.podcastId ?? null, categoryId: input.categoryId ?? null } }); await tx.communityGroupMember.create({ data: { groupId: group.id, userId, role: 'OWNER' } }); return group; }); }
    catch (error: unknown) { if (input.podcastId && typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002') throw new ConflictException('A community group already exists for this podcast'); throw error; }
  }
  async detail(userId: string, groupId: string) {
    const { group, membership } = await this.groupAccess(userId, groupId);
    const latestPosts = (membership || group.visibility === 'PUBLIC') ? await this.db.communityGroupPost.findMany({
      where: { groupId, deletedAt: null, hiddenAt: null },
      take: 30,
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      include: {
        author: { select: { id: true, profile: { select: { displayName: true, handle: true, avatarKey: true } } } },
        _count: { select: { comments: { where: { deletedAt: null, hiddenAt: null } } } },
        comments: {
          where: { parentId: null, deletedAt: null, hiddenAt: null }, take: 8, orderBy: { createdAt: 'asc' },
          include: {
            author: { select: { id: true, profile: { select: { displayName: true, handle: true, avatarKey: true } } } },
            replies: { where: { deletedAt: null, hiddenAt: null }, take: 4, orderBy: { createdAt: 'asc' }, include: { author: { select: { id: true, profile: { select: { displayName: true, handle: true, avatarKey: true } } } } } }
          }
        }
      }
    }) : [];
    const [membersCount, postsCount] = await Promise.all([
      this.db.communityGroupMember.count({ where: { groupId, status: 'ACTIVE' } }),
      this.db.communityGroupPost.count({ where: { groupId, deletedAt: null, hiddenAt: null } })
    ]);
    return { group: { id: group.id, slug: group.slug, name: group.name, description: group.description, rules: group.rules, coverImageUrl: group.coverImageUrl, visibility: group.visibility, podcastId: group.podcastId, category: group.category, createdAt: group.createdAt, updatedAt: group.updatedAt }, membership: membership ?? null, membersCount, postsCount, posts: latestPosts };
  }
  async join(userId: string, groupId: string) {
    return this.db.$transaction(async (tx) => {
      const group = await tx.communityGroup.findFirst({ where: { id: groupId, archivedAt: null }, select: { id: true, visibility: true } });
      if (!group) throw new NotFoundException('Group not found');
      if (group.visibility === 'PRIVATE') throw new ForbiddenException('A valid invitation is required');
      const current = await tx.communityGroupMember.findUnique({ where: { groupId_userId: { groupId, userId } } });
      if (current?.status === 'BANNED') throw new ForbiddenException('You cannot join this group');
      if (current?.status === 'ACTIVE') return { joined: true, alreadyMember: true };
      const created = await tx.communityGroupMember.createMany({ data: [{ groupId, userId, role: 'MEMBER', status: 'ACTIVE' }], skipDuplicates: true });
      if (created.count === 0) { const latest = await tx.communityGroupMember.findUnique({ where: { groupId_userId: { groupId, userId } } }); if (latest?.status === 'BANNED') throw new ForbiddenException('You cannot join this group'); return { joined: latest?.status === 'ACTIVE', alreadyMember: latest?.status === 'ACTIVE' }; }
      return { joined: true };
    });
  }
  async leave(userId: string, groupId: string) {
    return this.db.$transaction(async (tx) => {
      const member = await tx.communityGroupMember.findUnique({ where: { groupId_userId: { groupId, userId } } });
      if (!member || member.status !== 'ACTIVE') return { left: true };
      if (member.role === 'OWNER') throw new ConflictException('Transfer ownership or archive the group before leaving');
      await tx.communityGroupMember.delete({ where: { groupId_userId: { groupId, userId } } });
      return { left: true };
    });
  }
  async archive(userId: string, groupId: string) {
    return this.db.$transaction(async (tx) => {
      await this.groupAccess(userId, groupId, ['OWNER'], tx);
      await tx.communityGroup.update({ where: { id: groupId }, data: { archivedAt: new Date() } });
      await tx.auditLog.create({ data: { actorUserId: userId, action: 'group.archived', targetType: 'community_group', targetId: groupId } });
      return { archived: true };
    });
  }
  async update(userId: string, groupId: string, input: UpdateGroupDto) {
    if (input.name !== undefined && input.name.trim().length < 3) throw new BadRequestException('Group name must contain at least 3 characters');
    if (input.categoryId !== undefined) { const category = await this.db.category.findFirst({ where: { id: input.categoryId, isActive: true }, select: { id: true } }); if (!category) throw new NotFoundException('Category not found'); }
    return this.db.$transaction(async (tx) => {
      await this.groupAccess(userId, groupId, ['OWNER','ADMIN'], tx);
      return tx.communityGroup.update({ where: { id: groupId }, data: { ...(input.name !== undefined ? { name: input.name.trim() } : {}), ...(input.description !== undefined ? { description: input.description.trim() } : {}), ...(input.rules !== undefined ? { rules: input.rules.trim() } : {}), ...(input.visibility !== undefined ? { visibility: input.visibility } : {}), ...(input.categoryId !== undefined ? { categoryId: input.categoryId } : {}) } });
    });
  }
  async members(userId: string, groupId: string) {
    return this.db.$transaction(async (tx) => {
      await this.groupAccess(userId, groupId, undefined, tx);
      return tx.communityGroupMember.findMany({ where: { groupId, status: 'ACTIVE' }, take: 200, orderBy: [{ role: 'asc' }, { joinedAt: 'asc' }], include: { user: { select: { id: true, profile: { select: { displayName: true, handle: true, avatarKey: true } } } } } });
    });
  }
  async setRole(actorId: string, groupId: string, targetId: string, role: 'ADMIN' | 'MODERATOR' | 'MEMBER') {
    return this.db.$transaction(async (tx) => {
      const { membership } = await this.groupAccess(actorId, groupId, ['OWNER','ADMIN'], tx);
      if (!membership) throw new ForbiddenException('Group membership required');
      const target = await tx.communityGroupMember.findUnique({ where: { groupId_userId: { groupId, userId: targetId } } });
      if (!target || target.status !== 'ACTIVE') throw new NotFoundException('Member not found');
      if (target.role === 'OWNER' || (membership.role === 'ADMIN' && target.role === 'ADMIN')) throw new ForbiddenException('Cannot change this member role');
      if (membership.role !== 'OWNER' && role === 'ADMIN') throw new ForbiddenException('Only the owner can appoint administrators');
      await tx.communityGroupMember.update({ where: { groupId_userId: { groupId, userId: targetId } }, data: { role } });
      await tx.auditLog.create({ data: { actorUserId: actorId, action: 'group.member_role_changed', targetType: 'community_group_member', targetId: `${groupId}:${targetId}`, metadata: { role } } });
      return { updated: true };
    });
  }
  async removeMember(actorId: string, groupId: string, targetId: string, ban = false) {
    return this.db.$transaction(async (tx) => {
      const { membership } = await this.groupAccess(actorId, groupId, ['OWNER','ADMIN','MODERATOR'], tx);
      if (!membership) throw new ForbiddenException('Group membership required');
      const target = await tx.communityGroupMember.findUnique({ where: { groupId_userId: { groupId, userId: targetId } } });
      if (!target || target.role === 'OWNER' || target.userId === actorId) throw new ForbiddenException('This member cannot be removed');
      if (membership.role === 'MODERATOR' && target.role !== 'MEMBER') throw new ForbiddenException('Moderators can only remove members');
      if (membership.role === 'ADMIN' && target.role === 'ADMIN') throw new ForbiddenException('Administrators cannot remove peer administrators');
      if (ban) await tx.communityGroupMember.update({ where: { groupId_userId: { groupId, userId: targetId } }, data: { status: 'BANNED' } });
      else await tx.communityGroupMember.delete({ where: { groupId_userId: { groupId, userId: targetId } } });
      await tx.auditLog.create({ data: { actorUserId: actorId, action: ban ? 'group.member_banned' : 'group.member_removed', targetType: 'community_group_member', targetId: `${groupId}:${targetId}` } });
      return { removed: true, banned: ban };
    });
  }
  async createPost(userId: string, groupId: string, body: string) { const clean = body.trim(); if (!clean) throw new BadRequestException('Post body is required'); return this.db.$transaction(async (tx) => { await this.groupAccess(userId, groupId, ['OWNER','ADMIN','MODERATOR','MEMBER'], tx); const post = await tx.communityGroupPost.create({ data: { groupId, authorId: userId, body: clean }, include: { author: { select: { id: true, profile: { select: { displayName: true, handle: true, avatarKey: true } } } } } }); const recipients = await tx.communityGroupMember.findMany({ where: { groupId, status: 'ACTIVE', userId: { not: userId } }, select: { userId: true } }); if (recipients.length) await tx.notificationOutbox.createMany({ data: recipients.map((m) => ({ eventType: 'GROUP_POST', dedupeKey: `group-post:${post.id}:${m.userId}`, payload: { recipientId: m.userId, actorId: userId, type: 'GROUP_POST', entityType: 'group', entityId: groupId } })), skipDuplicates: true }); return post; }); }
  async createComment(userId: string, postId: string, body: string, parentId?: string) {
    const clean = body.trim(); if (!clean) throw new BadRequestException('Comment body is required');
    return this.db.$transaction(async (tx) => {
      const post = await tx.communityGroupPost.findFirst({ where: { id: postId, deletedAt: null, hiddenAt: null }, select: { id: true, groupId: true, authorId: true } });
      if (!post) throw new NotFoundException('Post not found');
      await this.groupAccess(userId, post.groupId, ['OWNER','ADMIN','MODERATOR','MEMBER'], tx);
      if (parentId) { const parent = await tx.communityGroupComment.findFirst({ where: { id: parentId, postId, parentId: null, deletedAt: null, hiddenAt: null }, select: { id: true } }); if (!parent) throw new NotFoundException('Parent comment not found'); }
      const comment = await tx.communityGroupComment.create({ data: { postId, authorId: userId, parentId: parentId ?? null, body: clean }, include: { author: { select: { id: true, profile: { select: { displayName: true, handle: true, avatarKey: true } } } } } });
      if (post.authorId !== userId) await tx.notificationOutbox.upsert({ where: { dedupeKey: `group-comment:${comment.id}:${post.authorId}` }, create: { eventType: 'GROUP_ACTIVITY', dedupeKey: `group-comment:${comment.id}:${post.authorId}`, payload: { recipientId: post.authorId, actorId: userId, type: 'GROUP_ACTIVITY', entityType: 'group', entityId: post.groupId } }, update: {} });
      return comment;
    });
  }
  async createInvite(userId: string, groupId: string, input: CreateGroupInviteDto) {
    const token = randomBytes(32).toString('base64url');
    const expiresAt = input.expiresInDays ? new Date(Date.now() + Math.min(input.expiresInDays,30)*86400000) : null;
    const invite = await this.db.$transaction(async (tx) => {
      await this.groupAccess(userId, groupId, ['OWNER','ADMIN'], tx);
      return tx.communityGroupInvite.create({ data: { groupId, createdById: userId, tokenHash: createHash('sha256').update(token).digest('hex'), expiresAt, maxUses: input.maxUses ?? null } });
    });
    return { id: invite.id, token, expiresAt, maxUses: invite.maxUses };
  }
  async acceptInvite(userId: string, token: string) {
    if (!/^[A-Za-z0-9_-]{30,60}$/.test(token)) throw new NotFoundException('Invitation not found');
    const tokenHash = createHash('sha256').update(token).digest('hex');
    return this.db.$transaction(async (tx) => {
      const invite = await tx.communityGroupInvite.findFirst({ where: { tokenHash, revokedAt: null, group: { is: { archivedAt: null } }, OR: [{ expiresAt: null }, { expiresAt: { gt: new Date() } }] } });
      if (!invite) throw new NotFoundException('Invitation is invalid or expired');
      const member = await tx.communityGroupMember.findUnique({ where: { groupId_userId: { groupId: invite.groupId, userId } } });
      if (member?.status === 'BANNED') throw new ForbiddenException('You cannot join this group');
      if (member?.status === 'ACTIVE') return { joined: true, groupId: invite.groupId, alreadyMember: true };
      if (invite.maxUses !== null && invite.useCount >= invite.maxUses) throw new NotFoundException('Invitation has reached its usage limit');
      const joined = await tx.communityGroupMember.createMany({ data: [{ groupId: invite.groupId, userId, role: 'MEMBER', status: 'ACTIVE' }], skipDuplicates: true });
      if (joined.count !== 1) { const latest = await tx.communityGroupMember.findUnique({ where: { groupId_userId: { groupId: invite.groupId, userId } } }); if (latest?.status === 'BANNED') throw new ForbiddenException('You cannot join this group'); return { joined: latest?.status === 'ACTIVE', groupId: invite.groupId, alreadyMember: latest?.status === 'ACTIVE' }; }
      const consumed = await tx.communityGroupInvite.updateMany({ where: { id: invite.id, revokedAt: null, ...(invite.maxUses !== null ? { useCount: { lt: invite.maxUses } } : {}) }, data: { useCount: { increment: 1 } } });
      if (consumed.count !== 1) throw new NotFoundException('Invitation has reached its usage limit');
      return { joined: true, groupId: invite.groupId };
    });
  }
  async revokeInvite(userId: string, groupId: string, inviteId: string) {
    return this.db.$transaction(async (tx) => { await this.groupAccess(userId, groupId, ['OWNER','ADMIN'], tx); await tx.communityGroupInvite.updateMany({ where: { id: inviteId, groupId, revokedAt: null }, data: { revokedAt: new Date() } }); return { revoked: true }; });
  }
  async moderatePost(userId: string, groupId: string, postId: string, hidden: boolean) {
    return this.db.$transaction(async (tx) => { await this.groupAccess(userId, groupId, ['OWNER','ADMIN','MODERATOR'], tx); const result = await tx.communityGroupPost.updateMany({ where: { id: postId, groupId, deletedAt: null }, data: { hiddenAt: hidden ? new Date() : null } }); if (!result.count) throw new NotFoundException('Post not found'); await tx.auditLog.create({ data: { actorUserId: userId, action: hidden ? 'group.post_hidden' : 'group.post_restored', targetType: 'community_group_post', targetId: postId, metadata: { groupId } } }); return { updated: true, hidden }; });
  }
  async moderateComment(userId: string, groupId: string, commentId: string, hidden: boolean) {
    return this.db.$transaction(async (tx) => { await this.groupAccess(userId, groupId, ['OWNER','ADMIN','MODERATOR'], tx); const result = await tx.communityGroupComment.updateMany({ where: { id: commentId, post: { is: { groupId } }, deletedAt: null }, data: { hiddenAt: hidden ? new Date() : null } }); if (!result.count) throw new NotFoundException('Comment not found'); await tx.auditLog.create({ data: { actorUserId: userId, action: hidden ? 'group.comment_hidden' : 'group.comment_restored', targetType: 'community_group_comment', targetId: commentId, metadata: { groupId } } }); return { updated: true, hidden }; });
  }
  async report(userId: string, groupId: string, targetType: 'GROUP'|'GROUP_POST'|'GROUP_COMMENT', targetId: string, reason: string, details?: string) {
    await this.groupAccess(userId, groupId);
    if (reason.trim().length < 3) throw new BadRequestException('Report reason must contain at least 3 characters');
    if (!['GROUP','GROUP_POST','GROUP_COMMENT'].includes(targetType)) throw new BadRequestException('Invalid report target type');
    if (targetType === 'GROUP' && targetId !== groupId) throw new BadRequestException('Invalid report target');
    if (targetType === 'GROUP_POST') {
      const target = await this.db.communityGroupPost.findFirst({ where: { id: targetId, groupId }, select: { id: true } });
      if (!target) throw new NotFoundException('Target not found');
    }
    if (targetType === 'GROUP_COMMENT') {
      const target = await this.db.communityGroupComment.findFirst({ where: { id: targetId, post: { is: { groupId } } }, select: { id: true } });
      if (!target) throw new NotFoundException('Target not found');
    }
    const duplicate = await this.db.moderationReport.findFirst({ where: { reporterId: userId, targetType, targetId, status: { in: ['PENDING','REVIEWING'] } }, select: { id: true } });
    if (duplicate) return { reported: true, duplicate: true };
    await this.db.moderationReport.create({ data: { reporterId: userId, targetType, targetId, reason: reason.trim(), details: details?.trim() ?? null } });
    return { reported: true, duplicate: false };
  }

}
