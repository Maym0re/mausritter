import { campaignContract, inviteContract, meContract } from './campaign';
import { characterContract } from './character';
import { playContract } from './play';
import { mapContract } from './map';
import { notesContract } from './notes';
import { sitesContract } from './sites';
import { tablesContract } from './tables';

export * from './common';
export * from './campaign';
export * from './character';
export * from './play';
export * from './map';
export * from './map-constants';
export * from './notes';
export * from './sites';
export * from './tables';
export { ROOM_TYPES_LIST } from './sites-constants';
export * from './events';

export const contract = {
  me: meContract,
  campaign: campaignContract,
  invite: inviteContract,
  character: characterContract,
  play: playContract,
  map: mapContract,
  notes: notesContract,
  sites: sitesContract,
  tables: tablesContract,
};
export type Contract = typeof contract;
