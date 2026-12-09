import { authenticationStoreContract } from '@nestjs/authentication/testing';
import { User } from '../src/entities/index.js';
import { TypeOrmEmailTokenStore } from '../src/modules/auth/stores/typeorm-email-token.store.js';
import { TypeOrmSessionStore } from '../src/modules/auth/stores/typeorm-session.store.js';
import {
  createApp,
  lastToken,
  ORIGIN,
  seedUser,
  signedIn,
  type TestApp,
} from './helpers.js';

let t: TestApp;
beforeAll(async () => {
  t = await createApp();
});
afterAll(async () => {
  await t.app.close();
});

describe('MySQL stores pass the @nestjs/authentication contract', () => {
  const cases = authenticationStoreContract(
    async () => {
      await t.db.query('DELETE FROM auth_sessions');
      await t.db.query('DELETE FROM email_tokens');
      return {
        sessions: new TypeOrmSessionStore(t.db),
        emailTokens: new TypeOrmEmailTokenStore(t.db, undefined, 5),
      };
    },
    { contracts: ['sessions', 'emailTokens'], concurrent: true, maxPending: 5 },
  );
  for (const c of cases) it(c.name, () => c.run());
});

describe('register → verify → login', () => {
  const email = 'lan@example.com';

  it('registers, creates the self patient, and refuses login before verification', async () => {
    await t
      .http()
      .post('/api/auth/register')
      .set('Origin', ORIGIN)
      .send({
        email: ' Lan@Example.com ',
        password: 'secret-123',
        fullName: 'Nguyễn Thị Lan',
        phone: '0905123456',
      })
      .expect(202);
    const user = await t.db.getRepository(User).findOneByOrFail({ email });
    expect(user.emailVerified).toBe(false);
    const login = await t
      .http()
      .post('/api/auth/login')
      .set('Origin', ORIGIN)
      .send({ email, password: 'secret-123' })
      .expect(403);
    expect(login.body.code).toBe('EMAIL_NOT_VERIFIED');
  });

  it('answers a second registration of the same email the same way, and warns nobody else', async () => {
    const before = t.mail.outbox.length;
    await t
      .http()
      .post('/api/auth/register')
      .set('Origin', ORIGIN)
      .send({ email, password: 'other-pass-1', fullName: 'Kẻ Lạ' })
      .expect(202);
    expect(t.mail.outbox.length).toBe(before + 1);
    expect(t.mail.outbox.at(-1)!.to).toBe(email);
    expect(await t.db.getRepository(User).countBy({ email })).toBe(1);
  });

  it('verifies with the mailed link once, then logs in with a session cookie', async () => {
    const token = lastToken(t, email);
    await t
      .http()
      .post('/api/auth/verify-email')
      .set('Origin', ORIGIN)
      .send({ token })
      .expect(200);
    await t
      .http()
      .post('/api/auth/verify-email')
      .set('Origin', ORIGIN)
      .send({ token })
      .expect(400);

    const tab = t.browser();
    const res = await tab
      .post('/api/auth/login')
      .send({ email: 'LAN@example.com', password: 'secret-123' })
      .expect(200);
    expect(res.body).toMatchObject({
      email,
      role: 'customer',
      emailVerified: true,
    });
    expect(res.body.passwordHash).toBeUndefined();
    await tab.get('/api/auth/me').expect(200);
    const patients = await tab.get('/api/patients').expect(200);
    expect(patients.body).toHaveLength(1);
    expect(patients.body[0]).toMatchObject({
      relationship: 'self',
      fullName: 'Nguyễn Thị Lan',
    });
  });

  it('tells the sign-in page whether Google sign-in is on', async () => {
    const res = await t.http().get('/api/auth/config').expect(200);
    expect(res.body).toEqual({ googleClientId: null });
  });

  it('rejects a wrong password and an unknown email with the same answer', async () => {
    const a = await t
      .http()
      .post('/api/auth/login')
      .set('Origin', ORIGIN)
      .send({ email, password: 'wrong-pass' })
      .expect(401);
    const b = await t
      .http()
      .post('/api/auth/login')
      .set('Origin', ORIGIN)
      .send({ email: 'nobody@example.com', password: 'wrong-pass' })
      .expect(401);
    expect(a.body).toEqual(b.body);
  });

  it('refuses a login posted from another site', async () => {
    await t
      .http()
      .post('/api/auth/login')
      .set('Origin', 'https://evil.example')
      .send({ email, password: 'secret-123' })
      .expect(403);
  });
});

describe('change and reset password', () => {
  const email = 'minh@example.com';
  beforeAll(async () => {
    await seedUser(t, 'customer', email, 'first-pass-1');
  });

  it('needs the current password, then signs out every other browser', async () => {
    const laptop = await signedIn(t, email, 'first-pass-1');
    const phone = await signedIn(t, email, 'first-pass-1');

    const wrong = await laptop
      .post('/api/auth/change-password')
      .send({ currentPassword: 'nope-nope', newPassword: 'second-pass-2' })
      .expect(400);
    expect(wrong.body.code).toBe('WRONG_PASSWORD');

    await laptop
      .post('/api/auth/change-password')
      .send({ currentPassword: 'first-pass-1', newPassword: 'second-pass-2' })
      .expect(204);
    await laptop.get('/api/auth/me').expect(200);
    await phone.get('/api/auth/me').expect(401);
    await t
      .http()
      .post('/api/auth/login')
      .set('Origin', ORIGIN)
      .send({ email, password: 'first-pass-1' })
      .expect(401);
    await signedIn(t, email, 'second-pass-2');
  });

  it('resets with a single-use link and ends existing sessions', async () => {
    const tab = await signedIn(t, email, 'second-pass-2');
    await t
      .http()
      .post('/api/auth/forgot-password')
      .set('Origin', ORIGIN)
      .send({ email })
      .expect(202);
    await vi.waitFor(() => lastToken(t, email), { timeout: 5000 });
    const token = lastToken(t, email);

    await t
      .http()
      .post('/api/auth/reset-password')
      .set('Origin', ORIGIN)
      .send({ token, password: 'third-pass-3' })
      .expect(200);
    await t
      .http()
      .post('/api/auth/reset-password')
      .set('Origin', ORIGIN)
      .send({ token, password: 'fourth-pass-4' })
      .expect(400);
    await tab.get('/api/auth/me').expect(401);
    await signedIn(t, email, 'third-pass-3');
  });

  it('answers forgot-password the same for unknown addresses', async () => {
    const res = await t
      .http()
      .post('/api/auth/forgot-password')
      .set('Origin', ORIGIN)
      .send({ email: 'ghost@example.com' })
      .expect(202);
    expect(res.body.message).toBeTruthy();
  });
});

