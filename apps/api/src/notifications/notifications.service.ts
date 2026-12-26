import { Inject, BadRequestException, Injectable } from '@nestjs/common';
import { PrismaService } from '../database/prisma.service';
type NotificationPreferencesInput = { follows?: boolean; socialInteractions?: boolean; mentions?: boolean; directMessages?: boolean; newEpisodes?: boolean; groupActivity?: boolean };
@Injectable() export class NotificationsService {
  constructor(@Inject(PrismaService) private readonly prisma: PrismaService) {}
  private get db(): PrismaService { return this.prisma; }
  async preferences(userId: string) { return this.db.userNotificationPreference.upsert({ where: { userId }, create: { userId }, update: {} }); }
  async updatePreferences(userId: string, input: NotificationPreferencesInput) { const data: NotificationPreferencesInput = {}; for (const key of ['follows','socialInteractions','mentions','directMessages','newEpisodes','groupActivity'] as const) if (typeof input[key] === 'boolean') data[key] = input[key]; if (!Object.keys(data).length) return this.preferences(userId); return this.db.userNotificationPreference.upsert({ where: { userId }, create: { userId, ...data }, update: data }); }
  async list(userId: string, unreadOnly = false, cursor?: string) {
    let decoded: { createdAt: Date; id: string } | undefined;
    if (cursor) { try { const value = JSON.parse(Buffer.from(cursor, 'base64url').toString('utf8')); const createdAt = new Date(value.createdAt); if (!value.id || Number.isNaN(createdAt.getTime())) throw new Error('invalid cursor'); decoded = { createdAt, id: value.id }; } catch { throw new BadRequestException('Invalid notification cursor'); } }
    const rows = await this.db.socialNotification.findMany({
      where: { recipientId: userId, ...(unreadOnly ? { readAt: null } : {}), ...(decoded ? { OR: [{ createdAt: { lt: decoded.createdAt } }, { createdAt: decoded.createdAt, id: { lt: decoded.id } }] } : {}) },
      take: 51, orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      include: { actor: { select: { id: true, profile: { select: { displayName: true, handle: true, avatarKey: true } } } } }
    });
    const items = rows.slice(0, 50); const last = items[items.length - 1];
    return { items, nextCursor: rows.length > 50 && last ? Buffer.from(JSON.stringify({ createdAt: last.createdAt.toISOString(), id: last.id })).toString('base64url') : null };
  }
  async markRead(userId: string, id: string) { const result = await this.db.socialNotification.updateMany({ where: { id, recipientId: userId, readAt: null }, data: { readAt: new Date() } }); return { updated: result.count === 1 }; }
  async markAllRead(userId: string) { const result = await this.db.socialNotification.updateMany({ where: { recipientId: userId, readAt: null }, data: { readAt: new Date() } }); return { updated: result.count }; }
  async unreadCount(userId: string) { return { count: await this.db.socialNotification.count({ where: { recipientId: userId, readAt: null } }) }; }
}
