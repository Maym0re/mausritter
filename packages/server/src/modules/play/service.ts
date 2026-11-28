import { and, eq } from 'drizzle-orm';
import {
  TURNS_PER_WATCH,
  advanceClock,
  cryptoRng,
  forage as rulesForage,
  isAdjacent,
  poorWeatherSaves,
  watchesToEnter,
  readClock,
  roll as rollNotation,
  rollEncounterCheck,
  rollLuck as rulesRollLuck,
  rollReaction as rulesRollReaction,
  rollSave as rulesRollSave,
  rollWeather as rulesRollWeather,
  type Attribute,
  type ClockMode,
  type ClockPrompt,
  type SaveMode,
  type srd,
} from '@mausritter/rules';

type Season = srd.Season;
import {
  campaignChannel,
  type CampaignEvent,
  type LogEntryDto,
  type PlayStateDto,
  type TravelResultDto,
} from '@mausritter/contracts';
import type { AuthedCtx } from '../../context';
import type { Tx } from '../../db/client';
import { campaign, hex, hexMap, settlement } from '../../db/schema';
import { fail } from '../../errors';
import { appendLog, findMember, getCampaign, lockCampaign, type CampaignRow } from '../campaigns/repo';
import { can, type Member } from '../campaigns/policy';
import { canCharacter } from '../characters/policy';
import { getCharacter, rowToState } from '../characters/repo';
import { getLogEntry, listLog } from './log';

/**
 * The table: session clock, weather, and server-authoritative rolls written to the campaign log.
 * Shared rolls use crypto randomness on the server so every participant sees the same, untampered result.
 */

const rng = () => cryptoRng();

async function requireMember(ctx: AuthedCtx, campaignId: string): Promise<Member> {
  return (await findMember(ctx.db, campaignId, ctx.userId)) ?? fail('NOT_FOUND');
}

async function requireGm(ctx: AuthedCtx, campaignId: string): Promise<Member> {
  const member = await requireMember(ctx, campaignId);
  if (!can.editCampaign(member)) fail('FORBIDDEN');
  return member;
}

async function notify(
  ctx: AuthedCtx,
  campaignId: string,
  event: CampaignEvent,
  audience: 'all' | 'gm' = 'all',
) {
  try {
    await ctx.realtime.publish(campaignChannel(campaignId, audience), event);
  } catch (e) {
    console.error('realtime publish failed', { campaignId, type: event.type, error: String(e) });
  }
}

export function toPlayState(row: CampaignRow): PlayStateDto {
  const clock = readClock(row.elapsedTurns);
  return {
    clock: { ...clock, mode: row.clockMode as ClockMode },
    season: row.season as Season,
    weather:
      row.weatherDay === clock.day && row.weatherText
        ? { text: row.weatherText, poor: row.weatherPoor, day: row.weatherDay }
        : null,
  };
}

async function writeLog(
  ctx: AuthedCtx,
  campaignId: string,
  type: string,
  payload: Record<string, unknown>,
  hidden: boolean,
): Promise<LogEntryDto> {
  const id = await ctx.db.transaction((tx) =>
    appendLog(tx, {
      campaignId,
      actorUserId: ctx.userId,
      type,
      payload,
      visibility: hidden ? 'gm' : 'all',
      at: ctx.now(),
    }),
  );
  await notify(ctx, campaignId, { type: 'log.appended', campaignId, id }, hidden ? 'gm' : 'all');
  const entry = await getLogEntry(ctx.db, id, ctx.locale);
  return entry!;
}

export async function getState(ctx: AuthedCtx, campaignId: string): Promise<PlayStateDto> {
  await requireMember(ctx, campaignId);
  return toPlayState((await getCampaign(ctx.db, campaignId)) ?? fail('NOT_FOUND'));
}

