import { defineConfig } from 'vitest/config';

export default defineConfig({
  test: {
    projects: [
      { test: { name: 'rules', root: './packages/rules', include: ['test/**/*.test.ts'] } },
      {
        test: {
          name: 'contracts',
          root: './packages/contracts',
          include: ['test/**/*.test.ts'],
          passWithNoTests: true,
        },
      },
      {
        test: {
          name: 'server-unit',
          root: './packages/server',
          include: ['test/unit/**/*.test.ts'],
          passWithNoTests: true,
        },
      },
      { test: { name: 'web-unit', root: './apps/web', include: ['test/**/*.test.ts'] } },
      {
        test: {
          name: 'server-integration',
          root: './packages/server',
          include: ['test/integration/**/*.test.ts'],
          testTimeout: 30_000,
          hookTimeout: 60_000,
          passWithNoTests: true,
        },
      },
    ],
    coverage: {
      provider: 'v8',
      include: ['packages/rules/src/**'],
      thresholds: { 'packages/rules/src/**': { lines: 90, branches: 85 } },
    },
  },
});
