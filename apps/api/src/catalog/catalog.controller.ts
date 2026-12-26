import { Inject, Controller, Get, Post, Patch, Delete, Param, Query, Body, Req, Res, Headers, UseGuards, ParseIntPipe, DefaultValuePipe, BadRequestException } from '@nestjs/common';
import { ApiExtraModels, ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Response } from 'express';
import type { AuthenticatedRequest } from '../common/guards/access-token.guard';
import { AccessTokenGuard } from '../common/guards/access-token.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import { CatalogService } from './catalog.service';
import { CreatePodcastDto, CreateEpisodeDto, UpdatePodcastDto, UpdateEpisodeDto } from './catalog.dto';
import type { CreatePodcastMediaUploadDto, ConfirmPodcastMediaUploadDto, InitiatePodcastMultipartDto, PodcastMultipartPartDto, CompletePodcastMultipartDto } from './catalog.dto';
import { AvatarStorageService } from '../social/avatar-storage.service';

@ApiExtraModels(CreatePodcastDto, CreateEpisodeDto, UpdatePodcastDto, UpdateEpisodeDto)
@ApiTags('Catalog')
@Controller('catalog')
export class CatalogController {
  constructor(
    @Inject(CatalogService) private readonly catalog: CatalogService,
    @Inject(AvatarStorageService) private readonly mediaStorage: AvatarStorageService
  ) {}

  @Get('categories') categories() { return this.catalog.listCategories(); }
  @Get('search') searchAll(@Query('q') q = '') { return this.catalog.searchAll(q); }
  @Get('ui/navigation') uiNavigation() { return this.catalog.uiNavigation(); }
  @Get('ui/typography') typographySettings() { return this.catalog.typographySettings(); }
  @Get('home-hero') homeHero() { return this.catalog.homeHero(); }
  @Get('page-sections') pageSections() { return this.catalog.pageSections(); }
  @Get('episodes/latest') latest(@Query('page',new DefaultValuePipe(1),ParseIntPipe) page=1,@Query('limit',new DefaultValuePipe(20),ParseIntPipe) limit=20){return this.catalog.latestEpisodes(page,limit);}
  @Get('episodes/trending') trending(@Query('limit',new DefaultValuePipe(10),ParseIntPipe) limit=10){return this.catalog.trendingEpisodes(limit);}
  @Get('podcasts/featured') featured(@Query('limit',new DefaultValuePipe(8),ParseIntPipe) limit=8){return this.catalog.featuredPodcasts(limit);}
  @Get('podcasts/popular') popular(@Query('limit',new DefaultValuePipe(8),ParseIntPipe) limit=8){return this.catalog.popularPodcasts(limit);}

  @Get('podcasts')
  podcasts(@Query('q') q?:string, @Query('language') language?:string, @Query('category') category?:string,
    @Query('page',new DefaultValuePipe(1),ParseIntPipe) page=1, @Query('limit',new DefaultValuePipe(20),ParseIntPipe) limit=20) {
    return this.catalog.listPodcasts({ ...(q !== undefined ? { q } : {}), ...(language !== undefined ? { language } : {}), ...(category !== undefined ? { category } : {}), page, limit });
  }

  @Get('creators/:handle') creator(@Param('handle') handle:string){return this.catalog.getCreator(handle);}

  @Get('episodes/search') searchEpisodes(@Query('q') q = '') { return this.catalog.searchEpisodes(q); }
  @Get('episodes/:id/waveform') waveform(@Param('id') id:string) { return this.catalog.getEpisodeWaveform(id); }
  @Get('episodes/:id') episode(@Param('id') id:string) { return this.catalog.getEpisode(id); }

  @Get('podcasts/:slug') podcast(@Param('slug') slug:string) { return this.catalog.getPodcast(slug); }
  @Get('podcasts/:slug/cover')
  async podcastCover(@Param('slug') slug:string, @Res() res:Response) {
    const key = await this.catalog.findPodcastCoverObject(slug);
    if (!key) return res.status(404).end();
    const image = await this.mediaStorage.readObject(key);
    if (!image) return res.status(404).end();
    res.setHeader('Content-Type', image.contentType);
    res.setHeader('Cache-Control', 'public, max-age=3600, stale-while-revalidate=86400');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (image.body && typeof image.body === 'object' && 'pipe' in image.body) {
      return image.body.pipe(res.status(image.status));
    }
    return image.body ? res.status(image.status).send(image.body) : res.status(image.status).end();
  }
  @Get('episodes/:id/cover')
  async episodeCover(@Param('id') id:string, @Res() res:Response) {
    const key = await this.catalog.findEpisodeCoverObject(id);
    if (!key) return res.status(404).end();
    const image = await this.mediaStorage.readObject(key);
    if (!image) return res.status(404).end();
    res.setHeader('Content-Type', image.contentType);
    res.setHeader('Cache-Control', 'public, max-age=3600, stale-while-revalidate=86400');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (image.body && typeof image.body === 'object' && 'pipe' in image.body) {
      return image.body.pipe(res.status(image.status));
    }
    return image.body ? res.status(image.status).send(image.body) : res.status(image.status).end();
  }
  @Get('episodes/:id/audio')
  async episodeAudio(@Param('id') id:string, @Headers('range') range:string|undefined, @Res() res:Response) {
    const key = await this.catalog.findEpisodeAudioObject(id);
    if (!key) return res.status(404).end();
    const media = await this.mediaStorage.readObject(key, range);
    if (!media) return res.status(404).end();
    res.setHeader('Accept-Ranges', 'bytes');
    res.setHeader('Content-Type', media.contentType);
    res.setHeader('Cache-Control', 'public, max-age=300, stale-while-revalidate=3600');
    res.setHeader('Cross-Origin-Resource-Policy', 'cross-origin');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    if (media.contentRange) res.setHeader('Content-Range', media.contentRange);
    if (media.contentLength) res.setHeader('Content-Length', media.contentLength);
    if (media.status === 416) return res.status(416).end();
    if (media.body && typeof media.body === 'object' && 'pipe' in media.body) {
      const body = media.body;
      res.on('close', () => { if (!res.writableEnded && typeof body.destroy === 'function') body.destroy(); });
      body.on('error', () => { if (!res.headersSent) res.status(502).end(); else res.destroy(); });
      return body.pipe(res.status(media.status));
    }
    return res.status(media.status).end();
  }
}

