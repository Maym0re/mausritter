import type { Member } from '../campaigns/policy';

/**
 * Characters: everyone at the table can see every sheet (paper sheets are visible too, Q-P5);
 * the owner and GMs can change it; GM notes are GM-only.
 */
export const canCharacter = {
  /** Creature sheets (kind = 'npc') are GM prep: players never see them. */
  view: (m: Member | null, row?: { kind: string }): m is Member =>
    m !== null && (row?.kind !== 'npc' || m.role === 'gm'),
  create: (m: Member | null): m is Member => m !== null,
  edit: (m: Member | null, row: { ownerUserId: string | null }) =>
    m?.role === 'gm' || (m !== null && row.ownerUserId === m.userId),
  viewGmNotes: (m: Member | null) => m?.role === 'gm',
  editGmNotes: (m: Member | null) => m?.role === 'gm',
} as const;
