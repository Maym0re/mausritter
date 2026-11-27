// Data transcribed mechanically from the Mausritter SRD 2.3 (CC BY 4.0). Do not edit by hand without checking the SRD.
// This work is based on Mausritter (https://mausritter.com), a product of Losing Games and Isaac Williams,
// and is licensed for use under the Creative Commons Attribution 4.0 International (CC BY 4.0) licence.
import type { RollTable } from '../tables/engine';

export const SETTLEMENT_SIZES = ['farm', 'crossroads', 'hamlet', 'village', 'town', 'city'] as const;
export type SettlementSize = (typeof SETTLEMENT_SIZES)[number];

export type SettlementSizeInfo = {
  readonly key: SettlementSize;
  readonly label: string;
  readonly value: number;
};

/** Roll 2d6 and use the lowest value (SRD "Settlement size"). `value` is the size number used by governance (Farm 1 … City 6). */
export const SETTLEMENT_SIZE: RollTable<SettlementSizeInfo> = {
  id: 'settlement-size',
  die: 'd6',
  source: { doc: 'Mausritter SRD 2.3', section: 'Hexcrawl toolbox › Mouse settlements › Settlement size' },
  entries: [
    { min: 1, max: 1, value: { key: 'farm', label: 'Farm/manor (1-3 families)', value: 1 } },
    { min: 2, max: 2, value: { key: 'crossroads', label: 'Crossroads (3-5 families)', value: 2 } },
    { min: 3, max: 3, value: { key: 'hamlet', label: 'Hamlet (50-150 mice)', value: 3 } },
    { min: 4, max: 4, value: { key: 'village', label: 'Village (150-300 mice)', value: 4 } },
    { min: 5, max: 5, value: { key: 'town', label: 'Town (300-1000 mice)', value: 5 } },
    { min: 6, max: 6, value: { key: 'city', label: 'City (1000+ mice)', value: 6 } },
  ],
};

/** Roll d6 + settlement size value (2–12), then `lookup`. */
export const GOVERNANCE: RollTable<string> = {
  id: 'governance',
  die: { min: 2, max: 12 },
  source: { doc: 'Mausritter SRD 2.3', section: 'Hexcrawl toolbox › Mouse settlements › Governance' },
  entries: [
    { min: 2, max: 3, value: 'Guided by village elders' },
    { min: 4, max: 5, value: 'Administered by a knight or lower-caste lord' },
    { min: 6, max: 7, value: 'Organised by a guild committee' },
    { min: 8, max: 9, value: 'Free settlement, governed by council of burghermice' },
    { min: 10, max: 11, value: 'House of an upper caste noblemouse' },
    { min: 12, max: 12, value: 'Seat of baronial power' },
  ],
};

export const INHABITANTS: RollTable<string> = {
  id: 'settlement-inhabitants',
  die: 'd20',
  source: {
    doc: 'Mausritter SRD 2.3',
    section: 'Hexcrawl toolbox › Mouse settlements › Settlement details (Inhabitants)',
  },
  entries: [
    { min: 1, max: 1, value: 'Shave elaborate patterns in their fur' },
    { min: 2, max: 2, value: 'Intoxicated by strange plants' },
    { min: 3, max: 3, value: 'Wary of doing business with outsiders' },
    { min: 4, max: 4, value: 'Curious for news from afar' },
    { min: 5, max: 5, value: 'Believe grooming their fur is bad luck' },
    { min: 6, max: 6, value: 'Wear finely embroidered clothes' },
    { min: 7, max: 7, value: 'Brew honey-mead, flavoured with pungent herbs' },
    { min: 8, max: 8, value: 'Cover their faces with long hoods' },
    { min: 9, max: 9, value: "Impoverished by a cat lord's tithes" },
    { min: 10, max: 10, value: 'Ceremonially crop their tails' },
    { min: 11, max: 11, value: 'Brave hunters of large beasts' },
    { min: 12, max: 12, value: 'All descended from single matriarch' },
    { min: 13, max: 13, value: 'Bake delicious berry pies' },
    { min: 14, max: 14, value: 'Lab escapees, naive about the world' },
    { min: 15, max: 15, value: 'Spend their days lazing by a stream' },
    { min: 16, max: 16, value: 'Long-standing blood feud with another settlement' },
    { min: 17, max: 17, value: 'Dig grand tunnels, overseen by the guild' },
    { min: 18, max: 18, value: 'Wear large, wide-brimmed hats' },
    { min: 19, max: 19, value: 'Have laws and customs confusing to outsiders' },
    { min: 20, max: 20, value: 'On friendly terms with a predator' },
  ],
};

