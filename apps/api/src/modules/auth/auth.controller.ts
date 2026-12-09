import {
  Body,
  Controller,
  Get,
  HttpCode,
  Inject,
  Patch,
  Post,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { CurrentUser, Public } from '@nestjs/authentication';
import { Can } from '@nestjs/authorization';
import { Throttle } from '@nestjs/throttler';
import type { Env } from '../../config/env.js';
import type { User } from '../../entities/index.js';
import {
  changePasswordSchema,
  emailOnlySchema,
  googleSchema,
  loginSchema,
  registerSchema,
  resetPasswordSchema,
  tokenSchema,
  updateMeSchema,
  type ChangePasswordDto,
  type EmailOnlyDto,
  type GoogleDto,
  type LoginDto,
  type RegisterDto,
  type ResetPasswordDto,
  type TokenDto,
  type UpdateMeDto,
} from './auth.schemas.js';
import { AuthService } from './auth.service.js';

// Read at import time, after the environment is loaded (main.ts / test setup).
const STRICT = {
  default: { limit: Number(process.env.AUTH_RATE_LIMIT ?? 10), ttl: 60_000 },
};
const SENT = {
  message: 'Nếu thông tin hợp lệ, bạn sẽ nhận được email trong vài phút.',
};

@Controller('auth')
export class AuthController {
  constructor(
    @Inject(AuthService) private readonly auth: AuthService,
    @Inject(ConfigService) private readonly config: ConfigService<Env, true>,
  ) {}

  /** What the sign-in page needs to know; the Google client ID is public by design. */
  @Public()
  @Get('config')
  clientConfig() {
    const id = this.config.get('GOOGLE_CLIENT_ID', { infer: true });
    return { googleClientId: id || null };
  }

  @Public()
  @Throttle(STRICT)
  @Post('register')
  @HttpCode(202)
  async register(@Body({ schema: registerSchema }) dto: RegisterDto) {
    await this.auth.register(dto);
    return SENT;
  }

  @Public()
  @Throttle(STRICT)
  @Post('verify-email')
  @HttpCode(200)
  async verifyEmail(@Body({ schema: tokenSchema }) dto: TokenDto) {
    await this.auth.verifyEmail(dto.token);
    return { message: 'Email đã được xác thực. Bạn có thể đăng nhập.' };
  }

  @Public()
  @Throttle(STRICT)
  @Post('resend-verification')
  @HttpCode(202)
  async resend(@Body({ schema: emailOnlySchema }) dto: EmailOnlyDto) {
    await this.auth.resendVerification(dto.email);
    return SENT;
  }

  @Public()
  @Throttle(STRICT)
  @Post('login')
  @HttpCode(200)
  login(@Body({ schema: loginSchema }) dto: LoginDto) {
    return this.auth.login(dto.email, dto.password);
  }

  @Public()
  @Throttle(STRICT)
  @Post('google')
  @HttpCode(200)
  google(@Body({ schema: googleSchema }) dto: GoogleDto) {
    return this.auth.loginWithGoogle(dto.credential);
  }

  @Public()
  @Post('logout')
  @HttpCode(204)
  async logout() {
    await this.auth.logout();
  }

  @Public()
  @Throttle(STRICT)
  @Post('forgot-password')
  @HttpCode(202)
  forgot(@Body({ schema: emailOnlySchema }) dto: EmailOnlyDto) {
    this.auth.forgotPassword(dto.email);
    return SENT;
  }

  @Public()
  @Throttle(STRICT)
  @Post('reset-password')
  @HttpCode(200)
  async reset(@Body({ schema: resetPasswordSchema }) dto: ResetPasswordDto) {
    await this.auth.resetPassword(dto.token, dto.password);
    return { message: 'Đã đặt mật khẩu mới. Hãy đăng nhập lại.' };
  }

  @Can.Anyone()
  @Get('me')
  me(@CurrentUser() user: User) {
    return this.auth.me(user.id);
  }

  @Can.Anyone()
  @Patch('me')
  updateMe(
    @CurrentUser() user: User,
    @Body({ schema: updateMeSchema }) dto: UpdateMeDto,
  ) {
    return this.auth.updateMe(user.id, dto);
  }

  @Can.Anyone()
  @Throttle(STRICT)
  @Post('change-password')
  @HttpCode(204)
  async changePassword(
    @CurrentUser() user: User,
    @Body({ schema: changePasswordSchema }) dto: ChangePasswordDto,
  ) {
    await this.auth.changePassword(user.id, dto);
  }
}
