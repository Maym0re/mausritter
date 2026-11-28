'use client';

import { useState } from 'react';

const sameValues = (a: Record<string, unknown>, b: Record<string, unknown>) =>
  Object.keys(a).length === Object.keys(b).length && Object.keys(a).every((k) => Object.is(a[k], b[k]));

/**
 * A local draft of server data that survives the data changing underneath: someone else's save, a realtime
 * refetch, or your own save of something nearby. Fields you haven't touched follow the server; fields you have
 * touched keep your text until you save it or reset (playtest PT-001, PT-003).
 *
 * Use plain values (strings, numbers, booleans) as fields; split arrays into numbered keys.
 */
export function useDraft<T extends Record<string, string | number | boolean>>(server: T) {
  const [base, setBase] = useState(server);
  const [draft, setDraft] = useState(server);
  let current = draft;
  if (!sameValues(base, server)) {
    // Adjusting state while rendering, React's pattern for state derived from changing props.
    const next = { ...draft };
    for (const k of Object.keys(server) as Array<keyof T>)
      if (Object.is(draft[k], base[k])) next[k] = server[k];
    setBase(server);
    setDraft(next);
    current = next;
  }
  return {
    draft: current,
    /** Fields that differ from what the server has now. */
    dirty: (Object.keys(server) as Array<keyof T>).some((k) => !Object.is(current[k], server[k])),
    set: (patch: Partial<T>) => setDraft((d) => ({ ...d, ...patch })),
    reset: () => setDraft(server),
  };
}
