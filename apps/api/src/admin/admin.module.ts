import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { AuthModule } from '../auth/auth.module';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { AdminRolesGuard } from '../common/guards/admin-roles.guard';
@Module({ imports: [DatabaseModule, AuthModule], controllers: [AdminController], providers: [AdminService, AdminRolesGuard] })
export class AdminModule {}
