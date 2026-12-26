import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { MessagingService } from './messaging.service';

describe('MessagingService', () => {
  it('rejects starting a conversation with yourself', async () => {
    const service = new MessagingService({} as never);
    await expect(service.start('same-user', 'same-user')).rejects.toBeInstanceOf(BadRequestException);
  });

  it('enforces the recipient FOLLOWING policy before creating a new conversation', async () => {
    const prisma = {
      user: { findFirst: vi.fn().mockResolvedValue({ id: 'recipient', profile: { visibility: 'PUBLIC', messagePrivacy: 'FOLLOWING' } }) },
      userBlock: { findFirst: vi.fn().mockResolvedValue(null) },
      directConversation: { findUnique: vi.fn().mockResolvedValue(null), upsert: vi.fn() },
      userFollow: { findUnique: vi.fn().mockResolvedValue(null) }
    };
    const service = new MessagingService(prisma as never);
    await expect(service.start('sender', 'recipient')).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.directConversation.upsert).not.toHaveBeenCalled();
  });

  it('rejects new conversations when the recipient selects NOBODY', async () => {
    const prisma = {
      user: { findFirst: vi.fn().mockResolvedValue({ id: 'recipient', profile: { visibility: 'PUBLIC', messagePrivacy: 'NOBODY' } }) },
      userBlock: { findFirst: vi.fn().mockResolvedValue(null) },
      directConversation: { findUnique: vi.fn().mockResolvedValue(null), upsert: vi.fn() }
    };
    const service = new MessagingService(prisma as never);
    await expect(service.start('sender', 'recipient')).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.directConversation.upsert).not.toHaveBeenCalled();
  });

  it('stores the user pair in canonical order and ensures both memberships', async () => {
    const prisma = {
      user: { findFirst: vi.fn().mockResolvedValue({ id: 'a-user', profile: { visibility: 'PUBLIC', messagePrivacy: 'EVERYONE' } }) },
      userBlock: { findFirst: vi.fn().mockResolvedValue(null) },
      directConversation: { findUnique: vi.fn().mockResolvedValue(null), upsert: vi.fn().mockResolvedValue({ id: 'conversation-1', lastMessageAt: null }) },
      directConversationMember: { createMany: vi.fn().mockResolvedValue({ count: 2 }) }
    };
    const service = new MessagingService(prisma as never);
    const result = await service.start('z-user', 'a-user');
    expect(result.id).toBe('conversation-1');
    expect(prisma.directConversation.upsert).toHaveBeenCalledWith(expect.objectContaining({ where: { userLowId_userHighId: { userLowId: 'a-user', userHighId: 'z-user' } }, create: expect.objectContaining({ userLowId: 'a-user', userHighId: 'z-user' }) }));
    expect(prisma.directConversationMember.createMany).toHaveBeenCalledWith(expect.objectContaining({ data: [{ conversationId: 'conversation-1', userId: 'z-user' }, { conversationId: 'conversation-1', userId: 'a-user' }], skipDuplicates: true }));
  });

  it('does not disclose a conversation to a non-member who knows its ID', async () => {
    const prisma = { directConversation: { findFirst: vi.fn().mockResolvedValue(null) } };
    const service = new MessagingService(prisma as never);
    await expect(service.messages('intruder', 'known-conversation-id')).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.directConversation.findFirst).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'known-conversation-id', members: { some: { userId: 'intruder' } } } }));
  });

  it('denies access when either participant has blocked the other', async () => {
    const prisma = {
      directConversation: { findFirst: vi.fn().mockResolvedValue({ id: 'conversation', userLowId: 'user-a', userHighId: 'user-b', members: [{ userId: 'user-a', lastReadAt: null }, { userId: 'user-b', lastReadAt: null }] }) },
      userBlock: { findFirst: vi.fn().mockResolvedValue({ blockerId: 'user-b' }) },
      directMessage: { findMany: vi.fn() }
    };
    const service = new MessagingService(prisma as never);
    await expect(service.messages('user-a', 'conversation')).rejects.toBeInstanceOf(NotFoundException);
    expect(prisma.directMessage.findMany).not.toHaveBeenCalled();
  });

  it('rejects whitespace-only messages before checking or writing a conversation', async () => {
    const prisma = { directMessage: { create: vi.fn() } };
    const service = new MessagingService(prisma as never);
    await expect(service.send('sender', 'conversation', '   ')).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.directMessage.create).not.toHaveBeenCalled();
  });
});
