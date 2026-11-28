import { and, asc, desc, eq, gt, inArray, lt } from 'drizzle-orm';
import type { LogEntryDto } from '@mausritter/contracts';
import type { Db, Tx } from '../../db/client';
import { campaignLog, character, user } from '../../db/schema';

type Conn = Db | Tx;
type LogRow = typeof campaignLog.$inferSelect;

/** Log types shown in the campaign log, mapped to a display kind. Other entries are audit-only. */
const SHOWN: Record<string, LogEntryDto['kind']> = {
  roll: 'roll',
  save: 'save',
  luck: 'luck',
  reaction: 'reaction',
  encounter: 'encounter',
  weather: 'weather',
  clock: 'clock',
  'character.created': 'character',
  'character.damaged': 'character',
  'character.str-save': 'character',
  'character.rest': 'character',
  'character.creature': 'character',
  'character.cast': 'character',
  'character.miscast-save': 'character',
  'character.spell-recharged': 'character',
  'character.spell-found': 'character',
  'hireling.recruited': 'character',
  'hireling.wages': 'character',
  'hireling.share': 'character',
  'member.joined': 'table',
  'map.generated': 'table',
  'map.revealed': 'table',
  'map.imported': 'table',
  'session.started': 'table',
  'session.ended': 'table',
  'note.shared': 'table',
  'site.encounter': 'encounter',
  'table.roll': 'roll',
  'faction.progress': 'roll',
  'faction.interference': 'table',
  generator: 'table',
  travel: 'clock',
  forage: 'clock',
};

const ATTR: Record<string, string> = { str: 'STR', dex: 'DEX', wil: 'WIL' };

type P = Record<string, unknown>;
const num = (v: unknown) => (typeof v === 'number' ? v : null);
const str = (v: unknown) => (typeof v === 'string' ? v : null);

