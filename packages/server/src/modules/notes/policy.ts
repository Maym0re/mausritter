import type { NoteVisibility } from '@mausritter/contracts';
import type { Member } from '../campaigns/policy';

/** The fields of a note that decide who may see and change it. */
export type NoteAccess = {
  readonly authorUserId: string | null;
  readonly visibility: NoteVisibility;
  /** Listed readers of a `members` note. */
  readonly readers: readonly string[];
  /** Whether the author is (still) a GM of the campaign. */
  readonly authorIsGm: boolean;
};

/**
 * Readers by visibility: private = author only (not even GMs); gm = author + GMs;
 * members = author + listed members + GMs; party = everyone at the table.
 */
export function canRead(note: NoteAccess, member: Member): boolean {
  const isAuthor = note.authorUserId === member.userId;
  const isGm = member.role === 'gm';
  switch (note.visibility) {
    case 'private':
      return isAuthor;
    case 'gm':
      return isAuthor || isGm;
    case 'members':
      return isAuthor || isGm || note.readers.includes(member.userId);
    case 'party':
      return true;
  }
}

/** Authors edit their notes; GMs also edit notes written by GMs (shared handouts) or by former members. */
export function canEdit(note: NoteAccess, member: Member): boolean {
  if (!canRead(note, member)) return false;
  if (note.authorUserId === member.userId) return true;
  return member.role === 'gm' && (note.authorIsGm || note.authorUserId === null);
}

/** GMs may also delete any note they can read (table moderation). */
export function canDelete(note: NoteAccess, member: Member): boolean {
  return canEdit(note, member) || (member.role === 'gm' && canRead(note, member));
}

/** Which realtime channel hears about a change. Private notes notify no one but the author's own response. */
export function audienceOf(visibility: NoteVisibility): 'all' | 'gm' | null {
  return visibility === 'private' ? null : visibility === 'gm' ? 'gm' : 'all';
}
