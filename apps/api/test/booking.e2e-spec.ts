import {
  Appointment,
  InventoryLot,
  PaymentTransaction,
  Slot,
  VaccinationRecord,
} from '../src/entities/index.js';
import { AppointmentsService } from '../src/modules/booking/appointments.service.js';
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

const slotOf = (id: string) => t.db.getRepository(Slot).findOneByOrFail({ id });
const apptOf = (id: string) =>
  t.db.getRepository(Appointment).findOneByOrFail({ id });

/** Follows the mock gateway page the way a developer's click would. */
async function payWithMock(payUrl: string, outcome: 'succeeded' | 'failed') {
  const url = new URL(payUrl);
  const page = await t
    .http()
    .get(url.pathname + url.search)
    .expect(200);
  const m = new RegExp(
    `name="outcome" value="${outcome}"><input type="hidden" name="sig" value="([0-9a-f]+)"`,
  ).exec(page.text);
  expect(m).not.toBeNull();
  return t
    .http()
    .post('/api/payments/mock/complete')
    .type('form')
    .send({ ref: url.searchParams.get('ref'), outcome, sig: m![1] })
    .expect(303);
}

describe('catalog', () => {
  it('lists the vaccine with its dose schedule and stock, and bookable slots', async () => {
    const list = await t.http().get('/api/vaccines?search=Vaccine').expect(200);
    const v = list.body.items.find(
      (x: { id: string }) => x.id === clinic.vaccine.id,
    );
    expect(v).toMatchObject({ doseCount: 2, inStock: true, price: 350_000 });
    const detail = await t
      .http()
      .get(`/api/vaccines/${clinic.vaccine.slug}`)
      .expect(200);
    expect(
      detail.body.doses.map((d: { doseNumber: number }) => d.doseNumber),
    ).toEqual([1, 2]);
    expect(clinic.tomorrow).toHaveLength(2);
  });

  it('keeps the staff API from customers', async () => {
    const { agent } = await customer(t);
    await agent
      .post('/api/staff/vaccines')
      .send({ name: 'Hack', price: 1 })
      .expect(403);
    await agent.get('/api/staff/appointments').expect(403);
  });
});

