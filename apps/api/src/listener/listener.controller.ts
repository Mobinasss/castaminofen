import { Inject, Body, Controller, Delete, Get, Param, Patch, Post, Query, Req, UseGuards } from '@nestjs/common';
import { ApiExtraModels, ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { AuthenticatedRequest } from '../common/guards/access-token.guard';
import { AccessTokenGuard } from '../common/guards/access-token.guard';
import { ListenerService } from './listener.service';
import { AddPlaylistItemDto, CreatePlaylistDto, ProgressDto, ReorderPlaylistDto, UpdatePlaylistDto } from './listener.dto';

@ApiExtraModels(AddPlaylistItemDto, CreatePlaylistDto, ProgressDto, ReorderPlaylistDto, UpdatePlaylistDto)
@ApiTags('Listener') @ApiBearerAuth() @UseGuards(AccessTokenGuard) @Controller('listener')
export class ListenerController {
  constructor(@Inject(ListenerService) private readonly service:ListenerService){}
  @Get('dashboard') dashboard(@Req() req:AuthenticatedRequest){return this.service.dashboard(req.auth.userId);}
  @Get('library') library(@Req() req:AuthenticatedRequest){return this.service.library(req.auth.userId);}
  @Get('history') history(@Req() req:AuthenticatedRequest,@Query('page') page?:string,@Query('limit') limit?:string){return this.service.history(req.auth.userId,Number(page??1),Number(limit??20));}
  @Get('podcasts/:podcastId/subscription') subscriptionStatus(@Req() req:AuthenticatedRequest,@Param('podcastId') id:string){return this.service.subscriptionStatus(req.auth.userId,id);}
  @Get('episodes/:episodeId/favorite') favoriteStatus(@Req() req:AuthenticatedRequest,@Param('episodeId') id:string){return this.service.favoriteStatus(req.auth.userId,id);}
  @Get('recommendations') recommendations(@Req() req:AuthenticatedRequest){return this.service.recommendations(req.auth.userId);}
  @Post('podcasts/:podcastId/subscribe') subscribe(@Req() req:AuthenticatedRequest,@Param('podcastId') id:string){return this.service.subscribe(req.auth.userId,id);}
  @Delete('podcasts/:podcastId/subscribe') unsubscribe(@Req() req:AuthenticatedRequest,@Param('podcastId') id:string){return this.service.unsubscribe(req.auth.userId,id);}
  @Post('episodes/:episodeId/favorite') favorite(@Req() req:AuthenticatedRequest,@Param('episodeId') id:string){return this.service.favorite(req.auth.userId,id);}
  @Delete('episodes/:episodeId/favorite') unfavorite(@Req() req:AuthenticatedRequest,@Param('episodeId') id:string){return this.service.unfavorite(req.auth.userId,id);}
  @Get('progress/:episodeId') getProgress(@Req() req:AuthenticatedRequest,@Param('episodeId') id:string){return this.service.getProgress(req.auth.userId,id);}
  @Post('progress') progress(@Req() req:AuthenticatedRequest,@Body() body:ProgressDto){return this.service.saveProgress(req.auth.userId,body);}
  @Get('playlists/:id') ownedPlaylist(@Req() req:AuthenticatedRequest,@Param('id') id:string){return this.service.ownedPlaylist(req.auth.userId,id);}
  @Post('playlists') createPlaylist(@Req() req:AuthenticatedRequest,@Body() body:CreatePlaylistDto){return this.service.createPlaylist(req.auth.userId,body);}
  @Patch('playlists/:id') updatePlaylist(@Req() req:AuthenticatedRequest,@Param('id') id:string,@Body() body:UpdatePlaylistDto){return this.service.updatePlaylist(req.auth.userId,id,body);}
  @Delete('playlists/:id') deletePlaylist(@Req() req:AuthenticatedRequest,@Param('id') id:string){return this.service.deletePlaylist(req.auth.userId,id);}
  @Post('playlists/:id/items') addItem(@Req() req:AuthenticatedRequest,@Param('id') id:string,@Body() body:AddPlaylistItemDto){return this.service.addPlaylistItem(req.auth.userId,id,body.episodeId);}
  @Delete('playlists/:id/items/:itemId') removeItem(@Req() req:AuthenticatedRequest,@Param('id') id:string,@Param('itemId') itemId:string){return this.service.removePlaylistItem(req.auth.userId,id,itemId);}
  @Patch('playlists/:id/reorder') reorder(@Req() req:AuthenticatedRequest,@Param('id') id:string,@Body() body:ReorderPlaylistDto){return this.service.reorderPlaylist(req.auth.userId,id,body.itemIds);}
}
@ApiTags('Public playlists') @Controller('catalog/playlists')
export class PublicPlaylistsController { constructor(@Inject(ListenerService) private readonly service:ListenerService){} @Get() list(){return this.service.listPublicPlaylists();} @Get(':slug') get(@Param('slug') slug:string){return this.service.publicPlaylist(slug);} }
