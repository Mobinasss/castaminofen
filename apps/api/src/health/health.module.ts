import { Module } from '@nestjs/common';
import { SocialModule } from '../social/social.module';
import { HealthController } from './health.controller';

@Module({ imports: [SocialModule], controllers: [HealthController] })
export class HealthModule {}
