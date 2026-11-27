// Data transcribed mechanically from the Mausritter SRD 2.3 (CC BY 4.0). Do not edit by hand without checking the SRD.
// This work is based on Mausritter (https://mausritter.com), a product of Losing Games and Isaac Williams,
// and is licensed for use under the Creative Commons Attribution 4.0 International (CC BY 4.0) licence.
import type { RollTable } from '../tables/engine';

export const SEASONS = ['spring', 'summer', 'autumn', 'winter'] as const;
export type Season = (typeof SEASONS)[number];

/** `poor`: highlighted weather — each Watch of travel requires a STR save or gain Exhausted (SRD "Seasons"). */
export type Weather = { readonly key: string; readonly text: string; readonly poor: boolean };

export const WEATHER_SPRING: RollTable<Weather> = {
  id: 'weather-spring',
  die: '2d6',
  source: { doc: 'Mausritter SRD 2.3', section: 'Useful tables › Seasons › Spring › Weather' },
  entries: [
    { min: 2, max: 2, value: { key: 'rain-storm', text: 'Rain storm', poor: true } },
    { min: 3, max: 5, value: { key: 'drizzle', text: 'Drizzle', poor: false } },
    { min: 6, max: 8, value: { key: 'overcast', text: 'Overcast', poor: false } },
    { min: 9, max: 11, value: { key: 'bright-and-sunny', text: 'Bright and sunny', poor: false } },
    { min: 12, max: 12, value: { key: 'clear-and-warm', text: 'Clear and warm', poor: false } },
  ],
};

export const SEASONAL_EVENTS_SPRING: RollTable<string> = {
  id: 'seasonal-event-spring',
  die: 'd6',
  source: { doc: 'Mausritter SRD 2.3', section: 'Useful tables › Seasons › Spring › Seasonal events' },
  entries: [
    { min: 1, max: 1, value: 'Flooding washes away an important landmark' },
    { min: 2, max: 2, value: 'Mother bird, very protective of her eggs' },
    { min: 3, max: 3, value: "Merchant's cart sunken in a pool of mud" },
    { min: 4, max: 4, value: 'Migrating butterflies, hungry for nectar' },
    { min: 5, max: 5, value: 'Mice weaving wreathes of flowers to prepare for...' },
    { min: 6, max: 6, value: 'Wedding festival, a joyous procession' },
  ],
};

export const WEATHER_SUMMER: RollTable<Weather> = {
  id: 'weather-summer',
  die: '2d6',
  source: { doc: 'Mausritter SRD 2.3', section: 'Useful tables › Seasons › Summer › Weather' },
  entries: [
    { min: 2, max: 2, value: { key: 'thunder-storm', text: 'Thunder storm', poor: true } },
    { min: 3, max: 5, value: { key: 'very-hot', text: 'Very hot', poor: true } },
    { min: 6, max: 8, value: { key: 'clear-hot', text: 'Clear, hot', poor: false } },
    { min: 9, max: 11, value: { key: 'pleasantly-sunny', text: 'Pleasantly sunny', poor: false } },
    { min: 12, max: 12, value: { key: 'beautifully-warm', text: 'Beautifully warm', poor: false } },
  ],
};

export const SEASONAL_EVENTS_SUMMER: RollTable<string> = {
  id: 'seasonal-event-summer',
  die: 'd6',
  source: { doc: 'Mausritter SRD 2.3', section: 'Useful tables › Seasons › Summer › Seasonal events' },
  entries: [
    { min: 1, max: 1, value: 'Heat wave makes travel exhausting for next week' },
    { min: 2, max: 2, value: 'Baby bird, fallen from nest' },
    { min: 3, max: 3, value: 'Pleasant and refreshing sun shower' },
    { min: 4, max: 4, value: "Swarm of locusts destroy a settlement's crops" },
    { min: 5, max: 5, value: 'Mice building elaborate costumes to prepare for...' },
    { min: 6, max: 6, value: 'Midsummer festival, a wild dance' },
  ],
};

