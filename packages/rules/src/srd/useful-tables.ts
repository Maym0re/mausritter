// Data transcribed mechanically from the Mausritter SRD 2.3 (CC BY 4.0). Do not edit by hand without checking the SRD.
// This work is based on Mausritter (https://mausritter.com), a product of Losing Games and Isaac Williams,
// and is licensed for use under the Creative Commons Attribution 4.0 International (CC BY 4.0) licence.
import type { RollTable } from '../tables/engine';

/** `payment`: pips for a service, rolled as `die` × `multiplier` (e.g. d6 × 10p). */
export type SocialPosition = {
  readonly position: string;
  readonly payment: { readonly die: 'd4' | 'd6'; readonly multiplier: number };
};
export const NPC_SOCIAL_POSITION: RollTable<SocialPosition> = {
  id: 'npc-social-position',
  die: 'd6',
  source: { doc: 'Mausritter SRD 2.3', section: 'Useful tables › Non-player mice › Social position' },
  entries: [
    { min: 1, max: 1, value: { position: 'Poor', payment: { die: 'd6', multiplier: 1 } } },
    { min: 2, max: 2, value: { position: 'Common', payment: { die: 'd6', multiplier: 10 } } },
    { min: 3, max: 3, value: { position: 'Common', payment: { die: 'd6', multiplier: 10 } } },
    { min: 4, max: 4, value: { position: 'Burghermouse', payment: { die: 'd6', multiplier: 50 } } },
    { min: 5, max: 5, value: { position: 'Guildmouse', payment: { die: 'd4', multiplier: 100 } } },
    { min: 6, max: 6, value: { position: 'Noblemouse', payment: { die: 'd4', multiplier: 1000 } } },
  ],
};

export type NpcBirthsign = { readonly sign: string; readonly disposition: string };
export const NPC_BIRTHSIGNS: RollTable<NpcBirthsign> = {
  id: 'npc-birthsign',
  die: 'd6',
  source: { doc: 'Mausritter SRD 2.3', section: 'Useful tables › Non-player mice › Birthsign' },
  entries: [
    { min: 1, max: 1, value: { sign: 'Star', disposition: 'Brave / Reckless' } },
    { min: 2, max: 2, value: { sign: 'Wheel', disposition: 'Industrious / Unimaginative' } },
    { min: 3, max: 3, value: { sign: 'Acorn', disposition: 'Inquisitive / Stubborn' } },
    { min: 4, max: 4, value: { sign: 'Storm', disposition: 'Generous / Wrathful' } },
    { min: 5, max: 5, value: { sign: 'Moon', disposition: 'Wise / Mysterious' } },
    { min: 6, max: 6, value: { sign: 'Mother', disposition: 'Nurturing / Worrying' } },
  ],
};

export const NPC_APPEARANCE: RollTable<string> = {
  id: 'npc-appearance',
  die: 'd20',
  source: { doc: 'Mausritter SRD 2.3', section: 'Useful tables › Non-player mice › Details (appearance)' },
  entries: [
    { min: 1, max: 1, value: 'Soulful eyes' },
    { min: 2, max: 2, value: 'Bright, patched clothes' },
    { min: 3, max: 3, value: 'Wreath of daisies' },
    { min: 4, max: 4, value: 'Grubby clothes' },
    { min: 5, max: 5, value: 'Large floppy hat' },
    { min: 6, max: 6, value: 'Pockets full of seed' },
    { min: 7, max: 7, value: 'Bent twig walking stick' },
    { min: 8, max: 8, value: 'Carries rusted pinsword' },
    { min: 9, max: 9, value: 'Long, wild fur' },
    { min: 10, max: 10, value: 'Very, very old' },
    { min: 11, max: 11, value: 'Bandaged tail' },
    { min: 12, max: 12, value: 'Tail tied with a bow' },
    { min: 13, max: 13, value: 'Missing an ear' },
    { min: 14, max: 14, value: 'Long whiskers' },
    { min: 15, max: 15, value: 'Twinkling eyes' },
    { min: 16, max: 16, value: 'Huge, heavy black cloak' },
    { min: 17, max: 17, value: 'Old battle scars' },
    { min: 18, max: 18, value: 'Very young' },
    { min: 19, max: 19, value: 'Shaved fur' },
    { min: 20, max: 20, value: 'Braided fur' },
  ],
};

