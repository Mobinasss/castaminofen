import { Inject, ForbiddenException, Injectable, UnauthorizedException, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaService } from '../../database/prisma.service';

const PrismaServiceToken = PrismaService;
import { REQUIRED_PERMISSIONS } from '../decorators/require-permissions.decorator';
import type { AuthenticatedRequest } from './access-token.guard';

@Injectable()
export class PermissionsGuard implements CanActivate {
  constructor(@Inject(Reflector) private readonly reflector: Reflector, @Inject(PrismaServiceToken) private readonly prisma: PrismaService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const required = this.reflector.getAllAndOverride<string[]>(REQUIRED_PERMISSIONS, [context.getHandler(), context.getClass()]) ?? [];
    if (required.length === 0) return true;
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!request.auth?.userId) throw new UnauthorizedException();
    const rawOrganizationId = request.params.organizationId ?? request.params.id;
    const organizationId = typeof rawOrganizationId === 'string'
      ? rawOrganizationId
      : Array.isArray(rawOrganizationId) ? rawOrganizationId[0] : undefined;
    if (!organizationId) throw new ForbiddenException('Organization scope is required');

    // Keep the authorization reads explicit. Besides making the scope checks easy to audit,
    // this avoids relying on stale generated nested-relation types after schema changes.
    const membership = await this.prisma.creatorMembership.findUnique({
      where: { organizationId_userId: { organizationId, userId: request.auth.userId } },
      select: { roleId: true, organizationId: true }
    });
    if (!membership) throw new ForbiddenException('Organization access denied');

    const [organization, rolePermissions] = await Promise.all([
      this.prisma.creatorOrganization.findFirst({
        where: { id: membership.organizationId, status: 'ACTIVE', deletedAt: null },
        select: { id: true }
      }),
      this.prisma.rolePermission.findMany({
        where: { roleId: membership.roleId },
        select: { permissionId: true }
      })
    ]);
    if (!organization) throw new ForbiddenException('Organization access denied');
    const permissionIds = rolePermissions.map((item) => item.permissionId);
    const permissions = permissionIds.length
      ? await this.prisma.permission.findMany({ where: { id: { in: permissionIds } }, select: { key: true } })
      : [];
    const granted = new Set(permissions.map((item) => item.key));
    if (!required.every((permission) => granted.has(permission))) throw new ForbiddenException('Insufficient organization permissions');
    return true;
  }
}
