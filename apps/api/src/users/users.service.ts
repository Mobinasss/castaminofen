import { Inject, BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
import type { UpdateProfileDto } from '../auth/auth.dto';

@Injectable()
export class UsersService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}

  async updateProfile(userId: string, input: UpdateProfileDto) {
    const data: { displayName?: string; locale?: 'en' | 'fa'; bio?: string | null; handle?: string | null } = {};
    if (input.displayName !== undefined) data.displayName = input.displayName.trim();
    if (input.locale !== undefined) data.locale = input.locale;
    if (input.bio !== undefined) data.bio = input.bio?.trim() || null;
    if (input.handle !== undefined) data.handle = input.handle?.toLowerCase() || null;
    if (Object.keys(data).length === 0) throw new BadRequestException('Provide at least one profile field to update');
    try {
      return await this.prisma.$transaction(async (tx) => {
        const profile = await tx.userProfile.update({
          where: { userId }, data,
          select: { displayName: true, handle: true, bio: true, locale: true, timezone: true, updatedAt: true }
        });
        await tx.auditLog.create({ data: { actorUserId: userId, action: 'user.profile_updated', targetType: 'user', targetId: userId } });
        return profile;
      });
    } catch (error) {
      if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2002') {
        throw new ConflictException('This profile handle is already in use');
      }
      if (typeof error === 'object' && error !== null && 'code' in error && error.code === 'P2025') {
        throw new NotFoundException('User profile not found');
      }
      throw error;
    }
  }
}