export async function advance(
  ctx: AuthedCtx,
  input: { campaignId: string; turns: number },
): Promise<{ state: PlayStateDto; prompts: ClockPrompt[] }> {
  await requireGm(ctx, input.campaignId);
  const now = ctx.now();
  const { row, prompts, logId } = await ctx.db.transaction(async (tx) => {
    const current = (await lockCampaign(tx, input.campaignId)) ?? fail('NOT_FOUND');
    const next = advanceClock(current.elapsedTurns, input.turns, current.clockMode as ClockMode);
    const [row] = await tx
      .update(campaign)
      .set({ elapsedTurns: next.elapsedTurns, updatedAt: now })
      .where(eq(campaign.id, current.id))
      .returning();
    const reading = readClock(next.elapsedTurns);
    const logId = await appendLog(tx, {
      campaignId: input.campaignId,
      actorUserId: ctx.userId,
      type: 'clock',
      payload: {
        by: input.turns,
        from: current.elapsedTurns,
        to: next.elapsedTurns,
        reading: `Day ${reading.day}, ${reading.watchName} Watch, Turn ${reading.turnInWatch}`,
      },
      at: now,
    });
    return { row: row!, prompts: next.prompts, logId };
  });
  await notify(ctx, input.campaignId, { type: 'play.updated', campaignId: input.campaignId });
  await notify(ctx, input.campaignId, { type: 'log.appended', campaignId: input.campaignId, id: logId });
  return { state: toPlayState(row), prompts };
}

async function updateCampaignFields(
  ctx: AuthedCtx,
  campaignId: string,
  set: Partial<typeof campaign.$inferInsert>,
): Promise<PlayStateDto> {
  await requireGm(ctx, campaignId);
  const [row] = await ctx.db
    .update(campaign)
    .set({ ...set, updatedAt: ctx.now() })
    .where(eq(campaign.id, campaignId))
    .returning();
  await notify(ctx, campaignId, { type: 'play.updated', campaignId });
  return toPlayState(row ?? fail('NOT_FOUND'));
}

export const setMode = (ctx: AuthedCtx, input: { campaignId: string; mode: ClockMode }) =>
  updateCampaignFields(ctx, input.campaignId, { clockMode: input.mode });

export async function setSeason(ctx: AuthedCtx, input: { campaignId: string; season: Season }) {
  const state = await updateCampaignFields(ctx, input.campaignId, { season: input.season });
  await notify(ctx, input.campaignId, {
    type: 'campaign.updated',
    campaignId: input.campaignId,
    version: -1,
  });
  return state;
}

export async function rollWeather(ctx: AuthedCtx, campaignId: string) {
  await requireGm(ctx, campaignId);
  const row = (await getCampaign(ctx.db, campaignId)) ?? fail('NOT_FOUND');
  const day = readClock(row.elapsedTurns).day;
  const result = rulesRollWeather(rng(), row.season as Season);
  const state = await updateCampaignFields(ctx, campaignId, {
    weatherDay: day,
    weatherText: result.value.text,
    weatherPoor: result.value.poor,
  });
  const entry = await writeLog(
    ctx,
    campaignId,
    'weather',
    { day, roll: result.roll, text: result.value.text, poor: result.value.poor, season: row.season },
    false,
  );
  return { state, entry };
}

export async function roll(
  ctx: AuthedCtx,
  input: { campaignId: string; notation: string; label?: string; hidden: boolean },
) {
  const member = await requireMember(ctx, input.campaignId);
  if (input.hidden && !can.editCampaign(member)) fail('FORBIDDEN');
  const result = rollNotation(rng(), input.notation);
  if (!result.ok) return fail('BAD_NOTATION', { message: result.error.message });
  return writeLog(
    ctx,
    input.campaignId,
    'roll',
    {
      notation: result.value.notation,
      total: result.value.total,
      dice: result.value.dice.filter((d) => d.kept).map((d) => d.value),
      label: input.label,
    },
    input.hidden,
  );
}

export async function rollSave(
  ctx: AuthedCtx,
  input: { campaignId: string; characterId: string; attribute: Attribute; mode: SaveMode; label?: string },
) {
  const member = await requireMember(ctx, input.campaignId);
  const found = (await getCharacter(ctx.db, input.campaignId, input.characterId)) ?? fail('NOT_FOUND');
  if (!canCharacter.view(member, found.row)) fail('NOT_FOUND');
  if (!canCharacter.edit(member, found.row)) fail('FORBIDDEN');
  const target = rowToState(found.row).attributes[input.attribute].current;
  const save = rulesRollSave(rng(), target, input.mode);
  const entry = await writeLog(
    ctx,
    input.campaignId,
    'save',
    {
      characterId: found.row.id,
      characterName: found.row.name,
      attribute: input.attribute,
      mode: input.mode,
      rolls: save.rolls,
      used: save.used,
      target,
      success: save.success,
      label: input.label,
    },
    // Saves for creature sheets are GM rolls.
    found.row.kind === 'npc',
  );
  return { ...entry, success: save.success, used: save.used, target };
}

