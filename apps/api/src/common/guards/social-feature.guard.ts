import { Inject, Injectable } from '@nestjs/common';
import type { CanActivate, ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { SOCIAL_FEATURE_KEY } from '../decorators/require-social-feature.decorator';
import { SocialFeatureService } from '../../social/social-feature.service';
import type { SocialFeatureKey } from '../../social/social-feature.service';

@Injectable()
export class SocialFeatureGuard implements CanActivate {
  constructor(
    @Inject(Reflector) private readonly reflector: Reflector,
    @Inject(SocialFeatureService) private readonly features: SocialFeatureService
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const feature = this.reflector.getAllAndOverride<SocialFeatureKey>(SOCIAL_FEATURE_KEY, [
      context.getHandler(),
      context.getClass()
    ]);
    if (!feature) return true;
    await this.features.assertEnabled(feature);
    return true;
  }
}
