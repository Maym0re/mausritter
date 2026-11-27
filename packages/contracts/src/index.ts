import { campaignContract, inviteContract, meContract } from './campaign';
import { characterContract } from './character';
import { playContract } from './play';

export * from './common';
export * from './campaign';
export * from './character';
export * from './play';
export * from './events';

export const contract = {
  me: meContract,
  campaign: campaignContract,
  invite: inviteContract,
  character: characterContract,
  play: playContract,
};
export type Contract = typeof contract;
