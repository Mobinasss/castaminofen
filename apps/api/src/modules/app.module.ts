import { Module } from '@nestjs/common';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { DatabaseModule } from '../database/database.module';
import { HealthModule } from '../health/health.module';
import { AuthModule } from '../auth/auth.module';
import { UsersModule } from '../users/users.module';
import { OrganizationsModule } from '../organizations/organizations.module';
import { CatalogModule } from '../catalog/catalog.module';
import { ListenerModule } from '../listener/listener.module';
import { SocialModule } from '../social/social.module';
import { AdminModule } from '../admin/admin.module';
import { MessagingModule } from '../messaging/messaging.module';
import { GroupsModule } from '../groups/groups.module';
import { NotificationsModule } from '../notifications/notifications.module';
import { DiscoveryModule } from '../discovery/discovery.module';
import { RedisThrottlerStorage } from '../common/security/redis-throttler.storage';
import { RedisThrottlerStorageModule } from '../common/security/redis-throttler-storage.module';
import { APP_GUARD } from '@nestjs/core';
import { SocialFeatureModule } from '../social/social-feature.module';
import { SocialFeatureGuard } from '../common/guards/social-feature.guard';

@Module({
  imports: [
    DatabaseModule,
    SocialFeatureModule,
    RedisThrottlerStorageModule,
    ThrottlerModule.forRootAsync({
      imports: [RedisThrottlerStorageModule],
      inject: [RedisThrottlerStorage],
      useFactory: (storage: RedisThrottlerStorage) => ({
        throttlers: [{ name: 'default', ttl: 60_000, limit: 100 }],
        storage
      })
    }),
    HealthModule,
    AuthModule,
    UsersModule,
    OrganizationsModule,
    CatalogModule,
    ListenerModule,
    SocialModule,
    MessagingModule,
    GroupsModule,
    NotificationsModule,
    DiscoveryModule,
    AdminModule
  ],
  providers: [
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: SocialFeatureGuard }
  ]
})
export class AppModule {}
