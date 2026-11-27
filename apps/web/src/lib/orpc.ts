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
});

export const client: ContractRouterClient<Contract> = createORPCClient(link);
export const orpc = createTanstackQueryUtils(client);
