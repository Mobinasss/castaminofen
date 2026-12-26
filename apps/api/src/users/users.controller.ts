import { Inject, Body, Controller, Patch, Req, UseGuards } from '@nestjs/common';
import { ApiExtraModels, ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { AccessTokenGuard, type AuthenticatedRequest } from '../common/guards/access-token.guard';
import { UpdateProfileDto } from '../auth/auth.dto';
import { UsersService } from './users.service';

@ApiExtraModels(UpdateProfileDto)
@ApiTags('Users')
@ApiBearerAuth()
@UseGuards(AccessTokenGuard)
@Controller('users')
export class UsersController {
  constructor(@Inject(UsersService) private readonly users: UsersService) {}

  @Patch('me/profile')
  updateMyProfile(@Req() request: AuthenticatedRequest, @Body() input: UpdateProfileDto) {
    return this.users.updateProfile(request.auth.userId, input);
  }
}
