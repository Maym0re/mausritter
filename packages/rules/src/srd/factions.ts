// Data transcribed mechanically from the Mausritter SRD 2.3 (CC BY 4.0). Do not edit by hand without checking the SRD.
// This work is based on Mausritter (https://mausritter.com), a product of Losing Games and Isaac Williams,
// and is licensed for use under the Creative Commons Attribution 4.0 International (CC BY 4.0) licence.

/** SRD "Example factions": resources and goals; `marks` is the number of progress marks a goal needs. */
export type ExampleFaction = {
  readonly key: string;
  readonly name: string;
  readonly resources: readonly string[];
  readonly goals: readonly { readonly name: string; readonly marks: number }[];
};

export const EXAMPLE_FACTIONS: readonly ExampleFaction[] = [
  {
    key: 'cat-lord',
    name: 'Cat lord',
    resources: ['Terrifying presence', 'Hired mercenaries and bandits', 'Exorbitant wealth'],
    goals: [
      {
        name: 'Raise bribes from settlement',
        marks: 3,
      },
      {
        name: 'Kidnap mouse servants',
        marks: 3,
      },
      {
        name: 'Subjugate a settlement',
        marks: 5,
      },
    ],
  },
  {
    key: 'noblemouse',
    name: 'Noblemouse',
    resources: ['Ambitious knights', 'Tricky legal advocates', 'Stocked storehouses'],
    goals: [
      {
        name: 'Raise tax revenue',
        marks: 2,
      },
      {
        name: 'Acquire new land rights',
        marks: 3,
      },
      {
        name: 'Establish new settlement',
        marks: 5,
      },
    ],
  },
  {
    key: 'tunnellers-guild',
    name: 'Tunnellers guild',
    resources: ['Rough-pawed work gangs', 'Solidarity with working mice'],
    goals: [
      {
        name: 'Intimidate tax collector',
        marks: 2,
      },
      {
        name: "Destroy noblemouse's manor",
        marks: 3,
      },
      {
        name: 'Establish free settlement',
        marks: 5,
      },
    ],
  },
  {
    key: 'rat-bandits',
    name: 'Rat bandits',
    resources: ['Ruthless gang', 'Secret hideout'],
    goals: [
      {
        name: 'Dominate a trade route',
        marks: 2,
      },
      {
        name: 'Establish protection racket',
        marks: 3,
      },
      {
        name: 'Capture a fortress',
        marks: 4,
      },
    ],
  },
  {
    key: 'faerie-queen',
    name: 'Faerie queen',
    resources: ['Hidden roads and portals', 'Shapeshifting agents', 'Endless illusory silver'],
    goals: [
      {
        name: 'Kidnap mice',
        marks: 2,
      },
      {
        name: 'Trick mice out of legal standing',
        marks: 3,
      },
      {
        name: 'Lead settlement into Fae lands',
        marks: 5,
      },
    ],
  },
  {
    key: 'owl-sorcerer',
    name: 'Owl sorcerer',
    resources: ['Powerful magic', 'Speed and fury', 'Magical servants'],
    goals: [
      {
        name: 'Take scrying tower from crows',
        marks: 3,
      },
      {
        name: 'Locate leyline vortex',
        marks: 4,
      },
      {
        name: "Harness the vortex's power",
        marks: 5,
      },
    ],
  },
  {
    key: 'clutch-of-snakes',
    name: 'Clutch of snakes',
    resources: ['Silent slithering serial killers', 'Chilling calling cards'],
    goals: [
      {
        name: 'Assassinate a settlement elder',
        marks: 3,
      },
      {
        name: 'Assassinate a noblemouse',
        marks: 4,
      },
      {
        name: 'Assassinate the queen',
        marks: 5,
      },
    ],
  },
  {
    key: 'cultists',
    name: 'Cultists',
    resources: ['Poorly-understood eldritch power', 'Clandestine insiders'],
    goals: [
      {
        name: 'Recruit vulnerable mice',
        marks: 3,
      },
      {
        name: 'Steal powerful artifact',
        marks: 3,
      },
      {
        name: 'Summon ancient god',
        marks: 5,
      },
    ],
  },
  {
    key: 'frog-prince',
    name: 'Frog prince',
    resources: ['Chivalric knights', 'Hidden fortress'],
    goals: [
      {
        name: 'Hold joust to choose a champion',
        marks: 3,
      },
      {
        name: 'Kidnap mouse historian',
        marks: 3,
      },
      {
        name: 'Find the Mug of Truth',
        marks: 6,
      },
    ],
  },
  {
    key: 'coven-of-crows',
    name: 'Coven of crows',
    resources: ['Cunning corvid crones', 'Cawing song magic', 'Soaring scrying tower'],
    goals: [
      {
        name: 'Kidnap a mouse farmer',
        marks: 2,
      },
      {
        name: 'Capture a weather spirit',
        marks: 4,
      },
      {
        name: 'Create weather machine',
        marks: 5,
      },
    ],
  },
];

export const EXAMPLE_FACTIONS_BY_KEY: ReadonlyMap<string, ExampleFaction> = new Map(
  EXAMPLE_FACTIONS.map((f) => [f.key, f]),
);