describe('booking rules', () => {
  it('books dose 1 paid at the center, and refuses a second booking of the same vaccine', async () => {
    const { agent, self } = await customer(t);
    const slot = clinic.tomorrow[0];
    const before = (await slotOf(slot.id)).bookedCount;
    const res = await agent
      .post('/api/appointments')
      .send({
        patientId: self.id,
        vaccineId: clinic.vaccine.id,
        slotId: slot.id,
        paymentMethod: 'at_center',
      })
      .expect(201);
    expect(res.body.payUrl).toBeNull();
    expect(res.body.appointment).toMatchObject({
      status: 'confirmed',
      paymentStatus: 'unpaid',
      doseNumber: 1,
      price: 350_000,
    });
    expect(res.body.appointment.code).toMatch(/^VX[A-Z2-9]{8}$/);
    expect((await slotOf(slot.id)).bookedCount).toBe(before + 1);

    const again = await agent
      .post('/api/appointments')
      .send({
        patientId: self.id,
        vaccineId: clinic.vaccine.id,
        slotId: clinic.tomorrow[1].id,
        paymentMethod: 'at_center',
      })
      .expect(409);
    expect(again.body.code).toBe('ALREADY_BOOKED');
  });

  it('refuses dose 2 before dose 1, a patient of another account, and an unsuitable age', async () => {
    const { agent, self } = await customer(t);
    const other = await customer(t);
    const slotId = clinic.tomorrow[0].id;
    const early = await agent
      .post('/api/appointments')
      .send({
        patientId: self.id,
        vaccineId: clinic.vaccine.id,
        slotId,
        doseNumber: 2,
        paymentMethod: 'at_center',
      })
      .expect(400);
    expect(early.body.code).toBe('PREVIOUS_DOSE_MISSING');
    await agent
      .post('/api/appointments')
      .send({
        patientId: other.self.id,
        vaccineId: clinic.vaccine.id,
        slotId,
        paymentMethod: 'at_center',
      })
      .expect(404);

    const adultOnly = (
      await clinic.staff
        .post('/api/staff/vaccines')
        .send({
          name: `Adult ${Date.now()}`,
          price: 100_000,
          minAgeMonths: 216,
        })
        .expect(201)
    ).body;
    await clinic.staff
      .post('/api/staff/inventory/lots')
      .send({
        vaccineId: adultOnly.id,
        centerId: clinic.center.id,
        lotNumber: 'A1',
        expiryDate: vnDate(300),
        quantity: 5,
      })
      .expect(201);
    const child = (
      await agent
        .post('/api/patients')
        .send({
          fullName: 'Bé Bin',
          relationship: 'child',
          dateOfBirth: vnDate(-400),
        })
        .expect(201)
    ).body;
    const age = await agent
      .post('/api/appointments')
      .send({
        patientId: child.id,
        vaccineId: adultOnly.id,
        slotId,
        paymentMethod: 'at_center',
      })
      .expect(400);
    expect(age.body.code).toBe('AGE_NOT_ELIGIBLE');
  });

  it('never sells more seats than the slot has, under concurrent bookings', async () => {
    const tiny = (
      await clinic.staff
        .post('/api/staff/slots/generate')
        .send({
          centerId: clinic.center.id,
          from: vnDate(2),
          to: vnDate(2),
          weekdays: [1, 2, 3, 4, 5, 6, 7],
          windows: [{ start: '14:00', end: '15:00', capacity: 3 }],
        })
        .expect(201)
    ).body;
    expect(tiny.created).toBe(1);
    const slot = (
      await t
        .http()
        .get(
          `/api/slots?centerId=${clinic.center.id}&from=${vnDate(2)}&to=${vnDate(2)}`,
        )
        .expect(200)
    ).body.find((s: { startTime: string }) => s.startTime === '14:00:00');
    const people = await Promise.all(
      Array.from({ length: 8 }, () => customer(t)),
    );
    const results = await Promise.all(
      people.map((p) =>
        p.agent.post('/api/appointments').send({
          patientId: p.self.id,
          vaccineId: clinic.vaccine.id,
          slotId: slot.id,
          paymentMethod: 'at_center',
        }),
      ),
    );
    expect(results.filter((r) => r.status === 201)).toHaveLength(3);
    expect(
      results
        .filter((r) => r.status === 409)
        .every((r) => r.body.code === 'SLOT_FULL'),
    ).toBe(true);
    expect((await slotOf(slot.id)).bookedCount).toBe(3);
  });

  it('a double click books once', async () => {
    const { agent, self } = await customer(t);
    const body = {
      patientId: self.id,
      vaccineId: clinic.vaccine.id,
      slotId: clinic.tomorrow[1].id,
      paymentMethod: 'at_center',
    };
    const [a, b] = await Promise.all([
      agent.post('/api/appointments').send(body),
      agent.post('/api/appointments').send(body),
    ]);
    expect([a.status, b.status].sort((x, y) => x - y)).toEqual([201, 409]);
  });
});

