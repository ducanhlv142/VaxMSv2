import { Inject, Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { OAuth2Client } from 'google-auth-library';
import type { Env } from '../../config/env.js';
import { AppError } from '../../common/app-error.js';

export interface GoogleIdentity {
  sub: string;
  email: string;
  emailVerified: boolean;
  name: string;
}

/** Verifies a Google Identity Services ID token (signature, audience, expiry). */
@Injectable()
export class GoogleVerifier {
  private readonly clientId: string;
  private readonly client = new OAuth2Client();

  constructor(@Inject(ConfigService) config: ConfigService<Env, true>) {
    this.clientId = config.get('GOOGLE_CLIENT_ID', { infer: true });
  }

  async verify(credential: string): Promise<GoogleIdentity> {
    if (!this.clientId)
      throw new AppError(
        503,
        'GOOGLE_DISABLED',
        'Đăng nhập Google chưa được cấu hình',
      );
    try {
      const ticket = await this.client.verifyIdToken({
        idToken: credential,
        audience: this.clientId,
      });
      const p = ticket.getPayload();
      if (!p?.sub || !p.email) throw new Error('missing claims');
      return {
        sub: p.sub,
        email: p.email,
        emailVerified: p.email_verified === true,
        name: p.name ?? p.email,
      };
    } catch {
      throw new AppError(
        401,
        'GOOGLE_INVALID',
        'Đăng nhập Google không hợp lệ',
      );
    }
  }
}
