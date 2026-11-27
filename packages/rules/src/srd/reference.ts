// Data transcribed mechanically from the Mausritter SRD 2.3 (CC BY 4.0). Do not edit by hand without checking the SRD.
// This work is based on Mausritter (https://mausritter.com), a product of Losing Games and Isaac Williams,
// and is licensed for use under the Creative Commons Attribution 4.0 International (CC BY 4.0) licence.
// Links were reduced to their text. Inline **bold** and *italic* markers are kept as in the SRD.

export type RefBlock =
  | { readonly type: 'p'; readonly text: string }
  | { readonly type: 'ul' | 'ol'; readonly items: readonly string[] }
  | {
      readonly type: 'table';
      readonly header: readonly string[];
      readonly rows: readonly (readonly string[])[];
    }
  | { readonly type: 'h'; readonly level: number; readonly text: string };

export type RefSection = {
  readonly id: string;
  readonly group: RefGroupId;
  readonly title: string;
  /** SRD heading path, e.g. "How to play › Combat". */
  readonly source: string;
  readonly blocks: readonly RefBlock[];
};

export type RefConditionSource = { readonly text: string; readonly section: string; readonly title: string };

export const REFERENCE_GROUPS = [
  {
    id: 'play',
    title: 'How to play',
  },
  {
    id: 'inventory',
    title: 'Inventory and gear',
  },
  {
    id: 'magic',
    title: 'Magic',
  },
  {
    id: 'make-a-mouse',
    title: 'Make a mouse',
  },
  {
    id: 'help',
    title: 'Hirelings and warbands',
  },
  {
    id: 'prices',
    title: 'Gear and prices',
  },
  {
    id: 'gm',
    title: 'Running the game',
  },
] as const;

export type RefGroupId = (typeof REFERENCE_GROUPS)[number]['id'];

