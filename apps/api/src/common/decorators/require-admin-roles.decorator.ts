import { SetMetadata } from '@nestjs/common';
export const REQUIRED_ADMIN_ROLES = 'required_admin_roles';
export const RequireAdminRoles = (...roles: string[]) => SetMetadata(REQUIRED_ADMIN_ROLES, roles);
