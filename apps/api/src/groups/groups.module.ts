import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { AuthModule } from '../auth/auth.module';
import { GroupsController, PublicPodcastGroupsController } from './groups.controller';
import { GroupsService } from './groups.service';
@Module({ imports: [DatabaseModule, AuthModule], controllers: [GroupsController, PublicPodcastGroupsController], providers: [GroupsService] })
export class GroupsModule {}
