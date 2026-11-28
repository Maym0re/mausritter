import { oc } from '@orpc/contract';
import { z } from 'zod';
import { CampaignIdSchema, errors } from './common';

/** Numbered game sessions with a recap the GM can share (B-063). */

export const SessionDto = z.object({
  id: z.uuid(),
  number: z.int(),
  title: z.string(),
  startedAt: z.iso.datetime({ offset: true }),
  endedAt: z.iso.datetime({ offset: true }).nullable(),
  /** Game time covered, e.g. "Day 1, Morning Watch → Day 2, Evening Watch (6 Watches)"; null while open. */
  gameTime: z.string().nullable(),
  /** Null for players until the GM shares it. */
  recap: z.string().nullable(),
  shared: z.boolean(),
  version: z.int(),
});
export type SessionDto = z.infer<typeof SessionDto>;

const Ref = { campaignId: CampaignIdSchema };
const SessionRef = { ...Ref, sessionId: z.uuid() };
export const ListSessionsInput = z.strictObject(Ref);
export const StartSessionInput = z.strictObject({ ...Ref, title: z.string().trim().max(120).default('') });
export const EndSessionInput = z.strictObject(Ref);
export const UpdateSessionInput = z.strictObject({
  ...SessionRef,
  expectedVersion: z.int().min(0),
  title: z.string().trim().max(120).optional(),
  recap: z.string().max(20_000).optional(),
  shared: z.boolean().optional(),
});
export const SessionRefInput = z.strictObject(SessionRef);

const SESSION_RULE = {
  status: 409,
  message: 'That is not possible with the current session',
  data: z.object({ rule: z.enum(['SESSION_OPEN', 'NO_OPEN_SESSION', 'NOT_ENDED']) }),
} as const;
const read = { UNAUTHORIZED: errors.UNAUTHORIZED, NOT_FOUND: errors.NOT_FOUND } as const;
const gm = { ...read, FORBIDDEN: errors.FORBIDDEN, SESSION_RULE } as const;

export const sessionsContract = {
  list: oc.errors(read).input(ListSessionsInput).output(z.array(SessionDto)),
  start: oc.errors(gm).input(StartSessionInput).output(SessionDto),
  /** Ends the open session and writes a recap draft from its public log entries. */
  end: oc.errors(gm).input(EndSessionInput).output(SessionDto),
  update: oc
    .errors({ ...gm, VERSION_CONFLICT: errors.VERSION_CONFLICT })
    .input(UpdateSessionInput)
    .output(SessionDto),
  /** Rewrites the recap draft from the log (replaces the current text). */
  regenerateRecap: oc.errors(gm).input(SessionRefInput).output(SessionDto),
};
