import { z } from 'zod';
import { campaignChannel, type CampaignEvent } from '@mausritter/contracts';
import { findMember } from '@mausritter/server';
import { getRuntime, getSessionUserId } from '@/server/runtime';

export const dynamic = 'force-dynamic';
/** Serverless functions stream for a bounded time; the browser's EventSource reconnects when it ends. */
export const maxDuration = 300;

/**
 * Server-Sent Events stream of campaign notifications (docs/rebuild/08 §3).
 * Events carry no game data; clients refetch through the authorised RPC queries.
 */
export async function GET(request: Request, { params }: { params: Promise<{ campaignId: string }> }) {
  const { campaignId } = await params;
  if (!z.uuid().safeParse(campaignId).success) return new Response('Not found', { status: 404 });

  const runtime = await getRuntime();
  const userId = await getSessionUserId(request.headers);
  if (!userId) return new Response('Unauthorized', { status: 401 });
  const member = await findMember(runtime.db.db, campaignId, userId);
  if (!member) return new Response('Not found', { status: 404 });

  const encoder = new TextEncoder();
  let cleanup = () => {};
  const stream = new ReadableStream<Uint8Array>({
    start(controller) {
      const send = (chunk: string) => {
        try {
          controller.enqueue(encoder.encode(chunk));
        } catch {
          cleanup();
        }
      };
      const onEvent = (event: CampaignEvent) => send(`data: ${JSON.stringify(event)}\n\n`);
      const unsubscribe = [runtime.realtime.subscribe(campaignChannel(campaignId), onEvent)];
      if (member.role === 'gm')
        unsubscribe.push(runtime.realtime.subscribe(campaignChannel(campaignId, 'gm'), onEvent));
      const heartbeat = setInterval(() => send(': ping\n\n'), 20_000);
      cleanup = () => {
        clearInterval(heartbeat);
        unsubscribe.forEach((off) => off());
        cleanup = () => {};
        try {
          controller.close();
        } catch {
          // already closed
        }
      };
      request.signal.addEventListener('abort', () => cleanup());
      send('retry: 3000\n\nevent: ready\ndata: {}\n\n');
    },
    cancel() {
      cleanup();
    },
  });

  return new Response(stream, {
    headers: {
      'content-type': 'text/event-stream; charset=utf-8',
      'cache-control': 'no-cache, no-transform',
      connection: 'keep-alive',
      'x-accel-buffering': 'no',
    },
  });
}
