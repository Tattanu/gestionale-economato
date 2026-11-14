import { defineConfig, devices } from '@playwright/test';

// Test nel browser (T11): avviano l'app in locale e usano il database di PROVA.
export default defineConfig({
  testDir: 'tests/e2e',
  // ricarica le scorte di prova che i test fanno uscire (niente valori provvisori in ALFA)
  globalSetup: './scripts/scorte-test.mjs',
  timeout: 120_000,
  expect: { timeout: 30_000 },
  fullyParallel: false,
  workers: 1,
  reporter: [['list'], ['html', { open: 'never' }]],
  use: {
    baseURL: 'http://localhost:5173',
    locale: 'it-IT',
    timezoneId: 'Europe/Rome',
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'tablet', use: { ...devices['Galaxy Tab S4'], browserName: 'chromium' } },
  ],
  webServer: {
    command: 'npm run dev -- --port 5173 --strictPort',
    url: 'http://localhost:5173',
    reuseExistingServer: true,
    timeout: 120_000,
  },
});
