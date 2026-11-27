import { randomBytes } from 'node:crypto';
import { defineConfig } from '@playwright/test';

const PORT = 3200;

/**
 * E2E journeys (docs/rebuild/10 §8) against a production build with a throwaway PGlite database.
 * Uses the installed Google Chrome (`channel: 'chrome'`), so no Playwright browser download is needed
 * locally or on GitHub's Ubuntu runners. Build first: `pnpm test:e2e` does both.
 */
export default defineConfig({
  testDir: './e2e',
  timeout: 90_000,
  expect: { timeout: 10_000 },
  workers: 1,
  reporter: process.env.CI ? 'github' : 'list',
  use: {
    baseURL: `http://localhost:${PORT}`,
    channel: 'chrome',
    trace: 'retain-on-failure',
    // Fail a stuck click or select quickly instead of waiting for the whole test timeout.
    actionTimeout: 15_000,
  },
  webServer: {
    command: `rm -rf .data/e2e && pnpm exec next start --port ${PORT}`,
    url: `http://localhost:${PORT}/api/health`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      DATABASE_URL: 'pglite://./.data/e2e',
      BETTER_AUTH_SECRET: randomBytes(32).toString('hex'),
      APP_URL: `http://localhost:${PORT}`,
    },
  },
});
