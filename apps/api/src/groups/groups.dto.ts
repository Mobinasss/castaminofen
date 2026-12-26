import { IsBoolean, IsIn, IsInt, IsOptional, IsString, Max, MaxLength, Min, MinLength } from 'class-validator';
export class CreateGroupDto { @IsString() @MinLength(3) @MaxLength(100) name!: string; @IsOptional() @IsString() @MaxLength(1000) description?: string; @IsOptional() @IsString() @MaxLength(5000) rules?: string; @IsOptional() @IsIn(['PUBLIC','PRIVATE']) visibility?: 'PUBLIC'|'PRIVATE'; @IsOptional() @IsString() podcastId?: string; @IsOptional() @IsString() categoryId?: string; }
export class UpdateGroupDto { @IsOptional() @IsString() @MinLength(3) @MaxLength(100) name?: string; @IsOptional() @IsString() @MaxLength(1000) description?: string; @IsOptional() @IsString() @MaxLength(5000) rules?: string; @IsOptional() @IsIn(['PUBLIC','PRIVATE']) visibility?: 'PUBLIC'|'PRIVATE'; @IsOptional() @IsString() categoryId?: string; }
export class CreateGroupPostDto { @IsString() @MinLength(1) @MaxLength(4000) body!: string; }
export class CreateGroupCommentDto { @IsString() @MinLength(1) @MaxLength(2000) body!: string; @IsOptional() @IsString() parentId?: string; }
export class CreateGroupInviteDto { @IsOptional() @IsInt() @Min(1) @Max(1000) maxUses?: number; @IsOptional() @IsInt() @Min(1) @Max(30) expiresInDays?: number; }
export class GroupMemberRoleDto { @IsIn(['ADMIN','MODERATOR','MEMBER']) role!: 'ADMIN'|'MODERATOR'|'MEMBER'; }
export class GroupReportDto { @IsString() @MinLength(3) @MaxLength(80) reason!: string; @IsOptional() @IsString() @MaxLength(1000) details?: string; }

export class AcceptGroupInviteDto { @IsString() @MinLength(30) @MaxLength(60) token!: string; }

export class GroupModerationDto { @IsBoolean() hidden!: boolean; }
