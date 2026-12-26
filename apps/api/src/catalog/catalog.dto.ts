import { IsBoolean, IsEmail, IsIn, IsOptional, IsString, IsInt, Min, Max, MaxLength, Matches, IsUrl, IsDateString, IsArray } from 'class-validator';

export class CreatePodcastDto {
  @IsString() @MaxLength(180) title!: string;
  @IsString() @MaxLength(200) @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/) slug!: string;
  @IsOptional() @IsString() @MaxLength(300) subtitle?: string;
  @IsOptional() @IsString() @MaxLength(10000) description?: string;
  @IsOptional() @IsString() @MaxLength(500) shortDescription?: string;
  @IsOptional() @IsString() @MaxLength(12) language?: string;
  @IsOptional() @IsString() @MaxLength(180) author?: string;
  @IsOptional() @IsString() @MaxLength(180) publisherName?: string;
  @IsOptional() @IsEmail() @MaxLength(320) contactEmail?: string;
  @IsOptional() @IsString() @MaxLength(500) copyrightNotice?: string;
  @IsOptional() @IsUrl({ require_tld: false }) @MaxLength(2048) websiteUrl?: string;
  @IsOptional() @IsUrl({ require_tld: false }) @MaxLength(2048) coverImageUrl?: string;
  @IsOptional() @IsBoolean() isExplicit?: boolean;
}

export class UpdatePodcastDto {
  @IsOptional() @IsString() @MaxLength(180) title?: string;
  @IsOptional() @IsString() @MaxLength(300) subtitle?: string;
  @IsOptional() @IsString() @MaxLength(10000) description?: string;
  @IsOptional() @IsString() @MaxLength(500) shortDescription?: string;
  @IsOptional() @IsString() @MaxLength(12) language?: string;
  @IsOptional() @IsString() @MaxLength(180) author?: string;
  @IsOptional() @IsString() @MaxLength(180) publisherName?: string;
  @IsOptional() @IsEmail() @MaxLength(320) contactEmail?: string;
  @IsOptional() @IsString() @MaxLength(500) copyrightNotice?: string;
  @IsOptional() @IsUrl({ require_tld: false }) @MaxLength(2048) websiteUrl?: string;
  @IsOptional() @IsUrl({ require_tld: false }) @MaxLength(2048) coverImageUrl?: string;
  @IsOptional() @IsBoolean() isExplicit?: boolean;
  @IsOptional() @IsIn(['DRAFT','PUBLISHED','ARCHIVED']) status?: 'DRAFT'|'PUBLISHED'|'ARCHIVED';
}

export class CreateEpisodeDto {
  @IsString() @MaxLength(300) title!: string;
  @IsOptional() @IsString() @MaxLength(300) subtitle?: string;
  @IsString() @MaxLength(320) @Matches(/^[a-z0-9]+(?:-[a-z0-9]+)*$/) slug!: string;
  @IsOptional() @IsString() @MaxLength(20000) description?: string;
  @IsOptional() @IsString() @MaxLength(180) author?: string;
  @IsOptional() @IsUrl({ require_tld: false }) @MaxLength(2048) websiteUrl?: string;
  @IsOptional() @IsIn(['FULL','TRAILER','BONUS']) episodeType?: 'FULL'|'TRAILER'|'BONUS';
  @IsOptional() @IsInt() @Min(1) episodeNumber?: number;
  @IsOptional() @IsInt() @Min(1) seasonNumber?: number;
  @IsOptional() @IsUrl({ require_tld: false }) @MaxLength(2048) audioUrl?: string;
  @IsOptional() @IsString() @MaxLength(160) audioMimeType?: string;
  @IsOptional() @IsInt() @Min(0) @Max(864000) durationSeconds?: number;
  @IsOptional() @IsInt() @Min(1) @Max(2147483647) audioFileSize?: number;
  @IsOptional() @IsUrl({ require_tld: false }) @MaxLength(2048) imageUrl?: string;
  @IsOptional() @IsBoolean() isExplicit?: boolean;
  @IsOptional() @IsIn(['DRAFT','PUBLISHED','SCHEDULED','ARCHIVED']) status?: 'DRAFT'|'PUBLISHED'|'SCHEDULED'|'ARCHIVED';
  @IsOptional() @IsDateString() scheduledAt?: string;
}

