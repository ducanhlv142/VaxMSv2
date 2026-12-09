import { validateEnv } from './env.js';

const prod = {
  NODE_ENV: 'production',
  APP_URL: 'https://vaxms.vn',
  DB_PASSWORD: 'x',
  SMTP_URL: 'smtps://u:p@smtp.example.com',
};
const vnpay = { VNPAY_TMN_CODE: 'TMN', VNPAY_HASH_SECRET: 'SECRET' };

describe('validateEnv', () => {
  it('treats empty optional URLs (docker compose) as unset', () => {
    expect(
      validateEnv({
        ...prod,
        PAYMENT_MODE: 'sandbox',
        PUBLIC_API_URL: '',
        VNPAY_PAY_URL: '',
      }).PUBLIC_API_URL,
    ).toBeUndefined();
  });

  it('treats empty variables (docker compose) as unset so defaults apply', () => {
    const env = validateEnv({ APP_URL: 'http://localhost:5173', MAIL_FROM: '', PAYMENT_MODE: '' });
    expect(env.MAIL_FROM).toBe('VaxMS <no-reply@vaxms.local>');
    expect(env.PAYMENT_MODE).toBe('mock');
  });

  it('refuses the mock gateway in production', () => {
    expect(() => validateEnv({ ...prod, PAYMENT_MODE: 'mock' })).toThrow(
      /PAYMENT_MODE=mock/,
    );
  });

  it('refuses real payments without credentials or without https callbacks', () => {
    expect(() => validateEnv({ ...prod, PAYMENT_MODE: 'production' })).toThrow(
      /credentials/,
    );
    expect(() =>
      validateEnv({
        ...prod,
        ...vnpay,
        PAYMENT_MODE: 'production',
        APP_URL: 'http://vaxms.vn',
      }),
    ).toThrow(/https/);
    expect(
      validateEnv({ ...prod, ...vnpay, PAYMENT_MODE: 'production' })
        .PAYMENT_MODE,
    ).toBe('production');
  });

  it('needs SMTP and a database password in production', () => {
    expect(() =>
      validateEnv({ ...prod, SMTP_URL: '', PAYMENT_MODE: 'sandbox' }),
    ).toThrow(/SMTP_URL/);
    expect(() =>
      validateEnv({ ...prod, DB_PASSWORD: '', PAYMENT_MODE: 'sandbox' }),
    ).toThrow(/DB_PASSWORD/);
  });

  it('defaults to the mock gateway in development', () => {
    expect(validateEnv({}).PAYMENT_MODE).toBe('mock');
  });
});
