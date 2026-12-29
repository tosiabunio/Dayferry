import { defineConfig, devices } from '@playwright/test';
import path from 'node:path';

const port = 3100;

export default defineConfig({
  testDir: 'e2e',
  fullyParallel: false,
  workers: 1,
  reporter: process.env.CI ? [['github'], ['html', { open: 'never' }]] : 'list',
  use: {
    baseURL: `http://localhost:${port}`,
    trace: 'retain-on-failure',
    // The service worker keeps the app's files for offline use; only offline.spec.ts wants it.
    serviceWorkers: 'block',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'] } },
    { name: 'phone', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: 'npm run start -w apps/api',
    url: `http://localhost:${port}/api/health`,
    reuseExistingServer: false,
    timeout: 60_000,
    env: {
      APP_ENV: 'test',
      CALENDAR_FEED: 'true',
      SMTP_HOST: '',
      MAIL_DOMAIN: '',
      MAIL_WEBHOOK_SECRET: '',
      DEV_SIGN_IN: 'true',
      ALLOWED_EMAIL: 'owner@example.com',
      DATABASE_PATH: ':memory:',
      RATE_LIMIT_PER_MINUTE: '0',
      PORT: String(port),
      // The API starts with apps/api as its working directory, so paths must be absolute.
      WEB_DIST: path.resolve(import.meta.dirname, 'apps/web/dist'),
    },
  },
});
