'use client';

import { useEffect, useState } from 'react';

/**
 * A ripple on a map (docs/design/tabletop.md); nothing is stored anywhere. On the hex map (`siteId` null) positions
 * are in hex units; on a site's location map they are fractions of its picture.
 */
export type Ping = {
  pingId: string;
  campaignId: string;
  siteId: string | null;
  x: number;
  y: number;
  userId: string;
  name: string;
};
export type ActivePing = Ping & { at: number };

/** How long a ripple stays on screen. */
export const PING_MS = 2400;

const listeners = new Set<(ping: Ping) => void>();
const seen = new Set<string>();

/**
 * Hands a ping to every map on the page. The sender shows its own ping at once and the realtime echo carries
 * the same id, so each ping is drawn once.
 */
export function emitPing(ping: Ping) {
  if (seen.has(ping.pingId)) return;
  seen.add(ping.pingId);
  if (seen.size > 500) seen.delete(seen.values().next().value!);
  for (const listener of listeners) listener(ping);
}

/** The pings still rippling on one map: the hex map (`siteId` null) or a site's location map. */
export function usePings(campaignId: string, siteId: string | null = null): ActivePing[] {
  const [pings, setPings] = useState<ActivePing[]>([]);
  useEffect(() => {
    const timers = new Set<ReturnType<typeof setTimeout>>();
    const listener = (ping: Ping) => {
      if (ping.campaignId !== campaignId || ping.siteId !== siteId) return;
      setPings((list) => [...list.slice(-11), { ...ping, at: performance.now() }]);
      const timer = setTimeout(() => {
        timers.delete(timer);
        setPings((list) => list.filter((p) => p.pingId !== ping.pingId));
      }, PING_MS);
      timers.add(timer);
    };
    listeners.add(listener);
    return () => {
      listeners.delete(listener);
      timers.forEach(clearTimeout);
    };
  }, [campaignId, siteId]);
  return pings;
}

/** A stable colour per member, from the palette's accents, so players can tell pings apart. */
const PING_COLOURS = ['#b0281d', '#3b6a3c', '#5b5689', '#8f5600', '#1f6f8b', '#9c3d72'];
export function pingColour(userId: string): string {
  let h = 0;
  for (const ch of userId) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return PING_COLOURS[h % PING_COLOURS.length]!;
}
