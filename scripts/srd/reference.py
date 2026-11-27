"""Mechanical transcription of selected Mausritter SRD 2.3 sections into packages/rules/src/srd/reference.ts."""
import json, re, sys

src_path, out_path = sys.argv[1], sys.argv[2]
lines = open(src_path, encoding='utf-8').read().splitlines()

# (group id, group title, [(h1, h2 or None for all, optional h3)])
GROUPS = [
  ('play', 'How to play', [('Brave mice in a dangerous world', 'What you need to play', 'Dice notation'),
                           ('How to play', 'Saves'), ('How to play', 'Combat'), ('How to play', 'Rest and healing'),
                           ('How to play', 'Time'), ('How to play', 'Overland travel'), ('How to play', 'Advancement')]),
  ('inventory', 'Inventory and gear', [('Inventory', None)]),
  ('magic', 'Magic', [('Magic', None)]),
  ('make-a-mouse', 'Make a mouse', [('Make a mouse', None)]),
  ('help', 'Hirelings and warbands', [('Recruiting help', None)]),
  ('prices', 'Gear and prices', [('Gear and prices', None)]),
  ('gm', 'Running the game', [('Running Mausritter', None)]),
]

# Parse into a tree of headings with line ranges.
heads = []  # (level, title, line_index)
for i, line in enumerate(lines):
    m = re.match(r'^(#+) (.+)$', line)
    if m: heads.append((len(m.group(1)), m.group(2).strip(), i))

def section_range(idx):
    level = heads[idx][0]
    end = len(lines)
    for lv, _, li in heads[idx + 1:]:
        if lv <= level: end = li; break
    return heads[idx][2], end

def find(path):
    h1, h2 = path[0], path[1]
    h3 = path[2] if len(path) > 2 else None
    cur = []
    found = []
    for idx, (lv, title, li) in enumerate(heads):
        cur = cur[:lv - 1] + [title]
        if h2 is None:
            if lv == 2 and cur[0] == h1: found.append(idx)
        elif h3 is None:
            if lv == 2 and cur[0] == h1 and title == h2: found.append(idx)
        else:
            if lv == 3 and cur[:2] == [h1, h2] and title == h3: found.append(idx)
    assert found, path
    return found

def clean(text):
    text = re.sub(r'\[([^\]]+)\]\([^)]+\)', r'\1', text)  # links → text
    return text.strip()

def blocks_for(start, end, base_level):
    out, para, items, ordered, table = [], [], [], False, None
    def flush():
        nonlocal para, items, table
        if para: out.append({'type': 'p', 'text': clean(' '.join(para))}); para = []
        if items: out.append({'type': 'ol' if ordered else 'ul', 'items': [clean(x) for x in items]}); items = []
        if table: out.append({'type': 'table', 'header': table[0], 'rows': table[1:]}); table = None
    for line in lines[start + 1:end]:
        s = line.rstrip()
        m = re.match(r'^(#+) (.+)$', s)
        if m:
            flush(); out.append({'type': 'h', 'level': len(m.group(1)) - base_level + 2, 'text': clean(m.group(2))}); continue
        if s.startswith('|'):
            if para or items: flush()
            cells = [clean(c) for c in s.strip().strip('|').split('|')]
            if all(re.fullmatch(r':?-{3,}:?', c) for c in cells): continue
            table = (table or []) + [cells]; continue
        if table is not None: flush()
        lm = re.match(r'^\s*(?:[-*]|(\d+)\.)\s+(.*)$', s)
        if lm:
            if para: flush()
            if items and ordered != bool(lm.group(1)): flush()
            ordered = bool(lm.group(1)); items.append(lm.group(2)); continue
        if not s.strip():
            flush(); continue
        if s.startswith('>'): s = s.lstrip('> ')
        if items:  # continuation of a list item
            items[-1] += ' ' + s.strip(); continue
        para.append(s.strip())
    flush()
    return out

def slug(t): return re.sub(r'[^a-z0-9]+', '-', t.lower()).strip('-')

