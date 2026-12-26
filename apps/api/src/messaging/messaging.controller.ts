import { Inject, Body, Controller, Get, Param, Post, Put, Query, Req, UseGuards } from '@nestjs/common';
import { ApiExtraModels, ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { AuthenticatedRequest } from '../common/guards/access-token.guard';
import { AccessTokenGuard } from '../common/guards/access-token.guard';
import { MessagingService } from './messaging.service';
import { CreateChatRequestDto, RespondChatRequestDto, SendDirectMessageDto, StartConversationDto, UpdateMessagePrivacyDto } from './messaging.dto';
import { IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { RequireSocialFeature } from '../common/decorators/require-social-feature.decorator';
class ReportConversationDto { @IsString() @MinLength(3) @MaxLength(80) reason!: string; @IsOptional() @IsString() @MaxLength(800) details?: string; }
@ApiExtraModels(CreateChatRequestDto, RespondChatRequestDto, SendDirectMessageDto, StartConversationDto, UpdateMessagePrivacyDto)
@ApiTags('Direct messaging') @ApiBearerAuth() @UseGuards(AccessTokenGuard) @Controller('messages')
export class MessagingController {
  constructor(@Inject(MessagingService) private readonly messaging: MessagingService) {}
  @Get('conversations') list(@Req() r: AuthenticatedRequest, @Query('cursor') c?: string) { return this.messaging.list(r.auth.userId, c); }
  @RequireSocialFeature('messaging') @Post('requests') @Throttle({ default: { limit: 5, ttl: 60000 } }) requestChat(@Req() r: AuthenticatedRequest, @Body() b: CreateChatRequestDto) { return this.messaging.requestChat(r.auth.userId, b.recipientId, b.message); }
  @Get('requests') requests(@Req() r: AuthenticatedRequest) { return this.messaging.chatRequests(r.auth.userId); }
  @Put('requests/:requestId') @Throttle({ default: { limit: 10, ttl: 60000 } }) respondRequest(@Req() r: AuthenticatedRequest, @Param('requestId') id: string, @Body() b: RespondChatRequestDto) { return this.messaging.respondChatRequest(r.auth.userId, id, b.status); }
  @RequireSocialFeature('messaging') @Post('conversations') @Throttle({ default: { limit: 8, ttl: 60000 } }) start(@Req() r: AuthenticatedRequest, @Body() b: StartConversationDto) { return this.messaging.start(r.auth.userId, b.recipientId); }
  @Get('conversations/:id/messages') messages(@Req() r: AuthenticatedRequest, @Param('id') id: string, @Query('cursor') c?: string) { return this.messaging.messages(r.auth.userId, id, c); }
  @RequireSocialFeature('messaging') @Post('conversations/:id/messages') @Throttle({ default: { limit: 30, ttl: 60000 } }) send(@Req() r: AuthenticatedRequest, @Param('id') id: string, @Body() b: SendDirectMessageDto) { return this.messaging.send(r.auth.userId, id, b.body); }
  @Post('conversations/:id/read') markRead(@Req() r: AuthenticatedRequest, @Param('id') id: string) { return this.messaging.markRead(r.auth.userId, id); }
  @Post('conversations/:id/report') @Throttle({ default: { limit: 3, ttl: 60000 } }) report(@Req() r: AuthenticatedRequest, @Param('id') id: string, @Body() b: ReportConversationDto) { return this.messaging.report(r.auth.userId, id, b.reason, b.details); }
  @Get('me/privacy') privacy(@Req() r: AuthenticatedRequest) { return this.messaging.getPrivacy(r.auth.userId); }
  @Put('me/privacy') privacyUpdate(@Req() r: AuthenticatedRequest, @Body() b: UpdateMessagePrivacyDto) { return this.messaging.updatePrivacy(r.auth.userId, b.messagePrivacy); }
}
