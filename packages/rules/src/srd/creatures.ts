// Data transcribed mechanically from the Mausritter SRD 2.3 (CC BY 4.0). Do not edit by hand without checking the SRD.
// This work is based on Mausritter (https://mausritter.com), a product of Losing Games and Isaac Williams,
// and is licensed for use under the Creative Commons Attribution 4.0 International (CC BY 4.0) licence.

/** SRD "Creatures › List of creatures". `critical` replaces the standard critical damage effect when present. */
export type Creature = {
  readonly key: string;
  readonly name: string;
  /** Fights at warband scale (SRD "Warbands"). */
  readonly warband: boolean;
  readonly hp: number;
  readonly str: number;
  readonly dex: number;
  readonly wil: number;
  readonly armour: number;
  readonly attacks: string | null;
  readonly critical: string | null;
  readonly abilities: readonly string[];
  readonly wants: string | null;
  /** Title of the creature's d6 list, e.g. "Cat lords". */
  readonly variantTitle: string;
  readonly variants: readonly { readonly name: string | null; readonly text: string }[];
};

export const CREATURES: readonly Creature[] = [
  {
    key: 'cat',
    name: 'Cat',
    warband: true,
    hp: 15,
    str: 15,
    dex: 15,
    wil: 10,
    armour: 1,
    attacks: 'd6 swipe, d8 bite',
    critical: null,
    abilities: [],
    wants: 'to be served. If mice pledge fealty and give bribes, they may be allowed to live',
    variantTitle: 'Cat lords',
    variants: [
      {
        name: 'Balthazar',
        text: 'Loves to eat the finest delicacies',
      },
      {
        name: 'Melchior',
        text: 'Loves gold, jewels and wealth',
      },
      {
        name: 'Solomon',
        text: 'Plays cruel games with captives',
      },
      {
        name: 'Hammurabi',
        text: 'Rules with harsh, unbending logic',
      },
      {
        name: 'Nefertiti',
        text: 'Loves art, poetry and beautiful things',
      },
      {
        name: 'Zenobia',
        text: 'Forming an army of conquest, wants to rule',
      },
    ],
  },
  {
    key: 'centipede',
    name: 'Centipede',
    warband: false,
    hp: 8,
    str: 10,
    dex: 12,
    wil: 8,
    armour: 1,
    attacks: 'd6 venomous bite (damages DEX instead of STR)',
    critical: 'Venom takes effect, d12 damage to STR',
    abilities: [],
    wants: 'to wander and devour',
    variantTitle: 'Chilling centipedes',
    variants: [
      {
        name: 'Giant',
        text: 'As big as a snake. 12hp, STR 15, Armour 2',
      },
      {
        name: 'Swimming',
        text: 'Drags prey under water',
      },
      {
        name: 'Tiger',
        text: 'Yellow and black bands, d8 damage bite',
      },
      {
        name: 'Glutton',
        text: 'Always hungry, never stops growing',
      },
      {
        name: 'Racer',
        text: 'A delicacy, if you can catch them',
      },
      {
        name: 'Feathered',
        text: 'Can glide short distances',
      },
    ],
  },
  {
    key: 'crow',
    name: 'Crow',
    warband: false,
    hp: 12,
    str: 12,
    dex: 15,
    wil: 15,
    armour: 1,
    attacks: 'd8 peck',
    critical: null,
    abilities: ['Flys 3x normal speed, knows two songs'],
    wants: 'to protect the secret hallowed places from those that would do them harm',
    variantTitle: 'Crow songs',
    variants: [
      {
        name: 'Dawn',
        text: 'Create a blindingly bright light',
      },
      {
        name: 'Sorrow',
        text: 'All who hear: Make WIL save or take Frightened',
      },
      {
        name: 'Sight',
        text: 'Vaguely foretell a future event',
      },
      {
        name: 'Wind',
        text: 'Powerful gust. Make STR save or knocked down.',
      },
      {
        name: 'Past',
        text: 'See past event concerning those present',
      },
      {
        name: 'Truth',
        text: 'All who hear: Cannot lie while the song lasts',
      },
    ],
  },
  {
    key: 'faerie',
    name: 'Faerie',
    warband: false,
    hp: 6,
    str: 10,
    dex: 15,
    wil: 15,
    armour: 0,
    attacks: 'd8 silver rapier',
    critical: null,
    abilities: ['Knows one spell'],
    wants: "to further the Faerie Queen's strange agenda",
    variantTitle: 'Faerie agendas',
    variants: [
      {
        name: null,
        text: 'Kidnapping baby mice, to raise as their own',
      },
      {
        name: null,
        text: 'Giving gifts that cause violent jealousy',
      },
      {
        name: null,
        text: 'Playing music that bewitches mice into their service',
      },
      {
        name: null,
        text: 'Using a glamour to appear as a mouse in distress',
      },
      {
        name: null,
        text: 'Rotting the food in winter storehouses',
      },
      {
        name: null,
        text: 'Tricking a settlement out of their legal standing',
      },
    ],
  },
  {
    key: 'frog',
    name: 'Frog',
    warband: false,
    hp: 6,
    str: 12,
    dex: 15,
    wil: 8,
    armour: 1,
    attacks: 'd10 spear or d6 tongue',
    critical: 'Leap out of reach',
    abilities: ['Always goes first unless surprised, leaps 2x normal speed'],
    wants: 'to gallantly complete their quest',
    variantTitle: 'Frog knights-errant',
    variants: [
      {
        name: 'Gwal',
        text: 'Strong, kind of heart and simple of mind',
      },
      {
        name: 'Phillip',
        text: 'Cursed human, searching for a cure',
      },
      {
        name: 'Lurf',
        text: 'Unsound sense of honor, rash in anger',
      },
      {
        name: 'Slup',
        text: 'Set on slaying a great beast, no matter the cost',
      },
      {
        name: 'Uuu',
        text: 'Desperate to prove their strength at jousting',
      },
      {
        name: 'Puc',
        text: 'Searching for the legendary Mug of Truth',
      },
    ],
  },
  {
    key: 'ghost',
    name: 'Ghost',
    warband: false,
    hp: 9,
    str: 5,
    dex: 10,
    wil: 10,
    armour: 0,
    attacks: 'ghostly power, d8 chilling touch (damages WIL)',
    critical: 'Possess the creature',
    abilities: ['Only harmed by silver or magic weapons'],
    wants: 'freedom from the pain that binds them to the mortal realm',
    variantTitle: 'Ghostly powers',
    variants: [
      {
        name: 'Shimmer',
        text: 'Create d3 illusions of itself',
      },
      {
        name: 'Poltergeist',
        text: 'Throws a creature/object d6 x 6"',
      },
      {
        name: 'Entrap',
        text: 'Pull a creature into the spirit realm for a Round',
      },
      {
        name: 'Doom',
        text: 'Give Frightened Condition to a creature',
      },
      {
        name: 'Rot',
        text: 'Destroys all rations carried by a creature',
      },
      {
        name: 'Incorporeal',
        text: 'Float into wall/floor, reappear elsewhere',
      },
    ],
  },
  {
    key: 'mouse',
    name: 'Mouse',
    warband: false,
    hp: 3,
    str: 9,
    dex: 9,
    wil: 9,
    armour: 0,
    attacks: 'd6 sword or d6 bow',
    critical: null,
    abilities: [],
    wants: 'to feel safe',
    variantTitle: 'Rival mouse adventurers',
    variants: [
      {
        name: 'Thistle',
        text: 'Disgraced knight, still haughty',
      },
      {
        name: 'Belladonna',
        text: 'Off-kilter wizard, looking for spells',
      },
      {
        name: 'Hayseed',
        text: 'Trying to steal enough to buy back their farm',
      },
      {
        name: 'Mandrake',
        text: 'Con artist. Appears unthreatening',
      },
      {
        name: 'Marigold',
        text: 'Loves fire. Fears its absence',
      },
      {
        name: 'Leif',
        text: 'Massive mouse exiled from far away land',
      },
    ],
  },
  {
    key: 'owl',
    name: 'Owl',
    warband: false,
    hp: 15,
    str: 15,
    dex: 15,
    wil: 15,
    armour: 1,
    attacks: 'd10 bite',
    critical: null,
    abilities: ['Flys 3x normal speed. Knows two spells'],
    wants: 'to collect rare knowledge and spells',
    variantTitle: 'Owl sorcerers',
    variants: [
      {
        name: 'Bezalel',
        text: 'Builds mechanical servants',
      },
      {
        name: 'Morgana',
        text: 'In league with a faerie kingdom',
      },
      {
        name: 'Prospero',
        text: 'Creates chimeric servants',
      },
      {
        name: 'Sparrowhawk',
        text: 'Can shape-shift into any other bird',
      },
      {
        name: 'Crowley',
        text: 'Binds ghosts into spells',
      },
      {
        name: 'Lechuza',
        text: 'Human witch trapped in owl form',
      },
    ],
  },
  {
    key: 'rat',
    name: 'Rat',
    warband: false,
    hp: 3,
    str: 12,
    dex: 8,
    wil: 8,
    armour: 0,
    attacks: 'd6 cleaver',
    critical: null,
    abilities: [],
    wants: 'easy wealth, to take from the weak',
    variantTitle: 'Rat gangs',
    variants: [
      {
        name: 'Dedratz',
        text: 'Construct elaborate scavenged traps',
      },
      {
        name: 'Water Rats',
        text: 'Expert riverboat navigators',
      },
      {
        name: 'Lab Rats',
        text: 'Bizarre looks, innate magical abilities',
      },
      {
        name: 'Trashknights',
        text: '1 armour tin breastplates and helms',
      },
      {
        name: 'Gentlerats',
        text: 'Top hats and rumpled suits',
      },
      {
        name: 'The Kings',
        text: 'Tails locked together in gordian knot',
      },
    ],
  },
  {
    key: 'snake',
    name: 'Snake',
    warband: false,
    hp: 12,
    str: 12,
    dex: 10,
    wil: 10,
    armour: 2,
    attacks: 'd8 bite',
    critical: 'Swallow whole, d4 STR damage per Round until rescued or escape',
    abilities: [],
    wants: 'to sleep undisturbed',
    variantTitle: 'Strange snakes',
    variants: [
      {
        name: 'Wood',
        text: 'Carved stick of wood, ensorcelled into life',
      },
      {
        name: 'Shadow',
        text: 'Slithers always just out of sight',
      },
      {
        name: 'Bone',
        text: 'Snake skeleton, raised from the dead',
      },
      {
        name: 'Eel',
        text: 'Lives underwater. Raises stolen snake eggs',
      },
      {
        name: 'Scroll',
        text: 'Born with a spell etched into its scales',
      },
      {
        name: 'Drake',
        text: 'Has wings, breathes small gouts of fame',
      },
    ],
  },
  {
    key: 'spider',
    name: 'Spider',
    warband: false,
    hp: 6,
    str: 8,
    dex: 15,
    wil: 10,
    armour: 1,
    attacks: 'd6 poison bite (damages DEX instead of STR)',
    critical: 'Carry away in web',
    abilities: [],
    wants: 'to feed its babies',
    variantTitle: 'Spider species',
    variants: [
      {
        name: 'Widow',
        text: 'Bright red markings, d10 damage bite',
      },
      {
        name: 'Wolf',
        text: 'Furry, hunts in packs of d6 spiders',
      },
      {
        name: 'Longlegs',
        text: 'Mostly peaceful, can walk on water',
      },
      {
        name: 'Architect',
        text: 'Weave confusing tunnels of webs',
      },
      {
        name: 'Blink',
        text: 'As an action, can teleport d6 x 10"',
      },
      {
        name: 'Ghost',
        text: 'Can only be harmed by silver or magic weapons',
      },
    ],
  },
];

export const CREATURES_BY_KEY: ReadonlyMap<string, Creature> = new Map(CREATURES.map((c) => [c.key, c]));
