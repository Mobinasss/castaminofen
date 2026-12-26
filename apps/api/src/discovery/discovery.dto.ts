import { Transform, Type } from 'class-transformer';
import {
  IsBoolean, IsEnum, IsInt, IsObject, IsOptional, IsString, IsUrl, Matches,
  Max, MaxLength, Min
} from 'class-validator';
import {
  DiscoverySourceType,
  DiscoveredPodcastStatus,
  PersianLanguageClassification
} from '../generated/prisma/enums';
import { PaginationQueryDto } from '../common/dto/pagination-query.dto';

export class CreateDiscoverySourceDto {
  @IsString() @Matches(/^[a-z][a-z0-9_-]{1,79}$/) key!: string;
  @IsString() @MaxLength(180) name!: string;
  @IsEnum(DiscoverySourceType) providerType!: DiscoverySourceType;
  @IsOptional() @IsBoolean() enabled?: boolean;
  @IsOptional() @IsObject() configuration?: Record<string, unknown>;
}

export class UpdateDiscoverySourceDto {
  @IsOptional() @IsString() @MaxLength(180) name?: string;
  @IsOptional() @IsBoolean() enabled?: boolean;
  @IsOptional() @IsObject() configuration?: Record<string, unknown>;
}

export class CandidateQueryDto extends PaginationQueryDto {
  @IsOptional() @IsString() @MaxLength(200) q?: string;
  @IsOptional() @IsEnum(DiscoveredPodcastStatus) status?: DiscoveredPodcastStatus;
  @IsOptional() @IsEnum(PersianLanguageClassification) classification?: PersianLanguageClassification;
  @IsOptional() @IsString() sourceId?: string;
  @IsOptional() @Transform(({ value }) => value === 'true' ? true : value === 'false' ? false : value) @IsBoolean() imported?: boolean;
}

export class DecisionDto {
  @IsOptional() @IsString() @MaxLength(2000) reason?: string;
}

export class ReclassifyDto {
  @IsEnum(PersianLanguageClassification) classification!: PersianLanguageClassification;
  @IsOptional() @Type(() => Number) @IsInt() @Min(0) @Max(100) score?: number;
  @IsOptional() @IsString() @MaxLength(2000) reason?: string;
}

export class MergeDuplicateDto {
  @IsString() @MaxLength(128) targetPodcastId!: string;
  @IsOptional() @IsString() @MaxLength(2000) reason?: string;
}

export class ManualDiscoveryDto {
  @IsOptional() @IsString() @MaxLength(2048) @IsUrl({ require_protocol: true, protocols: ['http', 'https'] }) feedUrl?: string;
  @IsOptional() @IsString() @MaxLength(2048) @IsUrl({ require_protocol: true, protocols: ['http', 'https'] }) websiteUrl?: string;
  @IsOptional() @IsString() @MaxLength(2048) @IsUrl({ require_protocol: true, protocols: ['http', 'https'] }) externalUrl?: string;
}

export class RunDiscoveryDto {
  @IsOptional() @IsString() @MaxLength(128) sourceId?: string;
}