export async function rollLuck(
  ctx: AuthedCtx,
  input: { campaignId: string; chance: number; label?: string; hidden: boolean },
) {
  const member = await requireMember(ctx, input.campaignId);
  if (input.hidden && !can.editCampaign(member)) fail('FORBIDDEN');
  const luck = rulesRollLuck(rng(), input.chance);
  return writeLog(
    ctx,
    input.campaignId,
    'luck',
    { chance: luck.chance, roll: luck.roll, happens: luck.happens, label: input.label },
    input.hidden,
  );
}

export async function rollReaction(ctx: AuthedCtx, input: { campaignId: string; hidden: boolean }) {
  await requireGm(ctx, input.campaignId);
  const r = rulesRollReaction(rng());
  return writeLog(
    ctx,
    input.campaignId,
    'reaction',
    { roll: r.roll, label: r.value.label, prompt: r.value.prompt },
    input.hidden,
  );
}

export async function rollEncounter(ctx: AuthedCtx, input: { campaignId: string; hidden: boolean }) {
  await requireGm(ctx, input.campaignId);
  const row = (await getCampaign(ctx.db, input.campaignId)) ?? fail('NOT_FOUND');
  const check = rollEncounterCheck(rng(), row.clockMode as ClockMode);
  return writeLog(ctx, input.campaignId, 'encounter', { ...check, mode: row.clockMode }, input.hidden);
}

export async function getLog(ctx: AuthedCtx, input: { campaignId: string; before?: number; limit: number }) {
  const member = await requireMember(ctx, input.campaignId);
  return listLog(ctx.db, input.campaignId, {
    includeHidden: can.editCampaign(member),
    before: input.before,
    limit: input.limit,
    locale: ctx.locale,
  });
}

// ---------- Travel (docs/rules/travel.md)

/** A hex on the campaign map with a readable label, locked for update. */
async function lockMapHex(tx: Tx, campaignId: string, at: { q: number; r: number }) {
  const [row] = await tx
    .select({
      mapId: hex.mapId,
      q: hex.q,
      r: hex.r,
      name: hex.name,
      terrain: hex.terrain,
      difficult: hex.difficult,
      revealed: hex.revealed,
      version: hex.version,
      settlementName: settlement.name,
    })
    .from(hex)
    .innerJoin(hexMap, eq(hexMap.id, hex.mapId))
    .leftJoin(settlement, eq(settlement.id, hex.settlementId))
    .where(and(eq(hexMap.campaignId, campaignId), eq(hex.q, at.q), eq(hex.r, at.r)))
    .limit(1)
    .for('update', { of: hex });
  if (!row) return fail('TRAVEL_RULE', { rule: 'NOT_ON_MAP' });
  return { ...row, label: row.name ?? row.settlementName ?? `hex ${row.q},${row.r}` };
}

async function revealHex(
  tx: Tx,
  h: { mapId: string; q: number; r: number; revealed: boolean; version: number },
  now: Date,
) {
  if (h.revealed) return;
  await tx
    .update(hex)
    .set({ revealed: true, version: h.version + 1, updatedAt: now })
    .where(and(eq(hex.mapId, h.mapId), eq(hex.q, h.q), eq(hex.r, h.r)));
}

/** Advance the clock in wilderness mode inside a transaction (overland travel and foraging happen outdoors). */
async function spendWatches(
  tx: Tx,
  current: CampaignRow,
  watches: number,
  now: Date,
  extra: Partial<typeof campaign.$inferInsert> = {},
) {
  const next = advanceClock(current.elapsedTurns, watches * TURNS_PER_WATCH, 'wilderness');
  const [row] = await tx
    .update(campaign)
    .set({ elapsedTurns: next.elapsedTurns, clockMode: 'wilderness', ...extra, updatedAt: now })
    .where(eq(campaign.id, current.id))
    .returning();
  const reading = readClock(next.elapsedTurns);
  return { row: row!, prompts: next.prompts, reading: `Day ${reading.day}, ${reading.watchName} Watch` };
}

