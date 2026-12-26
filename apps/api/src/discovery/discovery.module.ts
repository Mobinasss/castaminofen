import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { DatabaseModule } from '../database/database.module';
import { AdminRolesGuard } from '../common/guards/admin-roles.guard';
import { DiscoveryController } from './discovery.controller';
import { DiscoveryService } from './discovery.service';

@Module({
  imports: [DatabaseModule, AuthModule],
  controllers: [DiscoveryController],
  providers: [DiscoveryService, AdminRolesGuard]
})
export class DiscoveryModule {}
