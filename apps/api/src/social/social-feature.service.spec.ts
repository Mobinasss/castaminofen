import { describe, expect, it, vi } from 'vitest';
import { HttpException } from '@nestjs/common';
import { SocialFeatureService } from './social-feature.service';

describe('SocialFeatureService', () => {
  function prismaWithSettings(settings: Record<string, unknown>) {
    return {
      platformSetting: {
        findUnique: vi.fn(async ({ where }: { where: { key: string } }) => {
          const value = settings[where.key];
          return value === undefined ? null : { key: where.key, value, updatedBy: 'admin-1', updatedAt: new Date('2026-12-26T12:00:00Z') };
        })
      }
    } as never;
  }

  it('defaults missing features to enabled', async () => {
    const service = new SocialFeatureService(prismaWithSettings({}));
    await expect(service.isEnabled('comments')).resolves.toBe(true);
  });

  it('master switch disables every feature', async () => {
    const service = new SocialFeatureService(prismaWithSettings({ 'social.interactions.enabled': false }));
    await expect(service.isEnabled('comments')).resolves.toBe(false);
  });

  it('independently disables a feature', async () => {
    const service = new SocialFeatureService(prismaWithSettings({ 'social.comments.enabled': false }));
    await expect(service.isEnabled('comments')).resolves.toBe(false);
  });

  it('enforces reply dependency on comments', async () => {
    const service = new SocialFeatureService(prismaWithSettings({ 'social.comments.enabled': false }));
    await expect(service.isEnabled('replies')).resolves.toBe(false);
  });

  it('returns a structured FEATURE_DISABLED error', async () => {
    const service = new SocialFeatureService(prismaWithSettings({ 'social.likes.enabled': false }));
    try {
      await service.assertEnabled('likes');
      throw new Error('Expected feature to be disabled');
    } catch (error) {
      expect(error).toBeInstanceOf(HttpException);
      expect((error as HttpException).getStatus()).toBe(503);
      expect((error as HttpException).getResponse()).toMatchObject({ code: 'FEATURE_DISABLED', feature: 'likes' });
    }
  });
});
