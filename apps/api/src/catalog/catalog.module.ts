import { Module } from '@nestjs/common';
import { CatalogController, CreatorPodcastsController, CreatorStudioController, PodcastFeedController } from './catalog.controller';
import { CatalogService } from './catalog.service';
import { SocialModule } from '../social/social.module';

@Module({
  imports: [SocialModule],
  controllers:[CatalogController,CreatorPodcastsController,CreatorStudioController,PodcastFeedController],
  providers:[CatalogService]
})
export class CatalogModule {}
