// Loaded before the test files: points the app at the test database.
Object.assign(process.env, {
  NODE_ENV: 'test',
  APP_URL: 'http://localhost:5173',
  COOKIE_SECURE: 'false',
  DB_HOST: process.env.TEST_DB_HOST ?? '127.0.0.1',
  DB_PORT: process.env.TEST_DB_PORT ?? '3306',
  DB_USER: process.env.TEST_DB_USER ?? 'vaxms',
  DB_PASSWORD: process.env.TEST_DB_PASSWORD ?? 'devpass',
  DB_NAME: process.env.TEST_DB_NAME ?? 'vaxms_test',
  DB_ALLOW_PUBLIC_KEY_RETRIEVAL: 'true',
  SMTP_URL: '',
  GOOGLE_CLIENT_ID: '',
  AUTH_RATE_LIMIT: '1000',
  PUBLIC_API_URL: process.env.PUBLIC_API_URL ?? 'http://localhost:3000',
});
