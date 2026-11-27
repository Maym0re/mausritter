import { z } from 'zod';
import { InventoryDocumentSchema, type InventoryDocument } from '../inventory/model';

export const ATTRIBUTES = ['str', 'dex', 'wil'] as const;
export type Attribute = (typeof ATTRIBUTES)[number];

/** Current and maximum are both tracked: damage lowers current, full rest restores to max. */
export const ScoreSchema = z
  .strictObject({ current: z.int().min(0).max(30), max: z.int().min(0).max(30) })
  .refine((s) => s.current <= s.max, { message: 'current cannot exceed max' });
export type Score = z.infer<typeof ScoreSchema>;

export const MOUSE_STATUSES = ['active', 'incapacitated', 'dead'] as const;
export type MouseStatus = (typeof MOUSE_STATUSES)[number];

/** The rule-relevant part of a mouse. Persistence and display fields live elsewhere. */
export const MouseStateSchema = z.strictObject({
  attributes: z.strictObject({ str: ScoreSchema, dex: ScoreSchema, wil: ScoreSchema }),
  hp: ScoreSchema,
  pips: z.int().min(0).max(1_000_000),
  xp: z.int().min(0).max(10_000_000),
  level: z.int().min(1).max(20),
  status: z.enum(MOUSE_STATUSES),
  inventory: InventoryDocumentSchema,
});
export type MouseState = {
  attributes: Record<Attribute, Score>;
  hp: Score;
  pips: number;
  xp: number;
  level: number;
  status: MouseStatus;
  inventory: InventoryDocument;
};

export const score = (value: number): Score => ({ current: value, max: value });