sections, groups, seen = [], [], set()
for gid, gtitle, paths in GROUPS:
    groups.append({'id': gid, 'title': gtitle})
    for path in paths:
        for idx in find(path):
            lv, title, _ = heads[idx]
            start, end = section_range(idx)
            sid = slug(title)
            if sid in seen: sid = f'{gid}-{sid}'
            seen.add(sid)
            crumbs = [h[1] for h in heads if h[2] <= start and h[0] < lv]
            # breadcrumb: nearest ancestors by level
            anc = {}
            for h in heads:
                if h[2] > start: break
                anc[h[0]] = h[1]
                for k in list(anc):
                    if k > h[0]: del anc[k]
            path_titles = [anc[k] for k in sorted(anc)]
            sections.append({'id': sid, 'group': gid, 'title': title, 'source': ' › '.join(path_titles),
                             'blocks': blocks_for(start, end, lv)})

# Where each Condition comes from: SRD prose sentences (not creature/adventure tables) naming it.
COND = ['Exhausted', 'Frightened', 'Hungry', 'Injured', 'Drained']
cond_sources = {c: [] for c in COND}
def add(c, text, sec):
    entry = {'text': text.strip(), 'section': sec['id'], 'title': sec['title']}
    if entry not in cond_sources[c]: cond_sources[c].append(entry)
for sec in sections:
    for b in sec['blocks']:
        texts = [b['text']] if b['type'] == 'p' else (b['items'] if b['type'] in ('ul', 'ol') else [])
        for t in texts:  # whole paragraph or list item, so the sentence keeps its context
            plain = t.replace('*', '')
            for c in COND:
                if re.search(rf'\b{c}\b', plain) and re.search(r'\bCondition\b', plain):
                    add(c, t, sec)
        if b['type'] == 'table' and sec['id'] == 'list-of-spells':
            for row in b['rows']:
                name, effect = row[1], row[2]
                for c in COND:
                    if re.search(rf'\b{c}\b', effect): add(c, f'**{name}** (spell): {effect}', sec)
for c in cond_sources: cond_sources[c].sort(key=lambda e: '(spell)' in e['text'])

header = """// Data transcribed mechanically from the Mausritter SRD 2.3 (CC BY 4.0). Do not edit by hand without checking the SRD.
// This work is based on Mausritter (https://mausritter.com), a product of Losing Games and Isaac Williams,
// and is licensed for use under the Creative Commons Attribution 4.0 International (CC BY 4.0) licence.
// Links were reduced to their text. Inline **bold** and *italic* markers are kept as in the SRD.

export type RefBlock =
  | { readonly type: 'p'; readonly text: string }
  | { readonly type: 'ul' | 'ol'; readonly items: readonly string[] }
  | { readonly type: 'table'; readonly header: readonly string[]; readonly rows: readonly (readonly string[])[] }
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
"""
ts = header
ts += f"\nexport const REFERENCE_GROUPS = {json.dumps(groups, ensure_ascii=False, indent=2)} as const;\n"
ts += "\nexport type RefGroupId = (typeof REFERENCE_GROUPS)[number]['id'];\n"
ts += f"\nexport const REFERENCE_SECTIONS: readonly RefSection[] = {json.dumps(sections, ensure_ascii=False, indent=2)};\n"
ts += "\n/** SRD sentences that say how each Condition is gained or removed. Card effects are not in the SRD (Q-R1). */\n"
ts += f"export const CONDITION_SOURCES: Readonly<Record<'Exhausted' | 'Frightened' | 'Hungry' | 'Injured' | 'Drained', readonly RefConditionSource[]>> = {json.dumps(cond_sources, ensure_ascii=False, indent=2)};\n"
open(out_path, 'w', encoding='utf-8').write(ts)
print(len(sections), 'sections;', {g['id']: sum(1 for s in sections if s['group'] == g['id']) for g in groups})
print({c: len(v) for c, v in cond_sources.items()})
