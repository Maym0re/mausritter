// Data transcribed mechanically from the Mausritter SRD 2.3 (CC BY 4.0). Do not edit by hand without checking the SRD.
// This work is based on Mausritter (https://mausritter.com), a product of Losing Games and Isaac Williams,
// and is licensed for use under the Creative Commons Attribution 4.0 International (CC BY 4.0) licence.
import type { RollTable } from '../tables/engine';

export type Reaction = { readonly key: string; readonly label: string; readonly prompt: string };

export const REACTIONS: RollTable<Reaction> = {
  id: 'reaction',
  die: '2d6',
  source: { doc: 'Mausritter SRD 2.3', section: 'Running Mausritter › Encounters › Reactions' },
  entries: [
    {
      min: 2,
      max: 2,
      value: { key: 'hostile', label: 'Hostile', prompt: 'How have the mice angered them?' },
    },
    {
      min: 3,
      max: 5,
      value: { key: 'unfriendly', label: 'Unfriendly', prompt: 'How can they be appeased?' },
    },
    { min: 6, max: 8, value: { key: 'unsure', label: 'Unsure', prompt: 'What could win them over?' } },
    { min: 9, max: 11, value: { key: 'talkative', label: 'Talkative', prompt: 'What could they trade?' } },
    { min: 12, max: 12, value: { key: 'helpful', label: 'Helpful', prompt: 'How can they help the mice?' } },
  ],
};

export const ADVENTURE_HOOKS: RollTable<string> = {
  id: 'starting-adventure-site-hook',
  die: 'd6',
  source: { doc: 'Mausritter SRD 2.3', section: 'Hexcrawl toolbox › Running a hexcrawl › First session' },
  entries: [
    { min: 1, max: 1, value: 'Searching for a lost family member' },
    { min: 2, max: 2, value: 'Investigating on orders of a noblemouse' },
    { min: 3, max: 3, value: 'Mouse wizard requires a certain spell component' },
    { min: 4, max: 4, value: 'Site is lair of a creature harassing a settlement' },
    { min: 5, max: 5, value: 'Following an inherited treasure map' },
    { min: 6, max: 6, value: 'Seeking shelter from a terrible storm' },
  ],
};
