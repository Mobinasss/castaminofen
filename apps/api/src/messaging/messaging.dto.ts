import { IsIn, IsOptional, IsString, MaxLength, MinLength } from 'class-validator';
import { ApiProperty } from '@nestjs/swagger';

export class StartConversationDto {
  @ApiProperty({ description: 'شناسه کاربری که قصد شروع گفت‌وگو با او را داریم.' })
  @IsString() @MinLength(1) @MaxLength(128) recipientId!: string;
}

export class SendDirectMessageDto {
  @ApiProperty({ minLength: 1, maxLength: 4000 })
  @IsString() @MinLength(1) @MaxLength(4000) body!: string;
}

export class UpdateMessagePrivacyDto {
  @ApiProperty({ enum: ['EVERYONE', 'FOLLOWING', 'FOLLOWERS', 'NOBODY'] })
  @IsIn(['EVERYONE', 'FOLLOWING', 'FOLLOWERS', 'NOBODY']) messagePrivacy!: 'EVERYONE' | 'FOLLOWING' | 'FOLLOWERS' | 'NOBODY';
}


export class CreateChatRequestDto {
  @ApiProperty({ description: 'شناسه دریافت‌کننده درخواست گفتگو' })
  @IsString() @MinLength(1) @MaxLength(128) recipientId!: string;
  @ApiProperty({ maxLength: 500, required: false })
  @IsOptional() @IsString() @MaxLength(500) message?: string;
}

export class RespondChatRequestDto {
  @ApiProperty({ description: 'پذیرش یا رد درخواست گفتگو' })
  @IsIn(['ACCEPTED', 'DECLINED']) status!: 'ACCEPTED' | 'DECLINED';
}
