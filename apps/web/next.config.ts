import type { NextConfig } from 'next';

const nextConfig: NextConfig = {
  // Workspace packages ship TypeScript sources.
  transpilePackages: ['@mausritter/rules', '@mausritter/contracts', '@mausritter/server'],
  // PGlite (local Postgres in WebAssembly) must load its own wasm/data files at runtime.
  serverExternalPackages: ['@electric-sql/pglite'],
  poweredByHeader: false,
};

export default nextConfig;
