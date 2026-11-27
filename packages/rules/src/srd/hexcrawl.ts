// Data transcribed mechanically from the Mausritter SRD 2.3 (CC BY 4.0). Do not edit by hand without checking the SRD.
// This work is based on Mausritter (https://mausritter.com), a product of Losing Games and Isaac Williams,
// and is licensed for use under the Creative Commons Attribution 4.0 International (CC BY 4.0) licence.
import type { RollTable } from '../tables/engine';

export const TERRAINS = ['countryside', 'forest', 'river', 'human-town'] as const;
export type Terrain = (typeof TERRAINS)[number];

export const HEX_TYPES: RollTable<Terrain> = {
  id: 'hex-type',
  die: 'd6',
  source: { doc: 'Mausritter SRD 2.3', section: 'Hexcrawl toolbox › Hex contents › Hex type' },
  entries: [
    { min: 1, max: 2, value: 'countryside' },
    { min: 3, max: 4, value: 'forest' },
    { min: 5, max: 5, value: 'river' },
    { min: 6, max: 6, value: 'human-town' },
  ],
};

export type Landmark = { readonly key: string; readonly name: string };

export const LANDMARKS_COUNTRYSIDE: RollTable<Landmark> = {
  id: 'landmark-countryside',
  die: 'd20',
  source: { doc: 'Mausritter SRD 2.3', section: 'Hexcrawl toolbox › Hex contents › Landmarks (Countryside)' },
  entries: [
    { min: 1, max: 1, value: { key: 'countryside/anthill', name: 'Anthill' } },
    { min: 2, max: 2, value: { key: 'countryside/beech-lightning-split', name: 'Beech, lightning split' } },
    { min: 3, max: 3, value: { key: 'countryside/bone-white-tree', name: 'Bone-white tree' } },
    { min: 4, max: 4, value: { key: 'countryside/cow-skeleton', name: 'Cow skeleton' } },
    { min: 5, max: 5, value: { key: 'countryside/field-of-flowers', name: 'Field of flowers' } },
    { min: 6, max: 6, value: { key: 'countryside/field-of-wheat', name: 'Field of wheat' } },
    { min: 7, max: 7, value: { key: 'countryside/hedge-row', name: 'Hedge row' } },
    { min: 8, max: 8, value: { key: 'countryside/hollow-tree-stump', name: 'Hollow tree stump' } },
    { min: 9, max: 9, value: { key: 'countryside/huge-flat-rock', name: 'Huge flat rock' } },
    { min: 10, max: 10, value: { key: 'countryside/lily-lined-pond', name: 'Lily-lined pond' } },
    { min: 11, max: 11, value: { key: 'countryside/massive-fallen-tree', name: 'Massive fallen tree' } },
    { min: 12, max: 12, value: { key: 'countryside/old-craggy-oak', name: 'Old craggy oak' } },
    { min: 13, max: 13, value: { key: 'countryside/old-farmhouse', name: 'Old farmhouse' } },
    { min: 14, max: 14, value: { key: 'countryside/quiet-dirt-road', name: 'Quiet dirt road' } },
    { min: 15, max: 15, value: { key: 'countryside/rabbit-warren', name: 'Rabbit warren' } },
    { min: 16, max: 16, value: { key: 'countryside/sparrow-nest', name: 'Sparrow nest' } },
    { min: 17, max: 17, value: { key: 'countryside/stand-of-pine-trees', name: 'Stand of pine trees' } },
    { min: 18, max: 18, value: { key: 'countryside/steep-hill', name: 'Steep hill' } },
    { min: 19, max: 19, value: { key: 'countryside/stone-wall', name: 'Stone wall' } },
    { min: 20, max: 20, value: { key: 'countryside/tangle-of-fig-roots', name: 'Tangle of fig roots' } },
  ],
};

