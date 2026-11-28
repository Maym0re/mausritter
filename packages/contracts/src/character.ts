import { oc } from '@orpc/contract';
import { z } from 'zod';
import {
  ATTRIBUTES,
  CONDITION_KEYS,
  CreatureInfoSchema,
  GRIT_SLOT_IDS,
  InventoryDocumentSchema,
  ItemEntrySchema,
  MOUSE_STATUSES,
  MouseStateSchema,
  SLOT_IDS,
  ScoreSchema,
} from '@mausritter/rules';
import { CampaignIdSchema, UserIdSchema, errors } from './common';
import { IMAGE_TYPES } from './map-constants';

/** Portraits (docs/design/portraits.md): the browser crops and downscales; the server re-checks everything. */
export const PORTRAIT_LIMITS = { bytes: 512 * 1024, maxSide: 1600 } as const;

export const CharacterIdSchema = z.uuid();

const Ref = { campaignId: CampaignIdSchema, characterId: CharacterIdSchema };
const ShortText = z.string().trim().max(120);
const Name = z.string().trim().min(1).max(60);

// ---------- DTOs

export const CHARACTER_KINDS = ['mouse', 'hireling', 'npc'] as const;
const HirelingInfo = z
  .object({ type: z.string(), typeName: z.string(), wage: z.int() })
  .nullable()
  .describe('Present for hirelings: SRD type and wage per day in pips.');

export const CharacterSheetDto = z.object({
  id: CharacterIdSchema,
  campaignId: CampaignIdSchema,
  owner: z.object({ userId: UserIdSchema.nullable(), displayName: z.string().nullable() }),
  isYours: z.boolean(),
  canEdit: z.boolean(),
  kind: z.enum(CHARACTER_KINDS),
  employer: z.object({ id: CharacterIdSchema, name: z.string() }).nullable(),
  hireling: HirelingInfo,
  /** For creature sheets (kind = 'npc', GM only). */
  creature: CreatureInfoSchema.nullable(),
  name: z.string(),
  background: z.string().nullable(),
  birthsign: z.string().nullable(),
  disposition: z.string().nullable(),
  coat: z.string().nullable(),
  physicalDetail: z.string().nullable(),
  state: MouseStateSchema,
  hirelings: z.array(z.string()),
  notes: z.string(),
  /** Present only for GMs. */
  gmNotes: z.string().nullable(),
  /** Served by /api/assets to members who can see the character. */
  portraitUrl: z.string().nullable(),
  derived: z.object({
    encumbered: z.boolean(),
    requiredSlots: z.int(),
    capacity: z.int(),
    pipSlots: z.int(),
    gritCapacity: z.int(),
    armour: z.int(),
    nextLevelXp: z.int().nullable(),
    levelUpAvailable: z.boolean(),
  }),
  version: z.int(),
  updatedAt: z.iso.datetime({ offset: true }),
});
export type CharacterSheetDto = z.infer<typeof CharacterSheetDto>;

export const CharacterSummaryDto = z.object({
  id: CharacterIdSchema,
  name: z.string(),
  ownerName: z.string().nullable(),
  isYours: z.boolean(),
  kind: z.enum(CHARACTER_KINDS),
  employerId: CharacterIdSchema.nullable(),
  hireling: HirelingInfo,
  creature: CreatureInfoSchema.nullable(),
  status: z.enum(MOUSE_STATUSES),
  level: z.int(),
  hp: ScoreSchema,
  attributes: z.object({ str: ScoreSchema, dex: ScoreSchema, wil: ScoreSchema }),
  encumbered: z.boolean(),
  /** Condition keys, so clients can name them in their language; `label` is set for custom conditions. */
  conditions: z.array(z.object({ key: z.enum(CONDITION_KEYS), label: z.string().nullable() })),
  portraitUrl: z.string().nullable(),
  version: z.int(),
});
export type CharacterSummaryDto = z.infer<typeof CharacterSummaryDto>;

// ---------- Inputs

export const CreateCharacterInput = z.strictObject({
  campaignId: CampaignIdSchema,
  name: Name,
  background: ShortText.nullable().default(null),
  birthsign: ShortText.nullable().default(null),
  disposition: ShortText.nullable().default(null),
  coat: ShortText.nullable().default(null),
  physicalDetail: ShortText.nullable().default(null),
  state: MouseStateSchema,
  hirelings: z.array(z.string().trim().min(1).max(60)).max(6).default([]),
});

export const UpdateCharacterDetailsInput = z.strictObject({
  ...Ref,
  expectedVersion: z.int().min(0),
  name: Name.optional(),
  background: ShortText.nullable().optional(),
  birthsign: ShortText.nullable().optional(),
  disposition: ShortText.nullable().optional(),
  coat: ShortText.nullable().optional(),
  physicalDetail: ShortText.nullable().optional(),
  hirelings: z.array(z.string().trim().min(1).max(60)).max(6).optional(),
  notes: z.string().max(5000).optional(),
  gmNotes: z.string().max(5000).optional(),
});

