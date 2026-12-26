import { Inject, ForbiddenException, Injectable, UnauthorizedException, type CanActivate, type ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { PrismaService } from '../../database/prisma.service';

const PrismaServiceToken = PrismaService;
import { REQUIRED_ADMIN_ROLES } from '../decorators/require-admin-roles.decorator';
import { ALLOW_GRANTED_SETTINGS_ACCESS } from '../decorators/allow-granted-settings-access.decorator';
import type { AuthenticatedRequest } from './access-token.guard';

@Injectable()
export class AdminRolesGuard implements CanActivate {
  constructor(@Inject(Reflector) private readonly reflector: Reflector, @Inject(PrismaServiceToken) private readonly prisma: PrismaService) {}
  async canActivate(context: ExecutionContext): Promise<boolean> {
    const required = this.reflector.getAllAndOverride<string[]>(REQUIRED_ADMIN_ROLES, [context.getHandler(), context.getClass()]) ?? [];
    const request = context.switchToHttp().getRequest<AuthenticatedRequest>();
    if (!request.auth?.userId) throw new UnauthorizedException('Authentication required');
    const assignments = await this.prisma.userRole.findMany({
      where: { userId: request.auth.userId, role: { scope: 'GLOBAL' } },
      select: { role: { select: { key: true } } }
    });
    const roles = new Set(assignments.map((item) => item.role.key));
    if (required.some((role) => roles.has(role))) return true;

    const allowGranted = this.reflector.getAllAndOverride<boolean>(ALLOW_GRANTED_SETTINGS_ACCESS, [context.getHandler(), context.getClass()]) ?? false;
    if (allowGranted) {
      const grant = await this.prisma.platformSetting.findUnique({ where: { key: 'ui.sectionHeadingAccess' }, select: { value: true } });
      const value = grant?.value;
      const allowedUserIds = Array.isArray(value) ? value.filter((id): id is string => typeof id === 'string') : [];
      if (allowedUserIds.includes(request.auth.userId)) {
        const method = request.method.toUpperCase();
        const settingKey = (request.body as { key?: unknown } | undefined)?.key;
        if (method !== 'PATCH' || settingKey === 'ui.sectionHeading' || settingKey === 'ui.pageSections') return true;
      }
    }
    throw new ForbiddenException('Platform administrator access required');

  }
}
