import { Inject, BadRequestException, ConflictException, ForbiddenException, Injectable, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import { createOpaqueToken, hashIpAddress, sha256 } from '../common/security/crypto';
import type { CreateOrganizationDto, InviteMemberDto } from '../auth/auth.dto';
import type { Request } from 'express';

@Injectable()
export class OrganizationsService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async create(userId: string, input: CreateOrganizationDto, request: Request) {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const creator = await tx.user.findUnique({ where: { id: userId }, select: { status: true, deletedAt: true, emailVerifiedAt: true } });
        if (!creator || creator.status !== 'ACTIVE' || creator.deletedAt) throw new ForbiddenException('Active account required');
        if (process.env.NODE_ENV === 'production' && !creator.emailVerifiedAt) throw new ForbiddenException('Verify your email before creating a creator organization');
        const ownerRole = await tx.role.findUnique({ where: { key_scope: { key: 'OWNER', scope: 'ORGANIZATION' } } });
        if (!ownerRole) throw new Error('Organization roles are not seeded. Apply database migrations first.');
        const organization = await tx.creatorOrganization.create({
          data: {
            ownerUserId: userId,
            name: input.name.trim(),
            slug: input.slug.toLowerCase(),
            description: input.description?.trim() ?? null,
            memberships: { create: { userId, roleId: ownerRole.id } }
          }
        });
        await tx.auditLog.create({ data: {
          actorUserId: userId, organizationId: organization.id, action: 'organization.created',
          targetType: 'organization', targetId: organization.id, ipAddressHash: hashIpAddress(request.ip)
        } });
        return organization;
      }, { isolationLevel: 'Serializable' });
    } catch (error) {
      if (this.isUniqueViolation(error)) throw new ConflictException('This organization slug is already in use');
      throw error;
    }
  }

  listForUser(userId: string) {
    return this.prisma.creatorMembership.findMany({
      where: { userId, organization: { is: { status: 'ACTIVE', deletedAt: null } } },
      orderBy: { createdAt: 'asc' },
      select: { joinedAt: true, role: { select: { key: true, name: true } }, organization: true }
    });
  }

  async get(organizationId: string) {
    const organization = await this.prisma.creatorOrganization.findFirst({ where: { id: organizationId, status: 'ACTIVE', deletedAt: null } });
    if (!organization) throw new NotFoundException('Organization not found');
    return organization;
  }

  async update(organizationId: string, userId: string, input: { name?: string; description?: string }) {
    const data: { name?: string; description?: string | null } = {};
    if (input.name !== undefined) data.name = input.name.trim();
    if (input.description !== undefined) data.description = input.description.trim() || null;
    if (Object.keys(data).length === 0) throw new BadRequestException('Provide at least one organization field to update');
    return this.prisma.$transaction(async (tx) => {
      const actor = await tx.creatorMembership.findUnique({
        where: { organizationId_userId: { organizationId, userId } }, include: { role: true, organization: true }
      });
      if (!actor || actor.organization.status !== 'ACTIVE' || actor.organization.deletedAt || !['OWNER', 'ADMIN'].includes(actor.role.key)) {
        throw new ForbiddenException('Organization update permission is required');
      }
      const organization = await tx.creatorOrganization.update({ where: { id: organizationId }, data });
      await tx.auditLog.create({ data: { actorUserId: userId, organizationId, action: 'organization.updated', targetType: 'organization', targetId: organizationId } });
      return organization;
    }, { isolationLevel: 'Serializable' });
  }

  listMembers(organizationId: string) {
    return this.prisma.creatorMembership.findMany({
      where: { organizationId }, orderBy: { joinedAt: 'asc' },
      select: {
        id: true, joinedAt: true,
        user: { select: { id: true, email: true, profile: { select: { displayName: true, handle: true } } } },
        role: { select: { key: true, name: true } }
      }
    });
  }

  async invite(organizationId: string, invitedByUserId: string, input: InviteMemberDto, request: Request) {
    const emailNormalized = input.email.trim().toLowerCase();
    const rawToken = createOpaqueToken();
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    try {
      const invitation = await this.prisma.$transaction(async (tx) => {
        const actor = await tx.creatorMembership.findUnique({
          where: { organizationId_userId: { organizationId, userId: invitedByUserId } }, include: { role: true, organization: true, user: { select: { emailVerifiedAt: true } } }
        });
        if (!actor || actor.organization.status !== 'ACTIVE' || actor.organization.deletedAt || !['OWNER', 'ADMIN'].includes(actor.role.key)) {
          throw new ForbiddenException('Invitation permission is required');
        }
        if (process.env.NODE_ENV === 'production' && !actor.user.emailVerifiedAt) throw new ForbiddenException('Verify your email before inviting team members');
        if (input.role === 'ADMIN' && actor.role.key !== 'OWNER') throw new ForbiddenException('Only the owner can invite administrators');
        const role = await tx.role.findUnique({ where: { key_scope: { key: input.role, scope: 'ORGANIZATION' } } });
        if (!role) throw new NotFoundException('Role not found');
        const existingUser = await tx.user.findUnique({ where: { emailNormalized }, select: { id: true } });
        if (existingUser) {
          const existingMembership = await tx.creatorMembership.findUnique({ where: { organizationId_userId: { organizationId, userId: existingUser.id } } });
          if (existingMembership) throw new ConflictException('This user is already a member');
        }
        const now = new Date();
        await tx.creatorInvitation.updateMany({
          where: { organizationId, emailNormalized, status: 'PENDING', expiresAt: { lte: now } },
          data: { status: 'EXPIRED' }
        });
        const pending = await tx.creatorInvitation.findFirst({ where: { organizationId, emailNormalized, status: 'PENDING', expiresAt: { gt: now } } });
        if (pending) throw new ConflictException('A pending invitation already exists for this email');
        const created = await tx.creatorInvitation.create({ data: {
          organizationId, invitedByUserId, emailNormalized, roleId: role.id, tokenHash: sha256(rawToken), expiresAt
        } });
        await tx.auditLog.create({ data: {
          actorUserId: invitedByUserId, organizationId, action: 'organization.invitation_created',
          targetType: 'invitation', targetId: created.id, metadata: { email: emailNormalized, role: input.role },
          ipAddressHash: hashIpAddress(request.ip)
        } });
        return created;
      }, { isolationLevel: 'Serializable' });
      return {
        id: invitation.id, email: emailNormalized, role: input.role, status: invitation.status, expiresAt,
        delivery: 'not_configured', ...(['development', 'test'].includes(process.env.NODE_ENV ?? '') ? { developmentToken: rawToken } : {})
      };
    } catch (error) {
      if (this.isUniqueViolation(error)) throw new ConflictException('A pending invitation already exists for this email');
      throw error;
    }
  }

  async acceptInvitation(userId: string, rawToken: string, request: Request) {
    try {
      return await this.prisma.$transaction(async (tx) => {
        const user = await tx.user.findUnique({ where: { id: userId }, select: { emailNormalized: true, status: true, deletedAt: true, emailVerifiedAt: true } });
        if (!user || user.status !== 'ACTIVE' || user.deletedAt) throw new UnauthorizedException();
        if (process.env.NODE_ENV === 'production' && !user.emailVerifiedAt) throw new ForbiddenException('Verify your email before accepting a team invitation');
        const invitation = await tx.creatorInvitation.findUnique({
          where: { tokenHash: sha256(rawToken) }, include: { organization: true }
        });
        const now = new Date();
        if (!invitation || invitation.status !== 'PENDING' || invitation.expiresAt <= now || invitation.organization.status !== 'ACTIVE' || invitation.organization.deletedAt) {
          throw new NotFoundException('Invitation is invalid or expired');
        }
        if (invitation.emailNormalized !== user.emailNormalized) throw new ForbiddenException('Invitation belongs to a different email address');
        const claimed = await tx.creatorInvitation.updateMany({
          where: { id: invitation.id, status: 'PENDING', expiresAt: { gt: now } },
          data: { status: 'ACCEPTED', acceptedAt: now }
        });
        if (claimed.count !== 1) throw new ConflictException('Invitation has already been used');
        const membership = await tx.creatorMembership.create({ data: {
          organizationId: invitation.organizationId, userId, roleId: invitation.roleId
        }, include: { role: { select: { key: true, name: true } }, organization: { select: { id: true, name: true, slug: true } } } });
        await tx.auditLog.create({ data: {
          actorUserId: userId, organizationId: invitation.organizationId, action: 'organization.invitation_accepted',
          targetType: 'membership', targetId: membership.id, ipAddressHash: hashIpAddress(request.ip)
        } });
        return membership;
      }, { isolationLevel: 'Serializable' });
    } catch (error) {
      if (this.isUniqueViolation(error)) throw new ConflictException('You are already a member of this organization');
      if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2034') throw new ConflictException('Invitation has already been used');
      throw error;
    }
  }

  async revokeInvitation(organizationId: string, invitationId: string, actorUserId: string) {
    return this.prisma.$transaction(async (tx) => {
      const actor = await tx.creatorMembership.findUnique({ where: { organizationId_userId: { organizationId, userId: actorUserId } }, include: { role: true, organization: true } });
      if (!actor || actor.organization.status !== 'ACTIVE' || actor.organization.deletedAt || !['OWNER', 'ADMIN'].includes(actor.role.key)) throw new ForbiddenException('Invitation permission is required');
      const invitation = await tx.creatorInvitation.findFirst({
        where: { id: invitationId, organizationId, status: 'PENDING', expiresAt: { gt: new Date() } },
        include: { role: true }
      });
      if (!invitation) throw new NotFoundException('Pending invitation not found');
      if (invitation.role.key === 'ADMIN' && actor.role.key !== 'OWNER') throw new ForbiddenException('Only the owner can revoke administrator invitations');
      const revokedAt = new Date();
      const changed = await tx.creatorInvitation.updateMany({
        where: { id: invitationId, organizationId, status: 'PENDING', expiresAt: { gt: revokedAt } },
        data: { status: 'REVOKED', revokedAt }
      });
      if (changed.count !== 1) throw new NotFoundException('Pending invitation not found');
      await tx.auditLog.create({ data: { actorUserId, organizationId, action: 'organization.invitation_revoked', targetType: 'invitation', targetId: invitationId } });
      return { revoked: true };
    }, { isolationLevel: 'Serializable' });
  }

  async changeMemberRole(organizationId: string, targetUserId: string, roleKey: string, actorUserId: string) {
    return this.prisma.$transaction(async (tx) => {
      const actor = await tx.creatorMembership.findUnique({ where: { organizationId_userId: { organizationId, userId: actorUserId } }, include: { role: true, organization: true } });
      if (!actor || actor.organization.status !== 'ACTIVE' || actor.organization.deletedAt || !['OWNER', 'ADMIN'].includes(actor.role.key)) throw new ForbiddenException('Member management permission is required');
      const target = await tx.creatorMembership.findUnique({ where: { organizationId_userId: { organizationId, userId: targetUserId } }, include: { role: true } });
      if (!target) throw new NotFoundException('Member not found');
      if (target.role.key === 'OWNER') throw new ForbiddenException('Ownership cannot be changed through role assignment');
      if (roleKey === 'ADMIN' && actor.role.key !== 'OWNER') throw new ForbiddenException('Only the owner can assign administrator role');
      if (target.role.key === 'ADMIN' && actor.role.key !== 'OWNER') throw new ForbiddenException('Only the owner can change an administrator role');
      const role = await tx.role.findUnique({ where: { key_scope: { key: roleKey, scope: 'ORGANIZATION' } } });
      if (!role || role.key === 'OWNER') throw new NotFoundException('Assignable role not found');
      await tx.creatorMembership.update({ where: { id: target.id }, data: { roleId: role.id } });
      await tx.auditLog.create({ data: { actorUserId, organizationId, action: 'organization.member_role_changed', targetType: 'membership', targetId: target.id, metadata: { from: target.role.key, to: roleKey } } });
      return { userId: targetUserId, role: { key: role.key, name: role.name } };
    }, { isolationLevel: 'Serializable' });
  }

  async removeMember(organizationId: string, targetUserId: string, actorUserId: string) {
    return this.prisma.$transaction(async (tx) => {
      const actor = await tx.creatorMembership.findUnique({ where: { organizationId_userId: { organizationId, userId: actorUserId } }, include: { role: true, organization: true } });
      if (!actor || actor.organization.status !== 'ACTIVE' || actor.organization.deletedAt || !['OWNER', 'ADMIN'].includes(actor.role.key)) throw new ForbiddenException('Member management permission is required');
      const target = await tx.creatorMembership.findUnique({ where: { organizationId_userId: { organizationId, userId: targetUserId } }, include: { role: true } });
      if (!target) throw new NotFoundException('Member not found');
      if (target.role.key === 'OWNER') throw new ForbiddenException('The organization owner cannot be removed');
      if (target.role.key === 'ADMIN' && actor.role.key !== 'OWNER') throw new ForbiddenException('Only the owner can remove an administrator');
      await tx.creatorMembership.delete({ where: { id: target.id } });
      await tx.auditLog.create({ data: { actorUserId, organizationId, action: 'organization.member_removed', targetType: 'membership', targetId: target.id, metadata: { removedUserId: targetUserId } } });
      return { removed: true };
    }, { isolationLevel: 'Serializable' });
  }

  private isUniqueViolation(error: unknown): boolean {
    return typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002';
  }
}
