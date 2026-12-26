import { Module } from '@nestjs/common';
import { OrganizationsController } from './organizations.controller';
import { OrganizationsService } from './organizations.service';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { AuthModule } from '../auth/auth.module';

@Module({ imports: [AuthModule], controllers: [OrganizationsController], providers: [OrganizationsService, PermissionsGuard] })
export class OrganizationsModule {}
