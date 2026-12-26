import { SetMetadata } from '@nestjs/common';
import type { SocialFeatureKey } from '../../social/social-feature.service';

export const SOCIAL_FEATURE_KEY = 'social-feature';
export const RequireSocialFeature = (feature: SocialFeatureKey) => SetMetadata(SOCIAL_FEATURE_KEY, feature);
