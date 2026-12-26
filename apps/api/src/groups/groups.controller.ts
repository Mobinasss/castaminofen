import { Inject, Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiExtraModels, ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { AccessTokenGuard, type AuthenticatedRequest } from '../common/guards/access-token.guard';
import { GroupsService } from './groups.service';
import { AcceptGroupInviteDto, CreateGroupCommentDto, CreateGroupDto, CreateGroupInviteDto, CreateGroupPostDto, GroupMemberRoleDto, GroupModerationDto, GroupReportDto, UpdateGroupDto } from './groups.dto';
import { RequireSocialFeature } from '../common/decorators/require-social-feature.decorator';
@ApiTags('Public podcast groups') @Controller('groups')
export class PublicPodcastGroupsController { constructor(@Inject(GroupsService) private readonly groups: GroupsService) {} @Get('podcast/:podcastId') podcastGroup(@Param('podcastId') id:string) { return this.groups.publicPodcastGroup(id); } }

@ApiExtraModels(AcceptGroupInviteDto, CreateGroupCommentDto, CreateGroupDto, CreateGroupInviteDto, CreateGroupPostDto, GroupMemberRoleDto, GroupModerationDto, GroupReportDto, UpdateGroupDto)
@ApiTags('Listener groups') @ApiBearerAuth() @UseGuards(AccessTokenGuard) @Controller('groups')
export class GroupsController {
  constructor(@Inject(GroupsService) private readonly groups: GroupsService) {}
  @Get() discover(@Req() r: AuthenticatedRequest, @Query('cursor') c?: string, @Query('categoryId') categoryId?: string) { return this.groups.discover(r.auth.userId,c,categoryId); }
  @Get('mine') mine(@Req() r: AuthenticatedRequest) { return this.groups.mine(r.auth.userId); }
  @RequireSocialFeature('groups') @Post() @Throttle({ default: { limit: 3, ttl: 60000 } }) create(@Req() r: AuthenticatedRequest,@Body() b: CreateGroupDto) { return this.groups.create(r.auth.userId,b); }
  @Post('invitations/accept') @Throttle({ default: { limit: 10, ttl: 60000 } }) accept(@Req() r: AuthenticatedRequest,@Body() b: AcceptGroupInviteDto) { return this.groups.acceptInvite(r.auth.userId,b.token); }
  @Get(':groupId') detail(@Req() r: AuthenticatedRequest,@Param('groupId') id:string) { return this.groups.detail(r.auth.userId,id); }
  @Delete(':groupId') archive(@Req() r: AuthenticatedRequest,@Param('groupId') id:string) { return this.groups.archive(r.auth.userId,id); }
  @Patch(':groupId') update(@Req() r: AuthenticatedRequest,@Param('groupId') id:string,@Body() b:UpdateGroupDto) { return this.groups.update(r.auth.userId,id,b); }
  @RequireSocialFeature('group_membership') @Post(':groupId/join') @Throttle({ default: { limit: 10, ttl: 60000 } }) join(@Req() r: AuthenticatedRequest,@Param('groupId') id:string) { return this.groups.join(r.auth.userId,id); }
  @Delete(':groupId/leave') leave(@Req() r: AuthenticatedRequest,@Param('groupId') id:string) { return this.groups.leave(r.auth.userId,id); }
  @Get(':groupId/members') members(@Req() r: AuthenticatedRequest,@Param('groupId') id:string) { return this.groups.members(r.auth.userId,id); }
  @Patch(':groupId/members/:userId/role') @Throttle({ default: { limit: 10, ttl: 60000 } }) role(@Req() r: AuthenticatedRequest,@Param('groupId') id:string,@Param('userId') uid:string,@Body() b:GroupMemberRoleDto) { return this.groups.setRole(r.auth.userId,id,uid,b.role); }
  @Delete(':groupId/members/:userId') remove(@Req() r: AuthenticatedRequest,@Param('groupId') id:string,@Param('userId') uid:string) { return this.groups.removeMember(r.auth.userId,id,uid,false); }
  @Post(':groupId/members/:userId/ban') ban(@Req() r: AuthenticatedRequest,@Param('groupId') id:string,@Param('userId') uid:string) { return this.groups.removeMember(r.auth.userId,id,uid,true); }
  @RequireSocialFeature('group_posts') @Post(':groupId/posts') @Throttle({ default: { limit: 10, ttl: 60000 } }) post(@Req() r: AuthenticatedRequest,@Param('groupId') id:string,@Body() b:CreateGroupPostDto) { return this.groups.createPost(r.auth.userId,id,b.body); }
  @Post('posts/:postId/comments') @Throttle({ default: { limit: 15, ttl: 60000 } }) comment(@Req() r: AuthenticatedRequest,@Param('postId') id:string,@Body() b:CreateGroupCommentDto) { return this.groups.createComment(r.auth.userId,id,b.body,b.parentId); }
  @Post(':groupId/invitations') @Throttle({ default: { limit: 5, ttl: 60000 } }) invite(@Req() r: AuthenticatedRequest,@Param('groupId') id:string,@Body() b:CreateGroupInviteDto) { return this.groups.createInvite(r.auth.userId,id,b); }
  @Delete(':groupId/invitations/:inviteId') revoke(@Req() r: AuthenticatedRequest,@Param('groupId') id:string,@Param('inviteId') iid:string) { return this.groups.revokeInvite(r.auth.userId,id,iid); }
  @Patch(':groupId/posts/:postId/moderation') moderatePost(@Req() r: AuthenticatedRequest,@Param('groupId') id:string,@Param('postId') pid:string,@Body() b:GroupModerationDto) { return this.groups.moderatePost(r.auth.userId,id,pid,b.hidden); }
  @Patch(':groupId/comments/:commentId/moderation') moderateComment(@Req() r: AuthenticatedRequest,@Param('groupId') id:string,@Param('commentId') cid:string,@Body() b:GroupModerationDto) { return this.groups.moderateComment(r.auth.userId,id,cid,b.hidden); }
  @Post(':groupId/reports/:targetType/:targetId') @Throttle({ default: { limit: 3, ttl: 60000 } }) report(@Req() r: AuthenticatedRequest,@Param('groupId') id:string,@Param('targetType') type:'GROUP'|'GROUP_POST'|'GROUP_COMMENT',@Param('targetId') tid:string,@Body() b:GroupReportDto) { return this.groups.report(r.auth.userId,id,type,tid,b.reason,b.details); }
}
