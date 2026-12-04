import { defineConfig } from '@playwright/test';

const BASE_URL = process.env.BASE_URL ?? 'http://127.0.0.1:3010';

export default defineConfig({
  testDir: './e2e',
  timeout: 45_000,
  expect: {
    timeout: 8_000,
  },
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list']],
  globalSetup: './e2e/global-setup.ts',
  globalTeardown: './e2e/global-teardown.ts',
  use: {
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
  },
  projects: [
    {
      name: 'mobile-student',
      testMatch: /student-mobile\.spec\.ts/,
      use: {
        viewport: { width: 375, height: 812 },
        hasTouch: true,
        isMobile: true,
        deviceScaleFactor: 2,
      },
    },
    {
      name: 'desktop-student',
      testMatch: /student-desktop\.spec\.ts/,
      use: {
        viewport: { width: 1440, height: 900 },
        hasTouch: false,
        isMobile: false,
      },
    },
    {
      name: 'desktop-admin',
      testMatch: /admin-workbench\.spec\.ts/,
      use: {
        viewport: { width: 1440, height: 900 },
        hasTouch: false,
        isMobile: false,
      },
    },
    {
      name: 'api-security',
      testMatch: /api-security\.spec\.ts/,
      use: {
        baseURL: BASE_URL,
      },
    },
  ],
  webServer: {
    command: 'cp -r public .next/standalone/ && cp -r .next/static .next/standalone/.next/ && node .next/standalone/server.js',
    url: `${BASE_URL}/api/health`,
    reuseExistingServer: false,
    timeout: 60_000,
    env: {
      ...process.env,
      PORT: '3010',
      HOSTNAME: '127.0.0.1',
      TRUST_PROXY: 'true',
      COOKIE_SECURE: 'false',
      ALLOWED_ORIGINS: 'http://127.0.0.1:3010,http://localhost:3010',
    },
  },
});