export const NPC_QUIRK: RollTable<string> = {
  id: 'npc-quirk',
  die: 'd20',
  source: { doc: 'Mausritter SRD 2.3', section: 'Useful tables › Non-player mice › Details (quirk)' },
  entries: [
    { min: 1, max: 1, value: 'Constantly grooming' },
    { min: 2, max: 2, value: 'Obsessed with weather' },
    { min: 3, max: 3, value: 'Very high energy' },
    { min: 4, max: 4, value: 'Traveled, knowledgeable' },
    { min: 5, max: 5, value: 'Cursed by a wizard' },
    { min: 6, max: 6, value: 'Scares easily' },
    { min: 7, max: 7, value: 'Ashamed of past crimes' },
    { min: 8, max: 8, value: 'Very competitive' },
    { min: 9, max: 9, value: 'Flamboyant drunkard' },
    { min: 10, max: 10, value: 'Extremely polite' },
    { min: 11, max: 11, value: 'Unreservedly honest' },
    { min: 12, max: 12, value: 'Slow, careful speech' },
    { min: 13, max: 13, value: 'Quick, erratic speech' },
    { min: 14, max: 14, value: 'Secret servant of a cat' },
    { min: 15, max: 15, value: 'Raised by rats' },
    { min: 16, max: 16, value: 'Outcast from home' },
    { min: 17, max: 17, value: 'Many pet insects' },
    { min: 18, max: 18, value: 'Hates being outdoors' },
    { min: 19, max: 19, value: 'Local hero' },
    { min: 20, max: 20, value: 'Very twitchy whiskers' },
  ],
};

export const NPC_WANTS: RollTable<string> = {
  id: 'npc-wants',
  die: 'd20',
  source: { doc: 'Mausritter SRD 2.3', section: 'Useful tables › Non-player mice › Details (wants)' },
  entries: [
    { min: 1, max: 1, value: 'Freedom' },
    { min: 2, max: 2, value: 'Safety' },
    { min: 3, max: 3, value: 'Escape' },
    { min: 4, max: 4, value: 'Excitement' },
    { min: 5, max: 5, value: 'Power' },
    { min: 6, max: 6, value: 'Meaning' },
    { min: 7, max: 7, value: 'Health' },
    { min: 8, max: 8, value: 'Wealth' },
    { min: 9, max: 9, value: 'Protection' },
    { min: 10, max: 10, value: 'Love' },
    { min: 11, max: 11, value: 'To protect' },
    { min: 12, max: 12, value: 'Food' },
    { min: 13, max: 13, value: 'Friendship' },
    { min: 14, max: 14, value: 'Rest' },
    { min: 15, max: 15, value: 'Knowledge' },
    { min: 16, max: 16, value: 'Savagery' },
    { min: 17, max: 17, value: 'Beauty' },
    { min: 18, max: 18, value: 'Revenge' },
    { min: 19, max: 19, value: 'To serve' },
    { min: 20, max: 20, value: 'Fun' },
  ],
};

