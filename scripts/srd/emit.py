"""Step 2: write packages/rules/src/srd/{character,magic,seasons,encounters,hexcrawl,settlements,hirelings}.ts
from tables.json. Tables are located by their line number in SRD 2.3 (see generate.sh, which checks the version).

Usage: python3 emit.py <tables.json> <out-dir>
"""
import json, re, sys
T = json.load(open(sys.argv[1])); out = sys.argv[2]
def find(line): 
    t = next(t for t in T if t['line'] == line); return t
def clean(s): return re.sub(r'\*\*(.+?)\*\*', r'\1', s).replace('’', "'").strip()
def bold(s): return s.strip().startswith('**')
def rng(cell):
    cell = cell.strip()
    m = re.fullmatch(r'(\d+)\s*[-–]\s*(\d+)', cell)
    return (int(m.group(1)), int(m.group(2))) if m else (int(cell), int(cell))
def slug(s): return re.sub(r'[^a-z0-9]+', '-', clean(s).lower()).strip('-')
def js(v): return json.dumps(v, ensure_ascii=False)
class Raw:
    """A TypeScript literal emitted as-is (e.g. a die range object), not JSON-quoted."""
    def __init__(self, code): self.code = code
    def __str__(self): return self.code
HDR = "// Data transcribed mechanically from the Mausritter SRD 2.3 (CC BY 4.0). Do not edit by hand without checking the SRD.\n// This work is based on Mausritter (https://mausritter.com), a product of Losing Games and Isaac Williams,\n// and is licensed for use under the Creative Commons Attribution 4.0 International (CC BY 4.0) licence.\n"
def src(section): return f"{{ doc: 'Mausritter SRD 2.3', section: {js(section)} }}"
def table(name, tid, die, entries, section, typ):
    rows = ",\n".join(f"    {{ min: {a}, max: {b}, value: {v} }}" for a, b, v in entries)
    return f"export const {name}: RollTable<{typ}> = {{\n  id: {js(tid)},\n  die: {die if isinstance(die, Raw) else js(die)},\n  source: {src(section)},\n  entries: [\n{rows},\n  ],\n}};\n"

# ---------- character.ts
bg = find(97); bs = find(138); cc = find(151); cp = find(162); det = find(173)
s = HDR + "import type { RollTable } from '../tables/engine';\n\n"
s += "export type Background = { readonly key: string; readonly hp: number; readonly pips: number; readonly name: string; readonly itemA: string; readonly itemB: string };\n\n"
s += "/** SRD \"Backgrounds\": cross-reference HP (d6) with pips (d6). */\nexport const BACKGROUNDS: readonly Background[] = [\n"
s += "".join(f"  {{ key: {js(slug(r[2]))}, hp: {int(r[0])}, pips: {int(r[1])}, name: {js(clean(r[2]))}, itemA: {js(clean(r[3]))}, itemB: {js(clean(r[4]))} }},\n" for r in bg['rows'])
s += "];\n\nexport function backgroundFor(hp: number, pips: number): Background {\n  const b = BACKGROUNDS.find((x) => x.hp === hp && x.pips === pips);\n  if (!b) throw new RangeError(`No background for HP ${hp}, pips ${pips}`);\n  return b;\n}\n\n"
s += "export type Birthsign = { readonly key: string; readonly sign: string; readonly disposition: string };\n"
s += table('BIRTHSIGNS','birthsign','d6',[(*rng(r[0]), f"{{ key: {js(slug(r[1]))}, sign: {js(clean(r[1]))}, disposition: {js(clean(r[2]))} }}") for r in bs['rows']],'Make a mouse › Birthsign','Birthsign') + "\n"
s += table('COAT_COLORS','coat-color','d6',[(*rng(r[0]), js(clean(r[1]))) for r in cc['rows']],'Make a mouse › Coat › Color','string') + "\n"
s += table('COAT_PATTERNS','coat-pattern','d6',[(*rng(r[0]), js(clean(r[1]))) for r in cp['rows']],'Make a mouse › Coat › Pattern','string') + "\n"
s += table('PHYSICAL_DETAILS','physical-detail','d66',[(*rng(r[0]), js(clean(r[1]))) for r in det['rows']],'Make a mouse › Detail','string')
open(f"{out}/character.ts","w").write(s)

# ---------- magic.ts
sp = find(539)
s = HDR + "import type { RollTable } from '../tables/engine';\n\nexport type Spell = { readonly key: string; readonly name: string; readonly effect: string; readonly recharge: string };\n\n"
s += table('SPELLS','spell','2d8',[(*rng(r[0]), f"{{ key: {js(slug(r[1]))}, name: {js(clean(r[1]))}, effect: {js(clean(r[2]))}, recharge: {js(clean(r[3]))} }}") for r in sp['rows']],'Magic › List of spells','Spell')
s += "\nexport const SPELLS_BY_KEY: ReadonlyMap<string, Spell> = new Map(SPELLS.entries.map((e) => [e.value.key, e.value]));\n"
open(f"{out}/magic.ts","w").write(s)

