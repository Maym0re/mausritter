import { CampaignEventSchema, type CampaignEvent } from '@mausritter/contracts';
import type { RealtimePublisher, RealtimeSubscriber } from './index';

type Listener = (event: CampaignEvent) => void;
type Upstream = { listeners: Set<Listener>; abort: AbortController };

/**
 * Hosted broker adapter for serverless hosting (docs/rebuild/08 §2, ADR 0015): Upstash Redis pub/sub over its REST
 * API with plain fetch, no SDK. Publishing is one `PUBLISH` command; subscribing is a long-lived POST to
 * `/subscribe/<channel>` that streams Server-Sent Events (`data: message,<channel>,<payload>`).
 *
 * Each server instance keeps one upstream subscription per channel, shared by all its SSE clients, and reconnects
 * when the stream ends (a function timeout or a network blip). Events are notifications only, and clients refetch
 * everything when their own stream reconnects, so a missed event costs a little freshness, never correctness.
 */
export class UpstashRealtime implements RealtimePublisher, RealtimeSubscriber {
  private readonly upstreams = new Map<string, Upstream>();
  private readonly fetch: typeof fetch;
  private readonly retryMs: number;

  constructor(private readonly opts: { url: string; token: string; fetch?: typeof fetch; retryMs?: number }) {
    this.fetch = opts.fetch ?? globalThis.fetch.bind(globalThis);
    this.retryMs = opts.retryMs ?? 2000;
  }

  private get base() {
    return this.opts.url.replace(/\/+$/, '');
  }

  async publish(channel: string, event: CampaignEvent): Promise<void> {
    const res = await this.fetch(this.base, {
      method: 'POST',
      headers: { authorization: `Bearer ${this.opts.token}`, 'content-type': 'application/json' },
      body: JSON.stringify(['PUBLISH', channel, JSON.stringify(event)]),
    });
    if (!res.ok) throw new Error(`Upstash publish failed: ${res.status}`);
  }

  subscribe(channel: string, listener: Listener): () => void {
    let upstream = this.upstreams.get(channel);
    if (!upstream) {
      upstream = { listeners: new Set(), abort: new AbortController() };
      this.upstreams.set(channel, upstream);
      void this.pump(channel, upstream);
    }
    upstream.listeners.add(listener);
    const own = upstream;
    return () => {
      own.listeners.delete(listener);
      if (own.listeners.size === 0) {
        own.abort.abort();
        if (this.upstreams.get(channel) === own) this.upstreams.delete(channel);
      }
    };
  }

  /** Open channels on this instance (tests, health). */
  subscriberCount(channel: string): number {
    return this.upstreams.get(channel)?.listeners.size ?? 0;
  }

  private async pump(channel: string, upstream: Upstream) {
    const { signal } = upstream.abort;
    while (!signal.aborted) {
      try {
        const res = await this.fetch(`${this.base}/subscribe/${channel}`, {
          method: 'POST',
          headers: { authorization: `Bearer ${this.opts.token}`, accept: 'text/event-stream' },
          signal,
        });
        if (!res.ok || !res.body) throw new Error(`Upstash subscribe failed: ${res.status}`);
        for await (const line of sseLines(res.body)) this.deliver(channel, upstream, line);
      } catch (e) {
        if (signal.aborted) return;
        console.error('realtime upstream error', { channel, error: String(e) });
      }
      if (signal.aborted) return;
      await sleep(this.retryMs, signal);
    }
  }

  private deliver(channel: string, upstream: Upstream, line: string) {
    const message = parseMessage(line);
    if (!message || message.channel !== channel) return;
    let data: unknown;
    try {
      data = JSON.parse(message.payload);
    } catch {
      return;
    }
    const parsed = CampaignEventSchema.safeParse(data);
    if (!parsed.success) return;
    for (const listener of upstream.listeners) {
      try {
        listener(parsed.data);
      } catch {
        // A broken subscriber must not affect the others.
      }
    }
  }
}

/** `data: message,<channel>,<payload>` → parts; the payload is everything after the second comma. */
export function parseMessage(line: string): { channel: string; payload: string } | null {
  if (!line.startsWith('data:')) return null;
  const body = line.slice(5).trimStart();
  const first = body.indexOf(',');
  const second = first < 0 ? -1 : body.indexOf(',', first + 1);
  if (second < 0 || body.slice(0, first) !== 'message') return null;
  return { channel: body.slice(first + 1, second), payload: body.slice(second + 1) };
}

async function* sseLines(body: ReadableStream<Uint8Array>): AsyncGenerator<string> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });
      let nl: number;
      while ((nl = buffer.indexOf('\n')) >= 0) {
        const line = buffer.slice(0, nl).replace(/\r$/, '');
        buffer = buffer.slice(nl + 1);
        if (line) yield line;
      }
    }
    if (buffer.trim()) yield buffer.trim();
  } finally {
    reader.releaseLock();
  }
}

function sleep(ms: number, signal: AbortSignal) {
  return new Promise<void>((resolve) => {
    const timer = setTimeout(resolve, ms);
    signal.addEventListener(
      'abort',
      () => {
        clearTimeout(timer);
        resolve();
      },
      { once: true },
    );
  });
}