export class UpdateEpisodeDto {
  @IsOptional() @IsString() @MaxLength(300) title?: string;
  @IsOptional() @IsString() @MaxLength(300) subtitle?: string;
  @IsOptional() @IsString() @MaxLength(20000) description?: string;
  @IsOptional() @IsString() @MaxLength(180) author?: string;
  @IsOptional() @IsUrl({ require_tld: false }) @MaxLength(2048) websiteUrl?: string;
  @IsOptional() @IsIn(['FULL','TRAILER','BONUS']) episodeType?: 'FULL'|'TRAILER'|'BONUS';
  @IsOptional() @IsInt() @Min(1) episodeNumber?: number;
  @IsOptional() @IsInt() @Min(1) seasonNumber?: number;
  @IsOptional() @IsUrl({ require_tld: false }) @MaxLength(2048) audioUrl?: string;
  @IsOptional() @IsString() @MaxLength(160) audioMimeType?: string;
  @IsOptional() @IsInt() @Min(0) @Max(864000) durationSeconds?: number;
  @IsOptional() @IsInt() @Min(1) @Max(2147483647) audioFileSize?: number;
  @IsOptional() @IsUrl({ require_tld: false }) @MaxLength(2048) imageUrl?: string;
  @IsOptional() @IsBoolean() isExplicit?: boolean;
  @IsOptional() @IsIn(['DRAFT','PUBLISHED','SCHEDULED','ARCHIVED']) status?: 'DRAFT'|'PUBLISHED'|'SCHEDULED'|'ARCHIVED';
  @IsOptional() @IsDateString() scheduledAt?: string;
}

export class CreatePodcastMediaUploadDto {
  @IsIn(['podcast-cover','episode-cover','episode-audio']) kind!: 'podcast-cover'|'episode-cover'|'episode-audio';
  @IsString() @MaxLength(160) contentType!: string;
  @IsInt() @Min(1) @Max(536870912) size!: number;
  @IsOptional() @IsString() @Matches(/^c[a-z0-9]+$/) episodeId?: string;
  @IsOptional() @IsInt() @Min(300) @Max(100000) width?: number;
  @IsOptional() @IsInt() @Min(300) @Max(100000) height?: number;
}

export class ConfirmPodcastMediaUploadDto {
  @IsString() @MaxLength(512) objectKey!: string;
  @IsOptional() @IsInt() @Min(0) @Max(864000) durationSeconds?: number;
  @IsOptional() @IsInt() @Min(300) @Max(100000) width?: number;
  @IsOptional() @IsInt() @Min(300) @Max(100000) height?: number;
}

export class InitiatePodcastMultipartDto {
  @IsIn(['episode-audio']) kind!: 'episode-audio';
  @IsString() @MaxLength(160) contentType!: string;
  @IsInt() @Min(1) @Max(536870912) size!: number;
  @IsString() @Matches(/^c[a-z0-9]+$/) episodeId!: string;
}

export class PodcastMultipartPartDto {
  @IsString() @MaxLength(512) objectKey!: string;
  @IsString() @MaxLength(512) uploadId!: string;
  @IsInt() @Min(1) @Max(10000) partNumber!: number;
}

export class CompletePodcastMultipartDto {
  @IsString() @MaxLength(512) objectKey!: string;
  @IsString() @MaxLength(512) uploadId!: string;
  @IsString() @Matches(/^c[a-z0-9]+$/) episodeId!: string;
  @IsOptional() @IsInt() @Min(0) @Max(864000) durationSeconds?: number;
  @IsArray() parts!: Array<{partNumber:number;etag:string}>;
}