export const NPC_RELATIONSHIP: RollTable<string> = {
  id: 'npc-relationship',
  die: 'd20',
  source: { doc: 'Mausritter SRD 2.3', section: 'Useful tables › Non-player mice › Details (relationship)' },
  entries: [
    { min: 1, max: 1, value: 'Parent' },
    { min: 2, max: 2, value: 'Sibling' },
    { min: 3, max: 3, value: 'Cousin' },
    { min: 4, max: 4, value: 'Second cousin' },
    { min: 5, max: 5, value: 'Grandparent' },
    { min: 6, max: 6, value: "Related, but don't know it" },
    { min: 7, max: 7, value: 'Married' },
    { min: 8, max: 8, value: 'Former lovers' },
    { min: 9, max: 9, value: 'In love, unrequited' },
    { min: 10, max: 10, value: 'Drinking buddies' },
    { min: 11, max: 11, value: 'Debt owed' },
    { min: 12, max: 12, value: 'Long and tumultuous' },
    { min: 13, max: 13, value: 'Sworn enemies' },
    { min: 14, max: 14, value: 'Guild brothers' },
    { min: 15, max: 15, value: 'Childhood friends' },
    { min: 16, max: 16, value: 'One stole from the other' },
    { min: 17, max: 17, value: 'Worked together' },
    { min: 18, max: 18, value: 'Grew up together' },
    { min: 19, max: 19, value: 'Serve the same lord' },
    { min: 20, max: 20, value: 'Never met before' },
  ],
};