export const LANDMARKS_FOREST: RollTable<Landmark> = {
  id: 'landmark-forest',
  die: 'd20',
  source: { doc: 'Mausritter SRD 2.3', section: 'Hexcrawl toolbox › Hex contents › Landmarks (Forest)' },
  entries: [
    { min: 1, max: 1, value: { key: 'forest/abandoned-shack', name: 'Abandoned shack' } },
    { min: 2, max: 2, value: { key: 'forest/bright-clearing', name: 'Bright clearing' } },
    { min: 3, max: 3, value: { key: 'forest/cascading-waterfalls', name: 'Cascading waterfalls' } },
    { min: 4, max: 4, value: { key: 'forest/cliff-face', name: 'Cliff face' } },
    { min: 5, max: 5, value: { key: 'forest/cold-fresh-spring', name: 'Cold, fresh spring' } },
    { min: 6, max: 6, value: { key: 'forest/dense-underbrush', name: 'Dense underbrush' } },
    { min: 7, max: 7, value: { key: 'forest/face-in-ancient-oak', name: 'Face in ancient oak' } },
    { min: 8, max: 8, value: { key: 'forest/fox-hole', name: 'Fox hole' } },
    { min: 9, max: 9, value: { key: 'forest/grove-of-ferns', name: 'Grove of ferns' } },
    { min: 10, max: 10, value: { key: 'forest/hollow-tree-stump', name: 'Hollow tree stump' } },
    { min: 11, max: 11, value: { key: 'forest/huge-pine-tree', name: 'Huge pine tree' } },
    { min: 12, max: 12, value: { key: 'forest/human-walking-track', name: 'Human walking track' } },
    { min: 13, max: 13, value: { key: 'forest/human-made-clearing', name: 'Human-made clearing' } },
    { min: 14, max: 14, value: { key: 'forest/meandering-brook', name: 'Meandering brook' } },
    { min: 15, max: 15, value: { key: 'forest/overgrown-ruins', name: 'Overgrown ruins' } },
    { min: 16, max: 16, value: { key: 'forest/ring-of-stones', name: 'Ring of stones' } },
    { min: 17, max: 17, value: { key: 'forest/rocky-outcropping', name: 'Rocky outcropping' } },
    { min: 18, max: 18, value: { key: 'forest/sunken-hollow', name: 'Sunken hollow' } },
    { min: 19, max: 19, value: { key: 'forest/tangle-of-roots', name: 'Tangle of roots' } },
    { min: 20, max: 20, value: { key: 'forest/termite-riddled-tree', name: 'Termite-riddled tree' } },
  ],
};

export const LANDMARKS_RIVER: RollTable<Landmark> = {
  id: 'landmark-river',
  die: 'd20',
  source: { doc: 'Mausritter SRD 2.3', section: 'Hexcrawl toolbox › Hex contents › Landmarks (River)' },
  entries: [
    { min: 1, max: 1, value: { key: 'river/canal-lock', name: 'Canal lock' } },
    { min: 2, max: 2, value: { key: 'river/converging-tributaries', name: 'Converging tributaries' } },
    { min: 3, max: 3, value: { key: 'river/draping-willow', name: 'Draping willow' } },
    { min: 4, max: 4, value: { key: 'river/eroded-riverbank', name: 'Eroded riverbank' } },
    { min: 5, max: 5, value: { key: 'river/fallen-tree-crossing', name: 'Fallen tree crossing' } },
    { min: 6, max: 6, value: { key: 'river/high-waterfall', name: 'High waterfall' } },
    { min: 7, max: 7, value: { key: 'river/huge-boulder', name: 'Huge boulder' } },
    { min: 8, max: 8, value: { key: 'river/huge-concrete-dam', name: 'Huge concrete dam' } },
    { min: 9, max: 9, value: { key: 'river/isolated-island', name: 'Isolated island' } },
    { min: 10, max: 10, value: { key: 'river/muddy-flats', name: 'Muddy flats' } },
    { min: 11, max: 11, value: { key: 'river/rocky-rapids', name: 'Rocky rapids' } },
    { min: 12, max: 12, value: { key: 'river/row-of-dead-trees', name: 'Row of dead trees' } },
    { min: 13, max: 13, value: { key: 'river/silty-dam', name: 'Silty dam' } },
    { min: 14, max: 14, value: { key: 'river/stepping-stones', name: 'Stepping-stones' } },
    { min: 15, max: 15, value: { key: 'river/stone-bridge', name: 'Stone bridge' } },
    { min: 16, max: 16, value: { key: 'river/stony-shallows', name: 'Stony shallows' } },
    { min: 17, max: 17, value: { key: 'river/submerged-trash', name: 'Submerged trash' } },
    { min: 18, max: 18, value: { key: 'river/sunken-barge', name: 'Sunken barge' } },
    { min: 19, max: 19, value: { key: 'river/twisted-roots', name: 'Twisted roots' } },
    { min: 20, max: 20, value: { key: 'river/wooden-bridge', name: 'Wooden bridge' } },
  ],
};

