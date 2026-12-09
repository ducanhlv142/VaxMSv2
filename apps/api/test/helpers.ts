import { Test } from '@nestjs/testing';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { PasswordHasher } from '@nestjs/authentication';
import request from 'supertest';
import { DataSource } from 'typeorm';
import { AppModule } from '../src/app.module.js';
import { validateEnv } from '../src/config/env.js';
import { dataSourceOptions } from '../src/database/options.js';
import { configureApp } from '../src/main.js';
import { MailService } from '../src/modules/mail/mail.service.js';
import { Patient, User, type Role } from '../src/entities/index.js';

export const ORIGIN = 'http://localhost:5173';

/** Drops the test database's tables; the app's `migrationsRun` recreates them. */
export async function resetDatabase() {
  const ds = new DataSource({
    ...dataSourceOptions(validateEnv(process.env)),
    migrations: [],
  });
  await ds.initialize();
  await ds.dropDatabase();
  await ds.destroy();
}

export async function createApp() {
  await resetDatabase();
  const moduleRef = await Test.createTestingModule({
    imports: [AppModule],
  }).compile();
  const app = moduleRef.createNestApplication<NestExpressApplication>();
  configureApp(app, validateEnv(process.env));
  await app.init();
  return {
    app,
    db: app.get(DataSource),
    mail: app.get(MailService),
    hasher: app.get(PasswordHasher),
    http: () => request(app.getHttpServer()),
    /** A cookie-keeping client, like one browser tab on the web app. */
    browser: () => request.agent(app.getHttpServer()).set('Origin', ORIGIN),
  };
}

export type TestApp = Awaited<ReturnType<typeof createApp>>;

/** Inserts a verified, active user with a password, and their self patient. */
export async function seedUser(
  t: TestApp,
  role: Role,
  email: string,
  password = 'Passw0rd!',
) {
  const users = t.db.getRepository(User);
  const user = await users.save(
    users.create({
      email,
      fullName: `${role} ${email}`,
      role,
      status: 'active',
      emailVerified: true,
      passwordHash: await t.hasher.hash(password),
    }),
  );
  if (role === 'customer')
    await t.db
      .getRepository(Patient)
      .insert({
        ownerId: user.id,
        relationship: 'self',
        fullName: user.fullName,
      });
  return user;
}

export async function signedIn(
  t: TestApp,
  email: string,
  password = 'Passw0rd!',
) {
  const agent = t.browser();
  await agent.post('/api/auth/login').send({ email, password }).expect(200);
  return agent;
}

/** The `?token=` of the last link mailed to `to`. */
export function lastToken(t: TestApp, to: string): string {
  const mail = [...t.mail.outbox].reverse().find((m) => m.to === to);
  if (!mail) throw new Error(`no mail to ${to}`);
  const m = /token=([A-Za-z0-9_-]+)/.exec(mail.text);
  if (!m) throw new Error(`no token in mail "${mail.subject}"`);
  return m[1];
}