export const NOTABLE_FEATURES: RollTable<string> = {
  id: 'settlement-notable-feature',
  die: 'd20',
  source: {
    doc: 'Mausritter SRD 2.3',
    section: 'Hexcrawl toolbox › Mouse settlements › Settlement details (Notable feature)',
  },
  entries: [
    { min: 1, max: 1, value: 'Maze of defensive, trap-filled tunnels' },
    { min: 2, max: 2, value: 'Exceedingly comfortable, well-appointed inn' },
    { min: 3, max: 3, value: 'Shrine carved of black wood' },
    { min: 4, max: 4, value: 'Meditative mushroom garden' },
    { min: 5, max: 5, value: 'Cow skull, repurposed as a guildhouse' },
    { min: 6, max: 6, value: 'Mess of closely packed shanties' },
    { min: 7, max: 7, value: 'Neat rows of hanging wooden houses' },
    { min: 8, max: 8, value: 'Ornate gate, guarded by statues' },
    { min: 9, max: 9, value: 'Secret bat cult temple' },
    { min: 10, max: 10, value: 'Beetle racing rink' },
    { min: 11, max: 11, value: 'Storehouse, stocked with preserves' },
    { min: 12, max: 12, value: 'Hidden riverboat dock' },
    { min: 13, max: 13, value: 'Crumbling marble palace, built by ancient mice' },
    { min: 14, max: 14, value: 'Scavenged human machine, working' },
    { min: 15, max: 15, value: 'Wooden bridge connects the settlement' },
    { min: 16, max: 16, value: 'Unnervingly tall, twisting tower' },
    { min: 17, max: 17, value: 'Beautiful flower garden' },
    { min: 18, max: 18, value: "Pigeon rider's roost" },
    { min: 19, max: 19, value: 'Overgrown statue of an ancient hero' },
    { min: 20, max: 20, value: 'Spiral stairwell, leading deep underground' },
  ],
};

export const INDUSTRIES: RollTable<string> = {
  id: 'settlement-industry',
  die: 'd20',
  source: {
    doc: 'Mausritter SRD 2.3',
    section: 'Hexcrawl toolbox › Mouse settlements › Settlement details (Industry)',
  },
  entries: [
    { min: 1, max: 1, value: 'Farmers, tending to towering crops' },
    { min: 2, max: 2, value: 'Woodcutters, with saws and harnesses' },
    { min: 3, max: 3, value: 'Rough and scarred fishermice, with nets and rafts' },
    { min: 4, max: 4, value: 'Dark and musty mushroom farm' },
    { min: 5, max: 5, value: 'Grains drying on every flat surface' },
    { min: 6, max: 6, value: 'Pungent cheese, cured for years' },
    { min: 7, max: 7, value: 'Gardens of rare herbs. Drying racks are guarded' },
    { min: 8, max: 8, value: 'Hive of bees and their veiled keepers' },
    { min: 9, max: 9, value: 'Merchants and traders, often in need of guards' },
    { min: 10, max: 10, value: 'Stonemasons, working a nearby quarry' },
    { min: 11, max: 11, value: 'Flour mill, driven by a large water-wheel' },
    { min: 12, max: 12, value: 'Deep mine for iron, silver or tin' },
    { min: 13, max: 13, value: 'Keep silkworms and weave fine cloth' },
    { min: 14, max: 14, value: 'Expert explorers of caves and tunnels' },
    { min: 15, max: 15, value: 'Kiln-fired pottery, glazed in cheerful colours' },
    { min: 16, max: 16, value: 'Wool mill, draped in bright cloth' },
    { min: 17, max: 17, value: 'Excellent school, rowdy pupils' },
    { min: 18, max: 18, value: 'Bustling, well-stocked market' },
    { min: 19, max: 19, value: 'Smelly scavenged trash pile, carefully picked over' },
    { min: 20, max: 20, value: 'Beautiful furniture of carved and polished wood' },
  ],
};

export const SETTLEMENT_EVENTS: RollTable<string> = {
  id: 'settlement-event',
  die: 'd20',
  source: {
    doc: 'Mausritter SRD 2.3',
    section: 'Hexcrawl toolbox › Mouse settlements › Settlement details (Event)',
  },
  entries: [
    { min: 1, max: 1, value: 'Disaster, everyone packing to leave' },
    { min: 2, max: 2, value: 'Wedding, streets decked in flowers' },
    { min: 3, max: 3, value: 'Preparing for grand seasonal feast' },
    { min: 4, max: 4, value: 'An illness has struck' },
    { min: 5, max: 5, value: 'Storehouse has been plundered by insects' },
    { min: 6, max: 6, value: 'Market day, farmers flock to the settlement' },
    { min: 7, max: 7, value: "Mice are at each other's throats" },
    { min: 8, max: 8, value: 'Warband forming to defeat a beast' },
    { min: 9, max: 9, value: 'Several children have gone missing' },
    { min: 10, max: 10, value: 'Noblemouse makes a frivolous demand' },
    { min: 11, max: 11, value: 'Traveling theatre troupe arrives' },
    { min: 12, max: 12, value: 'Funeral, streets thick with smoke' },
    { min: 13, max: 13, value: 'Conman whips up an irrational scheme' },
    { min: 14, max: 14, value: 'Pet beetle gone mad, attacking mice' },
    { min: 15, max: 15, value: 'Faerie emissary with an impossible request' },
    { min: 16, max: 16, value: 'Strangely quick-growing plant nearby' },
    { min: 17, max: 17, value: 'Valuable heirloom has a been stolen' },
    { min: 18, max: 18, value: 'Cat lord demands a heavy tithe' },
    { min: 19, max: 19, value: 'Coming of age ceremony for the young mice' },
    { min: 20, max: 20, value: 'Wizard tower arrives on tortoise-back' },
  ],
};

