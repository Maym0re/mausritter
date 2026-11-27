// Data transcribed mechanically from the Mausritter SRD 2.3 (CC BY 4.0). Do not edit by hand without checking the SRD.
// This work is based on Mausritter (https://mausritter.com), a product of Losing Games and Isaac Williams,
// and is licensed for use under the Creative Commons Attribution 4.0 International (CC BY 4.0) licence.
import type { RollTable } from '../tables/engine';

export type Spell = {
  readonly key: string;
  readonly name: string;
  readonly effect: string;
  readonly recharge: string;
};

export const SPELLS: RollTable<Spell> = {
  id: 'spell',
  die: '2d8',
  source: { doc: 'Mausritter SRD 2.3', section: 'Magic › List of spells' },
  entries: [
    {
      min: 2,
      max: 2,
      value: {
        key: 'fireball',
        name: 'Fireball',
        effect: 'Shoot a fireball up to 24". Deal [SUM] + [DICE] damage to all creatures within 6".',
        recharge: 'Burn in the heart of a raging fire for three days and nights.',
      },
    },
    {
      min: 3,
      max: 3,
      value: {
        key: 'heal',
        name: 'Heal',
        effect: 'Heal [SUM] STR damage and remove the Injured Condition from a creature.',
        recharge: 'Cut self for d6 STR damage, sprinkle the spell with the blood.',
      },
    },
    {
      min: 4,
      max: 4,
      value: {
        key: 'magic-missile',
        name: 'Magic Missile',
        effect: 'Deal [SUM] + [DICE] damage to a creature within sight.',
        recharge: 'Drop from a height of at least 30ft. Touch the spell within one Turn.',
      },
    },
    {
      min: 5,
      max: 5,
      value: {
        key: 'fear',
        name: 'Fear',
        effect: 'Give the Frightened Condition to [DICE] creatures.',
        recharge: 'Receive the Frightened Condition from a hostile creature while carrying the spell.',
      },
    },
    {
      min: 6,
      max: 6,
      value: {
        key: 'darkness',
        name: 'Darkness',
        effect: 'Create a [SUM] x 2" diameter sphere of pure darkness for [DICE] Turns.',
        recharge: 'Leave uncovered in a lightless place for three days.',
      },
    },
    {
      min: 7,
      max: 7,
      value: {
        key: 'restore',
        name: 'Restore',
        effect: 'Remove Exhausted or Frightened Condition from [DICE] + 1 creatures',
        recharge: 'Bury in a peaceful field or riverbank for three days.',
      },
    },
    {
      min: 8,
      max: 8,
      value: {
        key: 'be-understood',
        name: 'Be Understood',
        effect: 'Make your meaning clear to [DICE] creatures of another species for [DICE] Turns.',
        recharge: 'Give away freely to a creature of another species.',
      },
    },
    {
      min: 9,
      max: 9,
      value: {
        key: 'ghost-beetle',
        name: 'Ghost Beetle',
        effect: 'Create an illusory beetle that can carry 6 inventory slots for [DICE] x 6 Turns.',
        recharge: 'Bury in a beetle graveyard for three nights.',
      },
    },
    {
      min: 10,
      max: 10,
      value: {
        key: 'light',
        name: 'Light',
        effect:
          'Force [DICE] creatures to make a WIL save or become stunned. Alternately, create light as bright as a torch for [SUM] turns.',
        recharge: 'Catch in the first light of a sunrise and the last light of sunset for three days.',
      },
    },
    {
      min: 11,
      max: 11,
      value: {
        key: 'invisible-ring',
        name: 'Invisible Ring',
        effect: 'Creates [DICE] x 6" ring of force. It is invisible and immovable. Lasts [DICE] Turns.',
        recharge:
          'Build an iron ring the same size as last cast. Pass the spell though it. Dissolves the ring.',
      },
    },
    {
      min: 12,
      max: 12,
      value: {
        key: 'knock',
        name: 'Knock',
        effect: 'Open a door or container, as if a Save were made with STR score of 10 + [DICE] x 4.',
        recharge: 'Put in a locked box, inside a locked box, inside a locked box. Leave for three days.',
      },
    },
    {
      min: 13,
      max: 13,
      value: {
        key: 'grease',
        name: 'Grease',
        effect:
          'Cover [DICE] x 6" area in slippery, flammable grease. Creatures in the area must make a DEX save or fall prone.',
        recharge: 'Rub all over in animal fat. Leave until it putrefies.',
      },
    },
    {
      min: 14,
      max: 14,
      value: {
        key: 'grow',
        name: 'Grow',
        effect: 'Grow a creature to [DICE] + 1 times its original size for 1 Turn.',
        recharge: 'Leave in the highest branches of a tall tree for three days.',
      },
    },
    {
      min: 15,
      max: 15,
      value: {
        key: 'invisibility',
        name: 'Invisibility',
        effect: 'Make creature invisible for [DICE] Turns. Any movement reduces duration by 1 Turn.',
        recharge: 'Go a day without opening your eyes once, while holding the spell.',
      },
    },
    {
      min: 16,
      max: 16,
      value: {
        key: 'catnip',
        name: 'Catnip',
        effect: 'Turn object into an irresistible lure for cats. Lasts [DICE] Turns.',
        recharge: 'Give a cat a gift it truly desires.',
      },
    },
  ],
};

export const SPELLS_BY_KEY: ReadonlyMap<string, Spell> = new Map(
  SPELLS.entries.map((e) => [e.value.key, e.value]),
);