@ApiTags('Creator podcasts')
@ApiBearerAuth()
@UseGuards(AccessTokenGuard, PermissionsGuard)
@Controller('organizations/:organizationId/podcasts')
export class CreatorPodcastsController {
  constructor(
    @Inject(CatalogService) private readonly catalog: CatalogService,
    @Inject(AvatarStorageService) private readonly mediaStorage: AvatarStorageService
  ) {}

  @Post()
  @RequirePermissions('podcast.create')
  create(@Param('organizationId') organizationId:string, @Req() req:AuthenticatedRequest, @Body() body:CreatePodcastDto) {
    return this.catalog.createForOrganization(organizationId,req.auth.userId,body);
  }

  @Post(':podcastId/episodes')
  @RequirePermissions('podcast.update')
  createEpisode(@Param('organizationId') organizationId:string, @Param('podcastId') podcastId:string, @Body() body:CreateEpisodeDto) {
    return this.catalog.createEpisode(organizationId,podcastId,body);
  }

  @Patch(':podcastId')
  @RequirePermissions('podcast.update')
  update(@Param('organizationId') organizationId:string, @Param('podcastId') podcastId:string, @Body() body:UpdatePodcastDto) {
    return this.catalog.updateForOrganization(organizationId,podcastId,body);
  }

  @Post(':podcastId/media/upload-url')
  @RequirePermissions('podcast.update')
  createMediaUpload(
    @Param('organizationId') organizationId:string,
    @Param('podcastId') podcastId:string,
    @Req() req:AuthenticatedRequest,
    @Body() body:CreatePodcastMediaUploadDto
  ) {
    return this.mediaStorage.createPodcastMediaUpload({
      userId:req.auth.userId, organizationId, podcastId, ...(body.episodeId ? {episodeId:body.episodeId} : {}),
      kind:body.kind, contentType:body.contentType, size:body.size
    });
  }

  @Post(':podcastId/media/confirm')
  @RequirePermissions('podcast.update')
  confirmMediaUpload(
    @Param('organizationId') organizationId:string,
    @Param('podcastId') podcastId:string,
    @Req() req:AuthenticatedRequest,
    @Body() body:ConfirmPodcastMediaUploadDto
  ) {
    return this.mediaStorage.confirmPodcastMediaUpload({
      userId:req.auth.userId, organizationId, podcastId, objectKey:body.objectKey,
      ...(body.durationSeconds !== undefined ? {durationSeconds:body.durationSeconds} : {}),
      ...(body.width !== undefined ? {width:body.width} : {}),
      ...(body.height !== undefined ? {height:body.height} : {})
    });
  }

  @Post(':podcastId/media/multipart/initiate')
  @RequirePermissions('podcast.update')
  initiateMultipart(
    @Param('organizationId') organizationId:string,@Param('podcastId') podcastId:string,
    @Req() req:AuthenticatedRequest,@Body() body:InitiatePodcastMultipartDto
  ) {
    return this.mediaStorage.initiatePodcastMultipartUpload({
      userId:req.auth.userId,organizationId,podcastId,episodeId:body.episodeId,
      contentType:body.contentType,size:body.size
    });
  }

  @Post(':podcastId/media/multipart/part')
  @RequirePermissions('podcast.update')
  multipartPart(
    @Param('organizationId') organizationId:string,@Param('podcastId') podcastId:string,
    @Req() req:AuthenticatedRequest,@Body() body:PodcastMultipartPartDto
  ) {
    return this.mediaStorage.multipartPartUrl({
      userId:req.auth.userId,organizationId,podcastId,
      objectKey:body.objectKey,uploadId:body.uploadId,partNumber:body.partNumber
    });
  }

