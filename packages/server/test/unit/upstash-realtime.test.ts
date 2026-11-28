import { describe, expect, it } from 'vitest';
import type { CampaignEvent } from '@mausritter/contracts';
import { UpstashRealtime, parseMessage } from '../../src/realtime/upstash';

const CAMPAIGN = '7f9c4a8e-1b2d-4c3e-9f0a-123456789abc';
const channel = `campaign:${CAMPAIGN}`;
const event: CampaignEvent = { type: 'map.updated', campaignId: CAMPAIGN };

/** A fake Upstash: records requests and hands each subscribe call a stream the test writes to. */
function fakeUpstash() {
  const requests: Array<{ url: string; init: RequestInit }> = [];
  const streams: Array<{ push: (text: string) => void; end: () => void; aborted: () => boolean }> = [];
  const fetch = (async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = String(input);
    requests.push({ url, init });
    if (!url.includes('/subscribe/')) return new Response(JSON.stringify({ result: 1 }), { status: 200 });
    let controller!: ReadableStreamDefaultController<Uint8Array>;
    const body = new ReadableStream<Uint8Array>({ start: (c) => void (controller = c) });
    const signal = init.signal!;
    signal.addEventListener('abort', () => {
      try {
        controller.error(new DOMException('aborted', 'AbortError'));
      } catch {
        // already closed
      }
    });
    streams.push({
      push: (text) => controller.enqueue(new TextEncoder().encode(text)),
      end: () => controller.close(),
      aborted: () => signal.aborted,
    });
    return new Response(body, { status: 200, headers: { 'content-type': 'text/event-stream' } });
  }) as typeof globalThis.fetch;
  return { fetch, requests, streams };
}

const tick = (ms = 5) => new Promise((r) => setTimeout(r, ms));

describe('UpstashRealtime', () => {
  it('publishes one PUBLISH command with the bearer token', async () => {
    const up = fakeUpstash();
    const rt = new UpstashRealtime({ url: 'https://example.upstash.io/', token: 'tkn', fetch: up.fetch });
    await rt.publish(channel, event);
    expect(up.requests).toHaveLength(1);
    const { url, init } = up.requests[0]!;
    expect(url).toBe('https://example.upstash.io');
    expect(new Headers(init.headers).get('authorization')).toBe('Bearer tkn');
    expect(JSON.parse(String(init.body))).toEqual(['PUBLISH', channel, JSON.stringify(event)]);
  });

  it('a failed publish throws, so the service logs it (and the data stays safe)', async () => {
    const rt = new UpstashRealtime({
      url: 'https://x.upstash.io',
      token: 't',
      fetch: (async () => new Response('no', { status: 401 })) as typeof fetch,
    });
    await expect(rt.publish(channel, event)).rejects.toThrow('401');
  });

  it('shares one upstream per channel, delivers valid events (split across chunks) and ignores the rest', async () => {
    const up = fakeUpstash();
    const rt = new UpstashRealtime({ url: 'https://x.upstash.io', token: 't', fetch: up.fetch });
    const a: CampaignEvent[] = [];
    const b: CampaignEvent[] = [];
    const offA = rt.subscribe(channel, (e) => a.push(e));
    const offB = rt.subscribe(channel, (e) => b.push(e));
    await tick();
    expect(up.streams).toHaveLength(1);
    expect(up.requests[0]?.url).toBe(`https://x.upstash.io/subscribe/${channel}`);
    expect(new Headers(up.requests[0]?.init.headers).get('accept')).toBe('text/event-stream');

    const payload = JSON.stringify({ type: 'log.appended', campaignId: CAMPAIGN, id: 7 });
    up.streams[0]!.push(`data: subscribe,${channel},1\n`);
    up.streams[0]!.push(`data: message,${channel},${payload.slice(0, 10)}`);
    up.streams[0]!.push(`${payload.slice(10)}\n`);
    up.streams[0]!.push(`data: message,${channel},{"type":"made.up"}\n`);
    up.streams[0]!.push(`data: message,${channel},not json\n`);
    await tick();
    expect(a).toEqual([{ type: 'log.appended', campaignId: CAMPAIGN, id: 7 }]);
    expect(b).toEqual(a);

    offA();
    expect(up.streams[0]!.aborted()).toBe(false);
    offB();
    expect(up.streams[0]!.aborted()).toBe(true);
    expect(rt.subscriberCount(channel)).toBe(0);
  });

  it('reconnects when the upstream stream ends', async () => {
    const up = fakeUpstash();
    const rt = new UpstashRealtime({ url: 'https://x.upstash.io', token: 't', fetch: up.fetch, retryMs: 1 });
    const got: CampaignEvent[] = [];
    const off = rt.subscribe(channel, (e) => got.push(e));
    await tick();
    up.streams[0]!.end();
    await tick(20);
    expect(up.streams).toHaveLength(2);
    up.streams[1]!.push(`data: message,${channel},${JSON.stringify(event)}\n`);
    await tick();
    expect(got).toEqual([event]);
    off();
  });

  it('parses the payload as everything after the second comma', () => {
    expect(parseMessage('data: message,campaign:1:gm,{"a":1,"b":[2,3]}')).toEqual({
      channel: 'campaign:1:gm',
      payload: '{"a":1,"b":[2,3]}',
    });
    expect(parseMessage('data: subscribe,campaign:1,1')).toBeNull();
    expect(parseMessage(': ping')).toBeNull();
  });
});
