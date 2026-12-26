import { describe, expect, it, vi } from 'vitest';
import { NotificationsService } from './notifications.service';

describe('NotificationsService preferences', () => {
  it('creates default-on notification preferences for a new settings profile', async () => {
    const preferences = { userId: 'u1', follows: true, socialInteractions: true, mentions: true, directMessages: true, newEpisodes: true, groupActivity: true };
    const prisma = { userNotificationPreference: { upsert: vi.fn().mockResolvedValue(preferences) } };
    const service = new NotificationsService(prisma as never);
    await expect(service.preferences('u1')).resolves.toEqual(preferences);
    expect(prisma.userNotificationPreference.upsert).toHaveBeenCalledWith({ where: { userId: 'u1' }, create: { userId: 'u1' }, update: {} });
  });

  it('updates only supplied boolean notification categories', async () => {
    const prisma = { userNotificationPreference: { upsert: vi.fn().mockResolvedValue({ userId: 'u1', directMessages: false }) } };
    const service = new NotificationsService(prisma as never);
    await service.updatePreferences('u1', { directMessages: false, injectedField: true });
    expect(prisma.userNotificationPreference.upsert).toHaveBeenCalledWith({ where: { userId: 'u1' }, create: { userId: 'u1', directMessages: false }, update: { directMessages: false } });
  });
});
