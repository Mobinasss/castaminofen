import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { AuthModule } from '../auth/auth.module';
import { PublicEpisodeSocialController, PublicProfilesController, PublicSocialFeaturesController, SocialController } from './social.controller';
import { SocialService } from './social.service';
import { AvatarStorageService } from './avatar-storage.service';
import { RedisCacheService } from '../common/security/redis-cache.service';
@Module({ imports: [DatabaseModule, AuthModule], controllers: [SocialController, PublicProfilesController, PublicEpisodeSocialController, PublicSocialFeaturesController], providers: [SocialService, AvatarStorageService, RedisCacheService], exports: [AvatarStorageService] })
export class SocialModule {}
