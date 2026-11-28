import type { CampaignEvent } from '@mausritter/contracts';

/**
 * Notification-only realtime (docs/rebuild/08). Services publish after commit; subscribers refetch.
 * Implementations: in-memory (local dev, tests, single-instance self-hosting) and a hosted broker
 * adapter (Upstash Realtime / Ably) for serverless production — see docs/rebuild/08 §2.
 */
export interface RealtimePublisher {
  publish(channel: string, event: CampaignEvent): Promise<void>;
}

export interface RealtimeSubscriber {
  subscribe(channel: string, listener: (event: CampaignEvent) => void): () => void;
}

export class InMemoryRealtime implements RealtimePublisher, RealtimeSubscriber {
  private readonly listeners = new Map<string, Set<(event: CampaignEvent) => void>>();

  async publish(channel: string, event: CampaignEvent): Promise<void> {
    for (const listener of this.listeners.get(channel) ?? []) {
      try {
        listener(event);
      } catch {
        // A broken subscriber must not affect the publisher or other subscribers.
      }
    }
  }

  subscribe(channel: string, listener: (event: CampaignEvent) => void): () => void {
    const set = this.listeners.get(channel) ?? new Set();
    set.add(listener);
    this.listeners.set(channel, set);
    return () => {
      set.delete(listener);
      if (set.size === 0) this.listeners.delete(channel);
    };
  }

  subscriberCount(channel: string): number {
    return this.listeners.get(channel)?.size ?? 0;
  }
}

/** Records events instead of delivering them (tests). */
export class RecordingRealtime implements RealtimePublisher {
  readonly published: Array<{ channel: string; event: CampaignEvent }> = [];
  async publish(channel: string, event: CampaignEvent): Promise<void> {
    this.published.push({ channel, event });
  }
}

export { UpstashRealtime } from './upstash';
