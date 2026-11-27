"""Step 4: write packages/rules/src/srd/creatures.ts from the SRD "Creatures › List of creatures" section:
stat blocks, wants and the d6 variant list of each creature.

Usage: python3 creatures.py <srd.md> <out.ts>
"""
import json, re, sys

src_path, out_path = sys.argv[1], sys.argv[2]
lines = open(src_path, encoding='utf-8').read().splitlines()
start = lines.index('## List of creatures')
end = next(i for i in range(start + 1, len(lines)) if lines[i].startswith('# '))
section = lines[start:end]

def clean(t):
    return re.sub(r'\*\*(.+?)\*\*', r'\1', t).replace('’', "'").strip()

def slug(t):
    return re.sub(r'[^a-z0-9]+', '-', t.lower()).strip('-')

creatures = []
i = 0
while i < len(section):
    m = re.match(r'^### (.+)$', section[i])
    if not m:
        i += 1
        continue
    name = m.group(1).strip()
    j = i + 1
    block_end = next(k for k in range(j, len(section)) if k + 1 >= len(section) or section[k + 1].startswith('### ')) + 1
    body = section[j:block_end]
    sb_start = body.index(':::statblock')
    sb_end = body.index(':::', sb_start + 1)
    stat_lines = [l.strip() for l in body[sb_start + 1:sb_end] if l.strip()]
    warband = False
    if stat_lines and clean(stat_lines[0]) == 'Warband scale':
        warband = True
        stat_lines = stat_lines[1:]
    sm = re.fullmatch(r'(\d+)hp, STR (\d+), DEX (\d+), WIL (\d+)(?:, Armour (\d+))?', stat_lines[0])
    assert sm, (name, stat_lines[0])
    attacks, critical, abilities = None, None, []
    for l in stat_lines[1:]:
        t = clean(l)
        if t.startswith('Attacks:'):
            attacks = t[len('Attacks:'):].strip()
        elif t.startswith('Critical damage:'):
            critical = t[len('Critical damage:'):].strip()
        else:
            abilities.append(t)
    wants = next((clean(l)[len('Wants '):].strip() for l in body if l.startswith('**Wants**')), None)
    vi = next(k for k, l in enumerate(body) if l.startswith('#### '))
    variant_title = body[vi][5:].strip()
    variants = []
    for l in body[vi + 1:]:
        vm = re.match(r'^(\d)\. (.+)$', l.strip())
        if not vm:
            continue
        text = clean(vm.group(2))
        if ' — ' in text:
            vname, vtext = text.split(' — ', 1)
            variants.append({'name': vname.strip(), 'text': vtext.strip()})
        else:
            variants.append({'name': None, 'text': text})
    assert len(variants) == 6, (name, len(variants))
    creatures.append({
        'key': slug(name), 'name': name, 'warband': warband,
        'hp': int(sm.group(1)), 'str': int(sm.group(2)), 'dex': int(sm.group(3)), 'wil': int(sm.group(4)),
        'armour': int(sm.group(5) or 0), 'attacks': attacks, 'critical': critical, 'abilities': abilities,
        'wants': wants, 'variantTitle': variant_title, 'variants': variants,
    })
    i = block_end

header = """// Data transcribed mechanically from the Mausritter SRD 2.3 (CC BY 4.0). Do not edit by hand without checking the SRD.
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

"""
ts = header + f"export const CREATURES: readonly Creature[] = {json.dumps(creatures, ensure_ascii=False, indent=2)};\n"
ts += "\nexport const CREATURES_BY_KEY: ReadonlyMap<string, Creature> = new Map(CREATURES.map((c) => [c.key, c]));\n"
open(out_path, 'w', encoding='utf-8').write(ts)
print(len(creatures), 'creatures')