export const SetCharacterStatsInput = z.strictObject({
  ...Ref,
  expectedVersion: z.int().min(0),
  attributes: z.strictObject({ str: ScoreSchema, dex: ScoreSchema, wil: ScoreSchema }).optional(),
  hp: ScoreSchema.optional(),
  pips: z.int().min(0).max(1_000_000).optional(),
  xp: z.int().min(0).max(10_000_000).optional(),
  level: z.int().min(1).max(20).optional(),
  status: z.enum(MOUSE_STATUSES).optional(),
});

export const ApplyDamageInput = z.strictObject({
  ...Ref,
  amount: z.int().min(0).max(100),
  useArmour: z.boolean().default(true),
});
export const ResolveStrSaveInput = z.strictObject({ ...Ref, passed: z.boolean() });
export const RestInput = z.strictObject({
  ...Ref,
  kind: z.enum(['short', 'long', 'full']),
  attribute: z.enum(ATTRIBUTES).optional(),
});

const AnySlotIdSchema = z.enum([...SLOT_IDS, ...GRIT_SLOT_IDS]);
export const NewItemSchema = ItemEntrySchema.omit({ id: true, slots: true, usage: true }).extend({
  usage: z.int().min(0).max(6).default(0),
});
export const NewConditionSchema = z.strictObject({
  kind: z.literal('condition'),
  conditionKey: z.enum(CONDITION_KEYS),
  label: z.string().trim().min(1).max(40).optional(),
  notes: z.string().trim().max(300).optional(),
});
export const AddEntryInput = z.strictObject({
  ...Ref,
  entry: z.discriminatedUnion('kind', [NewItemSchema, NewConditionSchema]),
  slots: z.array(AnySlotIdSchema).max(2).default([]),
});
export const MoveEntryInput = z.strictObject({
  ...Ref,
  entryId: z.string().min(1).max(40),
  to: z.array(AnySlotIdSchema).max(2),
});
export const RemoveEntryInput = z.strictObject({ ...Ref, entryId: z.string().min(1).max(40) });
/** INV-GIVE-1: hand an item to another character of the campaign. */
export const GiveEntryInput = z.strictObject({
  ...Ref,
  entryId: z.string().min(1).max(40),
  toCharacterId: CharacterIdSchema,
});
export const MarkUsageInput = z.strictObject({
  ...Ref,
  entryId: z.string().min(1).max(40),
  delta: z.int().min(-6).max(6),
});
const EntryId = z.string().min(1).max(40);
const D6 = z.int().min(1).max(6);
/** MAGIC-1…5. `dice`: physical dice for the power roll (length = power); otherwise the server rolls. */
export const CastSpellInput = z.strictObject({
  ...Ref,
  entryId: EntryId,
  power: z.int().min(1).max(6),
  dice: z.array(D6).min(1).max(6).optional(),
});
export const ResolveMiscastInput = z.strictObject({ ...Ref, passed: z.boolean() });
export const RechargeSpellInput = z.strictObject({ ...Ref, entryId: EntryId });
/** MAGIC-7. `spellKey: null` rolls 2d8 on the SRD list of spells. */
export const AddSpellInput = z.strictObject({ ...Ref, spellKey: z.string().min(1).max(60).nullable() });
/** HIRE-1: `characterId` is the employing mouse. `physicalSave` reports a WIL save rolled at the table. */
export const RecruitHirelingsInput = z.strictObject({
  ...Ref,
  type: z.string().min(1).max(40),
  method: z.enum(['pay', 'save']),
  physicalSave: z.boolean().optional(),
  want: z.int().min(1).max(6),
});
/** HIRE-4 and HIRE-6: `characterId` is the hireling; the employer pays. */
export const PayWagesInput = z.strictObject({ ...Ref, days: z.int().min(1).max(365) });
export const GiveShareInput = z.strictObject({ ...Ref, pips: z.int().min(1).max(1_000_000) });
/** BEAST-1/3: a creature sheet from the bestiary (optionally rolling its variant), or a custom one (GM only). */
export const CreateCreatureInput = z.strictObject({
  campaignId: CampaignIdSchema,
  creatureKey: z.string().min(1).max(40).nullable(),
  name: Name.optional(),
  rollVariant: z.boolean().default(false),
  custom: z
    .strictObject({
      kind: Name,
      hp: z.int().min(1).max(100),
      str: z.int().min(1).max(30),
      dex: z.int().min(1).max(30),
      wil: z.int().min(1).max(30),
      armour: z.int().min(0).max(5),
      attacks: z.string().trim().max(200).optional(),
    })
    .optional(),
});
export const CharacterRefInput = z.strictObject(Ref);
export const SetPortraitInput = z.strictObject({
  ...Ref,
  file: z
    .file()
    .max(PORTRAIT_LIMITS.bytes)
    .mime([...IMAGE_TYPES]),
});
export const CampaignCharactersInput = z.strictObject({ campaignId: CampaignIdSchema });

