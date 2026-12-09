import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { AuthenticationModule } from '@nestjs/authentication';
import { AuthorizationModule } from '@nestjs/authorization';
import { ConfigModule, ConfigService } from '@nestjs/config';
import { ScheduleModule } from '@nestjs/schedule';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import { validateEnv, type Env } from './config/env.js';
import { dataSourceOptions } from './database/options.js';
import { AccessPolicy } from './modules/auth/access.policy.js';
import { AuditModule } from './modules/audit/audit.module.js';
import { AuthModule } from './modules/auth/auth.module.js';
import { HealthController } from './modules/health/health.controller.js';
import { MailModule } from './modules/mail/mail.module.js';
import { PatientsModule } from './modules/patients/patients.module.js';
import { UsersModule } from './modules/users/users.module.js';

export function trustedOrigins(
  env: Pick<Env, 'APP_URL' | 'TRUSTED_ORIGINS'>,
): string[] {
  return [new URL(env.APP_URL).origin, ...env.TRUSTED_ORIGINS];
}

@Module({
  imports: [
    ConfigModule.forRoot({
      isGlobal: true,
      validate: validateEnv,
      cache: true,
    }),
    TypeOrmModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => ({
        ...dataSourceOptions(readEnv(config)),
        migrationsRun: config.get('DB_MIGRATIONS_RUN', { infer: true }),
      }),
    }),
    // Global guards run in import order: authentication, then rate limits, then authorization.
    AuthenticationModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => {
        const env = readEnv(config);
        return {
          session: {
            absoluteTtl: '30d',
            idleTtl: '7d',
            cookie: { secure: env.COOKIE_SECURE, sameSite: 'lax' },
            trustedOrigins: trustedOrigins(env),
            metadata: (req) => ({
              userAgent: String(req.headers['user-agent'] ?? '').slice(0, 255),
              ip: req.ip,
            }),
          },
          password: env.NODE_ENV === 'test' ? { logN: 10 } : undefined,
          emailVerification: {
            url: `${env.APP_URL}/xac-thuc-email`,
            ttl: '48h',
          },
          passwordReset: { url: `${env.APP_URL}/dat-lai-mat-khau`, ttl: '1h' },
        };
      },
    }),
    ThrottlerModule.forRootAsync({
      inject: [ConfigService],
      useFactory: (config: ConfigService<Env, true>) => [
        {
          name: 'default',
          ttl: 60_000,
          limit: config.get('RATE_LIMIT', { infer: true }),
        },
      ],
    }),
    AuthorizationModule.forRoot({ policies: [AccessPolicy] }),
    ScheduleModule.forRoot(),
    MailModule,
    AuditModule,
    AuthModule,
    UsersModule,
    PatientsModule,
  ],
  controllers: [HealthController],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}

function readEnv(config: ConfigService<Env, true>): Env {
  const keys = [
    'NODE_ENV',
    'PORT',
    'APP_URL',
    'TRUSTED_ORIGINS',
    'TRUST_PROXY',
    'COOKIE_SECURE',
    'DB_HOST',
    'DB_PORT',
    'DB_USER',
    'DB_PASSWORD',
    'DB_NAME',
    'DB_MIGRATIONS_RUN',
    'DB_ALLOW_PUBLIC_KEY_RETRIEVAL',
    'SMTP_URL',
    'MAIL_FROM',
    'GOOGLE_CLIENT_ID',
    'RATE_LIMIT',
    'AUTH_RATE_LIMIT',
  ] as const;
  return Object.fromEntries(
    keys.map((k) => [k, config.get(k, { infer: true })]),
  ) as Env;
}