/** Turns a raw log row into a display line. Unknown payload shapes degrade to a generic line. */
export function describe(row: LogRow, actorName: string | null, characterName: string | null): LogEntryDto {
  const p = row.payload as P;
  const base = {
    id: row.id,
    at: row.at.toISOString(),
    kind: SHOWN[row.type] ?? 'table',
    actorName,
    hidden: row.visibility === 'gm',
    detail: null as string | null,
    result: null as number | null,
    tone: 'neutral' as LogEntryDto['tone'],
  };
  const who = characterName ?? 'A mouse';
  switch (row.type) {
    case 'roll': {
      const dice = Array.isArray(p.dice) ? (p.dice as number[]) : [];
      return {
        ...base,
        title: `${str(p.label) ?? 'Roll'}: ${str(p.notation) ?? ''}`,
        result: num(p.total),
        detail: dice.length ? dice.join(', ') : null,
      };
    }
    case 'save': {
      const rolls = Array.isArray(p.rolls) ? (p.rolls as number[]) : [];
      const mode =
        p.mode === 'advantage' ? ' with Advantage' : p.mode === 'disadvantage' ? ' with Disadvantage' : '';
      return {
        ...base,
        title: `${str(p.characterName) ?? who}: ${ATTR[String(p.attribute)] ?? ''} save${mode}${p.label ? ` (${String(p.label)})` : ''}`,
        result: num(p.used),
        detail: `${rolls.join(' & ')} vs ${num(p.target) ?? '?'} → ${p.success ? 'success' : 'failure'}`,
        tone: p.success ? 'good' : 'bad',
      };
    }
    case 'luck':
      return {
        ...base,
        title: `${str(p.label) ?? 'Luck'} (${num(p.chance) ?? '?'}-in-6)`,
        result: num(p.roll),
        detail: p.happens ? 'It happens' : 'It doesn’t happen',
        tone: p.happens ? 'good' : 'neutral',
      };
    case 'reaction':
      return {
        ...base,
        title: `Reaction: ${str(p.label) ?? '?'}`,
        result: num(p.roll),
        detail: str(p.prompt),
      };
    case 'encounter': {
      const result = str(p.result);
      const text =
        result === 'encounter'
          ? `Encounter!${num(p.hour) ? ` In hour ${num(p.hour)}.` : ''}`
          : result === 'omen'
            ? 'An omen — signs of an encounter'
            : 'All quiet';
      return {
        ...base,
        title: 'Encounter check',
        result: num(p.roll),
        detail: text,
        tone: result === 'none' ? 'neutral' : 'bad',
      };
    }
    case 'weather':
      return {
        ...base,
        title: `Day ${num(p.day) ?? '?'}: ${str(p.text) ?? '?'}`,
        result: num(p.roll),
        detail: p.poor ? 'Poor weather: STR save per Watch of travel, or Exhausted' : null,
        tone: p.poor ? 'bad' : 'neutral',
      };
    case 'clock':
      return { ...base, title: `Time passes: +${num(p.by) ?? '?'} Turns`, detail: str(p.reading) };
    case 'character.created':
      return { ...base, title: `${str(p.name) ?? who} joins the party` };
    case 'character.damaged': {
      const total = (num(p.hpLost) ?? 0) + (num(p.strLost) ?? 0);
      const parts = [
        num(p.prevented) ? `${num(p.prevented)} stopped by armour` : null,
        num(p.strLost) ? `${num(p.strLost)} to STR` : null,
      ].filter(Boolean);
      return {
        ...base,
        title: p.died ? `${who} has died` : `${who} takes ${total} damage`,
        detail: parts.join(', ') || null,
        tone: 'bad',
      };
    }
    case 'character.creature':
      return {
        ...base,
        title: `${str(p.name) ?? 'A creature'} enters the fray (${str(p.kind) ?? 'creature'})`,
      };
    case 'character.str-save':
      return {
        ...base,
        title: p.passed
          ? `${who} passes the STR save`
          : p.critical
            ? `${who} fails the STR save — ${str(p.critical)}`
            : `${who} fails the STR save — Injured`,
        tone: p.passed ? 'good' : 'bad',
      };
    case 'character.rest':
      return {
        ...base,
        title: `${who} takes a ${str(p.kind) ?? ''} rest`,
        detail: num(p.restored) !== null ? `restored ${num(p.restored)}` : null,
        tone: 'good',
      };
    case 'character.cast': {
      const dice = Array.isArray(p.dice) ? (p.dice as number[]) : [];
      const sixes = num(p.sixes) ?? 0;
      const parts = [
        dice.length ? `dice ${dice.join(', ')}` : null,
        num(p.marked) ? `${num(p.marked)} usage marked` : null,
        p.depleted ? 'spell depleted' : null,
        sixes ? `miscast: ${num(p.wilLost) ?? 0} WIL damage` : null,
        p.drained ? 'Drained' : null,
        p.physical ? 'physical dice' : null,
      ].filter(Boolean);
      return {
        ...base,
        title: `${who} casts ${str(p.spellName) ?? 'a spell'} at power ${num(p.power) ?? '?'}`,
        result: num(p.sum),
        detail: parts.join(' · ') || null,
        tone: sixes ? 'bad' : 'neutral',
      };
    }
    case 'character.miscast-save':
      return {
        ...base,
        title: p.passed
          ? `${who} passes the WIL save after a miscast`
          : `${who} fails the WIL save — Drained`,
        tone: p.passed ? 'good' : 'bad',
      };
    case 'character.spell-recharged':
      return { ...base, title: `${who} recharges ${str(p.spellName) ?? 'a spell'}`, tone: 'good' };
    case 'character.spell-found':
      return {
        ...base,
        title: `${who} gains a spell: ${str(p.spellName) ?? '?'}`,
        detail: num(p.roll) !== null ? `rolled ${num(p.roll)} on 2d8` : null,
      };
    case 'hireling.recruited': {
      const type = str(p.typeName) ?? 'hirelings';
      const hired = num(p.hired) ?? 0;
      const how =
        p.method === 'pay'
          ? `paid ${num(p.paid) ?? 20}p to ask around`
          : `WIL save ${num(p.saveRoll) ?? '(physical)'}: ${p.success ? 'passed' : 'failed'}`;
      return {
        ...base,
        title: p.success
          ? `${who} finds ${num(p.available) ?? 0} × ${type} looking for work and hires ${hired}`
          : `${who} finds no ${type} looking for work`,
        result: num(p.available),
        detail: how,
        tone: hired ? 'good' : 'neutral',
      };
    }
    case 'hireling.wages':
      return {
        ...base,
        title: `${who} pays ${str(p.hirelingName) ?? 'a hireling'} ${num(p.paid) ?? 0}p in wages`,
        detail: num(p.days) ? `${num(p.days)} day(s)` : null,
      };
    case 'hireling.share':
      return {
        ...base,
        title: `${who} gives ${str(p.hirelingName) ?? 'a hireling'} a ${num(p.paid) ?? 0}p share`,
        detail: num(p.xp) ? `+${num(p.xp)} XP` : 'no XP (not above the daily wage)',
        tone: 'good',
      };
    case 'session.started':
      return {
        ...base,
        title: `Session ${num(p.number) ?? '?'} begins${str(p.title) ? `: ${str(p.title)}` : ''}`,
      };
    case 'session.ended':
      return { ...base, title: `Session ${num(p.number) ?? '?'} ends` };
    case 'map.imported':
      return {
        ...base,
        title: `A map with ${num(p.hexes) ?? 0} hexes was imported${p.replaced ? ', replacing the old one' : ''}`,
      };
    case 'note.shared':
      return { ...base, title: `${actorName ?? 'Someone'} shares a note: ${str(p.title) ?? ''}` };
    case 'site.encounter':
      return {
        ...base,
        title: `Encounter table — ${str(p.siteName) ?? 'site'}`,
        result: num(p.roll),
        detail: str(p.entry),
      };
    case 'faction.progress': {
      const marks = num(p.marks) ?? 0;
      const goal = str(p.goalName) ?? 'its goal';
      return {
        ...base,
        title: `${str(p.factionName) ?? 'A faction'} works towards “${goal}”`,
        result: num(p.total),
        tone: marks > 0 ? 'good' : 'neutral',
        detail: [
          `d6 ${num(p.roll) ?? '?'} +${num(p.bonus) ?? 0} −${num(p.penalty) ?? 0}`,
          marks > 0
            ? `${marks} progress (${num(p.progress) ?? '?'}/${num(p.goalMarks) ?? '?'})`
            : 'no progress',
          p.completed === true ? 'goal complete: add a new resource' : null,
        ]
          .filter(Boolean)
          .join(' · '),
      };
    }
    case 'faction.interference': {
      const amount = num(p.amount) ?? 0;
      return {
        ...base,
        title: `The mice ${amount > 0 ? 'help' : 'set back'} ${str(p.factionName) ?? 'a faction'}: “${str(p.goalName) ?? 'a goal'}”`,
        detail: [
          `${amount > 0 ? '+' : '−'}${Math.abs(amount)} progress (${num(p.progress) ?? '?'}/${num(p.goalMarks) ?? '?'})`,
          str(p.note),
          p.completed === true ? 'goal complete: add a new resource' : null,
        ]
          .filter(Boolean)
          .join(' · '),
      };
    }
    case 'table.roll':
      return {
        ...base,
        title: `${str(p.tableName) ?? 'Table'} (${str(p.die) ?? 'd6'})`,
        result: num(p.roll),
        detail: str(p.entry),
      };
    case 'generator':
      return { ...base, title: str(p.title) ?? 'Generated', detail: str(p.summary) };
    case 'travel': {
      const watches = num(p.watches) ?? 1;
      const saves = num(p.saves) ?? 0;
      return {
        ...base,
        title: `The party travels to ${str(p.to) ?? 'a new hex'} (${watches} Watch${watches > 1 ? 'es' : ''}${p.difficult ? ', difficult terrain' : ''})`,
        detail: [
          str(p.reading),
          saves ? `poor weather: ${saves} STR save${saves > 1 ? 's' : ''} each or Exhausted` : null,
        ]
          .filter(Boolean)
          .join(' · '),
        tone: saves ? 'bad' : 'neutral',
      };
    }
    case 'forage': {
      const n = num(p.rations) ?? 0;
      return {
        ...base,
        title: `The party forages: ${n} use${n === 1 ? '' : 's'} of rations`,
        detail: str(p.reading),
        tone: 'good',
      };
    }
    case 'member.joined':
      return { ...base, title: `${actorName ?? 'Someone'} joined the table` };
    case 'map.generated':
      return { ...base, title: 'A new hexcrawl map was drawn' };
    case 'map.revealed': {
      const n = num(p.count) ?? 1;
      return { ...base, title: `${n} ${n === 1 ? 'hex' : 'hexes'} revealed on the map` };
    }
    default:
      return { ...base, title: row.type };
  }
}

