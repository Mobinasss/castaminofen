import { Allow, ArrayMaxSize, IsArray, IsBoolean, IsEmail, IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
export class UpdateUserStatusDto { @IsIn(['ACTIVE', 'SUSPENDED']) status!: 'ACTIVE' | 'SUSPENDED'; @IsOptional() @IsString() @MaxLength(500) reason?: string; }
export class UpdatePodcastModerationDto { @IsIn(['DRAFT', 'PUBLISHED', 'ARCHIVED']) status!: 'DRAFT' | 'PUBLISHED' | 'ARCHIVED'; @IsOptional() @IsString() @MaxLength(500) reason?: string; }
export class UpdateEpisodeModerationDto { @IsIn(['DRAFT', 'PUBLISHED', 'FAILED']) status!: 'DRAFT' | 'PUBLISHED' | 'FAILED'; @IsOptional() @IsString() @MaxLength(500) reason?: string; }
export class UpdateReportDto { @IsIn(['REVIEWING', 'RESOLVED', 'DISMISSED']) status!: 'REVIEWING' | 'RESOLVED' | 'DISMISSED'; @IsOptional() @IsString() @MaxLength(1000) resolutionNote?: string; }
export class UpdateFeaturedDto { @IsBoolean() featured!: boolean; }
export class UpdateSettingDto { @IsString() @MaxLength(120) key!: string; @Allow() value!: unknown; }

export class UpdateSocialFeatureDto {
  @IsString() @MaxLength(120) key!: string;
  @IsBoolean() enabled!: boolean;
  @IsOptional() @IsString() @MaxLength(1000) reason?: string;
  @IsOptional() @Allow() unavailable?: unknown;
  @IsOptional() @IsBoolean() confirm?: boolean;
}

export class ModerateSocialContentDto { @IsIn(['HIDE', 'RESTORE']) action!: 'HIDE' | 'RESTORE'; @IsOptional() @IsString() @MaxLength(1000) reason?: string; }

export class UpdateSectionHeadingAccessDto { @IsArray() @ArrayMaxSize(200) @IsString({ each: true }) userIds!: string[]; }

export class UpdateNetworkResilienceDto {
  @IsIn(['NORMAL', 'RESILIENT', 'ISOLATED']) mode!: 'NORMAL' | 'RESILIENT' | 'ISOLATED';
  @IsOptional() @IsString() @MaxLength(1000) reason?: string;
}

export class UpdatePodcastAccountDto {
  @IsOptional() @IsString() @MinLength(1) @MaxLength(80) displayName?: string;
  @IsOptional() @IsEmail() @MaxLength(320) email?: string;
  @IsOptional() @IsString() @MinLength(8) @MaxLength(128) password?: string;
  @IsOptional() @IsIn(['ACTIVE', 'SUSPENDED']) status?: 'ACTIVE' | 'SUSPENDED';
}
