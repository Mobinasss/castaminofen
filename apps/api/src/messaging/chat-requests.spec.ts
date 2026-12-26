import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { MessagingService } from './messaging.service';

describe('MessagingService chat requests', () => {
  it('creates a pending request when the recipient only accepts messages from followed users', async () => {
    const prisma = {
      user: { findFirst: vi.fn().mockResolvedValue({ id: 'recipient', profile: { visibility: 'PUBLIC', messagePrivacy: 'FOLLOWING' } }) },
      userBlock: { findFirst: vi.fn().mockResolvedValue(null) },
      directConversation: { findUnique: vi.fn().mockResolvedValue(null) },
      userFollow: { findUnique: vi.fn().mockResolvedValue(null) },
      directChatRequest: { upsert: vi.fn().mockResolvedValue({ id: 'request-1', status: 'PENDING' }) }
    };
    const service = new MessagingService(prisma as never);
    await expect(service.requestChat('sender', 'recipient', 'Hello')).resolves.toEqual({ requestRequired: true, requestId: 'request-1', status: 'PENDING' });
    expect(prisma.directChatRequest.upsert).toHaveBeenCalledWith(expect.objectContaining({ create: { senderId: 'sender', recipientId: 'recipient', message: 'Hello' } }));
  });

  it('rejects chat requests when the recipient has disabled incoming messages', async () => {
    const prisma = {
      user: { findFirst: vi.fn().mockResolvedValue({ id: 'recipient', profile: { visibility: 'PUBLIC', messagePrivacy: 'NOBODY' } }) },
      userBlock: { findFirst: vi.fn().mockResolvedValue(null) },
      directChatRequest: { upsert: vi.fn() }
    };
    const service = new MessagingService(prisma as never);
    await expect(service.requestChat('sender', 'recipient')).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.directChatRequest.upsert).not.toHaveBeenCalled();
  });

  it('rejects self chat requests', async () => {
    const service = new MessagingService({} as never);
    await expect(service.requestChat('same', 'same')).rejects.toBeInstanceOf(BadRequestException);
  });
});