export const WEATHER_AUTUMN: RollTable<Weather> = {
  id: 'weather-autumn',
  die: '2d6',
  source: { doc: 'Mausritter SRD 2.3', section: 'Useful tables › Seasons › Autumn › Weather' },
  entries: [
    { min: 2, max: 2, value: { key: 'wild-winds', text: 'Wild winds', poor: true } },
    { min: 3, max: 5, value: { key: 'heavy-rain', text: 'Heavy rain', poor: true } },
    { min: 6, max: 8, value: { key: 'cool', text: 'Cool', poor: false } },
    { min: 9, max: 11, value: { key: 'patchy-rain', text: 'Patchy rain', poor: false } },
    { min: 12, max: 12, value: { key: 'clear-and-crisp', text: 'Clear and crisp', poor: false } },
  ],
};

export const SEASONAL_EVENTS_AUTUMN: RollTable<string> = {
  id: 'seasonal-event-autumn',
  die: 'd6',
  source: { doc: 'Mausritter SRD 2.3', section: 'Useful tables › Seasons › Autumn › Seasonal events' },
  entries: [
    { min: 1, max: 1, value: 'An important tree is felled by wild winds' },
    { min: 2, max: 2, value: 'Mother bird, distraught from children leaving home' },
    { min: 3, max: 3, value: 'A large patch of mushrooms emerges overnight' },
    { min: 4, max: 4, value: 'Rumors that truffles are growing nearby' },
    { min: 5, max: 5, value: 'Mice carrying bundles of grain and baking pies for...' },
    { min: 6, max: 6, value: 'Harvest festival, a grand feast' },
  ],
};

export const WEATHER_WINTER: RollTable<Weather> = {
  id: 'weather-winter',
  die: '2d6',
  source: { doc: 'Mausritter SRD 2.3', section: 'Useful tables › Seasons › Winter › Weather' },
  entries: [
    { min: 2, max: 2, value: { key: 'snow-storm', text: 'Snow storm', poor: true } },
    { min: 3, max: 5, value: { key: 'sleet', text: 'Sleet', poor: true } },
    { min: 6, max: 8, value: { key: 'bitter-cold', text: 'Bitter cold', poor: true } },
    { min: 9, max: 11, value: { key: 'overcast', text: 'Overcast', poor: false } },
    { min: 12, max: 12, value: { key: 'clear-and-crisp', text: 'Clear and crisp', poor: false } },
  ],
};

export const SEASONAL_EVENTS_WINTER: RollTable<string> = {
  id: 'seasonal-event-winter',
  die: 'd6',
  source: { doc: 'Mausritter SRD 2.3', section: 'Useful tables › Seasons › Winter › Seasonal events' },
  entries: [
    { min: 1, max: 1, value: 'Snow prevents above-ground movement for a week' },
    { min: 2, max: 2, value: 'Bird with a broken wing, old and grey' },
    { min: 3, max: 3, value: 'Lost migrating duck, separated by the flock' },
    { min: 4, max: 4, value: 'Travellers disappear in a fast moving storm' },
    { min: 5, max: 5, value: 'Mice building an effigy of old Winter to prepare for...' },
    { min: 6, max: 6, value: 'Midwinter festival, a magnificent bonfire' },
  ],
};

export const WEATHER: Readonly<Record<Season, RollTable<Weather>>> = {
  spring: WEATHER_SPRING,
  summer: WEATHER_SUMMER,
  autumn: WEATHER_AUTUMN,
  winter: WEATHER_WINTER,
};
export const SEASONAL_EVENTS: Readonly<Record<Season, RollTable<string>>> = {
  spring: SEASONAL_EVENTS_SPRING,
  summer: SEASONAL_EVENTS_SUMMER,
  autumn: SEASONAL_EVENTS_AUTUMN,
  winter: SEASONAL_EVENTS_WINTER,
};
