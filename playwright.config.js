// @ts-check
require('dotenv').config();
const { defineConfig, devices } = require('@playwright/test');

const BASE_URL = process.env.BASE_URL || 'http://localhost:3000';

// Safety net: this suite creates/edits/deletes real data via real API calls.
// It must never accidentally run against the production Oracle VM.
if (!/^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(BASE_URL)) {
  throw new Error(
    `Refusing to run: BASE_URL "${BASE_URL}" is not localhost. This suite mutates real data ` +
      'and must only run against a local dev server.'
  );
}

module.exports = defineConfig({
  testDir: './tests',
  timeout: 30000,
  fullyParallel: false,
  workers: 1,
  retries: 0,
  reporter: [['list'], ['html', { open: 'never', outputFolder: 'playwright-report' }]],
  use: {
    baseURL: BASE_URL,
    trace: 'retain-on-failure',
    screenshot: 'only-on-failure',
  },
  projects: [
    { name: 'api', testDir: './tests/api' },
    { name: 'e2e', testDir: './tests/e2e', use: { ...devices['Desktop Chrome'] } },
  ],
  webServer: {
    command: 'node server.js',
    url: BASE_URL,
    reuseExistingServer: true,
    timeout: 30000,
    // Ro'yxatdan o'tish jonli serverda soatiga 5 ta bilan cheklangan (spam
    // himoyasi) - to'plamni bir soatda bir necha marta ishga tushirganda bu
    // yetmay qoladi, shuning uchun testlar uchun ko'tarib qo'yiladi.
    // Eslatma: server allaqachon ishlab turgan bo'lsa (reuseExistingServer)
    // bu qiymat unga yetib bormaydi - o'sha serverni qayta ishga tushiring.
    env: { ...process.env, REGISTER_RATE_LIMIT: '1000' },
  },
});
