import { createORPCClient } from '@orpc/client';
import { RPCLink } from '@orpc/client/fetch';
import type { ContractRouterClient } from '@orpc/contract';
import { createTanstackQueryUtils } from '@orpc/tanstack-query';
import type { Contract } from '@mausritter/contracts';

/**
 * The only way client code talks to the server. Types come from the shared contract,
 * not from server code (the web app never imports @mausritter/server in client components).
 */
const link = new RPCLink({
  url: () => (typeof window === 'undefined' ? 'http://localhost/rpc' : `${window.location.origin}/rpc`),
  fetch: (request, init) => sendWithRetry(request, init),
});

/**
 * Every call carries a fresh `x-command-id`. If the connection drops before a response arrives, the call is sent
 * once more with the same id: the server replays a command that already ran instead of running it twice.
 */
async function sendWithRetry(request: Request, init: RequestInit | undefined): Promise<Response> {
  const headers = new Headers(request.headers);
  headers.set('x-command-id', crypto.randomUUID());
  const first = new Request(request, { headers });
  const retry = first.clone();
  try {
    return await fetch(first, init);
  } catch (error) {
    // Only network failures (TypeError) are retried, never aborts or HTTP errors.
    if (!(error instanceof TypeError) || request.signal.aborted) throw error;
    await new Promise((resolve) => setTimeout(resolve, 400));
    return fetch(retry, init);
  }
}

export const client: ContractRouterClient<Contract> = createORPCClient(link);
export const orpc = createTanstackQueryUtils(client);