describe('roles', () => {
  let admin: Awaited<ReturnType<typeof signedIn>>;
  let adminId: string;
  beforeAll(async () => {
    adminId = (await seedUser(t, 'admin', 'admin@vaxms.vn')).id;
    await seedUser(t, 'customer', 'khach@example.com');
    admin = await signedIn(t, 'admin@vaxms.vn');
  });

  it('keeps admin routes from anonymous callers (401) and customers (403)', async () => {
    await t.http().get('/api/admin/users').expect(401);
    const customer = await signedIn(t, 'khach@example.com');
    await customer.get('/api/admin/users').expect(403);
    const list = await admin
      .get('/api/admin/users?role=customer&search=khach')
      .expect(200);
    expect(list.body.items.map((u: { email: string }) => u.email)).toEqual([
      'khach@example.com',
    ]);
  });

  it('creates a staff account whose owner sets the password from a mailed link', async () => {
    const res = await admin
      .post('/api/admin/users')
      .send({ email: 'le.tan@vaxms.vn', fullName: 'Lễ Tân', role: 'staff' })
      .expect(201);
    expect(res.body).toMatchObject({ role: 'staff', hasPassword: false });
    await admin
      .post('/api/admin/users')
      .send({ email: 'LE.TAN@vaxms.vn', fullName: 'Trùng', role: 'staff' })
      .expect(409);

    await vi.waitFor(() => lastToken(t, 'le.tan@vaxms.vn'), { timeout: 5000 });
    await t
      .http()
      .post('/api/auth/reset-password')
      .set('Origin', ORIGIN)
      .send({
        token: lastToken(t, 'le.tan@vaxms.vn'),
        password: 'staff-pass-1',
      })
      .expect(200);
    const staff = await signedIn(t, 'le.tan@vaxms.vn', 'staff-pass-1');
    await staff.get('/api/admin/users').expect(403);
  });

  it('locking an account ends its sessions at once', async () => {
    const victim = await seedUser(t, 'customer', 'bi.khoa@example.com');
    const tab = await signedIn(t, 'bi.khoa@example.com');
    await admin
      .patch(`/api/admin/users/${victim.id}`)
      .send({ status: 'locked' })
      .expect(200);
    await tab.get('/api/auth/me').expect(401);
    const login = await t
      .http()
      .post('/api/auth/login')
      .set('Origin', ORIGIN)
      .send({ email: 'bi.khoa@example.com', password: 'Passw0rd!' })
      .expect(403);
    expect(login.body.code).toBe('ACCOUNT_LOCKED');
  });

  it('an admin cannot lock or demote themselves', async () => {
    await admin
      .patch(`/api/admin/users/${adminId}`)
      .send({ role: 'customer' })
      .expect(400);
    await admin
      .patch(`/api/admin/users/${adminId}`)
      .send({ fullName: 'Quản Trị' })
      .expect(200);
  });
});

describe('family patients', () => {
  it('each account sees and edits only its own patients', async () => {
    await seedUser(t, 'customer', 'me@example.com');
    await seedUser(t, 'customer', 'other@example.com');
    const mom = await signedIn(t, 'me@example.com');
    const stranger = await signedIn(t, 'other@example.com');

    const child = await mom
      .post('/api/patients')
      .send({
        fullName: 'Bé Na',
        relationship: 'child',
        dateOfBirth: '2024-03-01',
        gender: 'female',
      })
      .expect(201);
    await mom
      .post('/api/patients')
      .send({ fullName: 'Ai Đó', relationship: 'self' })
      .expect(400);
    await mom
      .post('/api/patients')
      .send({
        fullName: 'Tương Lai',
        relationship: 'child',
        dateOfBirth: '2999-01-01',
      })
      .expect(400);

    await stranger.get(`/api/patients/${child.body.id}`).expect(404);
    await stranger
      .patch(`/api/patients/${child.body.id}`)
      .send({ fullName: 'Hack' })
      .expect(404);
    await stranger.delete(`/api/patients/${child.body.id}`).expect(404);

    await mom
      .patch(`/api/patients/${child.body.id}`)
      .send({ medicalNotes: 'Dị ứng trứng' })
      .expect(200);
    const list = await mom.get('/api/patients').expect(200);
    expect(
      list.body.map((p: { relationship: string }) => p.relationship),
    ).toEqual(['self', 'child']);

    const self = list.body[0];
    await mom.delete(`/api/patients/${self.id}`).expect(400);
    await mom.delete(`/api/patients/${child.body.id}`).expect(204);
    expect((await mom.get('/api/patients').expect(200)).body).toHaveLength(1);
  });
});