export type NameSeed = {
  readonly startA: string;
  readonly startB: string;
  readonly endA: string;
  readonly endB: string;
};
export const SETTLEMENT_NAME_SEEDS: RollTable<NameSeed> = {
  id: 'settlement-name-seeds',
  die: 'd12',
  source: {
    doc: 'Mausritter SRD 2.3',
    section: 'Hexcrawl toolbox › Mouse settlements › Settlement name seeds',
  },
  entries: [
    { min: 1, max: 1, value: { startA: 'Oaks', startB: 'Swamp', endA: 'thorpe', endB: 'stand' } },
    { min: 2, max: 2, value: { startA: 'Berry', startB: 'Owl', endA: 'ville', endB: 'hill' } },
    { min: 3, max: 3, value: { startA: 'Willow', startB: 'Fox', endA: 'mill', endB: 'tower' } },
    { min: 4, max: 4, value: { startA: 'Stump', startB: 'Acorn', endA: 'dale', endB: 'farm' } },
    { min: 5, max: 5, value: { startA: 'Pine', startB: 'Copper', endA: 'grove', endB: 'bridge' } },
    { min: 6, max: 6, value: { startA: 'Moon', startB: 'Robber', endA: 'town', endB: 'gate' } },
    { min: 7, max: 7, value: { startA: 'Green', startB: 'Colby', endA: 'vale', endB: 'creek' } },
    { min: 8, max: 8, value: { startA: 'Black', startB: 'Drain', endA: 'seed', endB: 'pond' } },
    { min: 9, max: 9, value: { startA: 'Stone', startB: 'Rose', endA: 'ashe', endB: 'nest' } },
    { min: 10, max: 10, value: { startA: 'Hill', startB: 'Copper', endA: 'bush', endB: 'ford' } },
    { min: 11, max: 11, value: { startA: 'Fig', startB: 'Friend', endA: 'stitch', endB: 'grave' } },
    { min: 12, max: 12, value: { startA: 'Apple', startB: 'Trunk', endA: 'shine', endB: 'burn' } },
  ],
};

export type TavernSeed = { readonly nameA: string; readonly nameB: string; readonly specialty: string };
export const TAVERNS: RollTable<TavernSeed> = {
  id: 'taverns',
  die: 'd12',
  source: { doc: 'Mausritter SRD 2.3', section: 'Hexcrawl toolbox › Mouse settlements › Taverns and inns' },
  entries: [
    { min: 1, max: 1, value: { nameA: 'White', nameB: 'Beetle', specialty: 'Spiced baked carrot' } },
    { min: 2, max: 2, value: { nameA: 'Green', nameB: 'Fox', specialty: 'Boiled worm broth' } },
    { min: 3, max: 3, value: { nameA: 'Black', nameB: 'Wedge', specialty: 'Blackberry pie' } },
    { min: 4, max: 4, value: { nameA: 'Red', nameB: 'Kernel', specialty: 'Pungent aged cheese' } },
    { min: 5, max: 5, value: { nameA: 'Silver', nameB: 'Rat', specialty: 'Barley porridge' } },
    { min: 6, max: 6, value: { nameA: 'Crooked', nameB: 'Cheese', specialty: 'Thick river-fish steak' } },
    { min: 7, max: 7, value: { nameA: 'Friendly', nameB: 'Eagle', specialty: 'Baked apple' } },
    { min: 8, max: 8, value: { nameA: 'Hidden', nameB: 'Worm', specialty: 'Fried, crumbed insect legs' } },
    { min: 9, max: 9, value: { nameA: 'Wiley', nameB: 'Bee', specialty: 'Fresh buttered bread' } },
    { min: 10, max: 10, value: { nameA: 'Glass', nameB: 'Lantern', specialty: 'Scavenged candy' } },
    { min: 11, max: 11, value: { nameA: 'Thorny', nameB: 'Rose', specialty: 'Honey-roasted seeds' } },
    { min: 12, max: 12, value: { nameA: 'Broken', nameB: 'Knight', specialty: 'Mushroom stew' } },
  ],
};