describe('online payment (mock gateway)', () => {
  it('holds the seat until paid, then confirms; a replayed callback changes nothing', async () => {
    const { agent, self } = await customer(t);
    const res = await agent
      .post('/api/appointments')
      .send({
        patientId: self.id,
        vaccineId: clinic.vaccine.id,
        slotId: clinic.tomorrow[0].id,
        paymentMethod: 'vnpay',
      })
      .expect(201);
    const a = res.body.appointment;
    expect(a.status).toBe('pending_payment');
    expect(res.body.payUrl).toContain('/api/payments/mock/checkout?ref=');

    const done = await payWithMock(res.body.payUrl, 'succeeded');
    expect(done.headers.location).toBe(
      `http://localhost:5173/lich-hen/${a.id}?thanh-toan=success`,
    );
    expect(await apptOf(a.id)).toMatchObject({
      status: 'confirmed',
      paymentStatus: 'paid',
      paymentDeadline: null,
    });

    const url = new URL(res.body.payUrl);
    const replay = await t
      .http()
      .get(url.pathname + url.search)
      .expect(303);
    expect(replay.headers.location).toContain(a.id);
    const txns = await t.db
      .getRepository(PaymentTransaction)
      .findBy({ appointmentId: a.id });
    expect(txns.map((x) => x.status)).toEqual(['succeeded']);
  });

  it('a failed payment keeps the booking payable with a new transaction', async () => {
    const { agent, self } = await customer(t);
    const res = await agent
      .post('/api/appointments')
      .send({
        patientId: self.id,
        vaccineId: clinic.vaccine.id,
        slotId: clinic.tomorrow[0].id,
        paymentMethod: 'momo',
      })
      .expect(201);
    const failed = await payWithMock(res.body.payUrl, 'failed');
    expect(failed.headers.location).toContain('thanh-toan=failed');
    const again = await agent
      .post(`/api/appointments/${res.body.appointment.id}/pay`)
      .send({ provider: 'vnpay' })
      .expect(200);
    expect(again.body.payUrl).not.toBe(res.body.payUrl);
    await payWithMock(again.body.payUrl, 'succeeded');
    expect(await apptOf(res.body.appointment.id)).toMatchObject({
      status: 'confirmed',
      paymentStatus: 'paid',
      paymentMethod: 'vnpay',
    });
  });

  it('unpaid bookings expire and free their seat; a payment arriving later takes it back', async () => {
    const { agent, self } = await customer(t);
    const slotId = clinic.tomorrow[1].id;
    const res = await agent
      .post('/api/appointments')
      .send({
        patientId: self.id,
        vaccineId: clinic.vaccine.id,
        slotId,
        paymentMethod: 'vnpay',
      })
      .expect(201);
    const seats = (await slotOf(slotId)).bookedCount;

    const expired = await t.app
      .get(AppointmentsService)
      .expireOverdue(new Date(Date.now() + 31 * 60_000));
    expect(expired).toBeGreaterThanOrEqual(1);
    expect((await apptOf(res.body.appointment.id)).status).toBe('expired');
    expect((await slotOf(slotId)).bookedCount).toBe(seats - 1);
    const pay = await agent
      .post(`/api/appointments/${res.body.appointment.id}/pay`)
      .send({})
      .expect(409);
    expect(pay.body.code).toBe('NOT_PAYABLE');

    await payWithMock(res.body.payUrl, 'succeeded');
    expect(await apptOf(res.body.appointment.id)).toMatchObject({
      status: 'confirmed',
      paymentStatus: 'paid',
    });
    expect((await slotOf(slotId)).bookedCount).toBe(seats);
  });
});