export type AdventureSeed = {
  readonly creature: string;
  readonly problem: string;
  readonly complication: string;
};
export const ADVENTURE_SEEDS: RollTable<AdventureSeed> = {
  id: 'adventure-seeds',
  die: 'd66',
  source: { doc: 'Mausritter SRD 2.3', section: 'Useful tables › Adventure seeds' },
  entries: [
    {
      min: 11,
      max: 11,
      value: {
        creature: 'Fishermouse',
        problem: 'Have been accused of a crime',
        complication: "A player's hireling is responsible",
      },
    },
    {
      min: 12,
      max: 12,
      value: {
        creature: 'Unruly family',
        problem: 'Looking for a new home',
        complication: 'Need to cross a river',
      },
    },
    {
      min: 13,
      max: 13,
      value: {
        creature: 'Wizard',
        problem: 'Is being followed',
        complication: 'Antagonist is their own shadow',
      },
    },
    {
      min: 14,
      max: 14,
      value: {
        creature: 'Roach wrangler',
        problem: 'Discovered a strange artifact',
        complication: 'They have amnesia',
      },
    },
    {
      min: 15,
      max: 15,
      value: {
        creature: 'Farmer',
        problem: 'Experienced an unsettling omen',
        complication: 'The antagonist is in disguise',
      },
    },
    {
      min: 16,
      max: 16,
      value: {
        creature: 'Burghermaster',
        problem: 'Want to assassinate a rival',
        complication: "Player mouse's home is involved",
      },
    },
    {
      min: 21,
      max: 21,
      value: {
        creature: 'Forager',
        problem: 'Want to retrieve lost treasure',
        complication: 'It is protected by strange beasts',
      },
    },
    {
      min: 22,
      max: 22,
      value: {
        creature: 'Shopkeeper',
        problem: 'Home has been destroyed',
        complication: 'Antagonist is their closest friend',
      },
    },
    {
      min: 23,
      max: 23,
      value: {
        creature: 'Traveling merchant',
        problem: 'Most valued possession was stolen',
        complication: 'They are the true antagonist',
      },
    },
    {
      min: 24,
      max: 24,
      value: {
        creature: 'Pigeon rider',
        problem: 'Has been kidnapped',
        complication: "Player mouse's friend is involved",
      },
    },
    {
      min: 25,
      max: 25,
      value: {
        creature: 'Ale brewer',
        problem: 'Has been exiled from settlement',
        complication: "They've been framed",
      },
    },
    {
      min: 26,
      max: 26,
      value: {
        creature: 'Herbalist',
        problem: 'Searching for a rare cure',
        complication: "It's very urgent",
      },
    },
    {
      min: 31,
      max: 31,
      value: {
        creature: 'Message runner',
        problem: 'Have lost their way',
        complication: 'They have vital information',
      },
    },
    {
      min: 32,
      max: 32,
      value: {
        creature: 'Vagrant',
        problem: 'Have had all their food stolen',
        complication: 'The antagonist had a good reason',
      },
    },
    {
      min: 33,
      max: 33,
      value: {
        creature: 'Test subject',
        problem: 'Are on the run from humans',
        complication: "They're being tracked by a chip",
      },
    },
    {
      min: 34,
      max: 34,
      value: {
        creature: 'Tin miner',
        problem: 'Have been waylaid by bandits',
        complication: 'The antagonist is very drunk',
      },
    },
    {
      min: 35,
      max: 35,
      value: {
        creature: 'Baker',
        problem: 'Have eaten a poisonous berry',
        complication: 'Antagonist is a family member',
      },
    },
    {
      min: 36,
      max: 36,
      value: { creature: 'Hedge knight', problem: 'Family member is missing', complication: "They're dying" },
    },
    {
      min: 41,
      max: 41,
      value: {
        creature: 'Tax collector',
        problem: 'Have lost of a lot of pips',
        complication: "They're very drunk",
      },
    },
    {
      min: 42,
      max: 42,
      value: {
        creature: 'Matriarch',
        problem: 'Has been accused of murder',
        complication: 'Antagonist is a shape-shifter',
      },
    },
    {
      min: 43,
      max: 43,
      value: {
        creature: 'Prospector',
        problem: 'Pack tortoise is stuck',
        complication: "They're much richer than they look",
      },
    },
    {
      min: 44,
      max: 44,
      value: {
        creature: 'Tunnellers Guild boss',
        problem: 'Has been murdered',
        complication: "Player mouse's rival is involved",
      },
    },
    {
      min: 45,
      max: 45,
      value: {
        creature: 'Noblemouse',
        problem: 'Their home is under attack',
        complication: 'Antagonist wants retribution',
      },
    },
    {
      min: 46,
      max: 46,
      value: {
        creature: 'Rat bandit',
        problem: 'Want to steal from a rival',
        complication: 'A ghost is haunting the location',
      },
    },
    {
      min: 51,
      max: 51,
      value: {
        creature: 'Queen bee',
        problem: 'Traveling to a new home',
        complication: 'Their followers disagree',
      },
    },
    {
      min: 52,
      max: 52,
      value: {
        creature: 'Ant army officer',
        problem: 'Is hunted by enemies',
        complication: 'They are badly injured',
      },
    },
    {
      min: 53,
      max: 53,
      value: {
        creature: 'Owl sorcerer',
        problem: 'Want to retrieve a rare spell',
        complication: 'It is deep in a cave',
      },
    },
    {
      min: 54,
      max: 54,
      value: {
        creature: 'Cat lord',
        problem: 'Want to be entertained',
        complication: "They've trapped the player mice",
      },
    },
    {
      min: 55,
      max: 55,
      value: {
        creature: 'Duckling',
        problem: 'Has lost their mother',
        complication: 'Need to get to an island',
      },
    },
    {
      min: 56,
      max: 56,
      value: {
        creature: 'Giant millipede',
        problem: 'Want somewhere warm to sleep',
        complication: 'Need item carried by a player mouse',
      },
    },
    {
      min: 61,
      max: 61,
      value: {
        creature: 'Lilliputian ambassador',
        problem: 'Want to reach the mouse queen',
        complication: "They don't understand local customs",
      },
    },
    {
      min: 62,
      max: 62,
      value: {
        creature: 'Trapped ghost',
        problem: 'Want to find their true love',
        complication: "They can't leave their current location",
      },
    },
    {
      min: 63,
      max: 63,
      value: {
        creature: 'Faerie envoy',
        problem: 'Want to kidnap a mouse',
        complication: 'A player mouse is their target',
      },
    },
    {
      min: 64,
      max: 64,
      value: {
        creature: 'Swarm of midges',
        problem: 'Want to steal from a player mouse',
        complication: 'Antagonist is unusually skilled',
      },
    },
    {
      min: 65,
      max: 65,
      value: {
        creature: 'Grandmother spider',
        problem: 'Has lost an ancient treasure',
        complication: "They've eaten it",
      },
    },
    {
      min: 66,
      max: 66,
      value: { creature: 'Baby bird', problem: 'Cannot get home', complication: 'Need to climb a tree' },
    },
  ],
};
