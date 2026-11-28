import { oc } from '@orpc/contract';
import { z } from 'zod';
import { GOAL_MARKS, INTERFERENCE_MAX } from '@mausritter/rules';
import { CampaignIdSchema, errors } from './common';
import { LogEntryDto } from './play';

/** Factions (B-065, docs/rules/factions.md): the major powers of the hexcrawl. GM only. */

export const MAX_FACTIONS_PER_CAMPAIGN = 12;
export const MAX_FACTION_RESOURCES = 12;
export const MAX_FACTION_GOALS = 8;

const Name = z.string().trim().min(1).max(80);
const ItemId = z.string().min(1).max(64);
const FactionRef = { campaignId: CampaignIdSchema, factionId: z.uuid() };

export const FactionResourceDto = z.object({ id: z.string(), name: z.string() });
export const FactionGoalDto = z.object({
  id: z.string(),
  name: z.string(),
  marks: z.int(),
  progress: z.int(),
  complete: z.boolean(),
});
export const FactionDto = z.object({
  id: z.uuid(),
  name: z.string(),
  notes: z.string(),
  resources: z.array(FactionResourceDto),
  /** In order: the first goal that is not complete is the one the faction works on (FAC-3). */
  goals: z.array(FactionGoalDto),
  currentGoalId: z.string().nullable(),
  /** FAC-2 */
  canFieldWarband: z.boolean(),
  version: z.int(),
  updatedAt: z.iso.datetime({ offset: true }),
});
export type FactionDto = z.infer<typeof FactionDto>;

export const ListFactionsInput = z.strictObject({ campaignId: CampaignIdSchema });
export const CreateFactionInput = z.strictObject({
  campaignId: CampaignIdSchema,
  name: Name,
  /** Copy the resources and goals of an SRD example faction (srd.EXAMPLE_FACTIONS key). */
  example: z.string().max(40).optional(),
});
export const UpdateFactionInput = z.strictObject({
  ...FactionRef,
  expectedVersion: z.int().min(0),
  name: Name.optional(),
  notes: z.string().max(4000).optional(),
  /** The whole list, in order; items without an id are new. */
  resources: z
    .array(z.strictObject({ id: ItemId.optional(), name: z.string().trim().min(1).max(120) }))
    .max(MAX_FACTION_RESOURCES)
    .optional(),
  goals: z
    .array(
      z.strictObject({
        id: ItemId.optional(),
        name: z.string().trim().min(1).max(160),
        marks: z.int().min(GOAL_MARKS.min).max(GOAL_MARKS.max),
        progress: z.int().min(0).max(GOAL_MARKS.max).default(0),
      }),
    )
    .max(MAX_FACTION_GOALS)
    .optional(),
});
export const FactionRefInput = z.strictObject(FactionRef);
/** FAC-3: roll for the faction's current goal between sessions. */
export const AdvanceFactionInput = z.strictObject({
  ...FactionRef,
  relevantResourceIds: z.array(ItemId).max(MAX_FACTION_RESOURCES).default([]),
  /** A rival faction the goal targets, and which of its resources are relevant. */
  rival: z
    .strictObject({
      factionId: z.uuid(),
      resourceIds: z.array(ItemId).max(MAX_FACTION_RESOURCES).default([]),
    })
    .optional(),
});
/** FAC-5: the players helped (positive) or interfered (negative). */
export const InterfereInput = z.strictObject({
  ...FactionRef,
  goalId: ItemId,
  amount: z
    .int()
    .min(-INTERFERENCE_MAX)
    .max(INTERFERENCE_MAX)
    .refine((n) => n !== 0, 'Mark or erase at least one'),
  note: z.string().trim().max(200).optional(),
});

export const FACTION_RULES = [
  'TOO_MANY_FACTIONS',
  'UNKNOWN_EXAMPLE',
  'PROGRESS_OVER_MARKS',
  'NO_CURRENT_GOAL',
  'UNKNOWN_GOAL',
  'UNKNOWN_RESOURCE',
  'RIVAL_IS_SELF',
] as const;
const FACTION_RULE = {
  status: 422,
  message: 'That breaks a faction rule',
  data: z.object({ rule: z.enum(FACTION_RULES) }),
} as const;
const gm = {
  UNAUTHORIZED: errors.UNAUTHORIZED,
  NOT_FOUND: errors.NOT_FOUND,
  FORBIDDEN: errors.FORBIDDEN,
} as const;

export const GoalRollDto = z.object({
  roll: z.int(),
  bonus: z.int(),
  penalty: z.int(),
  total: z.int(),
  marks: z.int(),
});

export const factionsContract = {
  list: oc.errors(gm).input(ListFactionsInput).output(z.array(FactionDto)),
  create: oc
    .errors({ ...gm, FACTION_RULE })
    .input(CreateFactionInput)
    .output(FactionDto),
  update: oc
    .errors({ ...gm, FACTION_RULE, VERSION_CONFLICT: errors.VERSION_CONFLICT })
    .input(UpdateFactionInput)
    .output(FactionDto),
  delete: oc
    .errors(gm)
    .input(FactionRefInput)
    .output(z.object({ ok: z.literal(true) })),
  /** Server-rolled; written to the GM's log. `completed` asks for a new resource (FAC-4). */
  advance: oc
    .errors({ ...gm, FACTION_RULE })
    .input(AdvanceFactionInput)
    .output(
      z.object({
        faction: FactionDto,
        goalId: z.string(),
        roll: GoalRollDto,
        completed: z.boolean(),
        log: LogEntryDto,
      }),
    ),
  interfere: oc
    .errors({ ...gm, FACTION_RULE })
    .input(InterfereInput)
    .output(z.object({ faction: FactionDto, completed: z.boolean(), log: LogEntryDto })),
};
