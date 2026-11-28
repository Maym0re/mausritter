import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { randomBytes } from 'node:crypto';
import { defineConfig } from '@playwright/test';

/**
 * The multi-session playtest (docs/playtest). Not part of `pnpm test:e2e`: run one phase at a time, e.g.
 *   pnpm exec playwright test -c playtest.config.ts 00-prep
 * Each run starts a fresh production server on its own persistent database (.data/playtest), so every phase is
 * also a restart-and-resume check. `rm -rf .data/playtest` starts the campaign over.
 */
const PORT = 3300;
mkdirSync('.data/playtest', { recursive: true });
const secretFile = '.data/playtest/secret';
if (!existsSync(secretFile)) writeFileSync(secretFile, randomBytes(32).toString('hex'));

export default defineConfig({
  testDir: './playtest',
  timeout: 15 * 60_000,
  expect: { timeout: 10_000 },
  workers: 1,
  reporter: 'list',
  outputDir: '.data/playtest-results',
  use: {
    baseURL: `http://localhost:${PORT}`,
    channel: 'chrome',
    actionTimeout: 15_000,
    trace: 'retain-on-failure',
  },
  webServer: {
    command: `pnpm exec next start --port ${PORT}`,
    url: `http://localhost:${PORT}/api/health`,
    reuseExistingServer: false,
    timeout: 120_000,
    env: {
      DATABASE_URL: 'pglite://./.data/playtest/db',
      BETTER_AUTH_SECRET: readFileSync(secretFile, 'utf8'),
      APP_URL: `http://localhost:${PORT}`,
    },
  },
});
