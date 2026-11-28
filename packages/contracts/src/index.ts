import { campaignContract, inviteContract, meContract } from './campaign';
import { characterContract } from './character';
import { playContract } from './play';
import { mapContract } from './map';
import { notesContract } from './notes';
import { sitesContract } from './sites';
import { tablesContract } from './tables';
import { generatorsContract } from './generators';
import { sessionsContract } from './sessions';
import { presenceContract } from './presence';
import { factionsContract } from './factions';
import { cardsContract } from './cards';
import { purseContract } from './purse';

export * from './common';
export * from './campaign';
export * from './character';
export * from './play';
export * from './map';
export * from './map-constants';
export * from './map-export';
export * from './notes';
export * from './sites';
export * from './tables';
export * from './generators';
export * from './sessions';
export * from './presence';
export * from './factions';
export * from './cards';
export * from './purse';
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
  generators: generatorsContract,
  sessions: sessionsContract,
  presence: presenceContract,
  factions: factionsContract,
  cards: cardsContract,
  purse: purseContract,
};
export type Contract = typeof contract;
