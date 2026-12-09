import { Module } from '@nestjs/common';
import { EmailVerification, PasswordReset } from './account.handlers.js';
import { AuthController } from './auth.controller.js';
import { AuthService } from './auth.service.js';
import { GoogleVerifier } from './google-verifier.js';
import { SessionAuth } from './session-auth.provider.js';
import { TypeOrmEmailTokenStore } from './stores/typeorm-email-token.store.js';
import { TypeOrmSessionStore } from './stores/typeorm-session.store.js';
import './auth-types.js';

@Module({
  controllers: [AuthController],
  providers: [
    TypeOrmSessionStore,
    TypeOrmEmailTokenStore,
    SessionAuth,
    EmailVerification,
    PasswordReset,
    GoogleVerifier,
    AuthService,
  ],
})
export class AuthModule {}
