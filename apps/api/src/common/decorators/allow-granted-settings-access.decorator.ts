import { SetMetadata } from '@nestjs/common';

export const ALLOW_GRANTED_SETTINGS_ACCESS = 'allow_granted_settings_access';
export const AllowGrantedSettingsAccess = () => SetMetadata(ALLOW_GRANTED_SETTINGS_ACCESS, true);
