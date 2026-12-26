import { Global, Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { SocialFeatureGuard } from '../common/guards/social-feature.guard';
import { SocialFeatureService } from './social-feature.service';

@Global()
@Module({
  imports: [DatabaseModule],
  providers: [SocialFeatureService, SocialFeatureGuard],
  exports: [SocialFeatureService, SocialFeatureGuard]
})
export class SocialFeatureModule {}
