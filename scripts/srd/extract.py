"""Step 1: pull every Markdown table out of the SRD with its heading path and line number.

Usage: python3 extract.py <srd.md> <tables.json>
"""
import json, re, sys
src = open(sys.argv[1], encoding='utf-8').read().splitlines()
heads = []; tables = []; cur = None
for i, line in enumerate(src, 1):
    m = re.match(r'^(#+) (.+)$', line)
    if m:
        lvl = len(m.group(1)); heads = heads[:lvl-1] + [m.group(2).strip()]
        cur = None; continue
    if line.startswith('|'):
        cells = [c.strip() for c in line.strip().strip('|').split('|')]
        if cur is None:
            cur = {'path': list(heads), 'line': i, 'header': cells, 'rows': []}; tables.append(cur)
        elif all(re.fullmatch(r':?-{3,}:?', c) for c in cells):
            continue
        else:
            cur['rows'].append(cells)
    else:
        cur = None
json.dump(tables, open(sys.argv[2], 'w'), ensure_ascii=False, indent=1)
for t in tables: print(t['line'], ' > '.join(t['path'][-2:]), t['header'], len(t['rows']))