export const DamageResultDto = z.object({
  sheet: CharacterSheetDto,
  outcome: z.object({
    prevented: z.int(),
    hpLost: z.int(),
    strLost: z.int(),
    needsStrSave: z.boolean(),
    died: z.boolean(),
  }),
});
export const CastResultDto = z.object({
  sheet: CharacterSheetDto,
  outcome: z.object({
    spellName: z.string(),
    spellKey: z.string().nullable(),
    power: z.int(),
    dice: z.array(z.int()),
    sum: z.int(),
    marked: z.int(),
    depleted: z.boolean(),
    sixes: z.int(),
    wilDamageDice: z.array(z.int()),
    wilLost: z.int(),
    needsWilSave: z.boolean(),
    drained: z.boolean(),
    effect: z.string().nullable(),
  }),
});
export type CastResultDto = z.infer<typeof CastResultDto>;
export const AddSpellResultDto = z.object({
  sheet: CharacterSheetDto,
  spell: z.object({ key: z.string(), name: z.string() }),
  roll: z.int().nullable(),
});
export const RecruitResultDto = z.object({
  employer: CharacterSheetDto,
  outcome: z.object({
    typeName: z.string(),
    method: z.enum(['pay', 'save']),
    paid: z.int(),
    saveRoll: z.int().nullable(),
    success: z.boolean(),
    available: z.int().nullable(),
    hired: z.array(z.object({ id: CharacterIdSchema, name: z.string() })),
  }),
});
export const HirelingPaymentDto = z.object({ hireling: CharacterSheetDto, paid: z.int(), xp: z.int() });
export const RestResultDto = z.object({
  sheet: CharacterSheetDto,
  roll: z.int().nullable(),
  restored: z.int(),
});

// ---------- Contract

const RULE_VIOLATION = {
  status: 422,
  message: 'That move breaks a rule',
  data: z.object({ rule: z.string(), details: z.record(z.string(), z.unknown()).optional() }),
} as const;

const readErrors = { UNAUTHORIZED: errors.UNAUTHORIZED, NOT_FOUND: errors.NOT_FOUND } as const;
const writeErrors = { ...readErrors, FORBIDDEN: errors.FORBIDDEN, RULE_VIOLATION } as const;
const versionedErrors = { ...writeErrors, VERSION_CONFLICT: errors.VERSION_CONFLICT } as const;

const PORTRAIT_RULE = {
  status: 422,
  message: 'That image can’t be used as a portrait',
  data: z.object({ rule: z.enum(['BAD_IMAGE']) }),
} as const;

export const characterContract = {
  list: oc.errors(readErrors).input(CampaignCharactersInput).output(z.array(CharacterSummaryDto)),
  get: oc.errors(readErrors).input(CharacterRefInput).output(CharacterSheetDto),
  setPortrait: oc
    .errors({ ...writeErrors, PORTRAIT_RULE })
    .input(SetPortraitInput)
    .output(CharacterSheetDto),
  removePortrait: oc.errors(writeErrors).input(CharacterRefInput).output(CharacterSheetDto),
  create: oc.errors(writeErrors).input(CreateCharacterInput).output(CharacterSheetDto),
  updateDetails: oc.errors(versionedErrors).input(UpdateCharacterDetailsInput).output(CharacterSheetDto),
  setStats: oc.errors(versionedErrors).input(SetCharacterStatsInput).output(CharacterSheetDto),
  applyDamage: oc.errors(writeErrors).input(ApplyDamageInput).output(DamageResultDto),
  resolveStrSave: oc.errors(writeErrors).input(ResolveStrSaveInput).output(CharacterSheetDto),
  rest: oc.errors(writeErrors).input(RestInput).output(RestResultDto),
  addEntry: oc.errors(writeErrors).input(AddEntryInput).output(CharacterSheetDto),
  moveEntry: oc.errors(writeErrors).input(MoveEntryInput).output(CharacterSheetDto),
  removeEntry: oc.errors(writeErrors).input(RemoveEntryInput).output(CharacterSheetDto),
  giveEntry: oc.errors(writeErrors).input(GiveEntryInput).output(CharacterSheetDto),
  markUsage: oc.errors(writeErrors).input(MarkUsageInput).output(CharacterSheetDto),
  castSpell: oc.errors(writeErrors).input(CastSpellInput).output(CastResultDto),
  resolveMiscast: oc.errors(writeErrors).input(ResolveMiscastInput).output(CharacterSheetDto),
  rechargeSpell: oc.errors(writeErrors).input(RechargeSpellInput).output(CharacterSheetDto),
  addSpell: oc.errors(writeErrors).input(AddSpellInput).output(AddSpellResultDto),
  recruitHirelings: oc.errors(writeErrors).input(RecruitHirelingsInput).output(RecruitResultDto),
  createCreature: oc.errors(writeErrors).input(CreateCreatureInput).output(CharacterSheetDto),
  payWages: oc.errors(writeErrors).input(PayWagesInput).output(HirelingPaymentDto),
  giveShare: oc.errors(writeErrors).input(GiveShareInput).output(HirelingPaymentDto),
  delete: oc
    .errors(writeErrors)
    .input(CharacterRefInput)
    .output(z.object({ ok: z.literal(true) })),
};

export { InventoryDocumentSchema };