describe('changes', () => {
  it('cancelling a paid booking frees the seat and waits for a refund the admin confirms', async () => {
    const { agent, self } = await customer(t);
    const slotId = clinic.tomorrow[0].id;
    const res = await agent
      .post('/api/appointments')
      .send({
        patientId: self.id,
        vaccineId: clinic.vaccine.id,
        slotId,
        paymentMethod: 'vnpay',
      })
      .expect(201);
    await payWithMock(res.body.payUrl, 'succeeded');
    const seats = (await slotOf(slotId)).bookedCount;
    const c = await agent
      .post(`/api/appointments/${res.body.appointment.id}/cancel`)
      .send({ reason: 'Bận đột xuất' })
      .expect(200);
    expect(c.body).toMatchObject({
      status: 'cancelled',
      paymentStatus: 'refund_pending',
    });
    expect((await slotOf(slotId)).bookedCount).toBe(seats - 1);
    await agent
      .post(`/api/appointments/${res.body.appointment.id}/cancel`)
      .send({})
      .expect(409);

    await clinic.staff
      .post(`/api/staff/appointments/${res.body.appointment.id}/refunded`)
      .expect(403);
    const r = await clinic.admin
      .post(`/api/staff/appointments/${res.body.appointment.id}/refunded`)
      .expect(200);
    expect(r.body.paymentStatus).toBe('refunded');
  });

  it('reschedules at most 3 times, moving the seat each time', async () => {
    const { agent, self } = await customer(t);
    const [a, b] = clinic.tomorrow;
    const res = await agent
      .post('/api/appointments')
      .send({
        patientId: self.id,
        vaccineId: clinic.vaccine.id,
        slotId: a.id,
        paymentMethod: 'at_center',
      })
      .expect(201);
    const id = res.body.appointment.id;
    const seatsA = (await slotOf(a.id)).bookedCount;
    const seatsB = (await slotOf(b.id)).bookedCount;
    await agent
      .post(`/api/appointments/${id}/reschedule`)
      .send({ slotId: b.id })
      .expect(200);
    expect((await slotOf(a.id)).bookedCount).toBe(seatsA - 1);
    expect((await slotOf(b.id)).bookedCount).toBe(seatsB + 1);
    await agent
      .post(`/api/appointments/${id}/reschedule`)
      .send({ slotId: a.id })
      .expect(200);
    await agent
      .post(`/api/appointments/${id}/reschedule`)
      .send({ slotId: b.id })
      .expect(200);
    const fourth = await agent
      .post(`/api/appointments/${id}/reschedule`)
      .send({ slotId: a.id })
      .expect(409);
    expect(fourth.body.code).toBe('RESCHEDULE_LIMIT');
  });

  it('nobody else can see or change a booking', async () => {
    const owner = await customer(t);
    const stranger = await customer(t);
    const res = await owner.agent
      .post('/api/appointments')
      .send({
        patientId: owner.self.id,
        vaccineId: clinic.vaccine.id,
        slotId: clinic.tomorrow[0].id,
        paymentMethod: 'at_center',
      })
      .expect(201);
    const id = res.body.appointment.id;
    await stranger.agent.get(`/api/appointments/${id}`).expect(404);
    await stranger.agent
      .post(`/api/appointments/${id}/cancel`)
      .send({})
      .expect(404);
    await stranger.agent
      .post(`/api/appointments/${id}/reschedule`)
      .send({ slotId: clinic.tomorrow[1].id })
      .expect(404);
  });
});

