import { GUARDS_METADATA } from '@nestjs/common/constants';
import { describe, expect, it } from 'vitest';
import { REQUIRED_ADMIN_ROLES } from '../common/decorators/require-admin-roles.decorator';
import { AccessTokenGuard } from '../common/guards/access-token.guard';
import { AdminRolesGuard } from '../common/guards/admin-roles.guard';
import { DiscoveryController } from './discovery.controller';

describe('DiscoveryController authorization', () => {
  it('requires authentication and platform administrator roles', () => {
    const guards = Reflect.getMetadata(GUARDS_METADATA, DiscoveryController) as unknown[];
    const roles = Reflect.getMetadata(REQUIRED_ADMIN_ROLES, DiscoveryController) as string[];
    expect(guards).toContain(AccessTokenGuard);
    expect(guards).toContain(AdminRolesGuard);
    expect(roles).toEqual(['SUPER_ADMIN', 'PLATFORM_ADMIN']);
  });
});