export async function listLog(
  db: Conn,
  campaignId: string,
  opts: { includeHidden: boolean; before?: number; limit: number },
): Promise<LogEntryDto[]> {
  const conditions = [eq(campaignLog.campaignId, campaignId), inArray(campaignLog.type, Object.keys(SHOWN))];
  if (!opts.includeHidden) conditions.push(eq(campaignLog.visibility, 'all'));
  if (opts.before) conditions.push(lt(campaignLog.id, opts.before));
  const rows = await db
    .select({ row: campaignLog, actorName: user.name })
    .from(campaignLog)
    .leftJoin(user, eq(user.id, campaignLog.actorUserId))
    .where(and(...conditions))
    .orderBy(desc(campaignLog.id))
    .limit(opts.limit);
  const ids = [
    ...new Set(
      rows.map((r) => (r.row.payload as P).characterId).filter((v): v is string => typeof v === 'string'),
    ),
  ];
  const names = new Map<string, string>();
  if (ids.length) {
    const chars = await db
      .select({ id: character.id, name: character.name })
      .from(character)
      .where(inArray(character.id, ids));
    for (const c of chars) names.set(c.id, c.name);
  }
  return rows.map((r) =>
    describe(r.row, r.actorName, names.get(String((r.row.payload as P).characterId)) ?? null),
  );
}

