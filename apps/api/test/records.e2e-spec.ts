import { execFileSync } from 'node:child_process';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { Appointment, Slot, VaccinationRecord } from '../src/entities/index.js';
import { RemindersService } from '../src/modules/records/reminders.service.js';
import {
  createApp,
  customer,
  seedClinic,
  vnDate,
  type TestApp,
} from './helpers.js';

let t: TestApp;
let clinic: Awaited<ReturnType<typeof seedClinic>>;
beforeAll(async () => {
  t = await createApp();
  clinic = await seedClinic(t);
});
afterAll(async () => {
  await t.app.close();
});

/** Books and gives dose 1 today through the desk, like a real visit. */
async function vaccinatedToday() {
  const c = await customer(t);
  const res = await c.agent
    .post('/api/appointments')
    .send({
      patientId: c.self.id,
      vaccineId: clinic.vaccine.id,
      slotId: clinic.tomorrow[0].id,
      paymentMethod: 'at_center',
    })
    .expect(201);
  const id = res.body.appointment.id;
  await t.db
    .getRepository(Slot)
    .update({ id: clinic.tomorrow[0].id }, { date: vnDate(0) });
  await clinic.staff
    .post(`/api/staff/appointments/${id}/check-in`)
    .send({ collectPayment: true })
    .expect(200);
  await clinic.staff
    .post(`/api/staff/appointments/${id}/complete`)
    .send({})
    .expect(200);
  await t.db
    .getRepository(Slot)
    .update({ id: clinic.tomorrow[0].id }, { date: vnDate(1) });
  return { ...c, appointmentId: id };
}

describe('vaccination book', () => {
  it('shows the dose given and when the next one is due', async () => {
    const { agent, self } = await vaccinatedToday();
    const records = await agent
      .get(`/api/patients/${self.id}/records`)
      .expect(200);
    expect(records.body).toHaveLength(1);
    expect(records.body[0]).toMatchObject({
      doseNumber: 1,
      source: 'center',
      lot: { lotNumber: 'EARLY' },
    });
    const schedule = await agent
      .get(`/api/patients/${self.id}/schedule`)
      .expect(200);
    expect(schedule.body[0].doses).toEqual([
      expect.objectContaining({
        doseNumber: 1,
        state: 'done',
        date: vnDate(0),
      }),
      expect.objectContaining({
        doseNumber: 2,
        state: 'upcoming',
        earliestDate: vnDate(28),
        recommendedDate: vnDate(30),
      }),
    ]);
  });

  it('takes doses given elsewhere, marked as self-reported, and lets the schedule go on from them', async () => {
    const { agent } = await customer(t);
    const child = (
      await agent
        .post('/api/patients')
        .send({
          fullName: 'Bé Na',
          relationship: 'child',
          dateOfBirth: vnDate(-300),
        })
        .expect(201)
    ).body;
    const add = (body: object) =>
      agent.post(`/api/patients/${child.id}/records`).send(body);
    await add({
      vaccineId: clinic.vaccine.id,
      doseNumber: 1,
      date: vnDate(5),
    }).expect(400);
    await add({
      vaccineId: clinic.vaccine.id,
      doseNumber: 1,
      date: vnDate(-400),
    }).expect(400);
    const rec = (
      await add({
        vaccineId: clinic.vaccine.id,
        doseNumber: 1,
        date: vnDate(-40),
        place: 'Trạm y tế phường',
      }).expect(201)
    ).body;
    expect(rec).toMatchObject({
      source: 'external',
      place: 'Trạm y tế phường',
    });
    await add({
      vaccineId: clinic.vaccine.id,
      doseNumber: 1,
      date: vnDate(-39),
    }).expect(409);

    const schedule = await agent
      .get(`/api/patients/${child.id}/schedule`)
      .expect(200);
    expect(schedule.body[0].doses[1]).toMatchObject({
      state: 'due',
      earliestDate: vnDate(-12),
    });
    // Dose 2 can be booked on the strength of the self-reported dose 1.
    await agent
      .post('/api/appointments')
      .send({
        patientId: child.id,
        vaccineId: clinic.vaccine.id,
        slotId: clinic.tomorrow[1].id,
        paymentMethod: 'at_center',
      })
      .expect(201);

    const center = await t.db
      .getRepository(VaccinationRecord)
      .findOneByOrFail({ source: 'center' });
    await agent
      .delete(`/api/patients/${child.id}/records/${center.id}`)
      .expect(404);
    await agent
      .delete(`/api/patients/${child.id}/records/${rec.id}`)
      .expect(204);
  });

  it('exports a PDF with Vietnamese text intact, to the owner only', async () => {
    const { agent, self } = await vaccinatedToday();
    const stranger = await customer(t);
    await stranger.agent
      .get(`/api/patients/${self.id}/records.pdf`)
      .expect(404);
    const res = await agent
      .get(`/api/patients/${self.id}/records.pdf`)
      .buffer(true)
      .parse((r, cb) => {
        const chunks: Buffer[] = [];
        r.on('data', (c: Buffer) => chunks.push(c));
        r.on('end', () => cb(null, Buffer.concat(chunks)));
      })
      .expect(200);
    expect(res.headers['content-type']).toBe('application/pdf');
    expect(res.headers['content-disposition']).toMatch(
      /attachment; filename="so-tiem-.+\.pdf"/,
    );
    const file = join(mkdtempSync(join(tmpdir(), 'pdf-')), 'book.pdf');
    writeFileSync(file, res.body as Buffer);
    const text = execFileSync('pdftotext', [
      '-enc',
      'UTF-8',
      file,
      '-',
    ]).toString('utf8');
    expect(text).toContain('Sổ tiêm chủng điện tử');
    expect(text).toContain('Các mũi đã tiêm');
    expect(text).toContain(clinic.vaccine.name);
    expect(text).toContain('Mũi tiếp theo');
  });
});