describe('at the center', () => {
  it('check-in collects payment, the injection takes the lot expiring first and writes the record; dose 2 waits 28 days', async () => {
    const { agent, self } = await customer(t);
    const res = await agent
      .post('/api/appointments')
      .send({
        patientId: self.id,
        vaccineId: clinic.vaccine.id,
        slotId: clinic.tomorrow[0].id,
        paymentMethod: 'at_center',
      })
      .expect(201);
    const id = res.body.appointment.id;
    // The day comes: move the slot to today.
    const today = vnDate(0);
    await t.db
      .getRepository(Slot)
      .update({ id: clinic.tomorrow[0].id }, { date: today });

    const byCode = await clinic.staff
      .get(
        `/api/staff/appointments/by-code/${res.body.appointment.code.toLowerCase()}`,
      )
      .expect(200);
    expect(byCode.body.id).toBe(id);
    const unpaid = await clinic.staff
      .post(`/api/staff/appointments/${id}/check-in`)
      .send({})
      .expect(409);
    expect(unpaid.body.code).toBe('UNPAID');
    const checked = await clinic.staff
      .post(`/api/staff/appointments/${id}/check-in`)
      .send({ collectPayment: true })
      .expect(200);
    expect(checked.body).toMatchObject({
      status: 'checked_in',
      paymentStatus: 'paid',
    });

    const early = await t.db
      .getRepository(InventoryLot)
      .findOneByOrFail({ id: clinic.lotEarly.id });
    await clinic.staff
      .post(`/api/staff/appointments/${id}/complete`)
      .send({ notes: 'Không phản ứng' })
      .expect(200);
    expect(
      (
        await t.db
          .getRepository(InventoryLot)
          .findOneByOrFail({ id: clinic.lotEarly.id })
      ).quantity,
    ).toBe(early.quantity - 1);
    const record = await t.db
      .getRepository(VaccinationRecord)
      .findOneByOrFail({ appointmentId: id });
    expect(record).toMatchObject({
      doseNumber: 1,
      lotId: clinic.lotEarly.id,
      patientId: self.id,
    });
    await clinic.staff
      .post(`/api/staff/appointments/${id}/complete`)
      .send({})
      .expect(409);
    await t.db
      .getRepository(Slot)
      .update({ id: clinic.tomorrow[0].id }, { date: vnDate(1) });

    const tooSoon = await agent
      .post('/api/appointments')
      .send({
        patientId: self.id,
        vaccineId: clinic.vaccine.id,
        slotId: clinic.tomorrow[1].id,
        paymentMethod: 'at_center',
      })
      .expect(400);
    expect(tooSoon.body.code).toBe('TOO_EARLY');
    const dose2 = await agent
      .post('/api/appointments')
      .send({
        patientId: self.id,
        vaccineId: clinic.vaccine.id,
        slotId: clinic.later[0].id,
        paymentMethod: 'at_center',
      })
      .expect(201);
    expect(dose2.body.appointment.doseNumber).toBe(2);
  });

  it('refuses a booking when the center has no doses left to promise', async () => {
    const v = (
      await clinic.staff
        .post('/api/staff/vaccines')
        .send({ name: `Hiếm ${Date.now()}`, price: 500_000 })
        .expect(201)
    ).body;
    await clinic.staff
      .post('/api/staff/inventory/lots')
      .send({
        vaccineId: v.id,
        centerId: clinic.center.id,
        lotNumber: 'ONE',
        expiryDate: vnDate(100),
        quantity: 1,
      })
      .expect(201);
    const first = await customer(t);
    const second = await customer(t);
    await first.agent
      .post('/api/appointments')
      .send({
        patientId: first.self.id,
        vaccineId: v.id,
        slotId: clinic.tomorrow[0].id,
        paymentMethod: 'at_center',
      })
      .expect(201);
    const out = await second.agent
      .post('/api/appointments')
      .send({
        patientId: second.self.id,
        vaccineId: v.id,
        slotId: clinic.tomorrow[0].id,
        paymentMethod: 'at_center',
      })
      .expect(409);
    expect(out.body.code).toBe('OUT_OF_STOCK');
  });
});

describe('mock gateway in a browser', () => {
  it("its checkout page can post back to the API from the API's own origin", async () => {
    const { agent, self } = await customer(t);
    const res = await agent
      .post('/api/appointments')
      .send({
        patientId: self.id,
        vaccineId: clinic.vaccine.id,
        slotId: clinic.tomorrow[1].id,
        paymentMethod: 'momo',
      })
      .expect(201);
    const url = new URL(res.body.payUrl);
    const page = await t
      .http()
      .get(url.pathname + url.search)
      .expect(200);
    const sig =
      /name="outcome" value="succeeded"><input type="hidden" name="sig" value="([0-9a-f]+)"/.exec(
        page.text,
      )![1];
    // What the browser sends when the developer clicks "Thanh toán thành công".
    await t
      .http()
      .post('/api/payments/mock/complete')
      .set('Origin', url.origin)
      .set('Sec-Fetch-Site', 'same-origin')
      .type('form')
      .send({ ref: url.searchParams.get('ref'), outcome: 'succeeded', sig })
      .expect(303);
    expect((await apptOf(res.body.appointment.id)).paymentStatus).toBe('paid');
  });
});