export const LANDMARKS_HUMAN_TOWN: RollTable<Landmark> = {
  id: 'landmark-human-town',
  die: 'd20',
  source: { doc: 'Mausritter SRD 2.3', section: 'Hexcrawl toolbox › Hex contents › Landmarks (Human town)' },
  entries: [
    { min: 1, max: 1, value: { key: 'human-town/abandoned-car', name: 'Abandoned car' } },
    { min: 2, max: 2, value: { key: 'human-town/apartment-balcony', name: 'Apartment balcony' } },
    { min: 3, max: 3, value: { key: 'human-town/blackberry-hedge', name: 'Blackberry hedge' } },
    { min: 4, max: 4, value: { key: 'human-town/busy-road', name: 'Busy road' } },
    { min: 5, max: 5, value: { key: 'human-town/drainpipe-outlet', name: 'Drainpipe outlet' } },
    { min: 6, max: 6, value: { key: 'human-town/dumped-furniture', name: 'Dumped furniture' } },
    { min: 7, max: 7, value: { key: 'human-town/greenhouse', name: 'Greenhouse' } },
    { min: 8, max: 8, value: { key: 'human-town/mouse-ruins', name: 'Mouse ruins' } },
    { min: 9, max: 9, value: { key: 'human-town/newly-built-house', name: 'Newly built house' } },
    { min: 10, max: 10, value: { key: 'human-town/overgrown-garden-bed', name: 'Overgrown garden bed' } },
    { min: 11, max: 11, value: { key: 'human-town/pigeon-nest', name: 'Pigeon nest' } },
    { min: 12, max: 12, value: { key: 'human-town/pile-of-trash', name: 'Pile of trash' } },
    { min: 13, max: 13, value: { key: 'human-town/rocky-riverbed', name: 'Rocky riverbed' } },
    { min: 14, max: 14, value: { key: 'human-town/shopping-trolley', name: 'Shopping trolley' } },
    { min: 15, max: 15, value: { key: 'human-town/stagnant-pond', name: 'Stagnant pond' } },
    { min: 16, max: 16, value: { key: 'human-town/steel-bridge', name: 'Steel bridge' } },
    { min: 17, max: 17, value: { key: 'human-town/trash-filled-skip', name: 'Trash-filled skip' } },
    { min: 18, max: 18, value: { key: 'human-town/tree-lined-footpath', name: 'Tree-lined footpath' } },
    { min: 19, max: 19, value: { key: 'human-town/underground-car-park', name: 'Underground car park' } },
    { min: 20, max: 20, value: { key: 'human-town/woodshed', name: 'Woodshed' } },
  ],
};

export const LANDMARKS: Readonly<Record<Terrain, RollTable<Landmark>>> = {
  countryside: LANDMARKS_COUNTRYSIDE,
  forest: LANDMARKS_FOREST,
  river: LANDMARKS_RIVER,
  'human-town': LANDMARKS_HUMAN_TOWN,
};

export type LandmarkDetail = { readonly key: string; readonly text: string };

/** d6 = 1 → "Mouse settlement…" (generate a settlement); 2–6 → roll d8 on that group. */
export const LANDMARK_DETAIL_SETTLEMENT: LandmarkDetail = {
  key: 'mouse-settlement',
  text: 'Mouse settlement...',
};