  @Post(':podcastId/media/multipart/parts')
  @RequirePermissions('podcast.update')
  multipartParts(
    @Param('organizationId') organizationId:string,@Param('podcastId') podcastId:string,
    @Req() req:AuthenticatedRequest,@Body() body:{objectKey:string;uploadId:string}
  ) {
    return this.mediaStorage.multipartListParts({
      userId:req.auth.userId,organizationId,podcastId,objectKey:body.objectKey,uploadId:body.uploadId
    });
  }

  @Post(':podcastId/media/multipart/complete')
  @RequirePermissions('podcast.update')
  completeMultipart(
    @Param('organizationId') organizationId:string,@Param('podcastId') podcastId:string,
    @Req() req:AuthenticatedRequest,@Body() body:CompletePodcastMultipartDto
  ) {
    return this.mediaStorage.completePodcastMultipartUpload({
      userId:req.auth.userId,organizationId,podcastId,episodeId:body.episodeId,
      objectKey:body.objectKey,uploadId:body.uploadId,
      ...(body.durationSeconds !== undefined ? {durationSeconds:body.durationSeconds}:{}),
      parts:body.parts
    });
  }

  @Post(':podcastId/media/multipart/abort')
  @RequirePermissions('podcast.update')
  abortMultipart(
    @Param('organizationId') organizationId:string,@Param('podcastId') podcastId:string,
    @Req() req:AuthenticatedRequest,@Body() body:{objectKey:string;uploadId:string}
  ) {
    return this.mediaStorage.abortPodcastMultipartUpload({
      userId:req.auth.userId,organizationId,podcastId,objectKey:body.objectKey,uploadId:body.uploadId
    });
  }

  @Delete(':podcastId/media/podcast-cover')
  @RequirePermissions('podcast.update')
  removePodcastCover(@Param('organizationId') organizationId:string,@Param('podcastId') podcastId:string,@Req() req:AuthenticatedRequest) {
    return this.mediaStorage.removePodcastMedia({userId:req.auth.userId,organizationId,podcastId,kind:'podcast-cover'});
  }

  @Delete(':podcastId/media/episode/:episodeId/:kind')
  @RequirePermissions('podcast.update')
  removeEpisodeMedia(
    @Param('organizationId') organizationId:string,@Param('podcastId') podcastId:string,
    @Param('episodeId') episodeId:string,@Param('kind') kind:string,@Req() req:AuthenticatedRequest
  ) {
    if (kind !== 'cover' && kind !== 'audio') throw new BadRequestException('Invalid episode media kind');
    return this.mediaStorage.removePodcastMedia({
      userId:req.auth.userId,organizationId,podcastId,episodeId,
      kind:kind === 'cover' ? 'episode-cover' : 'episode-audio'
    });
  }
}


@ApiTags('Creator Studio')
@ApiBearerAuth()
@UseGuards(AccessTokenGuard, PermissionsGuard)
@Controller('organizations/:organizationId/studio')
export class CreatorStudioController {
  constructor(@Inject(CatalogService) private readonly catalog: CatalogService) {}

  @Get('overview')
  @RequirePermissions('analytics.read')
  overview(@Param('organizationId') organizationId: string) { return this.catalog.studioOverview(organizationId); }

  @Get('podcasts')
  @RequirePermissions('podcast.read')
  podcasts(@Param('organizationId') organizationId: string) { return this.catalog.listOrganizationPodcasts(organizationId); }

  @Get('episodes')
  @RequirePermissions('podcast.read')
  episodes(@Param('organizationId') organizationId: string, @Query('podcastId') podcastId?: string) { return this.catalog.listOrganizationEpisodes(organizationId, podcastId); }

  @Get('podcasts/:podcastId/rss')
  @RequirePermissions('podcast.read')
  rss(@Param('organizationId') organizationId: string, @Param('podcastId') podcastId: string) {
    return this.catalog.validateRssFeed(organizationId, podcastId);
  }

  @Patch('episodes/:episodeId')
  @RequirePermissions('podcast.update')
  updateEpisode(@Param('organizationId') organizationId: string, @Param('episodeId') episodeId: string, @Body() input: UpdateEpisodeDto) {
    return this.catalog.updateEpisode(organizationId, episodeId, input);
  }

  @Delete('episodes/:episodeId')
  @RequirePermissions('podcast.update')
  deleteEpisode(@Param('organizationId') organizationId: string, @Param('episodeId') episodeId: string) {
    return this.catalog.deleteEpisode(organizationId, episodeId);
  }
}

@ApiTags('Podcast feeds')
@Controller('feeds')
export class PodcastFeedController {
  constructor(@Inject(CatalogService) private readonly catalog: CatalogService) {}

  @Get(':slug')
  async feed(@Param('slug') rawSlug:string, @Res() res:Response) {
    const slug = rawSlug.endsWith('.xml') ? rawSlug.slice(0, -4) : rawSlug;
    const generated = await this.catalog.generateRssFeed(slug);
    res.setHeader('Content-Type', 'application/rss+xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300, stale-while-revalidate=900');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Last-Modified', generated.lastBuildDate);
    return res.status(200).send(generated.xml);
  }
}
