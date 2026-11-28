import { oc } from '@orpc/contract';
import { z } from 'zod';
import { CampaignIdSchema, errors } from './common';

/** The pip purse, its ledger and bank accounts (docs/rules/purse.md). */

export const PIP_ENTRY_KINDS = [
  'start',
  'earn',
  'spend',
  'give',
  'receive',
  'selfless',
  'deposit',
  'withdraw',
  'wages',
  'share',
  'share-received',
  'recruit',
  'adjust',
] as const;
export type PipEntryKind = (typeof PIP_ENTRY_KINDS)[number];

export const PipEntryDto = z.object({
  id: z.int(),
  at: z.iso.datetime({ offset: true }),
  kind: z.enum(PIP_ENTRY_KINDS),
  /** Change to the purse; negative when pips left it. */
  delta: z.int(),
  purseAfter: z.int(),
  bankDelta: z.int(),
  bankLabel: z.string().nullable(),
  fee: z.int(),
  xp: z.int(),
  /** The other character in a gift, wage or share. */
  otherName: z.string().nullable(),
  note: z.string(),
  actorName: z.string().nullable(),
});
export type PipEntryDto = z.infer<typeof PipEntryDto>;

export const BankAccountDto = z.object({
  id: z.uuid(),
  label: z.string(),
  settlementId: z.uuid().nullable(),
  pips: z.int(),
});
export type BankAccountDto = z.infer<typeof BankAccountDto>;

export const PurseDto = z.object({
  characterId: z.uuid(),
  pips: z.int(),
  /** The viewer may use the purse: the character's player or a GM. */
  canEdit: z.boolean(),
  accounts: z.array(BankAccountDto),
  /** Newest first. */
  entries: z.array(PipEntryDto),
  hasMore: z.boolean(),
});
export type PurseDto = z.infer<typeof PurseDto>;

const Ref = { campaignId: CampaignIdSchema, characterId: z.uuid() };
const Amount = z.int().min(1).max(1_000_000);
const Note = z.string().trim().max(200).default('');

export const PurseRefInput = z.strictObject({
  ...Ref,
  /** Ledger lines older than this id (paging back). */
  before: z.int().min(1).optional(),
  limit: z.int().min(1).max(100).default(20),
});
export const EarnSpendInput = z.strictObject({
  ...Ref,
  kind: z.enum(['earn', 'spend']),
  amount: Amount,
  note: Note,
});
export const GivePipsInput = z.strictObject({ ...Ref, toCharacterId: z.uuid(), amount: Amount, note: Note });
export const SelflessInput = z.strictObject({ ...Ref, amount: Amount, note: Note });
export const DepositInput = z.strictObject({ ...Ref, settlementId: z.uuid(), amount: Amount });
export const WithdrawInput = z.strictObject({ ...Ref, accountId: z.uuid(), amount: Amount });

export const PURSE_RULE = {
  status: 422,
  message: 'That pip change is not possible',
  data: z.object({
    rule: z.enum(['NOT_ENOUGH_PIPS', 'NOT_ENOUGH_IN_BANK', 'SAME_CHARACTER', 'BAD_AMOUNT']),
    needed: z.int().optional(),
    have: z.int().optional(),
  }),
} as const;

const read = { UNAUTHORIZED: errors.UNAUTHORIZED, NOT_FOUND: errors.NOT_FOUND } as const;
const write = { ...read, FORBIDDEN: errors.FORBIDDEN, PURSE_RULE } as const;

export const purseContract = {
  get: oc.errors(read).input(PurseRefInput).output(PurseDto),
  earnSpend: oc.errors(write).input(EarnSpendInput).output(PurseDto),
  give: oc.errors(write).input(GivePipsInput).output(PurseDto),
  /** ADV-4: spend for the whole community, 1 XP per 10 pips. */
  selfless: oc.errors(write).input(SelflessInput).output(PurseDto),
  /** BANK-1 */
  deposit: oc.errors(write).input(DepositInput).output(PurseDto),
  /** BANK-2: 1% fee on retrieval. */
  withdraw: oc.errors(write).input(WithdrawInput).output(PurseDto),
};