# ---------- seasons.ts (from the Seasons section, where poor weather is bold)
s = HDR + "import type { RollTable } from '../tables/engine';\n\nexport const SEASONS = ['spring', 'summer', 'autumn', 'winter'] as const;\nexport type Season = (typeof SEASONS)[number];\n\n"
s += "/** `poor`: highlighted weather — each Watch of travel requires a STR save or gain Exhausted (SRD \"Seasons\"). */\nexport type Weather = { readonly key: string; readonly text: string; readonly poor: boolean };\n\n"
wl = {'spring':2125,'summer':2148,'autumn':2171,'winter':2194}; el = {'spring':2135,'summer':2158,'autumn':2181,'winter':2204}
for season in wl:
    w = find(wl[season]); e = find(el[season]); S = season.upper()
    s += table(f'WEATHER_{S}',f'weather-{season}','2d6',[(*rng(r[0]), f"{{ key: {js(slug(r[1]))}, text: {js(clean(r[1]))}, poor: {'true' if bold(r[1]) else 'false'} }}") for r in w['rows']],f'Useful tables › Seasons › {season.title()} › Weather','Weather') + "\n"
    s += table(f'SEASONAL_EVENTS_{S}',f'seasonal-event-{season}','d6',[(*rng(r[0]), js(clean(r[1]))) for r in e['rows']],f'Useful tables › Seasons › {season.title()} › Seasonal events','string') + "\n"
s += "export const WEATHER: Readonly<Record<Season, RollTable<Weather>>> = { spring: WEATHER_SPRING, summer: WEATHER_SUMMER, autumn: WEATHER_AUTUMN, winter: WEATHER_WINTER };\n"
s += "export const SEASONAL_EVENTS: Readonly<Record<Season, RollTable<string>>> = { spring: SEASONAL_EVENTS_SPRING, summer: SEASONAL_EVENTS_SUMMER, autumn: SEASONAL_EVENTS_AUTUMN, winter: SEASONAL_EVENTS_WINTER };\n"
open(f"{out}/seasons.ts","w").write(s)

# ---------- encounters.ts
re_ = find(904); hk = find(1192)
s = HDR + "import type { RollTable } from '../tables/engine';\n\nexport type Reaction = { readonly key: string; readonly label: string; readonly prompt: string };\n\n"
ents=[]
for r in re_['rows']:
    m = re.match(r'\*\*(.+?)\.\*\*\s*(.+)', r[1]); ents.append((*rng(r[0]), f"{{ key: {js(slug(m.group(1)))}, label: {js(m.group(1))}, prompt: {js(clean(m.group(2)))} }}"))
s += table('REACTIONS','reaction','2d6',ents,'Running Mausritter › Encounters › Reactions','Reaction') + "\n"
s += table('ADVENTURE_HOOKS','starting-adventure-site-hook','d6',[(*rng(r[0]), js(clean(r[1]))) for r in hk['rows']],'Hexcrawl toolbox › Running a hexcrawl › First session','string')
open(f"{out}/encounters.ts","w").write(s)

# ---------- hexcrawl.ts
ht = find(1225); lm = find(1234); ld = find(1259)
s = HDR + "import type { RollTable } from '../tables/engine';\n\nexport const TERRAINS = ['countryside', 'forest', 'river', 'human-town'] as const;\nexport type Terrain = (typeof TERRAINS)[number];\n\n"
s += table('HEX_TYPES','hex-type','d6',[(*rng(r[0]), js(slug(r[1]))) for r in ht['rows']],'Hexcrawl toolbox › Hex contents › Hex type','Terrain') + "\n"
s += "export type Landmark = { readonly key: string; readonly name: string };\n\n"
cols = lm['header'][1:]
for ci, col in enumerate(cols):
    name = 'LANDMARKS_' + slug(col).upper().replace('-','_')
    s += table(name, f'landmark-{slug(col)}', 'd20', [(*rng(r[0]), f"{{ key: {js(slug(col)+'/'+slug(r[ci+1]))}, name: {js(clean(r[ci+1]))} }}") for r in lm['rows']], f'Hexcrawl toolbox › Hex contents › Landmarks ({col})', 'Landmark') + "\n"
s += "export const LANDMARKS: Readonly<Record<Terrain, RollTable<Landmark>>> = {\n" + "".join(f"  {js(slug(c))}: LANDMARKS_{slug(c).upper().replace('-','_')},\n" for c in cols) + "};\n\n"
def detail_entry(text):
    key = slug(text.split(' (')[0])
    return '{ key: ' + js(key) + ', text: ' + js(clean(text)) + ' }'
# landmark details: d6 group, then d8 within group 2..6
groups = {}; g = None
for r in ld['rows']:
    if r[0]: g = int(r[0])
    groups.setdefault(g, []).append(r)
