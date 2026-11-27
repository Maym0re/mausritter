import { campaignContract, inviteContract, meContract } from './campaign';
import { characterContract } from './character';
import { playContract } from './play';
import { mapContract } from './map';

export * from './common';
export * from './campaign';
export * from './character';
export * from './play';
export * from './map';
export * from './map-constants';
export * from './events';

export const contract = {
  me: meContract,
  campaign: campaignContract,
  invite: inviteContract,
  character: characterContract,
  play: playContract,
  map: mapContract,
};
export type Contract = typeof contract;
