import { describe, expect, it, vi } from 'vitest';
import { ForbiddenException } from '@nestjs/common';
import { PermissionsGuard } from './permissions.guard';

function context(request: unknown) {
  return {
    switchToHttp: () => ({ getRequest: () => request }),
    getHandler: () => 'handler',
    getClass: () => 'controller'
  } as never;
}

describe('PermissionsGuard', () => {
  it('does not query membership when a route declares no scoped permission', async () => {
    const reflector = { getAllAndOverride: vi.fn().mockReturnValue([]) };
    const prisma = { creatorMembership: { findUnique: vi.fn() }, creatorOrganization: { findFirst: vi.fn() }, rolePermission: { findMany: vi.fn() }, permission: { findMany: vi.fn() } };
    const guard = new PermissionsGuard(reflector as never, prisma as never);
    await expect(guard.canActivate(context({ auth: { userId: 'u1' }, params: {} }))).resolves.toBe(true);
    expect(prisma.creatorMembership.findUnique).not.toHaveBeenCalled();
  });

  it('requires an active organization membership', async () => {
    const reflector = { getAllAndOverride: vi.fn().mockReturnValue(['organization.read']) };
    const prisma = { creatorMembership: { findUnique: vi.fn().mockResolvedValue(null) }, creatorOrganization: { findFirst: vi.fn() }, rolePermission: { findMany: vi.fn() }, permission: { findMany: vi.fn() } };
    const guard = new PermissionsGuard(reflector as never, prisma as never);
    await expect(guard.canActivate(context({ auth: { userId: 'u1' }, params: { organizationId: 'org1' } })))
      .rejects.toBeInstanceOf(ForbiddenException);
  });

  it('allows only when every required permission is granted in the scoped role', async () => {
    const reflector = { getAllAndOverride: vi.fn().mockReturnValue(['organization.read', 'organization.members.read']) };
    const prisma = { creatorMembership: { findUnique: vi.fn().mockResolvedValue({ roleId: 'role1', organizationId: 'org1' }) }, creatorOrganization: { findFirst: vi.fn().mockResolvedValue({ id: 'org1' }) }, rolePermission: { findMany: vi.fn().mockResolvedValue([{ permissionId: 'p1' }, { permissionId: 'p2' }]) }, permission: { findMany: vi.fn().mockResolvedValue([{ key: 'organization.read' }, { key: 'organization.members.read' }]) } };
    const guard = new PermissionsGuard(reflector as never, prisma as never);
    await expect(guard.canActivate(context({ auth: { userId: 'u1' }, params: { organizationId: 'org1' } }))).resolves.toBe(true);
  });

  it('denies a role missing even one required permission', async () => {
    const reflector = { getAllAndOverride: vi.fn().mockReturnValue(['organization.read', 'organization.members.manage']) };
    const prisma = { creatorMembership: { findUnique: vi.fn().mockResolvedValue({ roleId: 'role1', organizationId: 'org1' }) }, creatorOrganization: { findFirst: vi.fn().mockResolvedValue({ id: 'org1' }) }, rolePermission: { findMany: vi.fn().mockResolvedValue([{ permissionId: 'p1' }]) }, permission: { findMany: vi.fn().mockResolvedValue([{ key: 'organization.read' }]) } };
    const guard = new PermissionsGuard(reflector as never, prisma as never);
    await expect(guard.canActivate(context({ auth: { userId: 'u1' }, params: { organizationId: 'org1' } })))
      .rejects.toBeInstanceOf(ForbiddenException);
  });
});
