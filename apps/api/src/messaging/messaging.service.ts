import { Inject, BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { enqueueNotification } from '../notifications/notification-outbox';

@Injectable()
export class MessagingService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}
  private get db(): PrismaService { return this.prisma; }

  private async assertNoBlock(a: string, b: string) {
    const block = await this.db.userBlock.findFirst({ where: { OR: [{ blockerId: a, blockedId: b }, { blockerId: b, blockedId: a }] }, select: { blockerId: true } });
    if (block) throw new NotFoundException('Conversation not found');
  }

  private async memberConversation(userId: string, conversationId: string) {
    const conversation = await this.db.directConversation.findFirst({
      where: { id: conversationId, members: { some: { userId } } },
      include: { members: { select: { userId: true, lastReadAt: true } } }
    });
    if (!conversation) throw new NotFoundException('Conversation not found');
    const otherId = conversation.userLowId === userId ? conversation.userHighId : conversation.userLowId;
    await this.assertNoBlock(userId, otherId);
    return { conversation, otherId, otherMember: conversation.members.find((m) => m.userId === otherId) };
  }

  async start(userId: string, recipientId: string) {
    if (userId === recipientId) throw new BadRequestException('You cannot message yourself');
    const recipient = await this.db.user.findFirst({ where: { id: recipientId, status: 'ACTIVE', deletedAt: null }, select: { id: true, profile: { select: { visibility: true, messagePrivacy: true } } } });
    if (!recipient?.profile || recipient.profile.visibility !== 'PUBLIC') throw new NotFoundException('User not found');
    await this.assertNoBlock(userId, recipientId);
    const userLowId = userId < recipientId ? userId : recipientId;
    const userHighId = userId < recipientId ? recipientId : userId;
    let conversation = await this.db.directConversation.findUnique({ where: { userLowId_userHighId: { userLowId, userHighId } } });
    if (!conversation) {
      const privacy = recipient.profile.messagePrivacy ?? 'FOLLOWING';
      if (privacy === 'NOBODY') throw new ForbiddenException('This user is not accepting new conversations');
      if (privacy === 'FOLLOWING') {
        const follows = await this.db.userFollow.findUnique({ where: { followerId_followingId: { followerId: recipientId, followingId: userId } }, select: { followerId: true } });
        if (!follows) throw new ForbiddenException('This user only accepts messages from people they follow');
      }
      conversation = await this.db.directConversation.upsert({
        where: { userLowId_userHighId: { userLowId, userHighId } },
        create: { userLowId, userHighId, members: { create: [{ userId }, { userId: recipientId }] } },
        update: {},
      });
    }
    // Existing conversation members are repaired idempotently if an earlier partial deployment created the parent only.
    await this.db.directConversationMember.createMany({ data: [{ conversationId: conversation.id, userId }, { conversationId: conversation.id, userId: recipientId }], skipDuplicates: true });
    return { id: conversation.id, created: !conversation.lastMessageAt };
  }

  async requestChat(userId: string, recipientId: string, message?: string) {
    if (userId === recipientId) throw new BadRequestException('You cannot request a chat with yourself');
    const recipient = await this.db.user.findFirst({ where: { id: recipientId, status: 'ACTIVE', deletedAt: null }, select: { id: true, profile: { select: { visibility: true, messagePrivacy: true } } } });
    if (!recipient?.profile || recipient.profile.visibility !== 'PUBLIC') throw new NotFoundException('User not found');
    await this.assertNoBlock(userId, recipientId);
    if (recipient.profile.messagePrivacy === 'NOBODY') throw new ForbiddenException('This user is not accepting chat requests');
    const low = userId < recipientId ? userId : recipientId;
    const high = userId < recipientId ? recipientId : userId;
    const existing = await this.db.directConversation.findUnique({ where: { userLowId_userHighId: { userLowId: low, userHighId: high } }, select: { id: true } });
    if (existing) return { requestRequired: false, conversationId: existing.id };
    if (recipient.profile.messagePrivacy === 'EVERYONE') {
      const conversation = await this.start(userId, recipientId);
      return { requestRequired: false, conversationId: conversation.id };
    }
    const relationshipAllowed = recipient.profile.messagePrivacy === 'FOLLOWERS'
      ? await this.db.userFollow.findUnique({ where: { followerId_followingId: { followerId: userId, followingId: recipientId } }, select: { followerId: true } })
      : await this.db.userFollow.findUnique({ where: { followerId_followingId: { followerId: recipientId, followingId: userId } }, select: { followerId: true } });
    if (relationshipAllowed) {
      const conversation = await this.start(userId, recipientId);
      return { requestRequired: false, conversationId: conversation.id };
    }
    const cleanMessage = message?.trim();
    if (cleanMessage && cleanMessage.length > 500) throw new BadRequestException('Chat request message is too long');
    const request = await this.db.directChatRequest.upsert({
      where: { senderId_recipientId: { senderId: userId, recipientId } },
      create: { senderId: userId, recipientId, message: cleanMessage || null },
      update: { status: 'PENDING', message: cleanMessage || null, createdAt: new Date(), respondedAt: null }
    });
    return { requestRequired: true, requestId: request.id, status: request.status };
  }

  async chatRequests(userId: string) {
    const [received, sent] = await Promise.all([
      this.db.directChatRequest.findMany({ where: { recipientId: userId, status: 'PENDING' }, orderBy: { createdAt: 'desc' }, take: 50, include: { sender: { select: { id: true, profile: { select: { displayName: true, handle: true, avatarKey: true } } } } } }),
      this.db.directChatRequest.findMany({ where: { senderId: userId, status: { in: ['PENDING', 'ACCEPTED', 'DECLINED'] } }, orderBy: { createdAt: 'desc' }, take: 50, include: { recipient: { select: { id: true, profile: { select: { displayName: true, handle: true, avatarKey: true } } } } } })
    ]);
    return { received, sent };
  }

  async respondChatRequest(userId: string, requestId: string, status: 'ACCEPTED' | 'DECLINED') {
    return this.db.$transaction(async (tx) => {
      const request = await tx.directChatRequest.findFirst({ where: { id: requestId, recipientId: userId, status: 'PENDING' }, select: { id: true, senderId: true, recipientId: true } });
      if (!request) throw new NotFoundException('Pending chat request not found');
      const blocked = await tx.userBlock.findFirst({ where: { OR: [{ blockerId: userId, blockedId: request.senderId }, { blockerId: request.senderId, blockedId: userId }] }, select: { blockerId: true } });
      if (blocked) throw new NotFoundException('Pending chat request not found');
      let conversationId: string | null = null;
      if (status === 'ACCEPTED') {
        const userLowId = request.senderId < request.recipientId ? request.senderId : request.recipientId;
        const userHighId = request.senderId < request.recipientId ? request.recipientId : request.senderId;
        const conversation = await tx.directConversation.upsert({
          where: { userLowId_userHighId: { userLowId, userHighId } },
          create: { userLowId, userHighId, members: { create: [{ userId: userLowId }, { userId: userHighId }] } },
          update: {}
        });
        await tx.directConversationMember.createMany({ data: [{ conversationId: conversation.id, userId: userLowId }, { conversationId: conversation.id, userId: userHighId }], skipDuplicates: true });
        conversationId = conversation.id;
      }
      const updated = await tx.directChatRequest.updateMany({ where: { id: request.id, recipientId: userId, status: 'PENDING' }, data: { status, respondedAt: new Date() } });
      if (updated.count !== 1) throw new ConflictException('Chat request was already handled');
      return { status, conversationId };
    });
  }

  async list(userId: string, cursor?: string) {
    if (cursor) {
      const validCursor = await this.db.directConversation.findFirst({ where: { id: cursor, members: { some: { userId } } }, select: { id: true } });
      if (!validCursor) throw new BadRequestException('Invalid conversation cursor');
    }
    const rows = await this.db.directConversation.findMany({
      where: { members: { some: { userId } } },
      take: 31,
      ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
      orderBy: [{ lastMessageAt: 'desc' }, { updatedAt: 'desc' }, { id: 'desc' }],
      include: {
        members: { include: { user: { select: { id: true, profile: { select: { displayName: true, handle: true, avatarKey: true } } } } } },
        messages: { where: { deletedAt: null }, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], take: 1 },
      },
    });
    const visible: Array<{ id: string; participant: (typeof rows)[number]['members'][number]['user']; lastMessage: ((typeof rows)[number]['messages'][number] & { isRead: boolean }) | null; unreadCount: number; updatedAt: Date }> = [];
    for (const row of rows) {
      const other = row.members.find((m) => m.userId !== userId);
      if (!other?.user || !other.user.profile) continue;
      const blocked = await this.db.userBlock.findFirst({ where: { OR: [{ blockerId: userId, blockedId: other.userId }, { blockerId: other.userId, blockedId: userId }] }, select: { blockerId: true } });
      if (blocked) continue;
      const mine = row.members.find((m) => m.userId === userId);
      const lastMessage = row.messages[0] ?? null;
      const unreadCount = await this.db.directMessage.count({ where: { conversationId: row.id, senderId: { not: userId }, deletedAt: null, ...(mine?.lastReadAt ? { createdAt: { gt: mine.lastReadAt } } : {}) } });
      visible.push({ id: row.id, participant: other.user, lastMessage: lastMessage ? { ...lastMessage, isRead: Boolean(other.lastReadAt && new Date(other.lastReadAt) >= new Date(lastMessage.createdAt)) } : null, unreadCount, updatedAt: row.updatedAt });
    }
    return { items: visible.slice(0, 30), nextCursor: rows.length > 30 ? rows[29]?.id ?? null : null };
  }

  async messages(userId: string, conversationId: string, cursor?: string) {
    const { conversation } = await this.memberConversation(userId, conversationId);
    if (cursor) {
      const validCursor = await this.db.directMessage.findFirst({ where: { id: cursor, conversationId, deletedAt: null }, select: { id: true } });
      if (!validCursor) throw new BadRequestException('Invalid message cursor');
    }
    const rows = await this.db.directMessage.findMany({ where: { conversationId, deletedAt: null }, take: 51, ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}), orderBy: [{ createdAt: 'desc' }, { id: 'desc' }], include: { sender: { select: { id: true, profile: { select: { displayName: true, avatarKey: true } } } } } });
    const myMember = conversation.members.find((m) => m.userId === userId);
    const otherMember = conversation.members.find((member) => member.userId !== userId);
    const items = rows.slice(0, 50).reverse().map((message) => ({ ...message, isMine: message.senderId === userId, isRead: message.senderId === userId ? Boolean(otherMember?.lastReadAt && otherMember.lastReadAt >= message.createdAt) : Boolean(myMember?.lastReadAt && myMember.lastReadAt >= message.createdAt) }));
    return { items, nextCursor: rows.length > 50 ? rows[49]?.id ?? null : null, participant: conversation.members.find((m) => m.userId !== userId)?.userId ?? (conversation.userLowId === userId ? conversation.userHighId : conversation.userLowId) };
  }

  async send(userId: string, conversationId: string, body: string) {
    const clean = body.trim();
    if (!clean || clean.length > 4000) throw new BadRequestException('Message must contain 1 to 4000 characters');
    const { otherId } = await this.memberConversation(userId, conversationId);
    const recipient = await this.db.user.findFirst({ where: { id: otherId, status: 'ACTIVE', deletedAt: null }, select: { id: true } });
    if (!recipient) throw new NotFoundException('Conversation not found');
    const now = new Date();
    const message = await this.db.$transaction(async (tx) => {
      const created = await tx.directMessage.create({ data: { conversationId, senderId: userId, body: clean } });
      await tx.directConversation.update({ where: { id: conversationId }, data: { lastMessageAt: now } });
      await enqueueNotification(tx, { recipientId: otherId, actorId: userId, type: 'DIRECT_MESSAGE', entityType: 'conversation', entityId: conversationId, dedupeKey: `direct-message:${created.id}:${otherId}` });
      return created;
    });
    return { ...message, isMine: true, isRead: false };
  }

  async markRead(userId: string, conversationId: string) {
    await this.memberConversation(userId, conversationId);
    const now = new Date();
    await this.db.$transaction([
      this.db.directConversationMember.update({ where: { conversationId_userId: { conversationId, userId } }, data: { lastReadAt: now } }),
      this.db.socialNotification.updateMany({ where: { recipientId: userId, type: 'DIRECT_MESSAGE', entityType: 'conversation', entityId: conversationId, readAt: null }, data: { readAt: now } })
    ]);
    return { readAt: now.toISOString() };
  }

  async updatePrivacy(userId: string, messagePrivacy: 'EVERYONE' | 'FOLLOWING' | 'FOLLOWERS' | 'NOBODY') {
    await this.db.userProfile.update({ where: { userId }, data: { messagePrivacy } });
    return { messagePrivacy };
  }

  async getPrivacy(userId: string) {
    const profile = await this.db.userProfile.findUnique({ where: { userId }, select: { messagePrivacy: true } });
    if (!profile) throw new NotFoundException('Profile not found');
    return profile;
  }

  async report(userId: string, conversationId: string, reason: string, details?: string) {
    const { otherId } = await this.memberConversation(userId, conversationId);
    const existing = await this.db.moderationReport.findFirst({ where: { reporterId: userId, targetType: 'CONVERSATION', targetId: conversationId, status: { in: ['PENDING', 'REVIEWING'] } }, select: { id: true } });
    if (existing) return { reported: true, duplicate: true };
    await this.db.moderationReport.create({ data: { reporterId: userId, targetType: 'CONVERSATION', targetId: conversationId, reason, details: details ? `${details}\nگزارش درباره کاربر: ${otherId}`.slice(0, 1000) : `گزارش مکالمه با کاربر ${otherId}` } });
    return { reported: true, duplicate: false };
  }
}
