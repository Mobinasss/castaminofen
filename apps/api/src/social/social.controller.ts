import { Inject, Body, Controller, Delete, Get, Param, Patch, Post, Put, Query, Req, Res, UseGuards } from '@nestjs/common';
import { ApiExtraModels, ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import type { AuthenticatedRequest } from '../common/guards/access-token.guard';
import { AccessTokenGuard } from '../common/guards/access-token.guard';
import { SocialService } from './social.service';
import { CreateAvatarUploadDto, ConfirmAvatarUploadDto, UpdateInterestsDto, CreateCommentDto, CreateDiscussionDto, CreateDiscussionReplyDto, CreateReportDto, UpdateCommentDto, UpdatePrivacyDto, CreateSocialPostDto, UpdateSocialPostDto, CreateSocialPostCommentDto, SetEpisodeReactionDto, RepostSocialPostDto, SetPostCommentReactionDto } from './social.dto';
import { AvatarStorageService } from './avatar-storage.service';
import { Throttle } from '@nestjs/throttler';
import { RequireSocialFeature } from '../common/decorators/require-social-feature.decorator';
import { SocialFeatureService } from './social-feature.service';

@ApiExtraModels(CreateAvatarUploadDto, ConfirmAvatarUploadDto, UpdateInterestsDto, CreateCommentDto, CreateDiscussionDto, CreateDiscussionReplyDto, CreateReportDto, UpdateCommentDto, UpdatePrivacyDto, CreateSocialPostDto, UpdateSocialPostDto, CreateSocialPostCommentDto, SetEpisodeReactionDto, RepostSocialPostDto, SetPostCommentReactionDto)
@ApiTags('Social') @ApiBearerAuth() @UseGuards(AccessTokenGuard) @Controller('social')
export class SocialController {
  constructor(@Inject(SocialService) private readonly social: SocialService, @Inject(AvatarStorageService) private readonly avatars: AvatarStorageService) {}
  @Post('me/avatar/upload-url') avatarUpload(@Req() r: AuthenticatedRequest, @Body() b: CreateAvatarUploadDto) { return this.avatars.createUpload(r.auth.userId, b.contentType, b.size, 'avatar'); }
  @Post('me/cover/upload-url') coverUpload(@Req() r: AuthenticatedRequest, @Body() b: CreateAvatarUploadDto) { return this.avatars.createUpload(r.auth.userId, b.contentType, b.size, 'cover'); }
  @Post('me/avatar/confirm') confirmAvatar(@Req() r: AuthenticatedRequest, @Body() b: ConfirmAvatarUploadDto) { return this.avatars.confirmUpload(r.auth.userId, b.objectKey, 'avatar'); }
  @Post('me/cover/confirm') confirmCover(@Req() r: AuthenticatedRequest, @Body() b: ConfirmAvatarUploadDto) { return this.avatars.confirmUpload(r.auth.userId, b.objectKey, 'cover'); }
  @Delete('me/avatar') removeAvatar(@Req() r: AuthenticatedRequest) { return this.avatars.remove(r.auth.userId, 'avatar'); }
  @Delete('me/cover') removeCover(@Req() r: AuthenticatedRequest) { return this.avatars.remove(r.auth.userId, 'cover'); }
  @Get('me/interests') myInterests(@Req() r: AuthenticatedRequest) { return this.social.myInterests(r.auth.userId); }
  @Put('me/interests') updateInterests(@Req() r: AuthenticatedRequest, @Body() b: UpdateInterestsDto) { return this.social.updateInterests(r.auth.userId, b.categoryIds ?? []); }
  @Get('me/saved-posts') savedPosts(@Req() r: AuthenticatedRequest, @Query('cursor') c?: string) { return this.social.savedPosts(r.auth.userId, c); }
  @Get('me/blocked') blockedUsers(@Req() r: AuthenticatedRequest, @Query('cursor') c?: string) { return this.social.blockedUsers(r.auth.userId, c); }
  @Get('me/profile') myProfile(@Req() r: AuthenticatedRequest) { return this.social.myProfile(r.auth.userId); }
  @Patch('me/privacy') privacy(@Req() r: AuthenticatedRequest, @Body() b: UpdatePrivacyDto) { return this.social.updatePrivacy(r.auth.userId, b); }
  @Get('users/:userId/relationship') relationship(@Req() r: AuthenticatedRequest, @Param('userId') id: string) { return this.social.relationshipStatus(r.auth.userId, id); }
  @Get('users/:userId/follow-status') followStatus(@Req() r: AuthenticatedRequest, @Param('userId') id: string) { return this.social.followStatus(r.auth.userId, id); }
  @RequireSocialFeature('follow') @Post('users/:userId/follow') follow(@Req() r: AuthenticatedRequest, @Param('userId') id: string) { return this.social.follow(r.auth.userId, id); }
  @RequireSocialFeature('follow') @Delete('users/:userId/follow') unfollow(@Req() r: AuthenticatedRequest, @Param('userId') id: string) { return this.social.unfollow(r.auth.userId, id); }
  @Get('users/:userId/followers') followers(@Req() r: AuthenticatedRequest, @Param('userId') id: string, @Query('cursor') c?: string) { return this.social.followList(r.auth.userId, id, 'followers', c); }
  @Get('users/:userId/following') following(@Req() r: AuthenticatedRequest, @Param('userId') id: string, @Query('cursor') c?: string) { return this.social.followList(r.auth.userId, id, 'following', c); }
  @Post('users/:userId/block') block(@Req() r: AuthenticatedRequest, @Param('userId') id: string) { return this.social.block(r.auth.userId, id); }
  @Delete('users/:userId/block') unblock(@Req() r: AuthenticatedRequest, @Param('userId') id: string) { return this.social.unblock(r.auth.userId, id); }
  @Get('discover/users') recommendedUsers(@Req() r: AuthenticatedRequest, @Query('limit') limit?: string) { return this.social.recommendedUsers(r.auth.userId, Number(limit ?? 12)); }
  @Get('discover/podcasts') recommendedPodcasts(@Req() r: AuthenticatedRequest, @Query('limit') limit?: string) { return this.social.recommendedPodcasts(r.auth.userId, Number(limit ?? 12)); }
  @Get('discover/playlists') trendingPlaylists(@Query('limit') limit?: string) { return this.social.trendingPlaylists(Number(limit ?? 20)); }
  @Get('discover/posts') trendingPosts(@Req() r: AuthenticatedRequest, @Query('limit') limit?: string) { return this.social.trendingPosts(r.auth.userId, Number(limit ?? 20)); }
  @Get('discover/categories') popularCategories() { return this.social.popularCategories(); }
  @Get('search') searchSocial(@Req() r: AuthenticatedRequest, @Query('q') q = '', @Query('limit') limit?: string) { return this.social.searchSocial(r.auth.userId, q, Number(limit ?? 10)); }
  @Get('feed') feed(@Req() r: AuthenticatedRequest, @Query('cursor') c?: string) { return this.social.feed(r.auth.userId, c); }
  @Post('posts') @Throttle({ default: { limit: 8, ttl: 60000 } }) createPost(@Req() r: AuthenticatedRequest, @Body() b: CreateSocialPostDto) { return this.social.createPost(r.auth.userId, b); }
  @Get('posts/discover') discoverFeed(@Req() r: AuthenticatedRequest, @Query('cursor') c?: string) { return this.social.discoverFeed(r.auth.userId, c); }
  @Post('me/listening-history/:historyId/share') @Throttle({ default: { limit: 3, ttl: 60000 } }) shareListening(@Req() r: AuthenticatedRequest, @Param('historyId') id: string, @Body() b: UpdateSocialPostDto) { return this.social.shareListeningHistory(r.auth.userId, id, b.body); }
  @Post('playlists/:playlistId/share') @Throttle({ default: { limit: 5, ttl: 60000 } }) sharePlaylist(@Req() r: AuthenticatedRequest, @Param('playlistId') id: string, @Body() b: UpdateSocialPostDto) { return this.social.sharePlaylist(r.auth.userId, id, b.body); }
  @Get('posts/feed') socialFeed(@Req() r: AuthenticatedRequest, @Query('cursor') c?: string) { return this.social.socialFeed(r.auth.userId, c); }
  @Get('posts/:postId') postDetail(@Req() r: AuthenticatedRequest, @Param('postId') id: string) { return this.social.visiblePostForController(r.auth.userId, id); }
  @Patch('posts/:postId') @Throttle({ default: { limit: 10, ttl: 60000 } }) updatePost(@Req() r: AuthenticatedRequest, @Param('postId') id: string, @Body() b: UpdateSocialPostDto) { return this.social.updatePost(r.auth.userId, id, b.body); }
  @Delete('posts/:postId') @Throttle({ default: { limit: 10, ttl: 60000 } }) deletePost(@Req() r: AuthenticatedRequest, @Param('postId') id: string) { return this.social.deletePost(r.auth.userId, id); }
  @RequireSocialFeature('likes') @Post('posts/:postId/like') @Throttle({ default: { limit: 30, ttl: 60000 } }) likePost(@Req() r: AuthenticatedRequest, @Param('postId') id: string) { return this.social.togglePostLike(r.auth.userId, id, true); }
  @Delete('posts/:postId/like') unlikePost(@Req() r: AuthenticatedRequest, @Param('postId') id: string) { return this.social.togglePostLike(r.auth.userId, id, false); }
  @RequireSocialFeature('sharing') @Post('posts/:postId/repost') @Throttle({ default: { limit: 8, ttl: 60000 } }) repost(@Req() r: AuthenticatedRequest, @Param('postId') id: string, @Body() b: RepostSocialPostDto) { return this.social.togglePostRepost(r.auth.userId, id, true, b.comment); }
  @RequireSocialFeature('bookmarks') @Post('posts/:postId/save') @Throttle({ default: { limit: 30, ttl: 60000 } }) savePost(@Req() r: AuthenticatedRequest, @Param('postId') id: string) { return this.social.savePost(r.auth.userId, id, true); }
  @Delete('posts/:postId/save') unsavePost(@Req() r: AuthenticatedRequest, @Param('postId') id: string) { return this.social.savePost(r.auth.userId, id, false); }
  @Delete('posts/:postId/repost') unrepost(@Req() r: AuthenticatedRequest, @Param('postId') id: string) { return this.social.togglePostRepost(r.auth.userId, id, false); }
  @Get('posts/:postId/comments') postComments(@Req() r: AuthenticatedRequest, @Param('postId') id: string) { return this.social.listPostComments(r.auth.userId, id); }
  @Patch('post-comments/:commentId') @Throttle({ default: { limit: 10, ttl: 60000 } }) updatePostComment(@Req() r: AuthenticatedRequest, @Param('commentId') id: string, @Body() b: UpdateCommentDto) { return this.social.updatePostComment(r.auth.userId, id, b.body); }
  @Delete('post-comments/:commentId') @Throttle({ default: { limit: 10, ttl: 60000 } }) deletePostComment(@Req() r: AuthenticatedRequest, @Param('commentId') id: string) { return this.social.deletePostComment(r.auth.userId, id); }
  @RequireSocialFeature('reactions') @Post('post-comments/:commentId/reaction') @Throttle({ default: { limit: 20, ttl: 60000 } }) reactPostComment(@Req() r: AuthenticatedRequest, @Param('commentId') id: string, @Body() b: SetPostCommentReactionDto) { return this.social.reactToPostComment(r.auth.userId, id, b.reaction); }
  @Delete('post-comments/:commentId/reaction') clearPostCommentReaction(@Req() r: AuthenticatedRequest, @Param('commentId') id: string) { return this.social.reactToPostComment(r.auth.userId, id, null); }
  @RequireSocialFeature('comments') @Post('posts/:postId/comments') @Throttle({ default: { limit: 10, ttl: 60000 } }) createPostComment(@Req() r: AuthenticatedRequest, @Param('postId') id: string, @Body() b: CreateSocialPostCommentDto) { return this.social.createPostComment(r.auth.userId, id, b.body, b.parentId); }
  @Get('users/:userId/posts') profilePosts(@Req() r: AuthenticatedRequest, @Param('userId') id: string, @Query('cursor') c?: string) { return this.social.profilePosts(r.auth.userId, id, c); }
  @Get('notifications') notifications(@Req() r: AuthenticatedRequest, @Query('unread') unread?: string) { return this.social.notifications(r.auth.userId, unread === 'true'); }
  @Patch('notifications/:id/read') readNotification(@Req() r: AuthenticatedRequest, @Param('id') id: string) { return this.social.markNotificationRead(r.auth.userId, id); }
  @RequireSocialFeature('reports') @Post('reports') @Throttle({ default: { limit: 5, ttl: 60000 } }) report(@Req() r: AuthenticatedRequest, @Body() b: CreateReportDto) { return this.social.report(r.auth.userId, b); }
  @Get('episodes/:episodeId/reaction') myEpisodeReaction(@Req() r: AuthenticatedRequest, @Param('episodeId') id: string) { return this.social.episodeReactionSummary(id, r.auth.userId); }
  @RequireSocialFeature('reactions') @Post('episodes/:episodeId/reaction') @Throttle({ default: { limit: 20, ttl: 60000 } }) setEpisodeReaction(@Req() r: AuthenticatedRequest, @Param('episodeId') id: string, @Body() b: SetEpisodeReactionDto) { return this.social.setEpisodeReaction(r.auth.userId, id, b.reaction); }
  @Delete('episodes/:episodeId/reaction') @Throttle({ default: { limit: 20, ttl: 60000 } }) clearEpisodeReaction(@Req() r: AuthenticatedRequest, @Param('episodeId') id: string) { return this.social.clearEpisodeReaction(r.auth.userId, id); }
  @RequireSocialFeature('comments') @Post('episodes/:episodeId/comments') @Throttle({ default: { limit: 8, ttl: 60000 } }) createComment(@Req() r: AuthenticatedRequest, @Param('episodeId') id: string, @Body() b: CreateCommentDto) { return this.social.createComment(r.auth.userId, id, b); }
  @Patch('comments/:commentId') updateComment(@Req() r: AuthenticatedRequest, @Param('commentId') id: string, @Body() b: UpdateCommentDto) { return this.social.updateComment(r.auth.userId, id, b.body); }
  @Delete('comments/:commentId') deleteComment(@Req() r: AuthenticatedRequest, @Param('commentId') id: string) { return this.social.deleteComment(r.auth.userId, id); }
  @Post('comments/:commentId/like') like(@Req() r: AuthenticatedRequest, @Param('commentId') id: string) { return this.social.likeComment(r.auth.userId, id, true); }
  @Delete('comments/:commentId/like') unlike(@Req() r: AuthenticatedRequest, @Param('commentId') id: string) { return this.social.likeComment(r.auth.userId, id, false); }
  @RequireSocialFeature('group_discussions') @Post('episodes/:episodeId/discussions') @Throttle({ default: { limit: 5, ttl: 60000 } }) createDiscussion(@Req() r: AuthenticatedRequest, @Param('episodeId') id: string, @Body() b: CreateDiscussionDto) { return this.social.createDiscussion(r.auth.userId, id, b); }
  @Get('discussions/:discussionId') discussionDetail(@Param('discussionId') id: string) { return this.social.discussionDetail(id); }
  @RequireSocialFeature('discussion_replies') @Post('discussions/:discussionId/replies') @Throttle({ default: { limit: 10, ttl: 60000 } }) reply(@Req() r: AuthenticatedRequest, @Param('discussionId') id: string, @Body() b: CreateDiscussionReplyDto) { return this.social.replyDiscussion(r.auth.userId, id, b); }
}

@ApiTags('Social feature configuration')
@Controller('social/features')
export class PublicSocialFeaturesController {
  constructor(@Inject(SocialFeatureService) private readonly features: SocialFeatureService) {}
  @Get() status() { return this.features.publicStatus(); }
}

@ApiTags('Public profiles') @Controller('profiles')
export class PublicProfilesController {
  constructor(@Inject(SocialService) private readonly social: SocialService, @Inject(AvatarStorageService) private readonly avatars: AvatarStorageService) {}
  @Get('by-id/:userId') byId(@Param('userId') userId: string) { return this.social.publicProfileById(userId); }
  @Get(':handle/avatar') async avatar(@Param('handle') handle: string, @Res() res: Response) { const key = await this.social.publicAvatarKey(handle); const image = await this.avatars.readPublicImage(key, 'avatar'); if (!image) return res.status(404).end(); res.setHeader('Content-Type', image.contentType); res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin'); res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=300'); res.setHeader('X-Content-Type-Options', 'nosniff'); return res.send(image.body); }
  @Get(':handle/cover') async cover(@Param('handle') handle: string, @Res() res: Response) { const key = await this.social.publicCoverKey(handle); const image = await this.avatars.readPublicImage(key, 'cover'); if (!image) return res.status(404).end(); res.setHeader('Content-Type', image.contentType); res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin'); res.setHeader('Cache-Control', 'public, max-age=60, stale-while-revalidate=300'); res.setHeader('X-Content-Type-Options', 'nosniff'); return res.send(image.body); }
  @Get(':handle/posts') posts(@Param('handle') handle: string, @Query('cursor') cursor?: string) { return this.social.publicProfilePosts(handle, cursor); }
  @Get(':handle') get(@Param('handle') handle: string) { return this.social.publicProfile(handle); }
}

@ApiTags('Public episode community') @Controller('social/episodes')
export class PublicEpisodeSocialController {
  constructor(@Inject(SocialService) private readonly social: SocialService) {}
  @Get(':episodeId/comments') comments(@Param('episodeId') id: string, @Query('before') before?: string) { return this.social.listComments(id, undefined, before); }
  @Get(':episodeId/reactions') reactions(@Param('episodeId') id: string) { return this.social.episodeReactionSummary(id); }
  @Get(':episodeId/discussions') discussions(@Param('episodeId') id: string) { return this.social.listDiscussions(id); }
}
