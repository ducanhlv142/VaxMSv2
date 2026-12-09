import { z } from 'zod';

const bool = z
  .enum(['true', 'false', '1', '0'])
  .transform((v) => v === 'true' || v === '1');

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

  /** Requests per minute per IP: all routes, and sign-in/sign-up/reset routes. */
  RATE_LIMIT: z.coerce.number().int().min(1).default(300),
  AUTH_RATE_LIMIT: z.coerce.number().int().min(1).default(10),
});

export type Env = z.infer<typeof envSchema>;

export function validateEnv(raw: Record<string, unknown>): Env {
  const parsed = envSchema.safeParse(raw);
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
  }
  return env;
}
