import { ConflictException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import { GroupsService } from './groups.service';

type TransactionalMock<T extends Record<string, unknown>> = T & { $transaction: ReturnType<typeof vi.fn> };
const transactional = <T extends Record<string, unknown>>(db: T): TransactionalMock<T> => {
  const mock = db as TransactionalMock<T>;
  mock.$transaction = vi.fn((callback: (client: T) => unknown) => callback(db));
  return mock;
};

describe('GroupsService access boundaries', () => {
  it('does not disclose private groups to non-members', async () => {
    const prisma = { communityGroup: { findFirst: vi.fn().mockResolvedValue({ id: 'g1', visibility: 'PRIVATE', members: [] }) } };
    const service = new GroupsService(prisma as never);
    await expect(service.detail('outsider', 'g1')).rejects.toBeInstanceOf(NotFoundException);
  });

  it('requires an invitation to join a private group', async () => {
    const prisma = transactional({ communityGroup: { findFirst: vi.fn().mockResolvedValue({ id: 'g1', visibility: 'PRIVATE' }) } });
    const service = new GroupsService(prisma as never);
    await expect(service.join('u1', 'g1')).rejects.toBeInstanceOf(ForbiddenException);
  });


  it('does not allow a non-member to publish into a public group', async () => {
    const prisma = transactional({ communityGroup: { findFirst: vi.fn().mockResolvedValue({ id: 'g1', visibility: 'PUBLIC', members: [] }) }, communityGroupPost: { create: vi.fn() } });
    const service = new GroupsService(prisma as never);
    await expect(service.createPost('outsider', 'g1', 'Hello')).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.communityGroupPost.create).not.toHaveBeenCalled();
  });

  it('does not allow an owner to leave without transferring ownership', async () => {
    const prisma = transactional({ communityGroupMember: { findUnique: vi.fn().mockResolvedValue({ role: 'OWNER', status: 'ACTIVE' }) } });
    const service = new GroupsService(prisma as never);
    await expect(service.leave('owner', 'g1')).rejects.toBeInstanceOf(ConflictException);
  });

  it('prevents administrators from appointing peer administrators', async () => {
    const prisma = transactional({
      communityGroup: { findFirst: vi.fn().mockResolvedValue({ id: 'g1', visibility: 'PUBLIC', members: [{ role: 'ADMIN' }] }) },
      communityGroupMember: { findUnique: vi.fn().mockResolvedValue({ role: 'MEMBER', status: 'ACTIVE' }), update: vi.fn() }
    });
    const service = new GroupsService(prisma as never);
    await expect(service.setRole('admin', 'g1', 'u2', 'ADMIN')).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.communityGroupMember.update).not.toHaveBeenCalled();
  });

  it('rejects moderator actions against administrators', async () => {
    const prisma = transactional({
      communityGroup: { findFirst: vi.fn().mockResolvedValue({ id: 'g1', visibility: 'PUBLIC', members: [{ role: 'MODERATOR' }] }) },
      communityGroupMember: { findUnique: vi.fn().mockResolvedValue({ role: 'ADMIN', userId: 'admin' }), delete: vi.fn() }
    });
    const service = new GroupsService(prisma as never);
    await expect(service.removeMember('mod', 'g1', 'admin')).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.communityGroupMember.delete).not.toHaveBeenCalled();
  });
});
