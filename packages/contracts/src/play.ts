import { oc } from '@orpc/contract';
import { z } from 'zod';
import { ATTRIBUTES, CLOCK_MODES, MAX_ADVANCE_TURNS, WATCH_NAMES } from '@mausritter/rules';
import { CampaignIdSchema, SeasonSchema, errors } from './common';

// ---------- DTOs

export const PlayStateDto = z.object({
  clock: z.object({
    elapsedTurns: z.int(),
    day: z.int(),
    watch: z.int(),
    watchName: z.enum(WATCH_NAMES),
    turnInWatch: z.int(),
    mode: z.enum(CLOCK_MODES),
  }),
  season: SeasonSchema,
  /** Weather for the current day, or null if not rolled yet today. */
  weather: z.object({ text: z.string(), poor: z.boolean(), day: z.int() }).nullable(),
});
export type PlayStateDto = z.infer<typeof PlayStateDto>;

export const ClockPromptDto = z.discriminatedUnion('type', [
  z.object({
    type: z.literal('encounter-check'),
    reason: z.enum(['site', 'morning', 'evening']),
    count: z.int(),
  }),
  z.object({ type: z.literal('light-usage'), count: z.int() }),
  z.object({ type: z.literal('new-day'), day: z.int() }),
]);
export type ClockPromptDto = z.infer<typeof ClockPromptDto>;

export const LOG_KINDS = [
  'roll',
  'save',
  'luck',
  'reaction',
  'encounter',
  'weather',
  'clock',
  'character',
  'table',
] as const;

/** One line of the campaign log, already phrased for display (server-side projection). */
export const LogEntryDto = z.object({
  id: z.int(),
  at: z.iso.datetime({ offset: true }),
  kind: z.enum(LOG_KINDS),
  actorName: z.string().nullable(),
  title: z.string(),
  detail: z.string().nullable(),
  /** Headline number for rolls (total / used die). */
  result: z.int().nullable(),
  /** Outcome tone for colouring: success/failure/neutral. */
  tone: z.enum(['good', 'bad', 'neutral']),
  hidden: z.boolean(),
});
export type LogEntryDto = z.infer<typeof LogEntryDto>;

// ---------- Inputs

const Label = z.string().trim().min(1).max(60);
const Ref = { campaignId: CampaignIdSchema };

export const PlayRefInput = z.strictObject(Ref);
const HexCoord = z.strictObject({ q: z.int().min(-200).max(200), r: z.int().min(-200).max(200) });
/** Put the party on a hex (no time passes), or take it off the map with null. */
export const PlacePartyInput = z.strictObject({ ...Ref, hex: HexCoord.nullable() });
/** TRAVEL-1: move the party to an adjacent hex. */
export const TravelInput = z.strictObject({ ...Ref, to: HexCoord });
export const AdvanceClockInput = z.strictObject({ ...Ref, turns: z.int().min(1).max(MAX_ADVANCE_TURNS) });
export const SetClockModeInput = z.strictObject({ ...Ref, mode: z.enum(CLOCK_MODES) });
export const SetSeasonInput = z.strictObject({ ...Ref, season: SeasonSchema });
export const RollDiceInput = z.strictObject({
  ...Ref,
  notation: z.string().trim().min(2).max(20),
  label: Label.optional(),
  /** GM only: visible to GMs only. */
  hidden: z.boolean().default(false),
});
export const RollSaveInput = z.strictObject({
  ...Ref,
  characterId: z.uuid(),
  attribute: z.enum(ATTRIBUTES),
  mode: z.enum(['normal', 'advantage', 'disadvantage']).default('normal'),
  label: Label.optional(),
});
export const RollLuckInput = z.strictObject({
  ...Ref,
  chance: z.int().min(0).max(6),
  label: Label.optional(),
  hidden: z.boolean().default(false),
});
export const GmRollInput = z.strictObject({ ...Ref, hidden: z.boolean().default(true) });
export const LogQueryInput = z.strictObject({
  ...Ref,
  before: z.int().min(1).optional(),
  limit: z.int().min(1).max(100).default(40),
});

export const SaveRollDto = LogEntryDto.extend({ success: z.boolean(), used: z.int(), target: z.int() });

// ---------- Contract

const read = { UNAUTHORIZED: errors.UNAUTHORIZED, NOT_FOUND: errors.NOT_FOUND } as const;
const gm = { ...read, FORBIDDEN: errors.FORBIDDEN } as const;
const TRAVEL_RULE = {
  status: 422,
  message: 'The party can’t travel there',
  data: z.object({ rule: z.enum(['NO_PARTY', 'NOT_ADJACENT', 'NOT_ON_MAP']) }),
} as const;
const PartyDto = z.object({ q: z.int(), r: z.int() }).nullable();
export const TravelResultDto = z.object({
  state: PlayStateDto,
  prompts: z.array(ClockPromptDto),
  party: PartyDto,
  watches: z.int(),
  difficult: z.boolean(),
  /** TRAVEL-4: STR saves each mouse makes (one per Watch in poor weather). */
  poorWeatherSaves: z.int(),
  /** False when today's weather has not been rolled, so poor weather is unknown. */
  weatherKnown: z.boolean(),
});
export type TravelResultDto = z.infer<typeof TravelResultDto>;
const BAD_NOTATION = {
  status: 422,
  message: 'Cannot read that dice notation',
  data: z.object({ message: z.string() }),
} as const;

export const playContract = {
  state: oc.errors(read).input(PlayRefInput).output(PlayStateDto),
  placeParty: oc
    .errors({ ...gm, TRAVEL_RULE })
    .input(PlacePartyInput)
    .output(z.object({ party: PartyDto })),
  travel: oc
    .errors({ ...gm, TRAVEL_RULE })
    .input(TravelInput)
    .output(TravelResultDto),
  /** TRAVEL-3: spend a Watch foraging for d3 uses of rations. */
  forage: oc
    .errors(gm)
    .input(PlayRefInput)
    .output(z.object({ state: PlayStateDto, prompts: z.array(ClockPromptDto), rations: z.int() })),
  advance: oc
    .errors(gm)
    .input(AdvanceClockInput)
    .output(z.object({ state: PlayStateDto, prompts: z.array(ClockPromptDto) })),
  setMode: oc.errors(gm).input(SetClockModeInput).output(PlayStateDto),
  setSeason: oc.errors(gm).input(SetSeasonInput).output(PlayStateDto),
  rollWeather: oc
    .errors(gm)
    .input(PlayRefInput)
    .output(z.object({ state: PlayStateDto, entry: LogEntryDto })),
  roll: oc
    .errors({ ...gm, BAD_NOTATION })
    .input(RollDiceInput)
    .output(LogEntryDto),
  rollSave: oc.errors(gm).input(RollSaveInput).output(SaveRollDto),
  rollLuck: oc.errors(gm).input(RollLuckInput).output(LogEntryDto),
  rollReaction: oc.errors(gm).input(GmRollInput).output(LogEntryDto),
  rollEncounter: oc.errors(gm).input(GmRollInput).output(LogEntryDto),
  log: oc.errors(read).input(LogQueryInput).output(z.array(LogEntryDto)),
};
