import { TURNS_PER_WATCH, readClock } from '@mausritter/rules';

/**
 * Builds a recap draft from a session's public log entries (B-063). Only entries everyone could already see are
 * used, so the draft is always safe to share. The GM edits it before sharing.
 */
export type RecapEntry = { type: string; payload: Record<string, unknown>; title: string };

const SECTIONS: Array<{ heading: string; pick: (e: RecapEntry) => boolean }> = [
  { heading: 'Travel', pick: (e) => e.type === 'travel' || e.type === 'forage' },
  { heading: 'Weather', pick: (e) => e.type === 'weather' },
  {
    heading: 'Danger',
    pick: (e) =>
      e.type === 'character.damaged' ||
      (e.type === 'character.str-save' && e.payload.passed === false) ||
      (e.type === 'character.miscast-save' && e.payload.passed === false),
  },
  {
    heading: 'Magic',
    pick: (e) =>
      e.type === 'character.cast' ||
      e.type === 'character.spell-found' ||
      e.type === 'character.spell-recharged',
  },
  {
    heading: 'Discoveries',
    pick: (e) => e.type === 'map.revealed' || e.type === 'note.shared' || e.type === 'generator',
  },
  {
    heading: 'Encounters',
    pick: (e) => e.type === 'reaction' || e.type === 'table.roll' || e.type === 'encounter',
  },
  {
    heading: 'Hirelings',
    pick: (e) =>
      e.type === 'hireling.recruited' || e.type === 'hireling.share' || e.type === 'hireling.wages',
  },
  { heading: 'New faces', pick: (e) => e.type === 'character.created' || e.type === 'member.joined' },
];

/** The game time a session covered, e.g. "Day 1, Morning Watch → Day 2, Evening Watch (6 Watches)". */
export function gameTimeSpan(startTurns: number, endTurns: number): string {
  const a = readClock(startTurns);
  const b = readClock(endTurns);
  const watches = Math.floor((endTurns - startTurns) / TURNS_PER_WATCH);
  const from = `Day ${a.day}, ${a.watchName} Watch`;
  const to = `Day ${b.day}, ${b.watchName} Watch`;
  if (endTurns === startTurns) return `${from} (no game time passed)`;
  const length =
    watches >= 1 ? `${watches} Watch${watches === 1 ? '' : 'es'}` : `${endTurns - startTurns} Turns`;
  return from === to ? `${from} (${length})` : `${from} → ${to} (${length})`;
}

export function buildRecap(input: {
  number: number;
  title: string;
  startTurns: number;
  endTurns: number;
  entries: readonly RecapEntry[];
}): string {
  const lines = [
    `Session ${input.number}${input.title ? `: ${input.title}` : ''}`,
    gameTimeSpan(input.startTurns, input.endTurns),
  ];
  let any = false;
  for (const section of SECTIONS) {
    const titles = input.entries.filter(section.pick).map((e) => e.title);
    // Collapse immediate repeats ("Rat patrol 3" rolled twice in a row) into one line with a count.
    const items: string[] = [];
    for (const t of titles) {
      const last = items.at(-1);
      const m = last?.match(/^(.*) \(×(\d+)\)$/);
      if (last === t) items[items.length - 1] = `${t} (×2)`;
      else if (m && m[1] === t) items[items.length - 1] = `${t} (×${Number(m[2]) + 1})`;
      else items.push(t);
    }
    if (!items.length) continue;
    any = true;
    lines.push('', section.heading, ...items.map((t) => `- ${t}`));
  }
  if (!any) lines.push('', 'Nothing was logged for everyone this session.');
  return lines.join('\n');
}
