import {
  MOUSE_LAYOUT,
  encumbrance,
  gritCapacity,
  levelForXp,
  wornArmour,
  xpForLevel,
  type MouseState,
} from '@mausritter/rules';
import type { CharacterSheetDto, CharacterSummaryDto } from '@mausritter/contracts';
import type { Member } from '../campaigns/policy';
import { canCharacter } from './policy';
import { rowToState, type CharacterRow } from './repo';

const CONDITION_LABELS: Record<string, string> = {
  exhausted: 'Exhausted',
  frightened: 'Frightened',
  hungry: 'Hungry',
  injured: 'Injured',
  drained: 'Drained',
};

export function derive(state: MouseState) {
  const enc = encumbrance(state.inventory, { layout: MOUSE_LAYOUT, level: state.level }, state.pips);
  return {
    encumbered: enc.encumbered,
    requiredSlots: enc.requiredSlots,
    capacity: enc.capacity,
    pipSlots: enc.pipSlots,
    gritCapacity: gritCapacity(state.level),
    armour: wornArmour(state),
    nextLevelXp: state.level < 20 ? xpForLevel(state.level + 1) : null,
    levelUpAvailable: levelForXp(state.xp) > state.level,
  };
}

/** gmNotes only for GMs; canEdit for owner or GM. */
export function toSheetDto(row: CharacterRow, ownerName: string | null, member: Member): CharacterSheetDto {
  const state = rowToState(row);
  return {
    id: row.id,
    campaignId: row.campaignId,
    owner: { userId: row.ownerUserId, displayName: ownerName },
    isYours: row.ownerUserId === member.userId,
    canEdit: canCharacter.edit(member, row),
    name: row.name,
    background: row.background,
    birthsign: row.birthsign,
    disposition: row.disposition,
    coat: row.coat,
    physicalDetail: row.physicalDetail,
    state,
    hirelings: row.hirelings,
    notes: row.notes,
    gmNotes: canCharacter.viewGmNotes(member) ? row.gmNotes : null,
    derived: derive(state),
    version: row.version,
    updatedAt: row.updatedAt.toISOString(),
  };
}

export function toSummaryDto(
  row: CharacterRow,
  ownerName: string | null,
  member: Member,
): CharacterSummaryDto {
  const state = rowToState(row);
  return {
    id: row.id,
    name: row.name,
    ownerName,
    isYours: row.ownerUserId === member.userId,
    status: state.status,
    level: state.level,
    hp: state.hp,
    attributes: state.attributes,
    encumbered: derive(state).encumbered,
    conditions: state.inventory.entries.flatMap((e) =>
      e.kind === 'condition' ? [e.label ?? CONDITION_LABELS[e.conditionKey] ?? e.conditionKey] : [],
    ),
    version: row.version,
  };
}
