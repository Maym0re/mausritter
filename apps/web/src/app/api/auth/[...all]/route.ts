import { getRuntime } from '@/server/runtime';

// Better Auth endpoints (sign-up, sign-in, sign-out, session) under /api/auth/*.
async function handle(request: Request) {
  const { auth } = await getRuntime();
  return auth.handler(request);
}

export const GET = handle;
export const POST = handle;
export const dynamic = 'force-dynamic';
