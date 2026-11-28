/** At most this many pings per member and campaign in the window; extra pings are dropped, not refused. */
export const PING_LIMIT = { count: 5, windowMs: 3000 } as const;
const recentPings = new Map<string, number[]>();

/** In-memory, per server instance: pings are decoration, so a per-instance limit is enough. */
export function allowPing(key: string, now: number): boolean {
  const recent = (recentPings.get(key) ?? []).filter((t) => now - t < PING_LIMIT.windowMs);
  if (recent.length >= PING_LIMIT.count) {
    recentPings.set(key, recent);
    return false;
  }
  recent.push(now);
  recentPings.set(key, recent);
  if (recentPings.size > 5000) {
    for (const [k, times] of recentPings)
      if (times.every((t) => now - t >= PING_LIMIT.windowMs)) recentPings.delete(k);
  }
  return true;
}
