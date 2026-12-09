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
import { BookingModule } from './modules/booking/booking.module.js';
import { CatalogModule } from './modules/catalog/catalog.module.js';
import { HealthController } from './modules/health/health.controller.js';
import { MailModule } from './modules/mail/mail.module.js';
import { PatientsModule } from './modules/patients/patients.module.js';
import { UsersModule } from './modules/users/users.module.js';

export function trustedOrigins(
  env: Pick<Env, 'APP_URL' | 'TRUSTED_ORIGINS' | 'PUBLIC_API_URL'>,
): string[] {
  const origins = new Set([
    new URL(env.APP_URL).origin,
    ...env.TRUSTED_ORIGINS,
  ]);
  // The API's own pages (the mock gateway's checkout) post back to it.
  if (env.PUBLIC_API_URL) origins.add(new URL(env.PUBLIC_API_URL).origin);
  return [...origins];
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
    CatalogModule,
    BookingModule,
  ],
  controllers: [HealthController],
  providers: [{ provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}

/** The validated environment (ConfigModule has loaded .env into process.env by the time factories run). */
function readEnv(_config: ConfigService<Env, true>): Env {
  return validateEnv(process.env);
}
