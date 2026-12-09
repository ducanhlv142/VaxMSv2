import { defineConfig } from '@playwright/test';

// Runs against `vite preview` (which proxies /api to the API on :3000).
// The API must be running with demo data (npm run seed:demo) and APP_URL=http://localhost:4173.
export default defineConfig({
  testDir: 'e2e',
  timeout: 60_000,
  fullyParallel: false,
  workers: 1,
  // No retries: the flows create bookings, so a second attempt would hit "already booked".
  retries: 0,
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: process.env.E2E_BASE_URL ?? 'http://localhost:4173',
    locale: 'vi-VN',
    timezoneId: 'Asia/Ho_Chi_Minh',
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
    launchOptions: process.env.CHROME_PATH ? { executablePath: process.env.CHROME_PATH } : {},
  },
  webServer: process.env.E2E_BASE_URL ? undefined : { command: 'npm run preview -- --strictPort', port: 4173, reuseExistingServer: true },
});
