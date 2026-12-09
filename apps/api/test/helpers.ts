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
    await t.db.getRepository(Patient).insert({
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

export type Agent = Awaited<ReturnType<typeof signedIn>>;

/** VN calendar date `days` from today. */
export function vnDate(days: number): string {
  const d = new Date(Date.now() + 7 * 3600_000 + days * 86_400_000);
  return d.toISOString().slice(0, 10);
}

/**
 * A center with a 2-dose vaccine (dose 2 at least 28 days after dose 1),
 * two lots, and slots tomorrow and in 40 days. Built through the staff API.
 */
export async function seedClinic(
  t: TestApp,
  opts: { capacity?: number; price?: number } = {},
) {
  const suffix = Math.random().toString(36).slice(2, 8);
  await seedUser(t, 'admin', `admin-${suffix}@vaxms.vn`);
  await seedUser(t, 'staff', `staff-${suffix}@vaxms.vn`);
  const admin = await signedIn(t, `admin-${suffix}@vaxms.vn`);
  const staff = await signedIn(t, `staff-${suffix}@vaxms.vn`);
  const center = (
    await admin
      .post('/api/staff/centers')
      .send({
        name: `VaxMS ${suffix}`,
        address: '12 Bạch Đằng, Hải Châu, Đà Nẵng',
      })
      .expect(201)
  ).body;
  const vaccine = (
    await staff
      .post('/api/staff/vaccines')
      .send({
        name: `Vaccine ${suffix}`,
        prevents: 'Cúm mùa',
        price: opts.price ?? 350_000,
        doses: [
          { doseNumber: 1, minDaysAfterPrevious: 0 },
          {
            doseNumber: 2,
            minDaysAfterPrevious: 28,
            recommendedDaysAfterPrevious: 30,
          },
        ],
      })
      .expect(201)
  ).body;
  const lotLate = (
    await staff
      .post('/api/staff/inventory/lots')
      .send({
        vaccineId: vaccine.id,
        centerId: center.id,
        lotNumber: 'LATE',
        expiryDate: vnDate(400),
        quantity: 50,
      })
      .expect(201)
  ).body;
  const lotEarly = (
    await staff
      .post('/api/staff/inventory/lots')
      .send({
        vaccineId: vaccine.id,
        centerId: center.id,
        lotNumber: 'EARLY',
        expiryDate: vnDate(200),
        quantity: 50,
      })
      .expect(201)
  ).body;
  const capacity = opts.capacity ?? 20;
  const windows = [
    { start: '08:00', end: '09:00', capacity },
    { start: '09:00', end: '10:00', capacity },
  ];
  for (const day of [1, 40]) {
    await staff
      .post('/api/staff/slots/generate')
      .send({
        centerId: center.id,
        from: vnDate(day),
        to: vnDate(day),
        weekdays: [1, 2, 3, 4, 5, 6, 7],
        windows,
      })
      .expect(201);
  }
  const slots = (
    await t
      .http()
      .get(
        `/api/slots?centerId=${center.id}&from=${vnDate(1)}&to=${vnDate(41)}`,
      )
      .expect(200)
  ).body as { id: string; date: string; startTime: string }[];
  const tomorrow = slots.filter((s) => s.date === vnDate(1));
  const later = slots.filter((s) => s.date === vnDate(40));
  return { admin, staff, center, vaccine, lotEarly, lotLate, tomorrow, later };
}

let customerSeq = 0;
/** A customer account with its self patient, signed in. */
export async function customer(t: TestApp) {
  const email = `customer${++customerSeq}-${Math.random().toString(36).slice(2, 6)}@example.com`;
  await seedUser(t, 'customer', email);
  const agent = await signedIn(t, email);
  const self = (await agent.get('/api/patients').expect(200)).body[0] as {
    id: string;
  };
  return { agent, self, email };
}