export const LANDMARK_DETAILS_2: RollTable<LandmarkDetail> = {
  id: 'landmark-detail-2',
  die: 'd8',
  source: {
    doc: 'Mausritter SRD 2.3',
    section: 'Hexcrawl toolbox › Hex contents › Landmark details (d6 = 2)',
  },
  entries: [
    {
      min: 1,
      max: 1,
      value: { key: 'small-mouse-farm', text: 'Small mouse farm (What threatens their crops?)' },
    },
    {
      min: 2,
      max: 2,
      value: { key: 'noblemouse-s-castle', text: "Noblemouse's castle (What does it defend against?)" },
    },
    {
      min: 3,
      max: 3,
      value: { key: 'friendly-mouse-roadhouse', text: 'Friendly mouse roadhouse (What is in the basement?)' },
    },
    {
      min: 4,
      max: 4,
      value: { key: 'mouse-hunting-lodge', text: 'Mouse hunting lodge (What is their quarry?)' },
    },
    { min: 5, max: 5, value: { key: 'mining-outpost', text: 'Mining outpost (What have they uncovered?)' } },
    {
      min: 6,
      max: 6,
      value: { key: 'mouse-hermit-s-hut', text: "Mouse hermit's hut (Why do they shun society?)" },
    },
    { min: 7, max: 7, value: { key: 'natural-caves', text: 'Natural caves (What is living here?)' } },
    {
      min: 8,
      max: 8,
      value: { key: 'hedge-knight-s-tower', text: "Hedge-knight's tower (What is their quest?)" },
    },
  ],
};

export const LANDMARK_DETAILS_3: RollTable<LandmarkDetail> = {
  id: 'landmark-detail-3',
  die: 'd8',
  source: {
    doc: 'Mausritter SRD 2.3',
    section: 'Hexcrawl toolbox › Hex contents › Landmark details (d6 = 3)',
  },
  entries: [
    {
      min: 1,
      max: 1,
      value: { key: 'songbird-s-nest', text: "Songbird's nest (What sad tales do they sing of?)" },
    },
    {
      min: 2,
      max: 2,
      value: {
        key: 'tribe-of-huge-peaceful-beasts',
        text: 'Tribe of huge, peaceful beasts (What do they fear?)',
      },
    },
    {
      min: 3,
      max: 3,
      value: { key: 'rat-bandit-hideout', text: 'Rat bandit hideout (Who do they prey on?)' },
    },
    {
      min: 4,
      max: 4,
      value: { key: 'crow-coven-s-spire', text: "Crow coven's spire (What spells do they caw?)" },
    },
    { min: 5, max: 5, value: { key: 'hive-of-insects', text: 'Hive of insects (What do they hunger for?)' } },
    {
      min: 6,
      max: 6,
      value: {
        key: 'den-of-a-great-predator',
        text: 'Den of a great predator (What treasure do they guard?)',
      },
    },
    {
      min: 7,
      max: 7,
      value: { key: 'frog-fortress', text: 'Frog fortress (What lies hidden in the dungeon?)' },
    },
    {
      min: 8,
      max: 8,
      value: { key: 'mouse-wizard-s-tower', text: "Mouse wizard's tower (What is spell almost finished?)" },
    },
  ],
};

export const LANDMARK_DETAILS_4: RollTable<LandmarkDetail> = {
  id: 'landmark-detail-4',
  die: 'd8',
  source: {
    doc: 'Mausritter SRD 2.3',
    section: 'Hexcrawl toolbox › Hex contents › Landmark details (d6 = 4)',
  },
  entries: [
    {
      min: 1,
      max: 1,
      value: { key: 'dangerous-natural-feature', text: 'Dangerous natural feature (How can it be avoided?)' },
    },
    {
      min: 2,
      max: 2,
      value: { key: 'lonely-shrine', text: 'Lonely shrine (Who maintains it? What do they worship?)' },
    },
    {
      min: 3,
      max: 3,
      value: { key: 'noblemouse-s-manor', text: "Noblemouse's manor (Why was it abandoned?)" },
    },
    {
      min: 4,
      max: 4,
      value: { key: 'abandoned-settlement', text: 'Abandoned settlement (What clues did they leave?)' },
    },
    {
      min: 5,
      max: 5,
      value: { key: 'ruined-watchtower', text: 'Ruined watchtower (What did it guard from?)' },
    },
    {
      min: 6,
      max: 6,
      value: {
        key: 'natural-feature-peaceful-and-safe',
        text: 'Natural feature, peaceful and safe (Who gathers here?)',
      },
    },
    {
      min: 7,
      max: 7,
      value: {
        key: 'natural-feature-out-of-place',
        text: 'Natural feature, out of place (How did it form?)',
      },
    },
    { min: 8, max: 8, value: { key: 'rickety-bridge', text: 'Rickety bridge (What does it cross over?)' } },
  ],
};

