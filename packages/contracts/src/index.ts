import { campaignContract, inviteContract, meContract } from './campaign';
import { characterContract } from './character';

export * from './common';
export * from './campaign';
export * from './character';
export * from './events';

export const contract = {
  me: meContract,
  campaign: campaignContract,
  invite: inviteContract,
  character: characterContract,
};
export type Contract = typeof contract;
