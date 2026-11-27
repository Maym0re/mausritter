import { oc } from '@orpc/contract';
import { z } from 'zod';
import { CampaignIdSchema, UserIdSchema, errors } from './common';

/**
 * Notes and handouts (B-052). Readers by visibility:
 * private = author only · gm = author + GMs · members = author + listed members + GMs · party = everyone.
 */
export const NOTE_VISIBILITIES = ['private', 'gm', 'members', 'party'] as const;
export const NoteVisibilitySchema = z.enum(NOTE_VISIBILITIES);
export type NoteVisibility = z.infer<typeof NoteVisibilitySchema>;

const Coord = z.int().min(-200).max(200);
export const NoteLinkInput = z
  .discriminatedUnion('type', [
    z.strictObject({ type: z.literal('hex'), q: Coord, r: Coord }),
    z.strictObject({ type: z.literal('settlement'), settlementId: z.uuid() }),
  ])
  .nullable();

const Title = z.string().trim().min(1).max(120);
const Body = z.string().max(20_000);
const MemberIds = z.array(UserIdSchema).max(20);

// ---------- DTO

export const NoteDto = z.object({
  id: z.uuid(),
  title: z.string(),
  body: z.string(),
  visibility: NoteVisibilitySchema,
  /** Who a `members` note is shared with (besides its author and the GMs). */
  members: z.array(z.object({ userId: UserIdSchema, displayName: z.string() })),
  author: z.object({ userId: UserIdSchema.nullable(), displayName: z.string().nullable() }),
  isYours: z.boolean(),
  canEdit: z.boolean(),
  canDelete: z.boolean(),
  /** Null for players when the linked hex (or the settlement's hex) is not revealed to them. */
  link: z
    .discriminatedUnion('type', [
      z.object({ type: z.literal('hex'), q: z.int(), r: z.int(), label: z.string() }),
      z.object({ type: z.literal('settlement'), settlementId: z.uuid(), label: z.string() }),
    ])
    .nullable(),
  version: z.int(),
  createdAt: z.iso.datetime({ offset: true }),
  updatedAt: z.iso.datetime({ offset: true }),
});
export type NoteDto = z.infer<typeof NoteDto>;

// ---------- Inputs

export const ListNotesInput = z.strictObject({
  campaignId: CampaignIdSchema,
  /** Only notes linked to this hex. */
  hex: z.strictObject({ q: Coord, r: Coord }).optional(),
});
export const CreateNoteInput = z.strictObject({
  campaignId: CampaignIdSchema,
  title: Title,
  body: Body.default(''),
  visibility: NoteVisibilitySchema,
  memberIds: MemberIds.default([]),
  link: NoteLinkInput.default(null),
});
export const UpdateNoteInput = z.strictObject({
  campaignId: CampaignIdSchema,
  noteId: z.uuid(),
  expectedVersion: z.int().min(0),
  title: Title.optional(),
  body: Body.optional(),
  visibility: NoteVisibilitySchema.optional(),
  memberIds: MemberIds.optional(),
  link: NoteLinkInput.optional(),
});
export const NoteRefInput = z.strictObject({ campaignId: CampaignIdSchema, noteId: z.uuid() });

// ---------- Contract

const NOTE_RULE = {
  status: 422,
  message: 'That note can’t be saved like this',
  data: z.object({ rule: z.enum(['MEMBERS_REQUIRED', 'NOT_A_MEMBER', 'LINK_NOT_FOUND']) }),
} as const;
const read = { UNAUTHORIZED: errors.UNAUTHORIZED, NOT_FOUND: errors.NOT_FOUND } as const;
const write = { ...read, FORBIDDEN: errors.FORBIDDEN, NOTE_RULE } as const;

export const notesContract = {
  list: oc.errors(read).input(ListNotesInput).output(z.array(NoteDto)),
  create: oc.errors(write).input(CreateNoteInput).output(NoteDto),
  update: oc
    .errors({ ...write, VERSION_CONFLICT: errors.VERSION_CONFLICT })
    .input(UpdateNoteInput)
    .output(NoteDto),
  delete: oc
    .errors(write)
    .input(NoteRefInput)
    .output(z.object({ ok: z.literal(true) })),
};
