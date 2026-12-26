import { IsArray, IsInt, IsOptional, IsString, IsIn, IsNotEmpty, Max, MaxLength, Min } from 'class-validator';

export class ProgressDto {
  @IsString() @IsNotEmpty() episodeId!: string;
  @IsInt() @Min(0) @Max(86400) positionSeconds!: number;
  @IsOptional() @IsInt() @Min(1) @Max(86400) durationSeconds?: number;
  @IsOptional() @IsInt() @Min(0) @Max(86400) listenedSeconds?: number;
}
export class CreatePlaylistDto {
  @IsString() @IsNotEmpty() @MaxLength(120) title!: string;
  @IsOptional() @IsString() @MaxLength(500) description?: string;
  @IsOptional() @IsIn(['PRIVATE','UNLISTED','PUBLIC']) visibility?: 'PRIVATE'|'UNLISTED'|'PUBLIC';
}
export class UpdatePlaylistDto {
  @IsOptional() @IsString() @IsNotEmpty() @MaxLength(120) title?: string;
  @IsOptional() @IsString() @MaxLength(500) description?: string;
  @IsOptional() @IsIn(['PRIVATE','UNLISTED','PUBLIC']) visibility?: 'PRIVATE'|'UNLISTED'|'PUBLIC';
}
export class AddPlaylistItemDto { @IsString() @IsNotEmpty() episodeId!: string; }
export class ReorderPlaylistDto { @IsArray() @IsString({ each: true }) itemIds!: string[]; }