export const LANDMARK_DETAILS_5: RollTable<LandmarkDetail> = {
  id: 'landmark-detail-5',
  die: 'd8',
  source: {
    doc: 'Mausritter SRD 2.3',
    section: 'Hexcrawl toolbox › Hex contents › Landmark details (d6 = 5)',
  },
  entries: [
    {
      min: 1,
      max: 1,
      value: { key: 'ancient-bat-cult-temple', text: 'Ancient bat cult temple (What was summoned?)' },
    },
    {
      min: 2,
      max: 2,
      value: { key: 'faerie-ring', text: 'Faerie ring (What business do the faeries have here?)' },
    },
    {
      min: 3,
      max: 3,
      value: { key: 'beetle-graveyard', text: 'Beetle graveyard (What do the ghosts want?)' },
    },
    { min: 4, max: 4, value: { key: 'mouse-witch-s-hut', text: "Mouse witch's hut (What does she brew?)" } },
    { min: 5, max: 5, value: { key: 'small-deep-pond', text: 'Small, deep pond (What is at the bottom?)' } },
    {
      min: 6,
      max: 6,
      value: { key: 'out-of-season-plantlife', text: 'Out-of-season plantlife (Why are they growing here?)' },
    },
    {
      min: 7,
      max: 7,
      value: { key: 'owl-sorcerer-s-nest', text: "Owl sorcerer's nest (What are they searching for?)" },
    },
    {
      min: 8,
      max: 8,
      value: { key: 'strange-magical-anomaly', text: 'Strange magical anomaly (Why is it spreading?)' },
    },
  ],
};

export const LANDMARK_DETAILS_6: RollTable<LandmarkDetail> = {
  id: 'landmark-detail-6',
  die: 'd8',
  source: {
    doc: 'Mausritter SRD 2.3',
    section: 'Hexcrawl toolbox › Hex contents › Landmark details (d6 = 6)',
  },
  entries: [
    {
      min: 1,
      max: 1,
      value: {
        key: 'crashed-lilliputian-airship',
        text: 'Crashed Lilliputian airship (How can it be repaired?)',
      },
    },
    { min: 2, max: 2, value: { key: 'humming-stone', text: 'Humming stone (What happens when touched?)' } },
    {
      min: 3,
      max: 3,
      value: { key: 'completely-lifeless', text: 'Completely lifeless (What disaster has occurred?)' },
    },
    {
      min: 4,
      max: 4,
      value: { key: 'regularly-used-by-humans', text: 'Regularly used by humans (What do they do here?)' },
    },
    { min: 5, max: 5, value: { key: 'damaged-by-humans', text: 'Damaged by humans (What have they done?)' } },
    {
      min: 6,
      max: 6,
      value: {
        key: 'ancient-ruins-of-a-past-civilisation',
        text: 'Ancient ruins of a past civilisation (Who built this?)',
      },
    },
    {
      min: 7,
      max: 7,
      value: { key: 'cat-lord-s-hunting-ground', text: "Cat lord's hunting ground (What trophies remain?)" },
    },
    {
      min: 8,
      max: 8,
      value: {
        key: 'repurposed-human-construction',
        text: 'Repurposed human construction (How is it used?)',
      },
    },
  ],
};

export const LANDMARK_DETAIL_GROUPS: Readonly<Record<2 | 3 | 4 | 5 | 6, RollTable<LandmarkDetail>>> = {
  2: LANDMARK_DETAILS_2,
  3: LANDMARK_DETAILS_3,
  4: LANDMARK_DETAILS_4,
  5: LANDMARK_DETAILS_5,
  6: LANDMARK_DETAILS_6,
};
