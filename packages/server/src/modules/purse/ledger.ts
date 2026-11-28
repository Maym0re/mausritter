import type { PipEntryKind } from '@mausritter/contracts';
import type { Tx } from '../../db/client';
import { pipEntry } from '../../db/schema';

/**
 * Writes one line of a character's pip ledger (docs/rules/purse.md), in the transaction that changes the pips.
 * Every path that changes pips calls it, so the ledger always adds up to the purse.
 */
export async function recordPips(
  tx: Tx,
  line: {
    campaignId: string;
    characterId: string;
    kind: PipEntryKind;
    delta: number;
    purseAfter: number;
    at: Date;
    actorUserId: string | null;
    bankDelta?: number;
    bankAccountId?: string | null;
    bankLabel?: string | null;
    fee?: number;
    xp?: number;
    otherCharacterId?: string | null;
    otherName?: string | null;
    note?: string;
  },
) {
  await tx.insert(pipEntry).values({
    campaignId: line.campaignId,
    characterId: line.characterId,
    kind: line.kind,
    delta: line.delta,
    purseAfter: line.purseAfter,
    bankDelta: line.bankDelta ?? 0,
    bankAccountId: line.bankAccountId ?? null,
    bankLabel: line.bankLabel ?? null,
    fee: line.fee ?? 0,
    xp: line.xp ?? 0,
    otherCharacterId: line.otherCharacterId ?? null,
    otherName: line.otherName ?? null,
    note: line.note ?? '',
    actorUserId: line.actorUserId,
    at: line.at,
  });
}
