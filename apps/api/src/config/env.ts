import { z } from 'zod';

const bool = z
  .enum(['true', 'false', '1', '0'])
  .transform((v) => v === 'true' || v === '1');

/** An optional URL where an empty string (as docker compose passes unset variables) means "not set". */
const optionalUrl = z.preprocess(
  (v) => (v === '' ? undefined : v),
  z.url().optional(),
);

export const envSchema = z.object({
  NODE_ENV: z
    .enum(['development', 'test', 'production'])
    .default('development'),
  PORT: z.coerce.number().int().default(3000),
  /** Public URL of the web app (links in emails, CORS/CSRF trusted origin). */
  APP_URL: z.url().default('http://localhost:5173'),
  /** Extra origins allowed to call the API with cookies (comma separated). */
  TRUSTED_ORIGINS: z
    .string()
    .default('')
    .transform((v) =>
      v
        .split(',')
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  /** Number of reverse proxies in front of the API (for client IPs and rate limits). */
  TRUST_PROXY: z.coerce.number().int().min(0).default(0),
  COOKIE_SECURE: bool.default(true),

  DB_HOST: z.string().default('localhost'),
  DB_PORT: z.coerce.number().int().default(3306),
  DB_USER: z.string().default('vaxms'),
  DB_PASSWORD: z.string().default(''),
  DB_NAME: z.string().default('vaxms'),
  DB_MIGRATIONS_RUN: bool.default(true),
  /** MySQL 8 caching_sha2 auth without TLS needs this; only on a private network (e.g. docker compose). */
  DB_ALLOW_PUBLIC_KEY_RETRIEVAL: bool.default(false),

  /** smtp(s)://user:pass@host:port. Empty = emails are logged, not sent (refused in production). */
  SMTP_URL: z.string().default(''),
  MAIL_FROM: z.string().default('VaxMS <no-reply@vaxms.local>'),

  GOOGLE_CLIENT_ID: z.string().default(''),

  /** Public base URL of the API, for gateway callbacks (IPN, return). Defaults to APP_URL (API behind the same domain at /api). */
  PUBLIC_API_URL: optionalUrl,

  /**
   * mock: built-in fake gateway (development only)
   * sandbox: VNPay sandbox / MoMo test environment, test cards, no real money
   * production: real money
   */
  PAYMENT_MODE: z.enum(['mock', 'sandbox', 'production']).default('mock'),
  /** Minutes an online-payment booking holds its seat before it expires. */
  PAYMENT_TIMEOUT_MINUTES: z.coerce
    .number()
    .int()
    .min(5)
    .max(24 * 60)
    .default(30),
  VNPAY_TMN_CODE: z.string().default(''),
  VNPAY_HASH_SECRET: z.string().default(''),
  /** Override the gateway URLs (defaults depend on PAYMENT_MODE). */
  VNPAY_PAY_URL: optionalUrl,
  VNPAY_API_URL: optionalUrl,
  MOMO_PARTNER_CODE: z.string().default(''),
  MOMO_ACCESS_KEY: z.string().default(''),
  MOMO_SECRET_KEY: z.string().default(''),
  MOMO_ENDPOINT: optionalUrl,

  /** Requests per minute per IP: all routes, and sign-in/sign-up/reset routes. */
  RATE_LIMIT: z.coerce.number().int().min(1).default(300),
  AUTH_RATE_LIMIT: z.coerce.number().int().min(1).default(10),
});

export type Env = z.infer<typeof envSchema>;

export function validateEnv(raw: Record<string, unknown>): Env {
  // docker compose passes `${VAR}` of an unset VAR as "": treat it as unset so defaults apply.
  const present = Object.fromEntries(
    Object.entries(raw).filter(([, v]) => v !== ''),
  );
  const parsed = envSchema.safeParse(present);
  if (!parsed.success) {
    const issues = parsed.error.issues.map(
      (i) => `${i.path.join('.')}: ${i.message}`,
    );
    throw new Error(`Invalid environment:\n  ${issues.join('\n  ')}`);
  }
  const env = parsed.data;
  if (env.NODE_ENV === 'production') {
    if (!env.SMTP_URL) throw new Error('SMTP_URL is required in production');
    if (!env.DB_PASSWORD)
      throw new Error('DB_PASSWORD is required in production');
    if (env.PAYMENT_MODE === 'mock')
      throw new Error(
        'PAYMENT_MODE=mock is for development; use sandbox or production',
      );
  }
  if (env.PAYMENT_MODE === 'production') {
    const vnpay = !!(env.VNPAY_TMN_CODE && env.VNPAY_HASH_SECRET);
    const momo = !!(
      env.MOMO_PARTNER_CODE &&
      env.MOMO_ACCESS_KEY &&
      env.MOMO_SECRET_KEY
    );
    if (!vnpay && !momo)
      throw new Error(
        'PAYMENT_MODE=production needs VNPay or MoMo credentials',
      );
    if (new URL(env.PUBLIC_API_URL ?? env.APP_URL).protocol !== 'https:') {
      throw new Error(
        'PAYMENT_MODE=production needs an https PUBLIC_API_URL / APP_URL for payment callbacks',
      );
    }
  }
  return env;
}

/** Origins whose pages may use the session cookie: the web app, extra ones from env, and the API's own pages. */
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
