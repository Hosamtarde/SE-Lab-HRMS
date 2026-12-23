import { Body, Controller, HttpCode, HttpStatus, Post } from '@nestjs/common';
import { ApiOkResponse, ApiOperation, ApiTags } from '@nestjs/swagger';
import { ApiErrorResponse } from '../common/docs/error-response';
import { AuthService } from './auth.service';
import { LoginResponse } from './auth.types';
import { LoginResponseDto } from './dto/login-response.dto';
import { LoginDto } from './dto/login.dto';

@ApiTags('Auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly authService: AuthService) {}

  @Post('login')
  @HttpCode(HttpStatus.OK)
  @ApiOperation({
    summary: 'Log in and get a JWT (public)',
    description:
      'Only active accounts can log in (BR-01). A wrong email, a wrong ' +
      'password and an inactive account all answer the same 401.',
  })
  @ApiOkResponse({
    description: 'The token and the user',
    type: LoginResponseDto,
  })
  @ApiErrorResponse(400, 'Invalid email or empty password')
  @ApiErrorResponse(401, 'Invalid email or password, or an inactive account')
  login(@Body() dto: LoginDto): Promise<LoginResponse> {
    return this.authService.login(dto);
  }
}
