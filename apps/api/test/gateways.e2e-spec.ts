import { createHmac } from 'node:crypto';
// Sandbox mode with made-up merchant keys; the env must be set before the app module is imported.
vi.hoisted(() => {
  Object.assign(process.env, {
    PAYMENT_MODE: 'sandbox',
    PUBLIC_API_URL: 'https://api.vaxms.test',
    VNPAY_TMN_CODE: 'TESTTMN1',
    VNPAY_HASH_SECRET: 'VNPAYTESTSECRETVNPAYTESTSECRET12',
    MOMO_PARTNER_CODE: 'MOMOTEST',
    MOMO_ACCESS_KEY: 'testaccesskey',
    MOMO_SECRET_KEY: 'testsecretkeytestsecretkey123456',
  });
});
import { Appointment, PaymentTransaction } from '../src/entities/index.js';
import { signedQuery } from '../src/modules/payments/gateways/vnpay.gateway.js';
import { createApp, customer, seedClinic, type TestApp } from './helpers.js';

const VNP_SECRET = 'VNPAYTESTSECRETVNPAYTESTSECRET12';
const MOMO_SECRET = 'testsecretkeytestsecretkey123456';

// Stand-in for MoMo's servers: answers create and query, records what it was sent.
const momoCalls: { path: string; body: Record<string, unknown> }[] = [];
let momoQueryAnswer: Record<string, unknown> = {};
const realFetch = globalThis.fetch;
vi.stubGlobal('fetch', async (input: string | URL, init?: RequestInit) => {
  const url = new URL(String(input));
  if (url.host !== 'test-payment.momo.vn') return realFetch(input, init);
  const body = JSON.parse(
    typeof init?.body === 'string' ? init.body : '{}',
  ) as Record<string, unknown>;
  momoCalls.push({ path: url.pathname, body });
  const answer = url.pathname.endsWith('/create')
    ? {
        resultCode: 0,
        message: 'Successful.',
        payUrl: `https://test-payment.momo.vn/pay?o=${String(body.orderId)}`,
      }
    : { orderId: body.orderId, ...momoQueryAnswer };
  return new Response(JSON.stringify(answer), {
    headers: { 'Content-Type': 'application/json' },
  });
});

let t: TestApp;
let clinic: Awaited<ReturnType<typeof seedClinic>>;
beforeAll(async () => {
  t = await createApp();
  clinic = await seedClinic(t, { price: 350_000 });
});
afterAll(async () => {
  await t.app.close();
});

async function book(method: 'vnpay' | 'momo') {
  const { agent, self } = await customer(t);
  const res = await agent
    .post('/api/appointments')
    .send({
      patientId: self.id,
      vaccineId: clinic.vaccine.id,
      slotId: clinic.tomorrow[0].id,
      paymentMethod: method,
    })
    .expect(201);
  const txn = await t.db
    .getRepository(PaymentTransaction)
    .findOneByOrFail({ appointmentId: res.body.appointment.id });
  return {
    agent,
    appointment: res.body.appointment as { id: string; code: string },
    payUrl: res.body.payUrl as string,
    txn,
  };
}

const status = (id: string) =>
  t.db.getRepository(Appointment).findOneByOrFail({ id });

