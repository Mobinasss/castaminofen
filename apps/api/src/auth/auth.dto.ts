import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { IsEmail, IsIn, IsOptional, IsString, Length, Matches, MaxLength, MinLength } from 'class-validator';

export class RegisterDto {
  @ApiProperty({ example: 'listener@example.com', maxLength: 320 })
  @IsEmail() @MaxLength(320) email!: string;

  @ApiProperty({ minLength: 12, maxLength: 128, writeOnly: true })
  @IsString() @MinLength(12) @MaxLength(128) password!: string;

  @ApiProperty({ example: 'Ava Listener', minLength: 2, maxLength: 80 })
  @IsString() @MinLength(2) @MaxLength(80) displayName!: string;

  @ApiProperty({ enum: ['en', 'fa'], default: 'en' })
  @IsIn(['en', 'fa']) locale: 'en' | 'fa' = 'en';
}

export class LoginDto {
  @ApiProperty({ example: 'listener@example.com', maxLength: 320 })
  @IsEmail() @MaxLength(320) email!: string;

  @ApiProperty({ maxLength: 128, writeOnly: true })
  @IsString() @MinLength(1) @MaxLength(128) password!: string;
}

export class ChangePasswordDto {
  @ApiProperty({ writeOnly: true })
  @IsString() @MinLength(1) @MaxLength(128) currentPassword!: string;

  @ApiProperty({ minLength: 12, maxLength: 128, writeOnly: true })
  @IsString() @MinLength(12) @MaxLength(128) newPassword!: string;
}

export class UpdateProfileDto {
  @ApiPropertyOptional({ minLength: 2, maxLength: 80 })
  @IsOptional() @IsString() @MinLength(2) @MaxLength(80) displayName?: string;

  @ApiPropertyOptional({ enum: ['en', 'fa'] })
  @IsOptional() @IsIn(['en', 'fa']) locale?: 'en' | 'fa';

  @ApiPropertyOptional({ maxLength: 500, nullable: true })
  @IsOptional() @IsString() @MaxLength(500) bio?: string | null;

  @ApiPropertyOptional({ pattern: '^[a-z0-9_]{3,30}$', nullable: true })
  @IsOptional() @IsString() @Matches(/^[a-z0-9_]{3,30}$/) handle?: string | null;
}

export class CreateOrganizationDto {
  @ApiProperty({ example: 'The Curious Studio', minLength: 2, maxLength: 100 })
  @IsString() @MinLength(2) @MaxLength(100) name!: string;

  @ApiProperty({ example: 'the-curious-studio', pattern: '^[a-z0-9](?:[a-z0-9-]{1,78}[a-z0-9])$' })
  @IsString() @Matches(/^[a-z0-9](?:[a-z0-9-]{1,78}[a-z0-9])$/) slug!: string;

  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional() @IsString() @MaxLength(500) description?: string;
}

export class InviteMemberDto {
  @ApiProperty({ example: 'editor@example.com' })
  @IsEmail() @MaxLength(320) email!: string;

  @ApiProperty({ enum: ['ADMIN', 'EDITOR', 'ANALYST'] })
  @IsIn(['ADMIN', 'EDITOR', 'ANALYST']) role!: 'ADMIN' | 'EDITOR' | 'ANALYST';
}

export class ChangeMemberRoleDto {
  @ApiProperty({ enum: ['ADMIN', 'EDITOR', 'ANALYST'] })
  @IsIn(['ADMIN', 'EDITOR', 'ANALYST']) role!: 'ADMIN' | 'EDITOR' | 'ANALYST';
}

export class AcceptInvitationDto {
  @ApiProperty({ minLength: 32, maxLength: 128, writeOnly: true })
  @IsString() @Length(32, 128) token!: string;
}

export class UpdateOrganizationDto {
  @ApiPropertyOptional({ minLength: 2, maxLength: 100 })
  @IsOptional() @IsString() @MinLength(2) @MaxLength(100) name?: string;

  @ApiPropertyOptional({ maxLength: 500 })
  @IsOptional() @IsString() @MaxLength(500) description?: string;
}
