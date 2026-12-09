import { Logger, StandardSchemaValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { AppModule, trustedOrigins } from './app.module.js';
import { validateEnv, type Env } from './config/env.js';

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
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  // ConfigModule has loaded .env into process.env by now.
  const env = validateEnv(process.env);
  configureApp(app, env);
  await app.listen(env.PORT);
  new Logger('Bootstrap').log(
    `API listening on :${env.PORT} (payments: ${env.PAYMENT_MODE})`,
  );
}

if (process.env.VITEST === undefined) await bootstrap();
