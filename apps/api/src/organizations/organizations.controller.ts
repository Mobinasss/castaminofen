import { Inject, Body, Controller, Delete, Get, Param, Patch, Post, Req, UseGuards } from '@nestjs/common';
import { ApiExtraModels, ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { Request } from 'express';
import { AccessTokenGuard, type AuthenticatedRequest } from '../common/guards/access-token.guard';
import { PermissionsGuard } from '../common/guards/permissions.guard';
import { RequirePermissions } from '../common/decorators/require-permissions.decorator';
import { AcceptInvitationDto, ChangeMemberRoleDto, CreateOrganizationDto, InviteMemberDto, UpdateOrganizationDto } from '../auth/auth.dto';
import { OrganizationsService } from './organizations.service';

@ApiExtraModels(AcceptInvitationDto, ChangeMemberRoleDto, CreateOrganizationDto, InviteMemberDto, UpdateOrganizationDto)
@ApiTags('Organizations')
@ApiBearerAuth()
@UseGuards(AccessTokenGuard)
@Controller('organizations')
export class OrganizationsController {
  constructor(@Inject(OrganizationsService) private readonly organizations: OrganizationsService) {}

  @Post()
  create(@Body() input: CreateOrganizationDto, @Req() request: AuthenticatedRequest & Request) {
    return this.organizations.create(request.auth.userId, input, request);
  }

  @Get()
  list(@Req() request: AuthenticatedRequest) { return this.organizations.listForUser(request.auth.userId); }

  @Post('invitations/accept')
  accept(@Body() input: AcceptInvitationDto, @Req() request: AuthenticatedRequest & Request) {
    return this.organizations.acceptInvitation(request.auth.userId, input.token, request);
  }

  @Get(':organizationId')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('organization.read')
  get(@Param('organizationId') organizationId: string) { return this.organizations.get(organizationId); }

  @Patch(':organizationId')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('organization.update')
  update(@Param('organizationId') organizationId: string, @Req() request: AuthenticatedRequest, @Body() input: UpdateOrganizationDto) {
    return this.organizations.update(organizationId, request.auth.userId, input);
  }

  @Get(':organizationId/members')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('organization.members.read')
  members(@Param('organizationId') organizationId: string) { return this.organizations.listMembers(organizationId); }

  @Post(':organizationId/invitations')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('organization.invitations.manage')
  invite(@Param('organizationId') organizationId: string, @Body() input: InviteMemberDto, @Req() request: AuthenticatedRequest & Request) {
    return this.organizations.invite(organizationId, request.auth.userId, input, request);
  }

  @Delete(':organizationId/invitations/:invitationId')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('organization.invitations.manage')
  revokeInvitation(@Param('organizationId') organizationId: string, @Param('invitationId') invitationId: string, @Req() request: AuthenticatedRequest) {
    return this.organizations.revokeInvitation(organizationId, invitationId, request.auth.userId);
  }

  @Patch(':organizationId/members/:userId/role')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('organization.members.manage')
  changeRole(@Param('organizationId') organizationId: string, @Param('userId') userId: string, @Body() input: ChangeMemberRoleDto, @Req() request: AuthenticatedRequest) {
    return this.organizations.changeMemberRole(organizationId, userId, input.role, request.auth.userId);
  }

  @Delete(':organizationId/members/:userId')
  @UseGuards(PermissionsGuard)
  @RequirePermissions('organization.members.manage')
  removeMember(@Param('organizationId') organizationId: string, @Param('userId') userId: string, @Req() request: AuthenticatedRequest) {
    return this.organizations.removeMember(organizationId, userId, request.auth.userId);
  }
}