export async function getLogEntry(db: Conn, id: number): Promise<LogEntryDto | null> {
  const rows = await db
    .select({ row: campaignLog, actorName: user.name })
    .from(campaignLog)
    .leftJoin(user, eq(user.id, campaignLog.actorUserId))
    .where(eq(campaignLog.id, id))
    .limit(1);
  const r = rows[0];
  return r ? describe(r.row, r.actorName, null) : null;
}

/** Public log entries strictly between two log ids, oldest first, with display titles (for session recaps). */
export async function listPublicLogBetween(
  db: Conn,
  campaignId: string,
  afterId: number,
  beforeId: number,
): Promise<Array<{ type: string; payload: Record<string, unknown>; title: string }>> {
  const rows = await db
    .select({ row: campaignLog, actorName: user.name })
    .from(campaignLog)
    .leftJoin(user, eq(user.id, campaignLog.actorUserId))
    .where(
      and(
        eq(campaignLog.campaignId, campaignId),
        eq(campaignLog.visibility, 'all'),
        gt(campaignLog.id, afterId),
        lt(campaignLog.id, beforeId),
      ),
    )
    .orderBy(asc(campaignLog.id));
  const ids = [
    ...new Set(
      rows.map((r) => (r.row.payload as P).characterId).filter((v): v is string => typeof v === 'string'),
    ),
  ];
  const names = new Map<string, string>();
  if (ids.length) {
    for (const c of await db
      .select({ id: character.id, name: character.name })
      .from(character)
      .where(inArray(character.id, ids)))
      names.set(c.id, c.name);
  }
  return rows.map((r) => ({
    type: r.row.type,
    payload: r.row.payload as Record<string, unknown>,
    title: describe(r.row, r.actorName, names.get(String((r.row.payload as P).characterId)) ?? null).title,
  }));
}
