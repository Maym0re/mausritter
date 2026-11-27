import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import globals from 'globals';
import reactHooks from 'eslint-plugin-react-hooks';

// Architectural boundaries (docs/rebuild/05 §3.3, docs/rebuild/10 B.4):
// - packages/rules: pure. No I/O, no Math.random / Date.now, imports nothing from other workspace packages.
// - packages/contracts: zod, @orpc/contract and @mausritter/rules only.
// - packages/server: never imports Next.js or React.
// - apps/web client code: never imports @mausritter/server (only the three route handlers may).
export default tseslint.config(
  {
    ignores: [
      '**/node_modules/**',
      '**/.next/**',
      '**/drizzle/**',
      '**/coverage/**',
      'apps/web/public/**',
      '**/next-env.d.ts',
    ],
  },
  js.configs.recommended,
  ...tseslint.configs.recommended,
  {
    languageOptions: { globals: { ...globals.node, ...globals.browser } },
    rules: {
      '@typescript-eslint/no-explicit-any': 'error',
      '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
      '@typescript-eslint/consistent-type-imports': 'error',
    },
  },
  {
    files: ['packages/rules/src/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@mausritter/*', 'next', 'next/*', 'react', 'react-dom', 'drizzle-orm*', '@orpc/*'],
              message: 'packages/rules must stay framework-free.',
            },
          ],
        },
      ],
      'no-restricted-properties': [
        'error',
        { object: 'Math', property: 'random', message: 'Inject an Rng (packages/rules/src/dice/rng.ts).' },
        { object: 'Date', property: 'now', message: 'Pass time in as a parameter.' },
      ],
      'no-restricted-syntax': [
        'error',
        { selector: "NewExpression[callee.name='Date']", message: 'Pass time in as a parameter.' },
      ],
    },
  },
  {
    files: ['packages/contracts/src/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@mausritter/server', 'next', 'next/*', 'react', 'drizzle-orm*', '@orpc/server*'],
              message: 'contracts may only depend on zod, @orpc/contract and @mausritter/rules.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['packages/server/src/**/*.ts'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['next', 'next/*', 'react', 'react-dom'],
              message: 'packages/server must not depend on Next.js or React.',
            },
          ],
        },
      ],
    },
  },
  {
    files: ['apps/web/src/**/*.{ts,tsx}'],
    plugins: { 'react-hooks': reactHooks },
    rules: { 'react-hooks/rules-of-hooks': 'error', 'react-hooks/exhaustive-deps': 'error' },
  },
  {
    files: ['apps/web/src/**/*.{ts,tsx}'],
    ignores: ['apps/web/src/app/rpc/**', 'apps/web/src/app/api/**', 'apps/web/src/server/**'],
    rules: {
      'no-restricted-imports': [
        'error',
        {
          patterns: [
            {
              group: ['@mausritter/server', '@mausritter/server/*'],
              message: 'Only route handlers and src/server may import @mausritter/server.',
            },
          ],
        },
      ],
    },
  },
);
