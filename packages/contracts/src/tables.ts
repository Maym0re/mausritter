import { oc } from '@orpc/contract';
import { z } from 'zod';
import { CUSTOM_TABLE_DICE, CUSTOM_TABLE_KINDS, CustomTableEntrySchema } from '@mausritter/rules';
import { CampaignIdSchema, errors } from './common';
import { LogEntryDto } from './play';

/** Custom roll tables (B-055): the GM's own tables, rolled into the campaign log. */

export const CustomTableDieSchema = z.enum(CUSTOM_TABLE_DICE);
export const CustomTableKindSchema = z.enum(CUSTOM_TABLE_KINDS);
const Name = z.string().trim().min(1).max(80);
const Entries = z.array(CustomTableEntrySchema).min(4).max(20);
const TableRef = { campaignId: CampaignIdSchema, tableId: z.uuid() };

export const CustomTableDto = z.object({
  id: z.uuid(),
  name: z.string(),
  kind: CustomTableKindSchema,
  die: CustomTableDieSchema,
  entries: z.array(z.string()),
  version: z.int(),
  updatedAt: z.iso.datetime({ offset: true }),
});
export type CustomTableDto = z.infer<typeof CustomTableDto>;

export const ListTablesInput = z.strictObject({ campaignId: CampaignIdSchema });
export const CreateTableInput = z.strictObject({
  campaignId: CampaignIdSchema,
  name: Name,
  kind: CustomTableKindSchema.default('other'),
  die: CustomTableDieSchema.default('d6'),
  /** Optional; padded or cut to the die's faces. */
  entries: z.array(CustomTableEntrySchema).max(20).default([]),
});
export const UpdateTableInput = z.strictObject({
  ...TableRef,
  expectedVersion: z.int().min(0),
  name: Name.optional(),
  kind: CustomTableKindSchema.optional(),
  /** Changing the die keeps entries in order, padding or cutting to the new number of faces. */
  die: CustomTableDieSchema.optional(),
  /** Must have one entry per face of the (new) die. */
  entries: Entries.optional(),
});
export const TableRefInput = z.strictObject(TableRef);
export const RollTableInput = z.strictObject({ ...TableRef, hidden: z.boolean().default(false) });

const TABLE_RULE = {
  status: 422,
  message: 'That table needs one entry per face of its die',
  data: z.object({ rule: z.enum(['ENTRIES_DO_NOT_MATCH_DIE', 'TOO_MANY_TABLES']) }),
} as const;
const gm = {
  UNAUTHORIZED: errors.UNAUTHORIZED,
  NOT_FOUND: errors.NOT_FOUND,
  FORBIDDEN: errors.FORBIDDEN,
} as const;

export const tablesContract = {
  list: oc.errors(gm).input(ListTablesInput).output(z.array(CustomTableDto)),
  create: oc
    .errors({ ...gm, TABLE_RULE })
    .input(CreateTableInput)
    .output(CustomTableDto),
  update: oc
    .errors({ ...gm, TABLE_RULE, VERSION_CONFLICT: errors.VERSION_CONFLICT })
    .input(UpdateTableInput)
    .output(CustomTableDto),
  delete: oc
    .errors(gm)
    .input(TableRefInput)
    .output(z.object({ ok: z.literal(true) })),
  /** Server-rolled; written to the log for everyone, or as a hidden GM roll. */
  roll: oc
    .errors(gm)
    .input(RollTableInput)
    .output(z.object({ roll: z.int(), entry: z.string(), log: LogEntryDto })),
};
