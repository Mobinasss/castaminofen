import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { AuthModule } from '../auth/auth.module';
import { ListenerController, PublicPlaylistsController } from './listener.controller';
import { ListenerService } from './listener.service';
@Module({imports:[DatabaseModule,AuthModule],controllers:[ListenerController,PublicPlaylistsController],providers:[ListenerService]})
export class ListenerModule {}
