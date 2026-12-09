import { Logger, StandardSchemaValidationPipe } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { AppModule, trustedOrigins } from './app.module.js';
import type { Env } from './config/env.js';

export function configureApp(app: NestExpressApplication, env: Env) {
  app.setGlobalPrefix('api');
  app.set('trust proxy', env.TRUST_PROXY);
  app.use(helmet());
  app.useGlobalPipes(new StandardSchemaValidationPipe());
  // Cookie sessions: refuse state-changing requests from other sites' pages.
  app.enableCsrfProtection({ trustedOrigins: trustedOrigins(env) });
  app.enableShutdownHooks();
  return app;
}

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    bufferLogs: false,
  });
  const config = app.get<ConfigService<Env, true>>(ConfigService);
  const env = { ...process.env } as unknown as Env;
  Object.assign(env, {
    APP_URL: config.get('APP_URL', { infer: true }),
    TRUSTED_ORIGINS: config.get('TRUSTED_ORIGINS', { infer: true }),
    TRUST_PROXY: config.get('TRUST_PROXY', { infer: true }),
    PORT: config.get('PORT', { infer: true }),
  });
  configureApp(app, env);
  await app.listen(env.PORT);
  new Logger('Bootstrap').log(`API listening on :${env.PORT}`);
}

if (process.env.VITEST === undefined) await bootstrap();
