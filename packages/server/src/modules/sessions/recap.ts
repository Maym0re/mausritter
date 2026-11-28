import { TURNS_PER_WATCH, readClock } from '@mausritter/rules';
import { logT, type LogLocale, type LogMessageKey } from '../play/log-messages';

/**
 * Builds a recap draft from a session's public log entries (B-063). Only entries everyone could already see are
 * used, so the draft is always safe to share. The GM edits it before sharing.
 */
export type RecapEntry = { type: string; payload: Record<string, unknown>; title: string };

type Heading =
  'Travel' | 'Weather' | 'Danger' | 'Magic' | 'Discoveries' | 'Encounters' | 'Hirelings' | 'New faces';

const SECTIONS: Array<{ heading: Heading; pick: (e: RecapEntry) => boolean }> = [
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
export function gameTimeSpan(startTurns: number, endTurns: number, locale: LogLocale = 'en'): string {
  const t = logT(locale);
  const a = readClock(startTurns);
  const b = readClock(endTurns);
  const watches = Math.floor((endTurns - startTurns) / TURNS_PER_WATCH);
  const from = t('spanPoint', { day: a.day, watch: t(`watch.${a.watchName}` as LogMessageKey) });
  const to = t('spanPoint', { day: b.day, watch: t(`watch.${b.watchName}` as LogMessageKey) });
  if (endTurns === startTurns) return t('spanNoTime', { from });
  const length =
    watches >= 1 ? t('spanWatches', { count: watches }) : t('spanTurns', { count: endTurns - startTurns });
  return from === to ? t('spanSame', { from, length }) : t('spanRange', { from, to, length });
}

export function buildRecap(input: {
  number: number;
  title: string;
  startTurns: number;
  endTurns: number;
  entries: readonly RecapEntry[];
  /** Language of the headings and time line; entry titles come already written (listPublicLogBetween). */
  locale?: LogLocale;
}): string {
  const t = logT(input.locale);
  const lines = [
    t('recapSession', { number: input.number, title: input.title ? `: ${input.title}` : '' }),
    gameTimeSpan(input.startTurns, input.endTurns, input.locale),
  ];
  let any = false;
  for (const section of SECTIONS) {
    const titles = input.entries.filter(section.pick).map((e) => e.title);
    // Collapse immediate repeats ("Rat patrol 3" rolled twice in a row) into one line with a count.
    const items: string[] = [];
    for (const title of titles) {
      const last = items.at(-1);
      const m = last?.match(/^(.*) \(×(\d+)\)$/);
      if (last === title) items[items.length - 1] = `${title} (×2)`;
      else if (m && m[1] === title) items[items.length - 1] = `${title} (×${Number(m[2]) + 1})`;
      else items.push(title);
    }
    if (!items.length) continue;
    any = true;
    lines.push('', t(`recap.${section.heading}`), ...items.map((item) => `- ${item}`));
  }
  if (!any) lines.push('', t('recapNothing'));
  return lines.join('\n');
}