describe('QR code', () => {
  it('is the appointment code, for its owner only', async () => {
    const owner = await customer(t);
    const other = await customer(t);
    const a = (
      await owner.agent
        .post('/api/appointments')
        .send({
          patientId: owner.self.id,
          vaccineId: clinic.vaccine.id,
          slotId: clinic.tomorrow[1].id,
          paymentMethod: 'at_center',
        })
        .expect(201)
    ).body.appointment;
    const res = await owner.agent
      .get(`/api/appointments/${a.id}/qr.svg`)
      .buffer(true)
      .parse((r, cb) => {
        let s = '';
        r.on('data', (c: Buffer) => (s += c.toString()));
        r.on('end', () => cb(null, s));
      })
      .expect(200);
    expect(res.headers['content-type']).toContain('image/svg+xml');
    expect(res.body).toContain('<svg');
    await other.agent.get(`/api/appointments/${a.id}/qr.svg`).expect(404);
  });
});

describe('reminders', () => {
  it('sends each reminder once: dose coming up, dose overdue, appointment tomorrow', async () => {
    const reminders = t.app.get(RemindersService);
    await reminders.runDaily(); // clear whatever earlier tests left due
    const soon = await customer(t);
    const late = await customer(t);
    const rec = (patientId: string, daysAgo: number) =>
      t.db.getRepository(VaccinationRecord).insert({
        patientId,
        vaccineId: clinic.vaccine.id,
        doseNumber: 1,
        source: 'external',
        administeredAt: new Date(Date.now() - daysAgo * 86_400_000),
      });
    await rec(soon.self.id, 28); // recommended at day 30: in 2 days
    await rec(late.self.id, 60); // recommended at day 30, overdue after 14 more
    const booker = await customer(t);
    await booker.agent
      .post('/api/appointments')
      .send({
        patientId: booker.self.id,
        vaccineId: clinic.vaccine.id,
        slotId: clinic.tomorrow[0].id,
        paymentMethod: 'at_center',
      })
      .expect(201);

    const before = t.mail.outbox.length;
    const first = await reminders.runDaily();
    expect(first).toEqual({ due: 1, overdue: 1, appointments: 1 });
    const mails = t.mail.outbox.slice(before);
    expect(mails.find((m) => m.to === soon.email)?.subject).toMatch(
      /^Sắp đến mũi 2/,
    );
    expect(mails.find((m) => m.to === late.email)?.subject).toMatch(
      /quá hạn mũi 2/,
    );
    expect(
      mails.some(
        (m) =>
          m.to === booker.email &&
          m.subject.startsWith('Nhắc lịch tiêm ngày mai'),
      ),
    ).toBe(true);

    expect(await reminders.runDaily()).toEqual({
      due: 0,
      overdue: 0,
      appointments: 0,
    });
  });

  it('does not nag about a dose that is already booked', async () => {
    const reminders = t.app.get(RemindersService);
    await reminders.runDaily();
    const c = await customer(t);
    await t.db.getRepository(VaccinationRecord).insert({
      patientId: c.self.id,
      vaccineId: clinic.vaccine.id,
      doseNumber: 1,
      source: 'external',
      administeredAt: new Date(Date.now() - 41 * 86_400_000),
    });
    await c.agent
      .post('/api/appointments')
      .send({
        patientId: c.self.id,
        vaccineId: clinic.vaccine.id,
        slotId: clinic.later[0].id,
        paymentMethod: 'at_center',
      })
      .expect(201);
    expect((await reminders.runDaily()).overdue).toBe(0);
  });
});

describe('dashboard', () => {
  it('counts revenue, injections, statuses and stock for staff; not for customers', async () => {
    await vaccinatedToday();
    // The visit's slot was moved back to tomorrow: include it in the range.
    const res = await clinic.staff
      .get(
        `/api/staff/dashboard?centerId=${clinic.center.id}&from=${vnDate(-7)}&to=${vnDate(1)}`,
      )
      .expect(200);
    expect(res.body.revenue.total).toBeGreaterThanOrEqual(350_000);
    expect(res.body.revenue.byDay.at(-1)).toMatchObject({ day: vnDate(0) });
    expect(res.body.injections.byDay.at(-1)).toMatchObject({ day: vnDate(0) });
    expect(res.body.injections.total).toBeGreaterThanOrEqual(1);
    expect(res.body.topVaccines[0]).toMatchObject({ id: clinic.vaccine.id });
    expect(res.body.appointments.byStatus.completed).toBeGreaterThanOrEqual(1);
    expect(res.body).toHaveProperty('lowStock');
    expect(res.body).toHaveProperty('expiringLots');
    const { agent } = await customer(t);
    await agent.get('/api/staff/dashboard').expect(403);
    expect(
      await t.db.getRepository(Appointment).countBy({ paymentStatus: 'paid' }),
    ).toBeGreaterThan(0);
  });
});
