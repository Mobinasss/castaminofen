import { IsIn, IsInt, IsOptional, IsString, IsBoolean, IsArray, ArrayMaxSize, MaxLength, Min, MinLength } from 'class-validator';
import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';

import { Type } from 'class-transformer';

export class CreateCommentDto {
  @ApiProperty({ minimum: 0, example: 245 })
  @IsInt() @Min(0) @Type(() => Number) timestampSeconds!: number;
  @ApiProperty({ minLength: 1, maxLength: 2000 })
  @IsString() @MinLength(1) @MaxLength(2000) body!: string;
  @ApiPropertyOptional()
  @IsOptional() @IsString() parentId?: string;
}
export class CreateDiscussionDto {
  @ApiProperty({ minLength: 3, maxLength: 160 })
  @IsString() @MinLength(3) @MaxLength(160) title!: string;
  @ApiProperty({ minLength: 1, maxLength: 3000 })
  @IsString() @MinLength(1) @MaxLength(3000) body!: string;
  @ApiProperty({ minimum: 0, example: 90 })
  @IsInt() @Min(0) @Type(() => Number) startSeconds!: number;
  @ApiPropertyOptional({ minimum: 0, example: 180 })
  @IsOptional() @IsInt() @Min(0) @Type(() => Number) endSeconds?: number;
}
export class CreateDiscussionReplyDto {
  @ApiProperty({ minLength: 1, maxLength: 2000 })
  @IsString() @MinLength(1) @MaxLength(2000) body!: string;
  @ApiPropertyOptional()
  @IsOptional() @IsString() parentId?: string;
}
export class CreateReportDto {
  @ApiProperty({ enum: ['USER', 'COMMENT', 'DISCUSSION', 'DISCUSSION_REPLY', 'POST', 'POST_COMMENT'] })
  @IsIn(['USER', 'COMMENT', 'DISCUSSION', 'DISCUSSION_REPLY', 'POST', 'POST_COMMENT']) targetType!: 'USER' | 'COMMENT' | 'DISCUSSION' | 'DISCUSSION_REPLY' | 'POST' | 'POST_COMMENT';
  @ApiProperty({ maxLength: 128 })
  @IsString() @MinLength(1) @MaxLength(128) targetId!: string;
  @ApiProperty({ minLength: 3, maxLength: 80 })
  @IsString() @MinLength(3) @MaxLength(80) reason!: string;
  @ApiPropertyOptional({ maxLength: 1000 })
  @IsOptional() @IsString() @MaxLength(1000) details?: string;
}
export class UpdatePrivacyDto {
  @ApiPropertyOptional({ enum: ['PUBLIC', 'PRIVATE'] })
  @IsOptional() @IsIn(['PUBLIC', 'PRIVATE']) visibility?: 'PUBLIC' | 'PRIVATE';
  @ApiPropertyOptional()
  @IsOptional() @IsBoolean() showActivity?: boolean;
  @ApiPropertyOptional()
  @IsOptional() @IsBoolean() showInterests?: boolean;
  @ApiPropertyOptional()
  @IsOptional() @IsBoolean() showSubscriptions?: boolean;
  @ApiPropertyOptional()
  @IsOptional() @IsBoolean() showPlaylists?: boolean;
  @ApiPropertyOptional({ default: false, description: "اجازه انتشار فعالیت شنیداری؛ تاریخچه شنیدن مستقل و پیش‌فرض خصوصی است." })
  @IsOptional() @IsBoolean() shareListeningActivity?: boolean;
}

export class UpdateInterestsDto {
  @ApiProperty({ type: [String], maxItems: 30 })
  @IsArray() @ArrayMaxSize(30) @IsString({ each: true }) categoryIds!: string[];
}

export class CreateAvatarUploadDto {
  @ApiProperty({ enum: ['image/jpeg', 'image/png', 'image/webp'] })
  @IsIn(['image/jpeg', 'image/png', 'image/webp']) contentType!: 'image/jpeg' | 'image/png' | 'image/webp';
  @ApiProperty({ minimum: 1, maximum: 5242880 })
  @IsInt() @Min(1) size!: number;
}
export class ConfirmAvatarUploadDto {
  @ApiProperty({ maxLength: 512 })
  @IsString() @MinLength(1) @MaxLength(512) objectKey!: string;
}
export class UpdateCommentDto {
  @ApiProperty({ minLength: 1, maxLength: 2000 })
  @IsString() @MinLength(1) @MaxLength(2000) body!: string;
}

export class CreateSocialPostDto {
  @ApiProperty({ minLength: 1, maxLength: 2000 })
  @IsString() @MinLength(1) @MaxLength(2000) body!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() episodeId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() podcastId?: string;
  @ApiPropertyOptional() @IsOptional() @IsString() playlistId?: string;
  @ApiPropertyOptional({ minimum: 0 }) @IsOptional() @IsInt() @Min(0) @Type(() => Number) timestampSeconds?: number;
  @ApiPropertyOptional({ enum: ['PUBLIC', 'FOLLOWERS'] }) @IsOptional() @IsIn(['PUBLIC', 'FOLLOWERS']) visibility?: 'PUBLIC' | 'FOLLOWERS';
}
export class UpdateSocialPostDto {
  @ApiProperty({ minLength: 1, maxLength: 2000 })
  @IsString() @MinLength(1) @MaxLength(2000) body!: string;
}
export class CreateSocialPostCommentDto {
  @ApiProperty({ minLength: 1, maxLength: 1200 })
  @IsString() @MinLength(1) @MaxLength(1200) body!: string;
  @ApiPropertyOptional() @IsOptional() @IsString() parentId?: string;
}


export class SetEpisodeReactionDto {
  @ApiProperty({ enum: ['LIKE', 'LOVE', 'INSIGHTFUL', 'LAUGH'] })
  @IsIn(['LIKE', 'LOVE', 'INSIGHTFUL', 'LAUGH']) reaction!: 'LIKE' | 'LOVE' | 'INSIGHTFUL' | 'LAUGH';
}

export class RepostSocialPostDto {
  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional() @IsString() @MaxLength(500) comment?: string;
}

export class SetPostCommentReactionDto {
  @ApiProperty({ enum: ['LIKE', 'LOVE', 'LAUGH', 'INSIGHTFUL'] })
  @IsIn(['LIKE', 'LOVE', 'LAUGH', 'INSIGHTFUL']) reaction!: 'LIKE' | 'LOVE' | 'LAUGH' | 'INSIGHTFUL';
}
