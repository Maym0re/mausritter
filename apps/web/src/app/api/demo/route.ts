import { startDemo } from '@/server/demo';

export const dynamic = 'force-dynamic';

/** POST from the landing page's "Try the demo" form (ADR 0013). */
export async function POST(request: Request) {
  return startDemo(request);
}
