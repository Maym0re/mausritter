import { and, asc, desc, eq, gt, inArray, lt } from 'drizzle-orm';
import type { LogEntryDto } from '@mausritter/contracts';
import type { Db, Tx } from '../../db/client';
import { campaignLog, character, user } from '../../db/schema';
import { localizeReading, logT, type LogLocale } from './log-messages';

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
  'inventory.given': 'character',
  'pips.earned': 'character',
  'pips.spent': 'character',
  'pips.given': 'character',
  'pips.selfless': 'character',
  'pips.deposited': 'character',
  'pips.withdrawn': 'character',
  'member.joined': 'table',
  'map.generated': 'table',
  'map.revealed': 'table',
  'map.imported': 'table',
  'session.started': 'table',
  'session.ended': 'table',
  'note.shared': 'table',
  'card.shown': 'encounter',
  'site.encounter': 'encounter',
  'table.roll': 'roll',
  'faction.progress': 'roll',
  'faction.interference': 'table',
  generator: 'table',
  travel: 'clock',
  forage: 'clock',
};

const ATTRS = new Set(['str', 'dex', 'wil']);
const REST_KINDS = new Set(['short', 'long', 'full']);

type P = Record<string, unknown>;
const num = (v: unknown) => (typeof v === 'number' ? v : null);
const str = (v: unknown) => (typeof v === 'string' ? v : null);

/**
 * Turns a raw log row into a display line in the reader's language (wording in log-messages.ts). Unknown payload
 * shapes degrade to a generic line.
 */
