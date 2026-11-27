// Data transcribed mechanically from the Mausritter SRD 2.3 (CC BY 4.0). Do not edit by hand without checking the SRD.
// This work is based on Mausritter (https://mausritter.com), a product of Losing Games and Isaac Williams,
// and is licensed for use under the Creative Commons Attribution 4.0 International (CC BY 4.0) licence.

/** SRD "Recruiting hirelings": how many are looking for work (`number`, a die) and wages per day in pips. */
export type HirelingType = {
  readonly key: string;
  readonly name: string;
  readonly number: string;
  readonly wage: number;
};

export const HIRELING_TYPES: readonly HirelingType[] = [
  { key: 'torchbearer', name: 'Torchbearer', number: 'd6', wage: 1 },
  { key: 'labourer', name: 'Labourer', number: 'd6', wage: 2 },
  { key: 'tunnel-digger', name: 'Tunnel digger', number: 'd4', wage: 5 },
  { key: 'armourer-blacksmith', name: 'Armourer/blacksmith', number: 'd2', wage: 8 },
  { key: 'local-guide', name: 'Local guide', number: 'd4', wage: 10 },
  { key: 'mouse-at-arms', name: 'Mouse-at-arms', number: 'd6', wage: 10 },
  { key: 'scholar', name: 'Scholar', number: 'd2', wage: 20 },
  { key: 'knight', name: 'Knight', number: 'd3', wage: 25 },
  { key: 'interpreter', name: 'Interpreter', number: 'd2', wage: 30 },
];

export const HIRELING_TYPES_BY_KEY: ReadonlyMap<string, HirelingType> = new Map(
  HIRELING_TYPES.map((t) => [t.key, t]),
);