export const REFERENCE_SECTIONS: readonly RefSection[] = [
  {
    id: 'dice-notation',
    group: 'play',
    title: 'Dice notation',
    source: 'Brave mice in a dangerous world › What you need to play › Dice notation',
    blocks: [
      {
        type: 'p',
        text: 'Mausritter uses standard RPG dice notation throughout.',
      },
      {
        type: 'p',
        text: 'For example:',
      },
      {
        type: 'ul',
        items: [
          'd20 means: Roll a single 20-sided die',
          '1d8 means: Roll a single 8-sided die',
          '3d6 means: Roll three 6-sided dice, add them together',
        ],
      },
      {
        type: 'p',
        text: 'For a d3 or d2, roll a 6-sided die and divide by two or three.',
      },
    ],
  },
  {
    id: 'saves',
    group: 'play',
    title: 'Saves',
    source: 'How to play › Saves',
    blocks: [
      {
        type: 'p',
        text: 'When you describe your mouse doing something **risky** where the outcome is **uncertain** and failure has **consequences**, the GM will ask you to make a save against either STR, DEX or WIL.',
      },
      {
        type: 'p',
        text: 'To make a save, roll a d20. If the result is **less than or equal** to the relevant attribute, your mouse succeeds, and suffers no consequences. If the result is over the attribute, your mouse fails, and suffers the consequences described by the GM.',
      },
      {
        type: 'h',
        level: 3,
        text: 'Opposed saves',
      },
      {
        type: 'p',
        text: 'If your mouse and another character are competing, you both make saves. The **lowest successful roll** wins.',
      },
      {
        type: 'h',
        level: 3,
        text: 'Advantage and Disadvantage',
      },
      {
        type: 'p',
        text: 'If you roll a save and are particularly well prepared or equipped, the GM may allow you to roll with **Advantage**. Roll **2d20** and take the **lowest** result.',
      },
      {
        type: 'p',
        text: 'The GM may ask you to roll with **Disadvantage** if you are in bad position or poorly equipped for your current task. Roll **2d20** and take the **highest** result.',
      },
    ],
  },
  {
    id: 'combat',
    group: 'play',
    title: 'Combat',
    source: 'How to play › Combat',
    blocks: [
      {
        type: 'p',
        text: 'Combat is dangerous business for mice, even brave adventurers. But sometimes it cannot be avoided.',
      },
      {
        type: 'p',
        text: 'If you attack **unsuspecting** foes, your mouse and any allies aware of the plan **go first**. Otherwise, make a **DEX save** to act before your opponents. In following combat rounds, maintain this order.',
      },
      {
        type: 'p',
        text: 'On your turn in a combat Round, your mouse can **move** up to 12" and perform an **action**. Actions can anything from negotiating, attacking, fleeing or performing a risky gambit (like tripping or disarming an opponent).',
      },
      {
        type: 'h',
        level: 3,
        text: 'Attacks',
      },
      {
        type: 'p',
        text: '**Attacks always hit.** Roll your weapon’s die and do that much damage to an opponent, minus their armour.',
      },
      {
        type: 'p',
        text: 'When an attack is **impaired**, such is firing into cover, or fighting while grappled, roll **d4** for damage regardless of weapon. When an attack is **enhanced** by a gambit or vulnerable opponent, roll **d12**.',
      },
      {
        type: 'h',
        level: 3,
        text: 'Hit Protection and damage',
      },
      {
        type: 'p',
        text: 'Damage is dealt first to a creature’s **Hit Protection** (HP). This represents the creature’s ability to avoid or shrug off real damage.',
      },
      {
        type: 'p',
        text: 'Once HP is depleted, damage is dealt to **STR**.',
      },
      {
        type: 'p',
        text: 'After taking STR damage, the creature must make a STR save. If they succeed, they are still able to fight. If they fail, they take critical damage.',
      },
      {
        type: 'p',
        text: 'When a creature takes **critical damage**, they take an **Injured** Condition, and are **incapacitated** until tended to by an ally and take a short rest.',
      },
      {
        type: 'p',
        text: 'If an incapacitated creature is left untended for 6 exploration **Turns**, they die.',
      },
      {
        type: 'h',
        level: 3,
        text: 'Attribute score loss and death',
      },
      {
        type: 'p',
        text: 'If a creature has their **STR** reduced to zero, they are **dead**. If **DEX** is reduced to zero, they are **unable to move**. If **WIL** is reduced to zero, they are reduced to **insensibility**.',
      },
      {
        type: 'p',
        text: 'When your mouse **dies**, roll up a new one. The GM should introduce them as soon as possible. Getting back into the game quickly is more important than realism.',
      },
    ],
  },
  {
    id: 'rest-and-healing',
    group: 'play',
    title: 'Rest and healing',
    source: 'How to play › Rest and healing',
    blocks: [
      {
        type: 'p',
        text: 'There are three ways your mouse can rest and recover.',
      },
      {
        type: 'ul',
        items: [
          '**Short rest:** takes 1 Turn. A swig of water and a few minutes of rest will restore **d6+1 HP**.',
          '**Long rest:** takes 1 Watch. A meal and some sleep will restore **all HP**. If HP was already full, restore **d6** to an **attribute score**.',
          '**Full rest:** takes a week back in safety. This **fully restores** your mouse’s ability scores and removes most long-term Conditions. A week of food and board in a settlement usually costs 20p.',
        ],
      },
    ],
  },
  {
    id: 'time',
    group: 'play',
    title: 'Time',
    source: 'How to play › Time',
    blocks: [
      {
        type: 'p',
        text: 'For convenience and ease of reference, game time is divided up into three time scales of expanding duration.',
      },
      {
        type: 'ul',
        items: [
          '**Round:** the timescale used during **combat**. Each Round is less than a minute.',
          '**Turn:** the timescale used during **adventure site exploration**. Each Turn is around 10 minutes, and is enough time to explore one room or perform an action or two. A fight will almost always last one Turn.',
          '**Watch:** the timescale used during **wilderness travel**. Each Watch is 36 Turns, about 6 hours. There are 4 watches in a day. You can usually travel 1 hex or mile in a watch.',
        ],
      },
    ],
  },
  {
    id: 'overland-travel',
    group: 'play',
    title: 'Overland travel',
    source: 'How to play › Overland travel',
    blocks: [
      {
        type: 'p',
        text: 'Your party of mice can travel **one hex** or mile per **Watch**. **Difficult terrain** (streams, human roads, large rocks, hills, etc.) require **two Watches** per mile traveled.',
      },
      {
        type: 'h',
        level: 3,
        text: 'Foraging',
      },
      {
        type: 'p',
        text: 'In the wild, your mouse can spend a Watch **foraging**.',
      },
      {
        type: 'p',
        text: 'If they do, they will find **d3 uses** of **rations**.',
      },
    ],
  },
  {
    id: 'advancement',
    group: 'play',
    title: 'Advancement',
    source: 'How to play › Advancement',
    blocks: [
      {
        type: 'p',
        text: 'Your mouse earns Experience Points (XP) by bringing **treasure** and useful goods back from **places of danger** to the safety of a **mouse settlement**.',
      },
      {
        type: 'p',
        text: 'For every pip-worth of treasure brought to safety (divided equally amongst the party), your mouse earns 1 XP.',
      },
      {
        type: 'p',
        text: 'Your mouse can earn **additional XP** by **spending** their pips **selflessly** on improvements for the whole community. For every 10 pips spent this way, your mouse earns 1 XP.',
      },
      {
        type: 'h',
        level: 3,
        text: 'Level',
      },
      {
        type: 'p',
        text: 'Mice start at Level 1.',
      },
      {
        type: 'p',
        text: 'The following table shows the total XP required to advance each Level.',
      },
      {
        type: 'table',
        header: ['Level', 'Hit Dice', 'Grit', 'Experience points'],
        rows: [
          ['1', '1d6', '0', '0'],
          ['2', '2d6', '1', '1000'],
          ['3', '3d6', '2', '3000'],
          ['4', '4d6', '2', '6000'],
          ['5+', '4d6', '3', '+5000'],
        ],
      },
      {
        type: 'p',
        text: 'When your mouse earns enough XP to advance to each Level, use the following procedure.',
      },
      {
        type: 'ul',
        items: [
          '**Roll for attribute increase:** roll d20 once for each of your mouse’s STR, DEX and WIL. If a result is higher than the attribute’s current value, increase it by one.',
          '**Roll Hit Dice:** roll the dice listed for the new Level’s Hit Dice. If the value is higher than your mouse’s current HP, replace your HP with the rolled value. Otherwise, increase your mouse’s HP by 1.',
        ],
      },
      {
        type: 'h',
        level: 3,
        text: 'Grit',
      },
      {
        type: 'p',
        text: 'Starting at second Level, your mouse has **Grit**. This allows your mouse to **ignore Conditions**.',
      },
      {
        type: 'p',
        text: 'For each point of Grit you have, you may place one Condition into the Grit space on your character sheet. Once placed into the Grit space, a Condition cannot be removed until cleared.',
      },
    ],
  },
  {
    id: 'inventory-slots',
    group: 'inventory',
    title: 'Inventory slots',
    source: 'Inventory › Inventory slots',
    blocks: [
      {
        type: 'p',
        text: 'Your mouse carries items in their inventory slots. Most items take up one inventory slot. Some larger items, such as two-handed weapons and armour take up two slots.',
      },
      {
        type: 'h',
        level: 3,
        text: 'Paw slots',
      },
      {
        type: 'p',
        text: 'Your mouse has two paw slots.',
      },
      {
        type: 'p',
        text: 'Items in these slots are carried.',
      },
      {
        type: 'h',
        level: 3,
        text: 'Body slots',
      },
      {
        type: 'p',
        text: 'Your mouse has two body slots.',
      },
      {
        type: 'p',
        text: 'Worn items can be swapped with paw slots as a free action.',
      },
      {
        type: 'h',
        level: 3,
        text: 'Pack slots',
      },
      {
        type: 'p',
        text: 'Your mouse has six body slots.',
      },
      {
        type: 'p',
        text: 'Items in these slots take time to retrieve when under pressure. While in combat, your mouse must use an action (instead of attacking) to find an item in their pack.',
      },
    ],
  },
  {
    id: 'conditions',
    group: 'inventory',
    title: 'Conditions',
    source: 'Inventory › Conditions',
    blocks: [
      {
        type: 'p',
        text: 'Conditions are **negative effects** suffered by your mouse. Each Condition must be placed in an **inventory slot**. Mice may have multiple copies of the same condition.',
      },
      {
        type: 'p',
        text: 'Some Conditions have additional effects, which apply as long as the Condition remains in your inventory.',
      },
      {
        type: 'p',
        text: 'Conditions can only be **removed** by meeting their **clear** requirement—usually a short, long or full rest.',
      },
    ],
  },
  {
    id: 'usage',
    group: 'inventory',
    title: 'Usage',
    source: 'Inventory › Usage',
    blocks: [
      {
        type: 'p',
        text: 'Most items have three **usage dots**. When all three dots are marked on an item it is depleted or destroyed. Usage dots can be cleared from weapons/armour for 10% of the original cost per dot cleared.',
      },
      {
        type: 'ul',
        items: [
          '**Weapons/armour/ammunition:** after a fight, roll d6 for each item that was used during the fight. On 4-6, mark usage.',
          '**Torches/lanterns:** mark usage every 6 Turns.',
          '**Rations:** mark usage after a meal.',
          '**Other gear:** if used in a way that could break or deplete it, the GM may ask you to mark usage.',
        ],
      },
    ],
  },
  {
    id: 'encumbrance',
    group: 'inventory',
    title: 'Encumbrance',
    source: 'Inventory › Encumbrance',
    blocks: [
      {
        type: 'p',
        text: 'If your mouse is carrying more items or Conditions than available inventory slots, they are **encumbered**.',
      },
      {
        type: 'p',
        text: 'While encumbered, your mouse cannot **run**, and makes all saves with **Disadvantage**.',
      },
    ],
  },
  {
    id: 'banking',
    group: 'inventory',
    title: 'Banking',
    source: 'Inventory › Banking',
    blocks: [
      {
        type: 'p',
        text: 'In a mouse settlement, pips and items can be stored in a bank or safebox.',
      },
      {
        type: 'p',
        text: 'Your mouse must pay a fee of 1% of the value when retrieving the stored pips or items.',
      },
    ],
  },
  {
    id: 'weapons',
    group: 'inventory',
    title: 'Weapons',
    source: 'Inventory › Weapons',
    blocks: [
      {
        type: 'h',
        level: 3,
        text: 'Melee weapons',
      },
      {
        type: 'h',
        level: 4,
        text: 'Improvised',
      },
      {
        type: 'p',
        text: '**d6 damage** Wielded in: Main paw/both paws Special rule: Always mark usage after a fight.',
      },
      {
        type: 'h',
        level: 4,
        text: 'Light',
      },
      {
        type: 'p',
        text: '**d6 damage** Wielded in: Main paw/off paw Special rule: If attacking with two weapons, roll both dice and use the best result. Example: Needle, dagger, hatchet',
      },
      {
        type: 'p',
        text: 'Cost: 10p',
      },
      {
        type: 'h',
        level: 4,
        text: 'Medium',
      },
      {
        type: 'p',
        text: '**d6/d8 damage** Wielded in: Main paw/both paws Special rule: Does d6 damage in one paw, d8 wielded in both. Example: Sword, axe, staff',
      },
      {
        type: 'p',
        text: 'Cost: 20p',
      },
      {
        type: 'h',
        level: 4,
        text: 'Heavy',
      },
      {
        type: 'p',
        text: '**d10 damage** Wielded in: Both paws Example: Trashhook, spear, heavy hammer',
      },
      {
        type: 'p',
        text: 'Cost: 40p',
      },
      {
        type: 'h',
        level: 3,
        text: 'Ranged weapons',
      },
      {
        type: 'h',
        level: 4,
        text: 'Light ranged',
      },
      {
        type: 'p',
        text: '**d6 damage** Wielded in: Main paw Example: Sling, light crossbow',
      },
      {
        type: 'p',
        text: 'Cost: 10p',
      },
      {
        type: 'h',
        level: 4,
        text: 'Heavy ranged',
      },
      {
        type: 'p',
        text: '**d8 damage** Wielded in: Both paws Example: Bow, heavy crossbow',
      },
      {
        type: 'p',
        text: 'Cost: 40p',
      },
      {
        type: 'h',
        level: 3,
        text: 'Ammunition',
      },
      {
        type: 'h',
        level: 4,
        text: 'Stones, pouch',
      },
      {
        type: 'p',
        text: 'Carried in: Body slot',
      },
      {
        type: 'p',
        text: 'Cost: 1p',
      },
      {
        type: 'h',
        level: 4,
        text: 'Arrows, quiver',
      },
      {
        type: 'p',
        text: 'Carried in: Body slot',
      },
      {
        type: 'p',
        text: 'Cost: 5p',
      },
    ],
  },
  {
    id: 'armour',
    group: 'inventory',
    title: 'Armour',
    source: 'Inventory › Armour',
    blocks: [
      {
        type: 'p',
        text: 'Reduces damage dealt to your mouse by enemy attacks.',
      },
      {
        type: 'h',
        level: 3,
        text: 'Light armour',
      },
      {
        type: 'p',
        text: '**Prevents 1 damage** Worn in: Off paw and one body slot',
      },
      {
        type: 'p',
        text: 'Cost: 150p',
      },
      {
        type: 'h',
        level: 3,
        text: 'Heavy armour',
      },
      {
        type: 'p',
        text: '**Prevents 1 damage** Worn in: Two body slots',
      },
      {
        type: 'p',
        text: 'Cost: 150p',
      },
    ],
  },
  {
    id: 'essential-items',
    group: 'inventory',
    title: 'Essential items',
    source: 'Inventory › Essential items',
    blocks: [
      {
        type: 'h',
        level: 3,
        text: 'Torches and lanterns',
      },
      {
        type: 'p',
        text: '**Provide light**',
      },
      {
        type: 'p',
        text: 'Light sources mark usage every 6 Turns.',
      },
      {
        type: 'p',
        text: 'Lanterns must be refilled by oil.',
      },
      {
        type: 'p',
        text: 'Electric lanterns must be recharged by batteries, but provide 6 usage dots instead of 3.',
      },
      {
        type: 'h',
        level: 3,
        text: 'Rations',
      },
      {
        type: 'p',
        text: '**Food for the road**',
      },
      {
        type: 'p',
        text: 'Eating a ration and spending a Watch resting will heal all HP.',
      },
      {
        type: 'p',
        text: 'If your mouse doesn’t eat for a day, they gain a Hungry Condition.',
      },
      {
        type: 'h',
        level: 3,
        text: 'Pip purse',
      },
      {
        type: 'p',
        text: '**Holds 250 pips**',
      },
      {
        type: 'p',
        text: 'Carried pips require one inventory slot per 250, barring the first 250, which are carried in your mouse’s pockets.',
      },
      {
        type: 'p',
        text: 'Mice in settlements mostly deal in barter and IOUs, and pips can be stored at a bank.',
      },
    ],
  },
  {
    id: 'spells',
    group: 'magic',
    title: 'Spells',
    source: 'Magic › Spells',
    blocks: [
      {
        type: 'p',
        text: 'Spells are living spirits trapped by runes carved on obsidian tablets. Spells are usually found in deep and dangerous places. The creation of spells is an art lost to all but the most learned wizards, and they guard their secrets closely.',
      },
      {
        type: 'h',
        level: 3,
        text: 'Selling spells',
      },
      {
        type: 'p',
        text: 'If unwanted, a fully charged spell can usually be sold for d6 x 100p in a settlement. A depleted spell’s value is halved.',
      },
      {
        type: 'h',
        level: 3,
        text: 'Casting a spell',
      },
      {
        type: 'p',
        text: 'To cast a spell, your mouse must hold the tablet in a paw and read it aloud.',
      },
      {
        type: 'p',
        text: 'When your mouse casts a spell, decide on the **power** to cast it with, up to the number of usage dots remaining on the spell.',
      },
      {
        type: 'p',
        text: 'Roll a number of **d6** equal to the **power** the spell is cast with. For each die which shows the **value 4, 5 or 6**, mark one usage on the spell.',
      },
      {
        type: 'p',
        text: 'The spell has an **effect**, which varies depending on the number of **[DICE]** invested, and the **[SUM]** of the rolled dice.',
      },
      {
        type: 'h',
        level: 3,
        text: 'Recharging a spell',
      },
      {
        type: 'p',
        text: 'When a spell’s usage dots are filled, it is **depleted** and cannot be cast. Each spell has a **recharge requirement**. Fulfilling this requirement will coax the spirit back to the spell and **clear all** of its usage dots.',
      },
      {
        type: 'h',
        level: 3,
        text: 'Miscasts',
      },
      {
        type: 'p',
        text: 'Whenever **one or more 6s** are rolled when casting a spell, the caster takes **d6 damage to WIL** for each 6 rolled. Then make a WIL save. If failed, take the **Drained** Condition.',
      },
    ],
  },
  {
    id: 'list-of-spells',
    group: 'magic',
    title: 'List of spells',
    source: 'Magic › List of spells',
    blocks: [
      {
        type: 'p',
        text: 'Roll on this table of spells as loot, or use these spells as examples for creating your own.',
      },
      {
        type: 'table',
        header: ['2d8', 'Spell', 'Effect', 'Recharge'],
        rows: [
          [
            '2',
            'Fireball',
            'Shoot a fireball up to 24". Deal [SUM] + [DICE] damage to all creatures within 6".',
            'Burn in the heart of a raging fire for three days and nights.',
          ],
          [
            '3',
            'Heal',
            'Heal [SUM] STR damage and remove the Injured Condition from a creature.',
            'Cut self for d6 STR damage, sprinkle the spell with the blood.',
          ],
          [
            '4',
            'Magic Missile',
            'Deal [SUM] + [DICE] damage to a creature within sight.',
            'Drop from a height of at least 30ft. Touch the spell within one Turn.',
          ],
          [
            '5',
            'Fear',
            'Give the Frightened Condition to [DICE] creatures.',
            'Receive the Frightened Condition from a hostile creature while carrying the spell.',
          ],
          [
            '6',
            'Darkness',
            'Create a [SUM] x 2" diameter sphere of pure darkness for [DICE] Turns.',
            'Leave uncovered in a lightless place for three days.',
          ],
          [
            '7',
            'Restore',
            'Remove Exhausted or Frightened Condition from [DICE] + 1 creatures',
            'Bury in a peaceful field or riverbank for three days.',
          ],
          [
            '8',
            'Be Understood',
            'Make your meaning clear to [DICE] creatures of another species for [DICE] Turns.',
            'Give away freely to a creature of another species.',
          ],
          [
            '9',
            'Ghost Beetle',
            'Create an illusory beetle that can carry 6 inventory slots for [DICE] x 6 Turns.',
            'Bury in a beetle graveyard for three nights.',
          ],
          [
            '10',
            'Light',
            'Force [DICE] creatures to make a WIL save or become stunned. Alternately, create light as bright as a torch for [SUM] turns.',
            'Catch in the first light of a sunrise and the last light of sunset for three days.',
          ],
          [
            '11',
            'Invisible Ring',
            'Creates [DICE] x 6" ring of force. It is invisible and immovable. Lasts [DICE] Turns.',
            'Build an iron ring the same size as last cast. Pass the spell though it. Dissolves the ring.',
          ],
          [
            '12',
            'Knock',
            'Open a door or container, as if a Save were made with STR score of 10 + [DICE] x 4.',
            'Put in a locked box, inside a locked box, inside a locked box. Leave for three days.',
          ],
          [
            '13',
            'Grease',
            'Cover [DICE] x 6" area in slippery, flammable grease. Creatures in the area must make a DEX save or fall prone.',
            'Rub all over in animal fat. Leave until it putrefies.',
          ],
          [
            '14',
            'Grow',
            'Grow a creature to [DICE] + 1 times its original size for 1 Turn.',
            'Leave in the highest branches of a tall tree for three days.',
          ],
          [
            '15',
            'Invisibility',
            'Make creature invisible for [DICE] Turns. Any movement reduces duration by 1 Turn.',
            'Go a day without opening your eyes once, while holding the spell.',
          ],
          [
            '16',
            'Catnip',
            'Turn object into an irresistible lure for cats. Lasts [DICE] Turns.',
            'Give a cat a gift it truly desires.',
          ],
        ],
      },
    ],
  },
  {
    id: '1-attributes',
    group: 'make-a-mouse',
    title: '1. Attributes',
    source: 'Make a mouse › 1. Attributes',
    blocks: [
      {
        type: 'p',
        text: 'Your mouse has three attribute scores. These measure their basic strengths and weaknesses.',
      },
      {
        type: 'ul',
        items: [
          '**STR:** physical strength and resilience.',
          '**DEX:** speed and agility.',
          '**WIL:** strength of will and charisma.',
        ],
      },
      {
        type: 'p',
        text: 'For each of these attributes, in order, roll **3d6**.',
      },
      {
        type: 'p',
        text: 'Keep the **two highest dice** results for a value between 2—12.',
      },
      {
        type: 'p',
        text: 'You may then swap any two attributes.',
      },
    ],
  },
  {
    id: '2-hp-pips-and-background',
    group: 'make-a-mouse',
    title: '2. HP, pips and background',
    source: 'Make a mouse › 2. HP, pips and background',
    blocks: [
      {
        type: 'p',
        text: '**Roll d6** for your **Hit Protection** (HP). This is the damage your mouse can shrug off before taking serious harm.',
      },
      {
        type: 'p',
        text: '**Roll d6** for your mouse’s starting **pips**. These are the basic currency of the mouse kingdom.',
      },
      {
        type: 'p',
        text: '**Cross reference** the value of your **HP** with your **pips** on the **Background table**. This is what your mouse was before becoming an adventurer.',
      },
    ],
  },
  {
    id: '3-starting-equipment',
    group: 'make-a-mouse',
    title: '3. Starting equipment',
    source: 'Make a mouse › 3. Starting equipment',
    blocks: [
      {
        type: 'p',
        text: 'Your mouse starts with:',
      },
      {
        type: 'ul',
        items: [
          '**Torches**',
          '**Rations**',
          'Two items from their **background**',
          'A **weapon** of your choice (see p. 9)',
        ],
      },
      {
        type: 'p',
        text: 'If your mouse’s highest attribute is 9 or less, roll on the Background table again and take either Item A or B. If your highest is 7 or less, take both.',
      },
    ],
  },
  {
    id: '4-details',
    group: 'make-a-mouse',
    title: '4. Details',
    source: 'Make a mouse › 4. Details',
    blocks: [
      {
        type: 'p',
        text: 'Roll or choose **birthsign**, **coat** and a **physical detail**.',
      },
      {
        type: 'p',
        text: 'Choose a **name** appropriate for a brave mouse.',
      },
    ],
  },
  {
    id: 'backgrounds',
    group: 'make-a-mouse',
    title: 'Backgrounds',
    source: 'Make a mouse › Backgrounds',
    blocks: [
      {
        type: 'table',
        header: ['HP', 'Pips', 'Background', 'Item A', 'Item B'],
        rows: [
          ['1', '1', 'Test subject', 'Spell: Magic missile', 'Lead coat (Heavy armour)'],
          ['1', '2', 'Kitchen forager', 'Shield & jerkin (Light armour)', 'Cookpots'],
          ['1', '3', 'Cage dweller', 'Spell: Be understood', 'Bottle of milk'],
          ['1', '4', 'Hedge witch', 'Spell: Heal', 'Incense stick'],
          ['1', '5', 'Leatherworker', 'Shield & jerkin (Light armour)', 'Shears'],
          ['1', '6', 'Street tough', 'Dagger (Light, d6)', 'Flask of coffee'],
          ['2', '1', 'Mendicant priest', 'Spell: Restore', 'Holy symbol'],
          ['2', '2', 'Beetleherd', 'Hireling: Loyal beetle', 'Pole, 6"'],
          ['2', '3', 'Ale brewer', 'Hireling: Drunken torchbearer', 'Small barrel of ale'],
          ['2', '4', 'Fishermouse', 'Net', 'Needle (Light, d6)'],
          ['2', '5', 'Blacksmith', 'Hammer (Medium, d6/d8)', 'Metal file'],
          ['2', '6', 'Wireworker', 'Wire, spool', 'Electric lantern'],
          ['3', '1', 'Woodcutter', 'Axe (Medium, d6/d8)', 'Twine, roll'],
          ['3', '2', 'Bat cultist', 'Spell: Darkness', 'Bag of bat teeth'],
          ['3', '3', 'Tin miner', 'Pickaxe (Medium, d6/d8)', 'Lantern'],
          ['3', '4', 'Trash collector', 'Trashhook (Heavy, d10)', 'Mirror'],
          ['3', '5', 'Wall rover', 'Fishhook', 'Thread, spool'],
          ['3', '6', 'Merchant', 'Hireling: Pack rat', '20p IOU from a noblemouse'],
          ['4', '1', 'Raft crew', 'Hammer (Medium, d6/d8)', 'Wooden spikes'],
          ['4', '2', 'Worm wrangler', 'Pole, 6"', 'Soap'],
          ['4', '3', 'Sparrow rider', 'Fishhook', 'Goggles'],
          ['4', '4', 'Sewer guide', 'Metal file', 'Thread, spool'],
          ['4', '5', 'Prison guard', 'Chain, 6"', 'Spear (Heavy, d10)'],
          ['4', '6', 'Fungus farmer', 'Dried mushroom (as rations)', 'Spore mask'],
          ['5', '1', 'Dam builder', 'Shovel', 'Wooden spikes'],
          ['5', '2', 'Cartographer', 'Quill & ink', 'Compass'],
          ['5', '3', 'Trap thief', 'Block of cheese', 'Glue'],
          ['5', '4', 'Vagabond', 'Tent', 'Treasure map, dubious'],
          ['5', '5', 'Grain farmer', 'Spear (Heavy, d10)', 'Whistle'],
          ['5', '6', 'Message runner', 'Bedroll', 'Documents, sealed'],
          ['6', '1', 'Troubadour', 'Musical instrument', 'Disguise kit'],
          ['6', '2', 'Gambler', 'Set of loaded dice', 'Mirror'],
          ['6', '3', 'Sap tapper', 'Bucket', 'Wooden spikes'],
          ['6', '4', 'Bee keeper', 'Jar of honey', 'Net'],
          ['6', '5', 'Librarian', 'Scrap of obscure book', 'Quill & ink'],
          ['6', '6', 'Pauper noblemouse', 'Felt hat', 'Perfume'],
        ],
      },
    ],
  },
  {
    id: 'birthsign',
    group: 'make-a-mouse',
    title: 'Birthsign',
    source: 'Make a mouse › Birthsign',
    blocks: [
      {
        type: 'table',
        header: ['d6', 'Sign', 'Disposition'],
        rows: [
          ['1', 'Star', 'Brave / Reckless'],
          ['2', 'Wheel', 'Industrious / Unimaginative'],
          ['3', 'Acorn', 'Inquisitive / Stubborn'],
          ['4', 'Storm', 'Generous / Wrathful'],
          ['5', 'Moon', 'Wise / Mysterious'],
          ['6', 'Mother', 'Nurturing / Worrying'],
        ],
      },
    ],
  },
  {
    id: 'coat',
    group: 'make-a-mouse',
    title: 'Coat',
    source: 'Make a mouse › Coat',
    blocks: [
      {
        type: 'h',
        level: 3,
        text: 'Color',
      },
      {
        type: 'table',
        header: ['d6', 'Color'],
        rows: [
          ['1', 'Chocolate'],
          ['2', 'Black'],
          ['3', 'White'],
          ['4', 'Tan'],
          ['5', 'Grey'],
          ['6', 'Blue'],
        ],
      },
      {
        type: 'h',
        level: 3,
        text: 'Pattern',
      },
      {
        type: 'table',
        header: ['d6', 'Pattern'],
        rows: [
          ['1', 'Solid'],
          ['2', 'Brindle'],
          ['3', 'Patchy'],
          ['4', 'Banded'],
          ['5', 'Marbled'],
          ['6', 'Flecked'],
        ],
      },
    ],
  },
  {
    id: 'detail',
    group: 'make-a-mouse',
    title: 'Detail',
    source: 'Make a mouse › Detail',
    blocks: [
      {
        type: 'table',
        header: ['d66', 'Detail'],
        rows: [
          ['11', 'Scarred body'],
          ['12', 'Corpulent body'],
          ['13', 'Skeletal body'],
          ['14', 'Willowy body'],
          ['15', 'Tiny body'],
          ['16', 'Massive body'],
          ['21', 'War paint'],
          ['22', 'Foreign clothes'],
          ['23', 'Elegant clothes'],
          ['24', 'Patched clothes'],
          ['25', 'Fashionable clothes'],
          ['26', 'Unwashed clothes'],
          ['31', 'Missing ear'],
          ['32', 'Lumpy face'],
          ['33', 'Beautiful face'],
          ['34', 'Round face'],
          ['35', 'Delicate face'],
          ['36', 'Elongated face'],
          ['41', 'Groomed fur'],
          ['42', 'Dreadlocks'],
          ['43', 'Dyed fur'],
          ['44', 'Shaved fur'],
          ['45', 'Frizzy fur'],
          ['46', 'Silky fur'],
          ['51', 'Night black eyes'],
          ['52', 'Eye patch'],
          ['53', 'Blood red eyes'],
          ['54', 'Wise eyes'],
          ['55', 'Sharp eyes'],
          ['56', 'Luminous eyes'],
          ['61', 'Cropped tail'],
          ['62', 'Whip-like tail'],
          ['63', 'Tufted tail'],
          ['64', 'Stubby tail'],
          ['65', 'Prehensile tail'],
          ['66', 'Curly tail'],
        ],
      },
    ],
  },
  {
    id: 'hirelings',
    group: 'help',
    title: 'Hirelings',
    source: 'Recruiting help › Hirelings',
    blocks: [
      {
        type: 'p',
        text: 'In a mouse settlement, you can spend a day asking around for mice looking for work. The size of the settlement determines what types of hireling are available. Smaller settlements may not have skilled mice looking for work.',
      },
      {
        type: 'h',
        level: 3,
        text: 'Recruiting hirelings',
      },
      {
        type: 'p',
        text: 'Make a **WIL save** or **pay** 20p. If successful (or 20p is paid), roll the **Number** for the type of hireling you are interested in employing to determine how many are looking for work.',
      },
      {
        type: 'p',
        text: 'Typical hirelings will have: d6 hp, STR 2d6, DEX 2d6, WIL 2d6',
      },
      {
        type: 'p',
        text: 'Hirelings have 6 inventory slots: two paw, two body, two pack.',
      },
      {
        type: 'table',
        header: ['Hireling', 'Number', 'Wages/day'],
        rows: [
          ['Torchbearer', 'd6', '1p'],
          ['Labourer', 'd6', '2p'],
          ['Tunnel digger', 'd4', '5p'],
          ['Armourer/blacksmith', 'd2', '8p'],
          ['Local guide', 'd4', '10p'],
          ['Mouse-at-arms', 'd6', '10p'],
          ['Scholar', 'd2', '20p'],
          ['Knight', 'd3', '25p'],
          ['Interpreter', 'd2', '30p'],
        ],
      },
      {
        type: 'h',
        level: 3,
        text: 'Hireling morale',
      },
      {
        type: 'p',
        text: 'When a hireling or warband is placed in a **stressful situation**, made to go without pay or food, or asked to do something more **dangerous** than what they signed on for, they must make a **WIL save** or **flee**.',
      },
      {
        type: 'p',
        text: 'Especially well-paid or loyal hirelings may make this save with Advantage.',
      },
      {
        type: 'h',
        level: 3,
        text: 'Hireling advancement',
      },
      {
        type: 'p',
        text: 'Hirelings and warbands can improve in the same way that your player mice do.',
      },
      {
        type: 'ul',
        items: [
          'Hirelings who receive a share of treasure gain 1 XP per pip they are given above their daily wage.',
          'Warbands who receive share of treasure will gain 1 XP per 10 pips they are given above their weekly wage.',
        ],
      },
      {
        type: 'p',
        text: 'Hirelings and warbands advance at the same rate as player mice, so once they get 1000 XP, they advance to Level 2.',
      },
      {
        type: 'p',
        text: 'Not receiving a share of treasure may cause resentment amongst hirelings.',
      },
    ],
  },
  {
    id: 'warbands',
    group: 'help',
    title: 'Warbands',
    source: 'Recruiting help › Warbands',
    blocks: [
      {
        type: 'p',
        text: 'A mouse is very small, and many beasts cannot be defeated working alone. When mice work together, they can form a warband, and act on a scale capable of facing other warbands or large beasts, like a cat or boar.',
      },
      {
        type: 'h',
        level: 3,
        text: 'Forming a warband',
      },
      {
        type: 'p',
        text: 'A warband is formed by 20 or more fighting mice, plus one follower (luggage porter, cook, armourer) for every fighter.',
      },
      {
        type: 'p',
        text: 'Your mouse can form a warband under their command. In a town or city, spend a week recruiting. Make a WIL save or pay 1000p.',
      },
      {
        type: 'p',
        text: 'Warbands start with: d6 hp, STR 10, DEX 10, WIL 10 Damage: d6 clubs and axes',
      },
      {
        type: 'p',
        text: 'Warbands require 1000p a week for upkeep and wages. Failure to pay may result in mutiny.',
      },
      {
        type: 'h',
        level: 3,
        text: 'Battles',
      },
      {
        type: 'p',
        text: 'Battles between warbands and warband-scale creatures function the same as fights between small individuals. Attacks deal damage to HP, then to STR.',
      },
      {
        type: 'p',
        text: 'Attacks by a warband against a non-warband scale creature are enhanced, any damage taken from non-warband scale creatures is ignored unless it is particularly destructive or large scale.',
      },
      {
        type: 'h',
        level: 3,
        text: 'Casualties',
      },
      {
        type: 'p',
        text: 'When a warband takes critical damage, they are broken and cannot act until rallied. At STR 0 the warband is wiped out. At half STR, the warband must make a WIL save or be routed.',
      },
      {
        type: 'p',
        text: 'Warbands recover HP and attribute score damage like individuals do, with Short, Long and Full rests.',
      },
      {
        type: 'h',
        level: 3,
        text: 'Equipping',
      },
      {
        type: 'p',
        text: 'Equipment improves a warband’s abilities the same way as it does for individuals. Just multiply the purchase price by 20.',
      },
    ],
  },
  {
    id: 'constructions',
    group: 'help',
    title: 'Constructions',
    source: 'Recruiting help › Constructions',
    blocks: [
      {
        type: 'p',
        text: 'The **right to build** on land cannot be bought. It can only be given, or taken and defended.',
      },
      {
        type: 'p',
        text: 'A team of three tunnel diggers can excavate one 6" cube of soil per day. Other materials take twice as long.',
      },
      {
        type: 'p',
        text: 'Rooms can be of any size — the following is the cost of materials and fittings per 6" cube constructed. Labourers and diggers must be paid separately.',
      },
      {
        type: 'table',
        header: ['Room', 'Cost'],
        rows: [
          ['Tunnel, per 6"', '10p'],
          ['Poor room, per 6" cube', '100p'],
          ['Standard room, per 6" cube', '500p'],
          ['Grand room, per 6" cube', '2000p'],
        ],
      },
      {
        type: 'p',
        text: 'All constructions require an **upkeep** of 1% of the total cost per month.',
      },
    ],
  },
  {
    id: 'tools-mouse-made',
    group: 'prices',
    title: 'Tools, mouse made',
    source: 'Gear and prices › Tools, mouse made',
    blocks: [
      {
        type: 'p',
        text: 'Available in most mouse settlements. These items are mouse-sized.',
      },
      {
        type: 'table',
        header: ['Item', 'Price'],
        rows: [
          ['**Bedroll**', '10p'],
          ['**Bellows**', '10p'],
          ['**Book**, blank', '300p'],
          ['**Book**, reading', '600p'],
          ['**Bottle**', '1p'],
          ['**Bucket**', '5p'],
          ['**Caltrops**, bag', '10p'],
          ['**Chalk**', '1p'],
          ['**Chisel**', '5p'],
          ['**Cookpots**', '10p'],
          ['**Crowbar**', '10p'],
          ['**Drill**', '10p'],
          ['**Glue**', '5p'],
          ['**Grease**', '5p'],
          ['**Hammer**', '10p'],
          ['**Horn**', '10p'],
          ['**Hourglass**', '300p'],
          ['**Lockpicks**', '100p'],
          ['**Metal file**', '5p'],
          ['**Mirror**', '200p'],
          ['**Musical instrument**', '200p'],
          ['**Net**', '10p'],
          ['**Padlock and key**, small', '20p'],
          ['**Perfume**', '50p'],
          ['**Pick**', '10p'],
          ['**Set of loaded dice**', '5p'],
          ['**Shovel**', '10p'],
          ['**Tent**', '80p'],
          ['**Waterskin**', '5p'],
          ['**Whistle**', '5p'],
          ['**Wooden pole**, 6"', '1p'],
          ['**Wooden spikes**', '1p'],
        ],
      },
    ],
  },
  {
    id: 'tools-human-made',
    group: 'prices',
    title: 'Tools, human made',
    source: 'Gear and prices › Tools, human made',
    blocks: [
      {
        type: 'p',
        text: 'Available in mouse settlements near human populations.',
      },
      {
        type: 'table',
        header: ['Item', 'Price'],
        rows: [
          ['**Fishing hook**', '20p'],
          ['**Incense stick**', '20p'],
          ['**Lens**', '200p'],
          ['**Necklace chain**', '40p'],
          ['**Needle**', '20p'],
          ['**Matches, packet**', '80p'],
          ['**Padlock and key**, large', '100p'],
          ['**Twine**, roll', '40p'],
          ['**Soap**, small block', '10p'],
          ['**Thread**, spool', '20p'],
          ['**Mouse trap**', '100p'],
          ['**Poison**', '100p'],
        ],
      },
    ],
  },
  {
    id: 'weapons-and-armour',
    group: 'prices',
    title: 'Weapons and armour',
    source: 'Gear and prices › Weapons and armour',
    blocks: [
      {
        type: 'table',
        header: ['Item', 'Price'],
        rows: [
          ['**Improvised** (twig, rock, etc.)', '1p'],
          ['**Light** (dagger, needle, etc.)', '10p'],
          ['**Medium** (sword, axe, etc.)', '20p'],
          ['**Heavy** (spear, hooklance, etc.)', '40p'],
          ['**Light ranged** (sling, hand crossbow, etc.)', '10p'],
          ['**Heavy ranged** (bow, crossbow, etc.)', '40p'],
          ['**Arrows**, quiver', '5p'],
          ['**Stones**, pouch', '1p'],
          ['**Light armour**', '150p'],
          ['**Heavy armour**', '500p'],
          ['**Silvered weapons** (always mark usage after fight)', 'x10p'],
          ['**Repairs**, per dot', '10%'],
        ],
      },
    ],
  },
  {
    id: 'light-sources',
    group: 'prices',
    title: 'Light sources',
    source: 'Gear and prices › Light sources',
    blocks: [
      {
        type: 'table',
        header: ['Item', 'Price'],
        rows: [
          ['**Torches**', '10p'],
          ['**Lantern**', '50p'],
          ['**Oil**, for lantern', '10p'],
          ['**Electric lantern** (has six usage dots)', '200p'],
          ['**Batteries**, for electric lantern', '50p'],
        ],
      },
    ],
  },
  {
    id: 'clothing',
    group: 'prices',
    title: 'Clothing',
    source: 'Gear and prices › Clothing',
    blocks: [
      {
        type: 'table',
        header: ['Item', 'Price'],
        rows: [
          ['**Poor**', '10p'],
          ['**Standard**', '50p'],
          ['**Noble**', '1000p'],
          ['**Winter cloak**', '150p'],
          ['**Waterproof cloak**', '100p'],
        ],
      },
    ],
  },
  {
    id: 'lodging-and-food',
    group: 'prices',
    title: 'Lodging and food',
    source: 'Gear and prices › Lodging and food',
    blocks: [
      {
        type: 'table',
        header: ['Item', 'Price'],
        rows: [
          ['**Bunkhouse bed** (per night)', '1p'],
          ['**Private room** (per night)', '5p'],
          ['**Hot bath**', '2p'],
          ['**Travel rations**', '5p'],
          ['**Meal**', '2p'],
          ['**Grand meal**', '50p'],
          ['**Night out on the town**', '100p'],
        ],
      },
    ],
  },
  {
    id: 'transport-hire',
    group: 'prices',
    title: 'Transport hire',
    source: 'Gear and prices › Transport hire',
    blocks: [
      {
        type: 'p',
        text: 'Prices are per mouse, per hex.',
      },
      {
        type: 'table',
        header: ['Item', 'Price'],
        rows: [
          ['**Rabbit wagon**', '5p'],
          ['**River raft**', '10p'],
          ['**Pigeon flight**', '200p'],
        ],
      },
    ],
  },
  {
    id: 'hired-help',
    group: 'prices',
    title: 'Hired help',
    source: 'Gear and prices › Hired help',
    blocks: [
      {
        type: 'p',
        text: 'Prices are per day, not including food, supplies, shelter, etc.',
      },
      {
        type: 'table',
        header: ['Item', 'Price'],
        rows: [
          ['**Torchbearer**', '1p'],
          ['**Labourer**', '2p'],
          ['**Tunnel digger**', '5p'],
          ['**Armourer/blacksmith**', '8p'],
          ['**Local guide**', '10p'],
          ['**Mouse-at-arms**', '10p'],
          ['**Scholar**', '20p'],
          ['**Knight**', '25p'],
          ['**Interpreter**', '30p'],
        ],
      },
    ],
  },
  {
    id: 'best-practices',
    group: 'gm',
    title: 'Best practices',
    source: 'Running Mausritter › Best practices',
    blocks: [
      {
        type: 'p',
        text: 'The following are guidelines for playing the role of the Game Master for Mausritter.',
      },
      {
        type: 'h',
        level: 3,
        text: 'Make the world seem huge',
      },
      {
        type: 'p',
        text: 'Mice are small. Be on the lookout for opportunities to remind the players of the **small-scale characters** they are playing.',
      },
      {
        type: 'h',
        level: 3,
        text: 'Create situations, not plots',
      },
      {
        type: 'p',
        text: 'Let the players **find their own adventure**. Don’t railroad them onto a particular path. Give the players the space to choose the challenges they are interested in.',
      },
      {
        type: 'h',
        level: 3,
        text: 'Present the world honestly',
      },
      {
        type: 'p',
        text: 'As the GM, you are the **eyes, ears and nose** of the players and their mice. Don’t unnecessarily hide things from your players. Make sure they have all the information they need to make meaningful choices.',
      },
      {
        type: 'p',
        text: 'Make the world a **consistent**, understandable place. Don’t shy away from magic and weirdness, but maintain a logic behind it that can be decoded.',
      },
      {
        type: 'p',
        text: 'Be an **impartial arbiter** of the rules of the game and the world. Let the dice fall as they may. Follow the goals and actions of antagonists to their logical conclusion.',
      },
      {
        type: 'h',
        level: 3,
        text: 'Telegraph danger',
      },
      {
        type: 'p',
        text: 'Give the players ample **warning** of the **dangers** they face. Make traps obvious, deadly puzzles. Give warning of the dangerous beasts that hunt the mice.',
      },
      {
        type: 'p',
        text: 'Don’t pull your punches.',
      },
      {
        type: 'p',
        text: 'The only way for danger to be meaningful is if the outcome of failure is meaningful. When the players face off against dangerous foes, or fall into a deadly trap, do not shy away from the consequences.',
      },
      {
        type: 'h',
        level: 3,
        text: 'Reward bravery',
      },
      {
        type: 'p',
        text: 'When the players have been smart and brave and followed good leads, give them the **rewards** they have earned. Don’t be miserly when the players face down great dangers and succeed.',
      },
    ],
  },
  {
    id: 'asking-for-a-save',
    group: 'gm',
    title: 'Asking for a Save',
    source: 'Running Mausritter › Asking for a Save',
    blocks: [
      {
        type: 'p',
        text: 'Saves should only be asked for as the result of a player’s action or choice. Mice can do anything that seems reasonable and safe, but when they do something dangerous, ask for Save to avoid the possible consequences.',
      },
      {
        type: 'ul',
        items: [
          '**STR Saves:** avoid harm through physical power and endurance',
          '**DEX Saves:** avoid harm through quick reaction, speed and agility',
          '**WIL Saves:** avoid harm through strength of will and force of personality',
        ],
      },
      {
        type: 'h',
        level: 3,
        text: 'Consequences of failure',
      },
      {
        type: 'p',
        text: 'The consequences of a failed Save should obvious and telegraphed. Remember that Saves should only occur when a player wants to avoid a negative outcome.',
      },
      {
        type: 'p',
        text: 'Some options for consequences are:',
      },
      {
        type: 'ul',
        items: [
          '**Damage:** ranging from d4 to d20. d4 is minor, d6 is dangerous. d8 is enough to seriously injure a Level 1 character. d20 damage is rare but deadly.',
          '**Condition:** Exhausted or Frightened are good options.',
          '**Lost time:** Each action takes a Turn. Lost time can burn torches and cause random encounter rolls.',
          '**Loss of random item:** Roll d6 for inventory slot.',
          '**Mark usage on item:** Mark 1-3 usage dots.',
        ],
      },
    ],
  },
  {
    id: 'luck-rolls',
    group: 'gm',
    title: 'Luck rolls',
    source: 'Running Mausritter › Luck rolls',
    blocks: [
      {
        type: 'p',
        text: 'Luck rolls are for events that have an unpredictable outcome is outside the remit of a STR, DEX or WIL Save. Assign an ‘X-in-6’ chance to the outcome occurring (low for unlikely, high for likely), then roll a d6. If the result is equal to or less than the chance, it happens.',
      },
    ],
  },
  {
    id: 'rulings',
    group: 'gm',
    title: 'Rulings',
    source: 'Running Mausritter › Rulings',
    blocks: [
      {
        type: 'p',
        text: 'The rules of Mausritter will not cover every situation you and the players come across, and some parts have been kept intentionally vague.',
      },
      {
        type: 'p',
        text: 'When this happens, **adapt** one of your existing tools to the purpose, or **create** a new one. Make a note of the ruling for future use.',
      },
    ],
  },
  {
    id: 'exploration-and-time',
    group: 'gm',
    title: 'Exploration and time',
    source: 'Running Mausritter › Exploration and time',
    blocks: [
      {
        type: 'p',
        text: 'When **exploring** in a dungeon or **adventure site**, a party of mice can perform **one major action per Turn**. Major actions are things like moving to a new room, examining a trap or engaging in a fight.',
      },
      {
        type: 'p',
        text: 'To easily record Turns, use the **Turn tracker** on the GM Session sheet. Each time the party performs a major action, mark the next empty box. When a double-outlined box is marked, roll for an encounter.',
      },
    ],
  },
  {
    id: 'gm-overland-travel',
    group: 'gm',
    title: 'Overland travel',
    source: 'Running Mausritter › Overland travel',
    blocks: [
      {
        type: 'p',
        text: 'When traveling in the wilderness, the mice can travel a single one-mile hex per Watch. Hexes containing difficult terrain (streams, human roads, large rocks, hills, etc.) require two Watches to cross.',
      },
      {
        type: 'h',
        level: 3,
        text: 'Rest',
      },
      {
        type: 'p',
        text: 'If the mice do not spend at least one Watch per day resting, give them an Exhausted Condition.',
      },
      {
        type: 'h',
        level: 3,
        text: 'Weather',
      },
      {
        type: 'p',
        text: 'Roll 2d6 for weather each day.',
      },
      {
        type: 'p',
        text: 'Weather that is highlighted are poor conditions for travel. For each Watch spent traveling under these conditions, a mouse must make a STR save or gain an Exhausted Condition.',
      },
      {
        type: 'table',
        header: ['2d6', 'Spring', 'Summer', 'Autumn', 'Winter'],
        rows: [
          ['2', 'Rain storm', 'Thunder storm', 'Wild winds', 'Snow storm'],
          ['3-5', 'Drizzle', 'Very hot', 'Heavy rain', 'Sleet'],
          ['6-8', 'Overcast', 'Clear, hot', 'Cool', 'Bitter cold'],
          ['9-11', 'Bright and sunny', 'Pleasantly sunny', 'Patchy rain', 'Overcast'],
          ['12', 'Clear and warm', 'Beautifully warm', 'Clear and crisp', 'Clear and crisp'],
        ],
      },
    ],
  },
  {
    id: 'encounters',
    group: 'gm',
    title: 'Encounters',
    source: 'Running Mausritter › Encounters',
    blocks: [
      {
        type: 'p',
        text: 'When the mice are exploring a dungeon or **adventure site**, roll for encounters **every three Turns**, or whenever they create noise or mayhem that could draw attention.',
      },
      {
        type: 'p',
        text: 'When they are exploring the **wilderness**, roll for encounters at the start of the **Morning** Watch and the start of the **Evening** watch. If an encounter occurs, roll d12 to find what hour it occurs in.',
      },
      {
        type: 'p',
        text: 'To roll a random encounter, **roll d6**. On a 1, an **encounter** occurs. On a 2, an **omen** occurs (signs or hints of an encounter).',
      },
      {
        type: 'h',
        level: 3,
        text: 'Encounter tables',
      },
      {
        type: 'p',
        text: 'For each major area, prepare a table of d6 encounters that express the theme of that area. Give each entry something they are already doing as the players arrive.',
      },
      {
        type: 'ul',
        items: [
          'Entries 1-3 should be variations of a common encounter.',
          'Entries 4-5 should be variations of an uncommon encounter, something slightly unusual.',
          'Entry 6 should be a dangerous or weird encounter.',
        ],
      },
      {
        type: 'h',
        level: 3,
        text: 'Reactions',
      },
      {
        type: 'p',
        text: 'When the mice encounter a creature whose reaction to the party is not obvious, you may roll on the following table for their disposition.',
      },
      {
        type: 'table',
        header: ['2d6', 'Reaction'],
        rows: [
          ['2', '**Hostile.** How have the mice angered them?'],
          ['3-5', '**Unfriendly.** How can they be appeased?'],
          ['6-8', '**Unsure.** What could win them over?'],
          ['9-11', '**Talkative.** What could they trade?'],
          ['12', '**Helpful.** How can they help the mice?'],
        ],
      },
      {
        type: 'h',
        level: 3,
        text: 'Morale',
      },
      {
        type: 'p',
        text: 'Whenever an antagonist is in a battle with the mice and reaches one of the following conditions, it must make a WIL save. On failure, the creature must flee or surrender.',
      },
      {
        type: 'ul',
        items: [
          'Is obviously outmatched at the start of a battle',
          'Takes critical damage for the first time',
          'Sees an ally flee or fall',
        ],
      },
    ],
  },
];

