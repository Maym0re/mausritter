import { defineConfig } from 'drizzle-kit';

// `pnpm db:generate` writes SQL migrations to ./drizzle (committed; no database needed).
// `pnpm db:migrate` applies them to DATABASE_URL (postgres:// only, e.g. Neon).
const url = process.env.DATABASE_URL;

export default defineConfig({
  dialect: 'postgresql',
  schema: './src/db/schema.ts',
  out: './drizzle',
  ...(url && /^postgres(ql)?:\/\//.test(url) ? { dbCredentials: { url } } : {}),
});
