import { Module } from '@nestjs/common';
import { DatabaseModule } from '../database/database.module';
import { AuthModule } from '../auth/auth.module';
import { MessagingController } from './messaging.controller';
import { MessagingService } from './messaging.service';
@Module({ imports: [DatabaseModule, AuthModule], controllers: [MessagingController], providers: [MessagingService] })
export class MessagingModule {}