export async function placeParty(
  ctx: AuthedCtx,
  input: { campaignId: string; hex: { q: number; r: number } | null },
) {
  await requireGm(ctx, input.campaignId);
  await ctx.db.transaction(async (tx) => {
    const current = (await lockCampaign(tx, input.campaignId)) ?? fail('NOT_FOUND');
    if (input.hex) await revealHex(tx, await lockMapHex(tx, input.campaignId, input.hex), ctx.now());
    await tx
      .update(campaign)
      .set({ partyQ: input.hex?.q ?? null, partyR: input.hex?.r ?? null, updatedAt: ctx.now() })
      .where(eq(campaign.id, current.id));
  });
  await notify(ctx, input.campaignId, { type: 'map.updated', campaignId: input.campaignId });
  return { party: input.hex };
}

/** TRAVEL-1/4: move to an adjacent hex, spending 1 or 2 Watches; reveal it; report poor-weather STR saves. */
export async function travel(
  ctx: AuthedCtx,
  input: { campaignId: string; to: { q: number; r: number } },
): Promise<TravelResultDto> {
  await requireGm(ctx, input.campaignId);
  const now = ctx.now();
  const result = await ctx.db.transaction(async (tx) => {
    const current = (await lockCampaign(tx, input.campaignId)) ?? fail('NOT_FOUND');
    if (current.partyQ === null || current.partyR === null) fail('TRAVEL_RULE', { rule: 'NO_PARTY' });
    const from = { q: current.partyQ!, r: current.partyR! };
    const dest = await lockMapHex(tx, input.campaignId, input.to);
    if (!isAdjacent(from, input.to)) fail('TRAVEL_RULE', { rule: 'NOT_ADJACENT' });
    const watches = watchesToEnter(dest);
    const weather = toPlayState(current).weather; // the day's weather at departure
    const saves = poorWeatherSaves(watches, weather?.poor ?? false);
    const spent = await spendWatches(tx, current, watches, now, { partyQ: dest.q, partyR: dest.r });
    await revealHex(tx, dest, now);
    const logId = await appendLog(tx, {
      campaignId: input.campaignId,
      actorUserId: ctx.userId,
      type: 'travel',
      payload: {
        to: dest.label,
        watches,
        difficult: dest.difficult,
        saves,
        weather: weather?.text ?? null,
        reading: spent.reading,
      },
      at: now,
    });
    return { ...spent, dest, watches, saves, weatherKnown: weather !== null, logId };
  });
  await notify(ctx, input.campaignId, { type: 'play.updated', campaignId: input.campaignId });
  await notify(ctx, input.campaignId, { type: 'map.updated', campaignId: input.campaignId });
  await notify(ctx, input.campaignId, {
    type: 'log.appended',
    campaignId: input.campaignId,
    id: result.logId,
  });
  return {
    state: toPlayState(result.row),
    prompts: result.prompts,
    party: { q: result.dest.q, r: result.dest.r },
    watches: result.watches,
    difficult: result.dest.difficult,
    poorWeatherSaves: result.saves,
    weatherKnown: result.weatherKnown,
  };
}

/** TRAVEL-3: a Watch spent foraging finds d3 uses of rations. */
export async function forage(ctx: AuthedCtx, input: { campaignId: string }) {
  await requireGm(ctx, input.campaignId);
  const now = ctx.now();
  const { rations } = rulesForage(rng());
  const result = await ctx.db.transaction(async (tx) => {
    const current = (await lockCampaign(tx, input.campaignId)) ?? fail('NOT_FOUND');
    const spent = await spendWatches(tx, current, 1, now);
    const logId = await appendLog(tx, {
      campaignId: input.campaignId,
      actorUserId: ctx.userId,
      type: 'forage',
      payload: { rations, reading: spent.reading },
      at: now,
    });
    return { ...spent, logId };
  });
  await notify(ctx, input.campaignId, { type: 'play.updated', campaignId: input.campaignId });
  await notify(ctx, input.campaignId, {
    type: 'log.appended',
    campaignId: input.campaignId,
    id: result.logId,
  });
  return { state: toPlayState(result.row), prompts: result.prompts, rations };
}
