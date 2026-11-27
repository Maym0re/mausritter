import { campaignContract, inviteContract, meContract } from './campaign';

export * from './common';
export * from './campaign';
export * from './events';

export const contract = {
  me: meContract,
  campaign: campaignContract,
  invite: inviteContract,
};
export type Contract = typeof contract;
