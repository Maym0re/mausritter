import { RPCHandler } from '@orpc/server/fetch';
import { router } from '@mausritter/server';
import { createContext } from '@/server/runtime';

// The only place Next.js touches the API: mount the oRPC router from packages/server.
const handler = new RPCHandler(router);

async function handle(request: Request) {
  const { matched, response } = await handler.handle(request, {
    prefix: '/rpc',
    context: await createContext(request),
  });
  return matched ? response : new Response('Not found', { status: 404 });
}

export const GET = handle;
export const POST = handle;
export const dynamic = 'force-dynamic';