export function describe(
  row: LogRow,
  actorName: string | null,
  characterName: string | null,
  locale: LogLocale = 'en',
): LogEntryDto {
  const t = logT(locale);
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
  const who = characterName ?? t('aMouse');
  const reading = localizeReading(str(p.reading), locale);
  switch (row.type) {
    case 'roll': {
      const dice = Array.isArray(p.dice) ? (p.dice as number[]) : [];
      return {
        ...base,
        title: t('rollTitle', { label: str(p.label) ?? t('rollLabel'), notation: str(p.notation) ?? '' }),
        result: num(p.total),
        detail: dice.length ? dice.join(', ') : null,
      };
    }
    case 'save': {
      const rolls = Array.isArray(p.rolls) ? (p.rolls as number[]) : [];
      const attribute = String(p.attribute);
      return {
        ...base,
        title: t('saveTitle', {
          name: str(p.characterName) ?? who,
          attr: ATTRS.has(attribute) ? t(`attr.${attribute as 'str'}`) : '',
          mode:
            p.mode === 'advantage'
              ? t('saveAdvantage')
              : p.mode === 'disadvantage'
                ? t('saveDisadvantage')
                : '',
          label: p.label ? t('saveLabel', { label: String(p.label) }) : '',
        }),
        result: num(p.used),
        detail: t('saveDetail', {
          rolls: rolls.join(t('saveRollsJoin')),
          target: num(p.target) ?? '?',
          outcome: p.success ? t('success') : t('failure'),
        }),
        tone: p.success ? 'good' : 'bad',
      };
    }
    case 'luck':
      return {
        ...base,
        title: t('luckTitle', { label: str(p.label) ?? t('luckLabel'), chance: num(p.chance) ?? '?' }),
        result: num(p.roll),
        detail: p.happens ? t('luckHappens') : t('luckNotHappens'),
        tone: p.happens ? 'good' : 'neutral',
      };
    case 'reaction':
      return {
        ...base,
        title: t('reactionTitle', { label: str(p.label) ?? '?' }),
        result: num(p.roll),
        detail: str(p.prompt),
      };
    case 'encounter': {
      const result = str(p.result);
      const hour = num(p.hour);
      const text =
        result === 'encounter'
          ? t('encounterYes', { hour: hour ? t('encounterHour', { hour }) : '' })
          : result === 'omen'
            ? t('encounterOmen')
            : t('encounterNone');
      return {
        ...base,
        title: t('encounterTitle'),
        result: num(p.roll),
        detail: text,
        tone: result === 'none' ? 'neutral' : 'bad',
      };
    }
    case 'weather':
      return {
        ...base,
        title: t('weatherTitle', { day: num(p.day) ?? '?', text: str(p.text) ?? '?' }),
        result: num(p.roll),
        detail: p.poor ? t('weatherPoor') : null,
        tone: p.poor ? 'bad' : 'neutral',
      };
    case 'clock':
      return { ...base, title: t('clockTitle', { count: num(p.by) ?? '?' }), detail: reading };
    case 'character.created':
      return { ...base, title: t('joins', { name: str(p.name) ?? who }) };
    case 'character.damaged': {
      const total = (num(p.hpLost) ?? 0) + (num(p.strLost) ?? 0);
      const parts = [
        num(p.prevented) ? t('damageArmour', { count: num(p.prevented)! }) : null,
        num(p.strLost) ? t('damageStr', { count: num(p.strLost)! }) : null,
      ].filter(Boolean);
      return {
        ...base,
        title: p.died ? t('died', { who }) : t('takesDamage', { who, total }),
        detail: parts.join(', ') || null,
        tone: 'bad',
      };
    }
    case 'character.creature': {
      const name = str(p.name) ?? t('aCreature');
      const kind = str(p.kind) ?? t('creatureKind');
      // A made-up creature is usually named after its kind: "Cursed bee", not "Cursed bee (Cursed bee)" (PT-009).
      return {
        ...base,
        title:
          name.toLowerCase() === kind.toLowerCase()
            ? t('creatureEntersNamed', { name })
            : t('creatureEnters', { name, kind }),
      };
    }
    case 'character.str-save':
      return {
        ...base,
        title: p.passed
          ? t('strSavePassed', { who })
          : p.critical
            ? t('strSaveCritical', { who, critical: String(str(p.critical)) })
            : t('strSaveInjured', { who }),
        tone: p.passed ? 'good' : 'bad',
      };
    case 'character.rest': {
      const kind = str(p.kind);
      return {
        ...base,
        title: t('restTitle', {
          who,
          kind: kind && REST_KINDS.has(kind) ? t(`rest.${kind as 'short'}`) : (kind ?? ''),
        }),
        detail: num(p.restored) !== null ? t('restRestored', { restored: num(p.restored)! }) : null,
        tone: 'good',
      };
    }
    case 'character.cast': {
      const dice = Array.isArray(p.dice) ? (p.dice as number[]) : [];
      const sixes = num(p.sixes) ?? 0;
      const parts = [
        dice.length ? t('castDice', { dice: dice.join(', ') }) : null,
        num(p.marked) ? t('castMarked', { count: num(p.marked)! }) : null,
        p.depleted ? t('castDepleted') : null,
        sixes ? t('castMiscast', { wilLost: num(p.wilLost) ?? 0 }) : null,
        p.drained ? t('castDrained') : null,
        p.physical ? t('castPhysical') : null,
      ].filter(Boolean);
      return {
        ...base,
        title: t('castTitle', {
          who,
          spell: str(p.spellName) ?? t('aSpell'),
          power: num(p.power) ?? '?',
        }),
        result: num(p.sum),
        detail: parts.join(' · ') || null,
        tone: sixes ? 'bad' : 'neutral',
      };
    }
    case 'character.miscast-save':
      return {
        ...base,
        title: p.passed ? t('miscastPassed', { who }) : t('miscastFailed', { who }),
        tone: p.passed ? 'good' : 'bad',
      };
    case 'character.spell-recharged':
      return {
        ...base,
        title: t('recharges', { who, spell: str(p.spellName) ?? t('aSpell') }),
        tone: 'good',
      };
    case 'character.spell-found':
      return {
        ...base,
        title: t('spellFound', { who, spell: str(p.spellName) ?? '?' }),
        detail: num(p.roll) !== null ? t('spellFoundRoll', { roll: num(p.roll)! }) : null,
      };
    case 'hireling.recruited': {
      const type = str(p.typeName) ?? t('hirelingsFallback');
      const hired = num(p.hired) ?? 0;
      const how =
        p.method === 'pay'
          ? t('recruitPaid', { paid: num(p.paid) ?? 20 })
          : t('recruitSave', {
              roll: num(p.saveRoll) ?? t('recruitPhysical'),
              outcome: p.success ? t('passed') : t('failed'),
            });
      return {
        ...base,
        title: p.success
          ? t('recruitHired', { who, available: num(p.available) ?? 0, type, hired })
          : t('recruitNone', { who, type }),
        result: num(p.available),
        detail: how,
        tone: hired ? 'good' : 'neutral',
      };
    }
    case 'hireling.wages':
      return {
        ...base,
        title: t('wagesTitle', { who, name: str(p.hirelingName) ?? t('aHireling'), paid: num(p.paid) ?? 0 }),
        detail: num(p.days) ? t('wagesDays', { count: num(p.days)! }) : null,
      };
    case 'hireling.share':
      return {
        ...base,
        title: t('shareTitle', { who, name: str(p.hirelingName) ?? t('aHireling'), paid: num(p.paid) ?? 0 }),
        detail: num(p.xp) ? t('shareXp', { xp: num(p.xp)! }) : t('shareNoXp'),
        tone: 'good',
      };
    case 'inventory.given':
      return {
        ...base,
        title: t('itemGiven', { who, name: str(p.toName) ?? t('aCharacter'), item: str(p.item) ?? '' }),
      };
    case 'pips.earned':
    case 'pips.spent':
      return {
        ...base,
        title: t(row.type === 'pips.earned' ? 'pipsEarned' : 'pipsSpent', {
          who,
          amount: num(p.amount) ?? 0,
        }),
        detail: str(p.note) || null,
        tone: row.type === 'pips.earned' ? 'good' : 'neutral',
      };
    case 'pips.given':
      return {
        ...base,
        title: t('pipsGiven', { who, name: str(p.toName) ?? t('aCharacter'), amount: num(p.amount) ?? 0 }),
        detail: str(p.note) || null,
      };
    case 'pips.selfless':
      return {
        ...base,
        title: t('pipsSelfless', { who, amount: num(p.amount) ?? 0 }),
        detail:
          [num(p.xp) ? t('pipsSelflessXp', { xp: num(p.xp)! }) : null, str(p.note) || null]
            .filter(Boolean)
            .join(' · ') || null,
        tone: 'good',
      };
    case 'pips.deposited':
      return {
        ...base,
        title: t('pipsDeposited', { who, amount: num(p.amount) ?? 0, bank: str(p.bank) ?? t('aBank') }),
      };
    case 'pips.withdrawn':
      return {
        ...base,
        title: t('pipsWithdrawn', { who, amount: num(p.amount) ?? 0, bank: str(p.bank) ?? t('aBank') }),
        detail: num(p.fee) ? t('pipsFee', { fee: num(p.fee)! }) : null,
      };
    case 'session.started':
      return {
        ...base,
        title: t('sessionStarted', {
          number: num(p.number) ?? '?',
          title: str(p.title) ? t('sessionTitle', { title: str(p.title)! }) : '',
        }),
      };
    case 'session.ended':
      return { ...base, title: t('sessionEnded', { number: num(p.number) ?? '?' }) };
    case 'map.imported':
      return {
        ...base,
        title: t('mapImported', {
          count: num(p.hexes) ?? 0,
          replaced: p.replaced ? t('mapReplaced') : '',
        }),
      };
    case 'note.shared':
      return {
        ...base,
        title: t('noteShared', { who: actorName ?? t('someone'), title: str(p.title) ?? '' }),
      };
    case 'card.shown':
      return {
        ...base,
        title: t('cardShown', { who: actorName ?? t('someone'), title: str(p.title) ?? '' }),
      };
    case 'site.encounter':
      return {
        ...base,
        title: t('siteEncounter', { site: str(p.siteName) ?? t('siteFallback') }),
        result: num(p.roll),
        detail: str(p.entry),
      };
    case 'faction.progress': {
      const marks = num(p.marks) ?? 0;
      return {
        ...base,
        title: t('factionProgress', {
          faction: str(p.factionName) ?? t('aFaction'),
          goal: str(p.goalName) ?? t('itsGoal'),
        }),
        result: num(p.total),
        tone: marks > 0 ? 'good' : 'neutral',
        detail: [
          `d6 ${num(p.roll) ?? '?'} +${num(p.bonus) ?? 0} −${num(p.penalty) ?? 0}`,
          marks > 0
            ? t('factionMarks', {
                marks,
                progress: num(p.progress) ?? '?',
                goalMarks: num(p.goalMarks) ?? '?',
              })
            : t('factionNoProgress'),
          p.completed === true ? t('factionComplete') : null,
        ]
          .filter(Boolean)
          .join(' · '),
      };
    }
    case 'faction.interference': {
      const amount = num(p.amount) ?? 0;
      const names = {
        faction: str(p.factionName) ?? t('aFactionLower'),
        goal: str(p.goalName) ?? t('aGoal'),
      };
      return {
        ...base,
        title: amount > 0 ? t('factionHelp', names) : t('factionSetBack', names),
        detail: [
          t('factionInterference', {
            sign: amount > 0 ? '+' : '−',
            amount: Math.abs(amount),
            progress: num(p.progress) ?? '?',
            goalMarks: num(p.goalMarks) ?? '?',
          }),
          str(p.note),
          p.completed === true ? t('factionComplete') : null,
        ]
          .filter(Boolean)
          .join(' · '),
      };
    }
    case 'table.roll':
      return {
        ...base,
        title: `${str(p.tableName) ?? t('tableFallback')} (${str(p.die) ?? 'd6'})`,
        result: num(p.roll),
        detail: str(p.entry),
      };
    case 'generator':
      return { ...base, title: str(p.title) ?? t('generatedFallback'), detail: str(p.summary) };
    case 'travel': {
      const watches = num(p.watches) ?? 1;
      const saves = num(p.saves) ?? 0;
      return {
        ...base,
        title: t('travelTitle', {
          to: str(p.to) ?? t('aNewHex'),
          watches: t('travelWatches', { count: watches }),
          difficult: p.difficult ? t('travelDifficult') : '',
        }),
        detail: [reading, saves ? t('travelSaves', { count: saves }) : null].filter(Boolean).join(' · '),
        tone: saves ? 'bad' : 'neutral',
      };
    }
    case 'forage':
      return {
        ...base,
        title: t('forageTitle', { count: num(p.rations) ?? 0 }),
        detail: reading,
        tone: 'good',
      };
    case 'member.joined':
      return { ...base, title: t('memberJoined', { who: actorName ?? t('someone') }) };
    case 'map.generated':
      return { ...base, title: t('mapGenerated') };
    case 'map.revealed':
      return { ...base, title: t('mapRevealed', { count: num(p.count) ?? 1 }) };
    default:
      return { ...base, title: row.type };
  }
}

export async function listLog(
  db: Conn,
  campaignId: string,
  opts: { includeHidden: boolean; before?: number; limit: number; locale?: LogLocale },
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
    describe(r.row, r.actorName, names.get(String((r.row.payload as P).characterId)) ?? null, opts.locale),
  );
}

export async function getLogEntry(db: Conn, id: number, locale?: LogLocale): Promise<LogEntryDto | null> {
  const rows = await db
    .select({ row: campaignLog, actorName: user.name })
    .from(campaignLog)
    .leftJoin(user, eq(user.id, campaignLog.actorUserId))
    .where(eq(campaignLog.id, id))
    .limit(1);
  const r = rows[0];
  return r ? describe(r.row, r.actorName, null, locale) : null;
}

/** Public log entries strictly between two log ids, oldest first, with display titles (for session recaps). */
export async function listPublicLogBetween(
  db: Conn,
  campaignId: string,
  afterId: number,
  beforeId: number,
  locale?: LogLocale,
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
    title: describe(r.row, r.actorName, names.get(String((r.row.payload as P).characterId)) ?? null, locale)
      .title,
  }));
}
