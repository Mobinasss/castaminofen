import { describe, expect, it, vi } from 'vitest';
import { BadRequestException, ForbiddenException, NotFoundException } from '@nestjs/common';
import { AdminService } from './admin.service';

describe('AdminService identity', () => {
  it('returns only global administrator role keys for the signed-in account', async () => {
    const prisma = {
      platformSetting: { findUnique: vi.fn().mockResolvedValue(null) },
      user: {
        findFirst: vi.fn().mockResolvedValue({
          id: 'user-1',
          email: 'owner@example.test',
          profile: { displayName: 'Platform Owner', handle: 'owner' },
          globalRoles: [{ role: { key: 'SUPER_ADMIN', name: 'Super administrator' } }],
        }),
      },
    };
    const service = new AdminService(prisma as never);
    await expect(service.getAdminIdentity('user-1')).resolves.toEqual({
      id: 'user-1',
      email: 'owner@example.test',
      profile: { displayName: 'Platform Owner', handle: 'owner' },
      roles: ['SUPER_ADMIN'],
      canManageAppearance: true,
    });
    expect(prisma.user.findFirst).toHaveBeenCalledWith(expect.objectContaining({
      where: { id: 'user-1', status: 'ACTIVE', deletedAt: null },
    }));
  });

  it('does not expose administrator identity for a missing or inactive account', async () => {
    const prisma = { user: { findFirst: vi.fn().mockResolvedValue(null) } };
    const service = new AdminService(prisma as never);
    await expect(service.getAdminIdentity('missing')).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('AdminService administrator protection', () => {
  it('prevents a Platform Admin from suspending another platform administrator', async () => {
    const prisma = {
      userRole: { findMany: vi.fn().mockResolvedValue([{ role: { key: 'PLATFORM_ADMIN' } }]) },
      user: { findFirst: vi.fn().mockResolvedValue({ id: 'target', status: 'ACTIVE', globalRoles: [{ role: { key: 'PLATFORM_ADMIN', scope: 'GLOBAL' } }] }) },
      $transaction: vi.fn(),
    };
    const service = new AdminService(prisma as never);
    await expect(service.setUserStatus('actor', 'target', 'SUSPENDED', 'test')).rejects.toBeInstanceOf(ForbiddenException);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});

describe('AdminService podcast accounts', () => {
  it('lists only users linked to podcasts', async () => {
    const prisma = {
      user: {
        findMany: vi.fn().mockResolvedValue([{ id: 'account-1', email: 'podcast-1@example.test', status: 'ACTIVE', podcastsCreated: [{ id: 'podcast-1', title: 'Podcast One', slug: 'podcast-one' }] }]),
        count: vi.fn().mockResolvedValue(1)
      }
    };
    const service = new AdminService(prisma as never);

    await expect(service.listPodcastAccounts(1)).resolves.toMatchObject({ total: 1, items: [{ id: 'account-1' }] });
    expect(prisma.user.findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ podcastsCreated: { some: { deletedAt: null } } })
    }));
  });

  it('updates podcast account display name and status', async () => {
    const tx = {
      user: {
        update: vi.fn().mockResolvedValue({ id: 'account-1', email: 'podcast-1@example.test', status: 'SUSPENDED', profile: { displayName: 'Podcast One', handle: 'podcast-1' } })
      },
      accountSession: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
      auditLog: { create: vi.fn().mockResolvedValue({ id: 'audit-1' }) }
    };
    const prisma = {
      user: {
        findFirst: vi.fn().mockResolvedValue({ id: 'account-1', email: 'podcast-1@example.test', emailNormalized: 'podcast-1@example.test', status: 'ACTIVE', profile: { displayName: 'Old name' } }),
        findUnique: vi.fn()
      },
      $transaction: vi.fn(async (callback: (transaction: typeof tx) => unknown) => callback(tx))
    };
    const service = new AdminService(prisma as never);

    await expect(service.updatePodcastAccount('admin-1', 'account-1', { displayName: 'Podcast One', status: 'SUSPENDED' }))
      .resolves.toMatchObject({ status: 'SUSPENDED' });
    expect(tx.user.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ profile: { update: { displayName: 'Podcast One' } }, status: 'SUSPENDED' })
    }));
    expect(tx.accountSession.updateMany).toHaveBeenCalled();
  });

  it('soft deletes a podcast account', async () => {
    const tx = {
      user: { update: vi.fn().mockResolvedValue({ id: 'account-1' }) },
      accountSession: { updateMany: vi.fn().mockResolvedValue({ count: 1 }) },
      auditLog: { create: vi.fn().mockResolvedValue({ id: 'audit-1' }) }
    };
    const prisma = {
      user: { findFirst: vi.fn().mockResolvedValue({ id: 'account-1', status: 'ACTIVE' }) },
      $transaction: vi.fn(async (callback: (transaction: typeof tx) => unknown) => callback(tx))
    };
    const service = new AdminService(prisma as never);

    await expect(service.deletePodcastAccount('admin-1', 'account-1')).resolves.toEqual({ deleted: true });
    expect(tx.user.update).toHaveBeenCalledWith(expect.objectContaining({
      data: expect.objectContaining({ status: 'DELETED', deletedAt: expect.any(Date) })
    }));
  });
});


describe('AdminService delegated section-heading settings', () => {
  it('allows a granted user to update only a supported section-heading style', async () => {
    const prisma = {
      userRole: { findMany: vi.fn().mockResolvedValue([]) },
      platformSetting: {
        findUnique: vi.fn().mockResolvedValue({ value: ['delegated-user'] }),
        upsert: vi.fn().mockResolvedValue({ key: 'ui.sectionHeading', value: { style: 'glass' } }),
      },
      auditLog: { create: vi.fn().mockResolvedValue({ id: 'audit-1' }) },
    };
    const service = new AdminService(prisma as never);
    await expect(service.updateSetting('delegated-user', 'ui.sectionHeading', { style: 'glass', ignored: true })).resolves.toMatchObject({
      key: 'ui.sectionHeading', value: { style: 'glass' },
    });
    expect(prisma.platformSetting.upsert).toHaveBeenCalledWith(expect.objectContaining({
      where: { key: 'ui.sectionHeading' },
      create: expect.objectContaining({ value: { style: 'glass' } }),
      update: expect.objectContaining({ value: { style: 'glass' } }),
    }));
  });

  it('rejects delegated users attempting to update unrelated settings or invalid styles', async () => {
    const prisma = {
      userRole: { findMany: vi.fn().mockResolvedValue([]) },
      platformSetting: { findUnique: vi.fn().mockResolvedValue({ value: ['delegated-user'] }), upsert: vi.fn() },
    };
    const service = new AdminService(prisma as never);
    await expect(service.updateSetting('delegated-user', 'ui.navigation', {})).rejects.toBeInstanceOf(ForbiddenException);
    await expect(service.updateSetting('delegated-user', 'ui.sectionHeading', { style: 'script-injection' })).rejects.toBeInstanceOf(BadRequestException);
    expect(prisma.platformSetting.upsert).not.toHaveBeenCalled();
  });
});
