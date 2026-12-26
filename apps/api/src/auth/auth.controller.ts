import { Inject, Body, Controller, Delete, ForbiddenException, Get, Headers, Param, Post, Req, Res, UseGuards } from '@nestjs/common';
import { ApiExtraModels, ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { Request, Response } from 'express';
import { AuthService } from './auth.service';
import { ChangePasswordDto, LoginDto, RegisterDto } from './auth.dto';
import { AccessTokenGuard, type AuthenticatedRequest } from '../common/guards/access-token.guard';
import { safeEqual, createOpaqueToken } from '../common/security/crypto';

const REFRESH_COOKIE = 'castaminofen_rt';
const CSRF_COOKIE = 'castaminofen_csrf';
const AUTH_COOKIE_PATH = '/api/v1/auth';

@ApiExtraModels(ChangePasswordDto, LoginDto, RegisterDto)
@ApiTags('Authentication')
@Controller('auth')
export class AuthController {
  constructor(@Inject(AuthService) private readonly auth: AuthService) {}

  @Get('csrf')
  @ApiOperation({ summary: 'Issue a double-submit CSRF token for cookie-authenticated endpoints' })
  csrf(@Res({ passthrough: true }) response: Response) {
    const token = createOpaqueToken(32);
    this.setCsrfCookie(response, token);
    return { csrfToken: token };
  }

  @Post('register')
  @Throttle({ default: { limit: 5, ttl: 60_000 } })
  @ApiOperation({ summary: 'Create a listener account' })
  async register(@Body() input: RegisterDto, @Req() request: Request, @Res({ passthrough: true }) response: Response) {
    this.assertTrustedOrigin(request);
    const result = await this.auth.register(input, request);
    this.setSessionCookies(response, result.refreshToken, result.csrfToken);
    const { refreshToken, csrfToken, ...safeResult } = result;
    void refreshToken; void csrfToken;
    return safeResult;
  }

  @Post('login')
  @Throttle({ default: { limit: 8, ttl: 60_000 } })
  @ApiOperation({ summary: 'Authenticate and create a session' })
  async login(@Body() input: LoginDto, @Req() request: Request, @Res({ passthrough: true }) response: Response) {
    this.assertTrustedOrigin(request);
    const result = await this.auth.login(input, request);
    this.setSessionCookies(response, result.refreshToken, result.csrfToken);
    const { refreshToken, csrfToken, ...safeResult } = result;
    void refreshToken; void csrfToken;
    return safeResult;
  }

  @Post('refresh')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({ summary: 'Rotate the refresh token and issue a new access token' })
  async refresh(@Req() request: Request, @Res({ passthrough: true }) response: Response, @Headers('x-csrf-token') csrfHeader?: string) {
    this.assertTrustedOrigin(request);
    this.assertCsrf(request, csrfHeader);
    const result = await this.auth.refresh(this.cookies(request)[REFRESH_COOKIE], request);
    response.cookie(REFRESH_COOKIE, result.refreshToken, this.refreshCookieOptions());
    const { refreshToken, ...safeResult } = result;
    void refreshToken;
    return safeResult;
  }

  @Post('logout')
  @Throttle({ default: { limit: 20, ttl: 60_000 } })
  @ApiOperation({ summary: 'Revoke the current refresh-token family' })
  async logout(@Req() request: Request, @Res({ passthrough: true }) response: Response, @Headers('x-csrf-token') csrfHeader?: string) {
    this.assertTrustedOrigin(request);
    this.assertCsrf(request, csrfHeader);
    await this.auth.logout(this.cookies(request)[REFRESH_COOKIE], request);
    response.clearCookie(REFRESH_COOKIE, this.refreshCookieOptions());
    response.clearCookie(CSRF_COOKIE, this.csrfCookieOptions());
    return { success: true };
  }

  @Get('me')
  @UseGuards(AccessTokenGuard)
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Return the authenticated user and organization memberships' })
  me(@Req() request: AuthenticatedRequest) { return this.auth.getCurrentUser(request.auth.userId); }

  @Get('sessions')
  @UseGuards(AccessTokenGuard)
  @ApiBearerAuth()
  sessions(@Req() request: AuthenticatedRequest) { return this.auth.listSessions(request.auth.userId, request.auth.sessionId); }

  @Delete('sessions/:id')
  @UseGuards(AccessTokenGuard)
  @ApiBearerAuth()
  async revokeSession(@Param('id') id: string, @Req() request: AuthenticatedRequest, @Res({ passthrough: true }) response: Response) {
    const result = await this.auth.revokeSession(request.auth.userId, id, request.auth.sessionId);
    if (result.currentSession) {
      response.clearCookie(REFRESH_COOKIE, this.refreshCookieOptions());
      response.clearCookie(CSRF_COOKIE, this.csrfCookieOptions());
    }
    return result;
  }

  @Post('change-password')
  @UseGuards(AccessTokenGuard)
  @ApiBearerAuth()
  async changePassword(@Body() input: ChangePasswordDto, @Req() request: AuthenticatedRequest, @Res({ passthrough: true }) response: Response) {
    const result = await this.auth.changePassword(request.auth.userId, input, request);
    this.setSessionCookies(response, result.refreshToken, this.cookies(request)[CSRF_COOKIE] ?? result.csrfToken);
    const { refreshToken, csrfToken, ...safeResult } = result;
    void refreshToken; void csrfToken;
    return safeResult;
  }

  private cookies(request: Request): Record<string, string | undefined> {
    return (request as Request & { cookies?: Record<string, string> }).cookies ?? {};
  }

  private setSessionCookies(response: Response, refreshToken: string, csrfToken: string): void {
    response.cookie(REFRESH_COOKIE, refreshToken, this.refreshCookieOptions());
    this.setCsrfCookie(response, csrfToken);
  }

  private setCsrfCookie(response: Response, token: string): void {
    response.cookie(CSRF_COOKIE, token, this.csrfCookieOptions());
  }

  private refreshCookieOptions() {
    return { httpOnly: true, secure: process.env.NODE_ENV !== 'development' && process.env.NODE_ENV !== 'test', sameSite: 'lax' as const, path: AUTH_COOKIE_PATH, maxAge: 30 * 24 * 60 * 60 * 1000 };
  }

  private csrfCookieOptions() {
    return { httpOnly: false, secure: process.env.NODE_ENV !== 'development' && process.env.NODE_ENV !== 'test', sameSite: 'lax' as const, path: '/', maxAge: 30 * 24 * 60 * 60 * 1000 };
  }

  private assertTrustedOrigin(request: Request): void {
    const origin = request.headers.origin;
    const allowed = (process.env.WEB_ORIGIN ?? 'http://localhost:3000').split(',').map((item) => item.trim()).filter(Boolean);
    if (typeof origin !== 'string' || !allowed.includes(origin)) throw new ForbiddenException('Untrusted request origin');
  }

  private assertCsrf(request: Request, header: string | undefined): void {
    const cookie = this.cookies(request)[CSRF_COOKIE];
    if (!cookie || !header || !safeEqual(cookie, header)) throw new ForbiddenException('CSRF validation failed');
  }
}