describe('VNPay', () => {
  /** What VNPay sends to the IPN URL, signed with the merchant's secret. */
  function vnpCallback(txnRef: string, amountVnd: number, ok = true) {
    const p: Record<string, string> = {
      vnp_Amount: String(amountVnd * 100),
      vnp_BankCode: 'NCB',
      vnp_BankTranNo: 'VNP14000001',
      vnp_CardType: 'ATM',
      vnp_OrderInfo: 'Thanh toan lich tiem',
      vnp_PayDate: '20261210083000',
      vnp_ResponseCode: ok ? '00' : '24',
      vnp_TmnCode: 'TESTTMN1',
      vnp_TransactionNo: '14000001',
      vnp_TransactionStatus: ok ? '00' : '02',
      vnp_TxnRef: txnRef,
    };
    // Signed the way VNPay documents it, independently of the app's code: sorted, form-encoded, HMAC-SHA512.
    const data = new URLSearchParams(
      Object.entries(p).sort(([a], [b]) => (a < b ? -1 : 1)),
    ).toString();
    p.vnp_SecureHash = createHmac('sha512', VNP_SECRET)
      .update(data)
      .digest('hex');
    return p;
  }

  it('builds a sandbox payment URL with the amount ×100, Vietnam-time dates and a valid hash', async () => {
    const { payUrl, txn } = await book('vnpay');
    const url = new URL(payUrl);
    expect(url.origin + url.pathname).toBe(
      'https://sandbox.vnpayment.vn/paymentv2/vpcpay.html',
    );
    const p = Object.fromEntries(url.searchParams);
    expect(p).toMatchObject({
      vnp_Version: '2.1.0',
      vnp_Command: 'pay',
      vnp_TmnCode: 'TESTTMN1',
      vnp_Amount: '35000000',
      vnp_CurrCode: 'VND',
      vnp_TxnRef: txn.txnRef,
    });
    expect(p.vnp_ReturnUrl).toBe(
      'https://api.vaxms.test/api/payments/vnpay/return',
    );
    expect(p.vnp_OrderInfo).toMatch(/^[A-Za-z0-9 ]+$/);
    expect(p.vnp_CreateDate).toMatch(/^\d{14}$/);
    const hash = p.vnp_SecureHash;
    delete p.vnp_SecureHash;
    const expected = createHmac('sha512', VNP_SECRET)
      .update(
        new URLSearchParams(
          Object.entries(p).sort(([a], [b]) => (a < b ? -1 : 1)),
        ).toString(),
      )
      .digest('hex');
    expect(hash).toBe(expected);
    expect(signedQuery({ b: 'x y', a: "it's~(ok)!" })).toBe(
      new URLSearchParams([
        ['a', "it's~(ok)!"],
        ['b', 'x y'],
      ]).toString(),
    );
  });

  it("answers the IPN in VNPay's order: checksum (97), order (01), amount (04), then confirms once (00, then 02)", async () => {
    const { appointment, txn } = await book('vnpay');
    const ipn = (q: Record<string, string>) =>
      t.http().get('/api/payments/vnpay/ipn').query(q).expect(200);

    const tampered = vnpCallback(txn.txnRef, 350_000);
    tampered.vnp_Amount = '100';
    expect((await ipn(tampered)).body).toEqual({
      RspCode: '97',
      Message: 'Invalid signature',
    });
    expect((await ipn(vnpCallback('NOSUCHREF', 350_000))).body.RspCode).toBe(
      '01',
    );
    expect((await ipn(vnpCallback(txn.txnRef, 1_000))).body.RspCode).toBe('04');
    expect((await status(appointment.id)).paymentStatus).toBe('unpaid');

    expect((await ipn(vnpCallback(txn.txnRef, 350_000))).body).toEqual({
      RspCode: '00',
      Message: 'Confirm Success',
    });
    expect(await status(appointment.id)).toMatchObject({
      status: 'confirmed',
      paymentStatus: 'paid',
    });
    expect((await ipn(vnpCallback(txn.txnRef, 350_000))).body.RspCode).toBe(
      '02',
    );
  });

  it('records a failed payment and leaves the booking payable', async () => {
    const { appointment, txn } = await book('vnpay');
    expect(
      (
        await t
          .http()
          .get('/api/payments/vnpay/ipn')
          .query(vnpCallback(txn.txnRef, 350_000, false))
      ).body.RspCode,
    ).toBe('00');
    expect(
      (
        await t.db
          .getRepository(PaymentTransaction)
          .findOneByOrFail({ id: txn.id })
      ).status,
    ).toBe('failed');
    expect((await status(appointment.id)).status).toBe('pending_payment');
  });

  it("the return page only redirects: it never confirms on the browser's word", async () => {
    const { appointment, txn } = await book('vnpay');
    const forged = vnpCallback(txn.txnRef, 350_000);
    forged.vnp_SecureHash = 'f'.repeat(128);
    const res = await t
      .http()
      .get('/api/payments/vnpay/return')
      .query(forged)
      .expect(303);
    expect(res.headers.location).toBe('http://localhost:5173/lich-hen');
    expect((await status(appointment.id)).paymentStatus).toBe('unpaid');
  });
});

