"""Step 5: write packages/rules/src/srd/factions.ts from the SRD "Example factions" section:
each faction's resources and goals with their progress marks (one ○ per mark).

Usage: python3 factions.py <srd.md> <out.ts>
"""
import json, re, sys

src_path, out_path = sys.argv[1], sys.argv[2]
lines = open(src_path, encoding='utf-8').read().splitlines()
start = lines.index('## Example factions')
end = next(i for i in range(start + 1, len(lines)) if lines[i].startswith('# ') or lines[i].startswith('## '))
section = lines[start:end]

def clean(t):
    return t.replace('’', "'").strip()

def slug(t):
    return re.sub(r'[^a-z0-9]+', '-', t.lower()).strip('-')

factions = []
current, part = None, None
for line in section:
    m = re.match(r'^### \d+\. (.+)$', line)
    if m:
        current = {'key': slug(m.group(1)), 'name': clean(m.group(1)), 'resources': [], 'goals': []}
        factions.append(current)
        continue
    if line.startswith('#### '):
        part = line[5:].strip()
        continue
    item = re.match(r'^- (.+)$', line)
    if not item or current is None:
        continue
    text = item.group(1).strip()
    if part == 'Resources':
        current['resources'].append(clean(text))
    elif part == 'Goals':
        gm = re.fullmatch(r'(○+) (.+)', text)
        assert gm, text
        current['goals'].append({'name': clean(gm.group(2)), 'marks': len(gm.group(1))})

assert len(factions) == 10, len(factions)
assert all(f['resources'] and len(f['goals']) == 3 for f in factions), factions

header = """// Data transcribed mechanically from the Mausritter SRD 2.3 (CC BY 4.0). Do not edit by hand without checking the SRD.
// This work is based on Mausritter (https://mausritter.com), a product of Losing Games and Isaac Williams,
// and is licensed for use under the Creative Commons Attribution 4.0 International (CC BY 4.0) licence.

/** SRD "Example factions": resources and goals; `marks` is the number of progress marks a goal needs. */
export type ExampleFaction = {
  readonly key: string;
  readonly name: string;
  readonly resources: readonly string[];
  readonly goals: readonly { readonly name: string; readonly marks: number }[];
};

"""
ts = header + f"export const EXAMPLE_FACTIONS: readonly ExampleFaction[] = {json.dumps(factions, ensure_ascii=False, indent=2)};\n"
ts += "\nexport const EXAMPLE_FACTIONS_BY_KEY: ReadonlyMap<string, ExampleFaction> = new Map(\n  EXAMPLE_FACTIONS.map((f) => [f.key, f]),\n);\n"
open(out_path, 'w', encoding='utf-8').write(ts)
print(len(factions), 'factions')