/** SRD sentences that say how each Condition is gained or removed. Card effects are not in the SRD (Q-R1). */
export const CONDITION_SOURCES: Readonly<
  Record<'Exhausted' | 'Frightened' | 'Hungry' | 'Injured' | 'Drained', readonly RefConditionSource[]>
> = {
  Exhausted: [
    {
      text: '**Condition:** Exhausted or Frightened are good options.',
      section: 'asking-for-a-save',
      title: 'Asking for a Save',
    },
    {
      text: 'If the mice do not spend at least one Watch per day resting, give them an Exhausted Condition.',
      section: 'gm-overland-travel',
      title: 'Overland travel',
    },
    {
      text: 'Weather that is highlighted are poor conditions for travel. For each Watch spent traveling under these conditions, a mouse must make a STR save or gain an Exhausted Condition.',
      section: 'gm-overland-travel',
      title: 'Overland travel',
    },
    {
      text: '**Restore** (spell): Remove Exhausted or Frightened Condition from [DICE] + 1 creatures',
      section: 'list-of-spells',
      title: 'List of spells',
    },
  ],
  Frightened: [
    {
      text: '**Condition:** Exhausted or Frightened are good options.',
      section: 'asking-for-a-save',
      title: 'Asking for a Save',
    },
    {
      text: '**Fear** (spell): Give the Frightened Condition to [DICE] creatures.',
      section: 'list-of-spells',
      title: 'List of spells',
    },
    {
      text: '**Restore** (spell): Remove Exhausted or Frightened Condition from [DICE] + 1 creatures',
      section: 'list-of-spells',
      title: 'List of spells',
    },
  ],
  Hungry: [
    {
      text: 'If your mouse doesn’t eat for a day, they gain a Hungry Condition.',
      section: 'essential-items',
      title: 'Essential items',
    },
  ],
  Injured: [
    {
      text: 'When a creature takes **critical damage**, they take an **Injured** Condition, and are **incapacitated** until tended to by an ally and take a short rest.',
      section: 'combat',
      title: 'Combat',
    },
    {
      text: '**Heal** (spell): Heal [SUM] STR damage and remove the Injured Condition from a creature.',
      section: 'list-of-spells',
      title: 'List of spells',
    },
  ],
  Drained: [
    {
      text: 'Whenever **one or more 6s** are rolled when casting a spell, the caster takes **d6 damage to WIL** for each 6 rolled. Then make a WIL save. If failed, take the **Drained** Condition.',
      section: 'spells',
      title: 'Spells',
    },
  ],
};