s += "export type LandmarkDetail = { readonly key: string; readonly text: string };\n\n"
s += "/** d6 = 1 → \"Mouse settlement…\" (generate a settlement); 2–6 → roll d8 on that group. */\n"
s += "export const LANDMARK_DETAIL_SETTLEMENT: LandmarkDetail = " + f"{{ key: 'mouse-settlement', text: {js(clean(groups[1][0][2]))} }};\n\n"
for gi in range(2,7):
    s += table(f'LANDMARK_DETAILS_{gi}', f'landmark-detail-{gi}', 'd8', [(*rng(r[1]), detail_entry(r[2])) for r in groups[gi]], f'Hexcrawl toolbox › Hex contents › Landmark details (d6 = {gi})', 'LandmarkDetail') + "\n"
s += "export const LANDMARK_DETAIL_GROUPS: Readonly<Record<2 | 3 | 4 | 5 | 6, RollTable<LandmarkDetail>>> = { 2: LANDMARK_DETAILS_2, 3: LANDMARK_DETAILS_3, 4: LANDMARK_DETAILS_4, 5: LANDMARK_DETAILS_5, 6: LANDMARK_DETAILS_6 };\n"
open(f"{out}/hexcrawl.ts","w").write(s)

# ---------- settlements.ts
sz = find(1311); gov = find(1326); inh = find(1339); fea = find(1364); ind = find(1389); ev = find(1414); nm = find(1441); tv = find(1460)
s = HDR + "import type { RollTable } from '../tables/engine';\n\nexport const SETTLEMENT_SIZES = ['farm', 'crossroads', 'hamlet', 'village', 'town', 'city'] as const;\nexport type SettlementSize = (typeof SETTLEMENT_SIZES)[number];\n\n"
s += "export type SettlementSizeInfo = { readonly key: SettlementSize; readonly label: string; readonly value: number };\n\n"
keys = ['farm','crossroads','hamlet','village','town','city']
s += "/** Roll 2d6 and use the lowest value (SRD \"Settlement size\"). `value` is the size number used by governance (Farm 1 … City 6). */\n"
s += table('SETTLEMENT_SIZE','settlement-size','d6',[(*rng(r[0]), f"{{ key: {js(keys[i])}, label: {js(clean(r[1]))}, value: {i+1} }}") for i,r in enumerate(sz['rows'])],'Hexcrawl toolbox › Mouse settlements › Settlement size','SettlementSizeInfo') + "\n"
s += "/** Roll d6 + settlement size value (2–12), then `lookup`. */\n"
s += table('GOVERNANCE','governance',Raw("{ min: 2, max: 12 }"),[(*rng(r[0]), js(clean(r[1]))) for r in gov['rows']],'Hexcrawl toolbox › Mouse settlements › Governance','string') + "\n"
for name, t, sec in [('INHABITANTS',inh,'Inhabitants'),('NOTABLE_FEATURES',fea,'Notable feature'),('INDUSTRIES',ind,'Industry'),('SETTLEMENT_EVENTS',ev,'Event')]:
    s += table(name, 'settlement-'+slug(sec), 'd20', [(*rng(r[0]), js(clean(r[1]))) for r in t['rows']], f'Hexcrawl toolbox › Mouse settlements › Settlement details ({sec})', 'string') + "\n"
s += "export type NameSeed = { readonly startA: string; readonly startB: string; readonly endA: string; readonly endB: string };\n"
s += table('SETTLEMENT_NAME_SEEDS','settlement-name-seeds','d12',[(*rng(r[0]), f"{{ startA: {js(clean(r[1]))}, startB: {js(clean(r[2]))}, endA: {js(clean(r[3]))}, endB: {js(clean(r[4]))} }}") for r in nm['rows']],'Hexcrawl toolbox › Mouse settlements › Settlement name seeds','NameSeed') + "\n"
s += "export type TavernSeed = { readonly nameA: string; readonly nameB: string; readonly specialty: string };\n"
s += table('TAVERNS','taverns','d12',[(*rng(r[0]), f"{{ nameA: {js(clean(r[1]))}, nameB: {js(clean(r[2]))}, specialty: {js(clean(r[3]))} }}") for r in tv['rows']],'Hexcrawl toolbox › Mouse settlements › Taverns and inns','TavernSeed')
open(f"{out}/settlements.ts","w").write(s)
# ---------- hirelings.ts
hr = find(575)
def wage(cell):
    m = re.fullmatch(r'(\d+)p', cell.strip()); return int(m.group(1))
s = HDR + "\n/** SRD \"Recruiting hirelings\": how many are looking for work (`number`, a die) and wages per day in pips. */\n"
s += "export type HirelingType = { readonly key: string; readonly name: string; readonly number: string; readonly wage: number };\n\n"
s += "export const HIRELING_TYPES: readonly HirelingType[] = [\n"
s += "".join(f"  {{ key: {js(slug(r[0]))}, name: {js(clean(r[0]))}, number: {js(r[1].strip())}, wage: {wage(r[2])} }},\n" for r in hr['rows'])
s += "];\n\nexport const HIRELING_TYPES_BY_KEY: ReadonlyMap<string, HirelingType> = new Map(HIRELING_TYPES.map((t) => [t.key, t]));\n"
open(f"{out}/hirelings.ts","w").write(s)

print("emitted")