describe('MoMo', () => {
  const sign = (fields: Record<string, string | number>) =>
    createHmac('sha256', MOMO_SECRET)
      .update(
        Object.entries(fields)
          .map(([k, v]) => `${k}=${v}`)
          .join('&'),
      )
      .digest('hex');

  function momoIpn(orderId: string, amount: number, resultCode = 0) {
    const b = {
      partnerCode: 'MOMOTEST',
      orderId,
      requestId: orderId,
      amount,
      orderInfo: 'Thanh toan lich tiem',
      orderType: 'momo_wallet',
      transId: 4088878653,
      resultCode,
      message:
        resultCode === 0
          ? 'Thành công.'
          : 'Giao dịch bị từ chối bởi người dùng.',
      payType: 'qr',
      responseTime: 1765340000000,
      extraData: '',
    };
    const signature = sign({
      accessKey: 'testaccesskey',
      amount: b.amount,
      extraData: b.extraData,
      message: b.message,
      orderId: b.orderId,
      orderInfo: b.orderInfo,
      orderType: b.orderType,
      partnerCode: b.partnerCode,
      payType: b.payType,
      requestId: b.requestId,
      responseTime: b.responseTime,
      resultCode: b.resultCode,
      transId: b.transId,
    });
    return { ...b, signature };
  }

  it("creates the payment with the documented signature and returns MoMo's payUrl", async () => {
    const { payUrl, txn } = await book('momo');
    expect(payUrl).toBe(`https://test-payment.momo.vn/pay?o=${txn.txnRef}`);
    const sent = momoCalls.find(
      (c) =>
        c.path === '/v2/gateway/api/create' && c.body.orderId === txn.txnRef,
    )!.body;
    expect(sent).toMatchObject({
      partnerCode: 'MOMOTEST',
      amount: 350_000,
      requestType: 'captureWallet',
      ipnUrl: 'https://api.vaxms.test/api/payments/momo/ipn',
    });
    expect(sent.signature).toBe(
      sign({
        accessKey: 'testaccesskey',
        amount: 350_000,
        extraData: '',
        ipnUrl: String(sent.ipnUrl),
        orderId: txn.txnRef,
        orderInfo: String(sent.orderInfo),
        partnerCode: 'MOMOTEST',
        redirectUrl: String(sent.redirectUrl),
        requestId: txn.txnRef,
        requestType: 'captureWallet',
      }),
    );
  });

  it('IPN: a bad signature is refused, a good one confirms (204)', async () => {
    const { appointment, txn } = await book('momo');
    const bad = { ...momoIpn(txn.txnRef, 350_000), amount: 1 };
    await t.http().post('/api/payments/momo/ipn').send(bad).expect(400);
    await t
      .http()
      .post('/api/payments/momo/ipn')
      .send(momoIpn(txn.txnRef, 350_000))
      .expect(204);
    expect(await status(appointment.id)).toMatchObject({
      status: 'confirmed',
      paymentStatus: 'paid',
    });
    expect(
      (
        await t.db
          .getRepository(PaymentTransaction)
          .findOneByOrFail({ id: txn.id })
      ).providerTransactionId,
    ).toBe('4088878653');
  });

  it('when the IPN never arrives (sandbox on a laptop), the return page asks MoMo and confirms', async () => {
    const { appointment, txn } = await book('momo');
    momoQueryAnswer = {
      amount: 350_000,
      resultCode: 0,
      transId: 4088878999,
      message: 'Thành công.',
    };
    const res = await t
      .http()
      .get('/api/payments/momo/return')
      .query(momoIpn(txn.txnRef, 350_000))
      .expect(303);
    expect(res.headers.location).toBe(
      `http://localhost:5173/lich-hen/${appointment.id}?thanh-toan=pending`,
    );
    expect(
      momoCalls.some(
        (c) =>
          c.path === '/v2/gateway/api/query' && c.body.orderId === txn.txnRef,
      ),
    ).toBe(true);
    expect(await status(appointment.id)).toMatchObject({
      status: 'confirmed',
      paymentStatus: 'paid',
    });
  });

  it('exposes which gateways run, so the web app shows only those', async () => {
    const res = await t.http().get('/api/payments/config').expect(200);
    expect(res.body).toEqual({ mode: 'sandbox', providers: ['vnpay', 'momo'] });
  });
});
