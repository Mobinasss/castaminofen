import {
  Body, Controller, Delete, Get, Inject, Param, Patch, Post, Query, Req, UseGuards
} from '@nestjs/common';
import { ApiBearerAuth, ApiExtraModels, ApiTags } from '@nestjs/swagger';
import { AccessTokenGuard, type AuthenticatedRequest } from '../common/guards/access-token.guard';
import { AdminRolesGuard } from '../common/guards/admin-roles.guard';
import { RequireAdminRoles } from '../common/decorators/require-admin-roles.decorator';
import {
  CandidateQueryDto, CreateDiscoverySourceDto, DecisionDto, ManualDiscoveryDto,
  MergeDuplicateDto, ReclassifyDto, RunDiscoveryDto, UpdateDiscoverySourceDto
} from './discovery.dto';
import { DiscoveryService } from './discovery.service';

@ApiExtraModels(
  CandidateQueryDto, CreateDiscoverySourceDto, DecisionDto, ManualDiscoveryDto,
  MergeDuplicateDto, ReclassifyDto, RunDiscoveryDto, UpdateDiscoverySourceDto
)
@ApiTags('Persian podcast discovery')
@ApiBearerAuth()
@UseGuards(AccessTokenGuard, AdminRolesGuard)
@RequireAdminRoles('SUPER_ADMIN', 'PLATFORM_ADMIN')
@Controller('discovery')
export class DiscoveryController {
  constructor(@Inject(DiscoveryService) private readonly discovery: DiscoveryService) {}

  @Get('overview') overview() { return this.discovery.overview(); }
  @Get('sources') sources() { return this.discovery.sources(); }
  @Get('podcasts/search') searchPodcasts(@Query('q') query = '') { return this.discovery.searchMergeTargets(query); }
  @Post('sources') createSource(@Body() body: CreateDiscoverySourceDto) { return this.discovery.createSource(body); }
  @Patch('sources/:id') updateSource(@Param('id') id: string, @Body() body: UpdateDiscoverySourceDto) { return this.discovery.updateSource(id, body); }
  @Delete('sources/:id') deleteSource(@Param('id') id: string) { return this.discovery.deleteSource(id); }
  @Post('sources/:id/run') runSource(@Param('id') id: string) { return this.discovery.runDiscovery(id); }
  @Get('sources/:id/history') sourceHistory(@Param('id') id: string) { return this.discovery.sourceHistory(id); }
  @Get('candidates') candidates(@Query() query: CandidateQueryDto) { return this.discovery.candidates(query); }
  @Get('candidates/:id') candidate(@Param('id') id: string) { return this.discovery.candidate(id); }
  @Post('run') run(@Body() body: RunDiscoveryDto) { return this.discovery.runDiscovery(body.sourceId); }
  @Get('runs') runs() { return this.discovery.runs(); }
  @Get('runs/:id/progress') runProgress(@Param('id') id: string) { return this.discovery.runProgress(id); }
  @Get('runs/:id') runDetail(@Param('id') id: string) { return this.discovery.runDetail(id); }
  @Get('review-queue') reviewQueue(@Query() query: CandidateQueryDto) { return this.discovery.reviewQueue(query); }
  @Post('candidates/:id/approve') approve(@Req() request: AuthenticatedRequest, @Param('id') id: string, @Body() body: DecisionDto) { return this.discovery.approve(request.auth.userId, id, body.reason); }
  @Post('candidates/:id/reject') reject(@Req() request: AuthenticatedRequest, @Param('id') id: string, @Body() body: DecisionDto) { return this.discovery.reject(request.auth.userId, id, body.reason); }
  @Post('candidates/:id/reclassify') reclassify(@Req() request: AuthenticatedRequest, @Param('id') id: string, @Body() body: ReclassifyDto) { return this.discovery.reclassify(request.auth.userId, id, body); }
  @Get('duplicates') duplicates(@Query() query: CandidateQueryDto) { return this.discovery.duplicates(query); }
  @Get('duplicates/:id') duplicate(@Param('id') id: string) { return this.discovery.candidate(id); }
  @Post('duplicates/:id/merge') merge(@Req() request: AuthenticatedRequest, @Param('id') id: string, @Body() body: MergeDuplicateDto) { return this.discovery.merge(request.auth.userId, id, body); }
  @Post('duplicates/:id/resolve') resolve(@Req() request: AuthenticatedRequest, @Param('id') id: string, @Body() body: DecisionDto) { return this.discovery.resolveDuplicate(request.auth.userId, id, body.reason); }
  @Get('analytics/languages') languageAnalytics() { return this.discovery.languageAnalytics(); }
  @Get('analytics/sources') sourceAnalytics() { return this.discovery.sourceAnalytics(); }
  @Get('analytics/discovery') discoveryAnalytics() { return this.discovery.discoveryAnalytics(); }
  @Get('feeds/health') feedHealth() { return this.discovery.feedHealth(); }
  @Post('feeds/:id/sync') syncFeed(@Param('id') id: string) { return this.discovery.syncFeed(id); }
  @Post('manual') manual(@Body() body: ManualDiscoveryDto) { return this.discovery.manual(body); }
}
