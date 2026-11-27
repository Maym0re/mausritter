import { oc } from '@orpc/contract';
import { z } from 'zod';
import { CampaignIdSchema, errors } from './common';
import { LogEntryDto } from './play';

/** Quick generators (B-056): GM-only, rolled on the server, logged (hidden unless shared). */

export const GeneratorInput = z.discriminatedUnion('kind', [
  z.strictObject({ kind: z.literal('npc') }),
  z.strictObject({ kind: z.literal('seed'), mode: z.enum(['across', 'mixed']).default('across') }),
  z.strictObject({ kind: z.literal('reaction') }),
  z.strictObject({
    kind: z.literal('morale'),
    wil: z.int().min(0).max(20),
    advantage: z.boolean().default(false),
  }),
  z.strictObject({ kind: z.literal('treasure'), bonuses: z.int().min(0).max(4).default(0) }),
  z.strictObject({ kind: z.literal('sword') }),
  z.strictObject({ kind: z.literal('spell') }),
  z.strictObject({ kind: z.literal('tavern') }),
  z.strictObject({ kind: z.literal('settlement') }),
]);
export type GeneratorInput = z.input<typeof GeneratorInput>;
/** A generator request after validation (defaults applied). */
export type GeneratorSpec = z.output<typeof GeneratorInput>;
export const GENERATOR_KINDS = [
  'npc',
  'seed',
  'reaction',
  'morale',
  'treasure',
  'sword',
  'spell',
  'tavern',
  'settlement',
] as const;

export const RollGeneratorInput = z.strictObject({
  campaignId: CampaignIdSchema,
  generator: GeneratorInput,
  /** Share the result in the campaign log; otherwise it is a hidden GM entry. */
  share: z.boolean().default(false),
});

export const GeneratedDto = z.object({
  kind: z.enum(GENERATOR_KINDS),
  title: z.string(),
  lines: z.array(z.object({ label: z.string(), value: z.string() })),
  /** Plain text of the result, e.g. to save as a note. */
  text: z.string(),
  log: LogEntryDto,
});
export type GeneratedDto = z.infer<typeof GeneratedDto>;

export const generatorsContract = {
  roll: oc
    .errors({ UNAUTHORIZED: errors.UNAUTHORIZED, NOT_FOUND: errors.NOT_FOUND, FORBIDDEN: errors.FORBIDDEN })
    .input(RollGeneratorInput)
    .output(GeneratedDto),
};
