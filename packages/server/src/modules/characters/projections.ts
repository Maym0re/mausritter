import {
  HIRELING_LAYOUT,
  MOUSE_LAYOUT,
  srd,
  type SlotLayout,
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

/** Inventory layout by character kind: hirelings have 6 slots (HIRE-3), mice 10. */
export function layoutFor(kind: string): SlotLayout {
  return kind === 'hireling' ? HIRELING_LAYOUT : MOUSE_LAYOUT;
}

function hirelingInfo(row: CharacterRow) {
  if (row.kind !== 'hireling' || !row.hirelingType) return null;
  return {
    type: row.hirelingType,
    typeName: srd.HIRELING_TYPES_BY_KEY.get(row.hirelingType)?.name ?? row.hirelingType,
    wage: row.wage ?? 0,
  };
}

const kindOf = (row: CharacterRow) => row.kind as CharacterSheetDto['kind'];

export function derive(state: MouseState, kind = 'mouse') {
  const enc = encumbrance(state.inventory, { layout: layoutFor(kind), level: state.level }, state.pips);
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
export const portraitUrl = (row: Pick<CharacterRow, 'campaignId' | 'portraitAssetId'>) =>
  row.portraitAssetId ? `/api/assets/${row.campaignId}/${row.portraitAssetId}` : null;

export function toSheetDto(
  row: CharacterRow,
  ownerName: string | null,
  member: Member,
  employer: { id: string; name: string } | null = null,
): CharacterSheetDto {
  const state = rowToState(row);
  return {
    id: row.id,
    campaignId: row.campaignId,
    owner: { userId: row.ownerUserId, displayName: ownerName },
    isYours: row.ownerUserId === member.userId,
    canEdit: canCharacter.edit(member, row),
    kind: kindOf(row),
    employer,
    hireling: hirelingInfo(row),
    creature: row.creature ?? null,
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
    portraitUrl: portraitUrl(row),
    derived: derive(state, row.kind),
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
    kind: kindOf(row),
    employerId: row.employerId,
    hireling: hirelingInfo(row),
    creature: row.creature ?? null,
    status: state.status,
    level: state.level,
    hp: state.hp,
    attributes: state.attributes,
    encumbered: derive(state, row.kind).encumbered,
    conditions: state.inventory.entries.flatMap((e) =>
      e.kind === 'condition'
        ? [{ key: e.conditionKey, label: e.conditionKey === 'custom' ? (e.label ?? null) : null }]
        : [],
    ),
    portraitUrl: portraitUrl(row),
    version: row.version,
  };
}
