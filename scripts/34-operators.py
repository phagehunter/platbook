#!/usr/bin/env python3
"""Ethanol plants by operator, per year, and how much of national capacity the largest hold.

Input : data/processed/geojson/ethanol_by_year.geojson
Output: static/data/operators-ethanol.json
        {
          years: [2014, ...],
          national: { "2014": { plants, capacity, top4, top8 } },      shares of listed capacity
          ops: { key: { name, sites: { "2014": [[lon, lat, city, st, capacity, id], ...] } } },
          ids: { plant id: key }
        }

Plants are grouped by the operator name as filed in the federal list. Spelling variants of one name
are folded together, and names that begin with one of the company names in LEAD are grouped under
it ("Poet Biorefining-Macon LLC" and "Poet Biorefining-Caro" both count as Poet). Nothing here
comes from corporate ownership research: a subsidiary filed under an unrelated name stays separate.
"""
import json, os, re
from collections import defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'data/processed/geojson/ethanol_by_year.geojson')
OUT = os.path.join(ROOT, 'static/data/operators-ethanol.json')

# filed-name beginnings -> display name
LEAD = [
    ('adm', 'ADM'), ('archer daniels midland', 'ADM'), ('poet', 'Poet'), ('green plains', 'Green Plains'),
    ('valero', 'Valero'), ('flint hills', 'Flint Hills Resources'), ('cargill', 'Cargill'),
    ('andersons', 'The Andersons'), ('pacific ethanol', 'Pacific Ethanol'), ('alto', 'Alto'),
    ('abengoa bioenergy', 'Abengoa Bioenergy'), ('big river', 'Big River'), ('kaapa', 'KAAPA'), ('kappa', 'KAAPA'),
    ('marquis energy', 'Marquis Energy'), ('parallel prod', 'Parallel Products'), ('white energy', 'White Energy'),
    ('aemetis', 'Aemetis'), ('louis dreyfus', 'Louis Dreyfus'), ('glacial lakes', 'Glacial Lakes Energy'),
    ('aventine', 'Aventine Renewable Energy'), ('tate lyle', 'Tate & Lyle'), ('grain processing', 'Grain Processing Corp'),
    ('guardian', 'Guardian Energy'), ('cardinal', 'Cardinal'), ('hawkeye', 'Hawkeye'), ('bunge', 'Bunge'),
    ('e energy adams', 'E Energy Adams'), ('green field', 'Greenfield Global'), ('greenfield', 'Greenfield Global'),
    ('mgp ingredients', 'MGP Ingredients'), ('seaboard', 'Seaboard'), ('vcp corn processing', 'VCP Corn Processing'),
]


def norm(name):
    k = name.lower().replace('resrcs', 'resources').replace('prcsg', 'processing').replace('prodts', 'products')
    k = k.replace('enrgy', 'energy').replace('biorefinning', 'biorefining')
    k = re.sub(r'[^a-z0-9 ]+', ' ', k)
    k = re.sub(r'\b(llc|llp|lllp|lp|inc|co|corp|corporation|company|ltd|the|coop|co op|cooperative)\b', ' ', k)
    return re.sub(r'\s+', ' ', k).strip()


def group(name):
    k = norm(name)
    for lead, label in LEAD:
        if k == lead or k.startswith(lead + ' '):
            return label.lower(), label
    return k, None


feats = json.load(open(SRC, encoding='utf-8'))['features']
ops, ids = {}, {}
caps = defaultdict(lambda: defaultdict(float))
plants = defaultdict(int)
for f in feats:
    p = f['properties']
    key, label = group(p['company'])
    o = ops.setdefault(key, {'name': label or p['company'], 'sites': defaultdict(list), 'label': label, 'last': 0})
    if not label and p['year'] >= o['last']:
        o['name'], o['last'] = p['company'], p['year']  # most recent spelling
    lon, lat = f['geometry']['coordinates']
    cap = float(p.get('capacity_mgy') or 0)
    o['sites'][str(p['year'])].append([round(lon, 4), round(lat, 4), p['name'], p['st'], cap, p['id']])
    ids[p['id']] = key
    caps[p['year']][key] += cap
    plants[p['year']] += 1

national = {}
for y in sorted(caps):
    ranked = sorted(caps[y].values(), reverse=True)
    total = sum(ranked)
    national[str(y)] = {'plants': plants[y], 'operators': len(ranked), 'capacity': round(total),
                        'top4': round(sum(ranked[:4]) / total, 4), 'top8': round(sum(ranked[:8]) / total, 4)}

out = {'years': sorted(caps), 'national': national,
       'ops': {k: {'name': o['name'], 'sites': o['sites']} for k, o in ops.items()}, 'ids': ids}
with open(OUT, 'w', encoding='utf-8') as f:
    json.dump(out, f, ensure_ascii=False, separators=(',', ':'))

last = max(caps)
print(f'  operators: {len(ops)} names over {len(caps)} years, {os.path.getsize(OUT) // 1024} KB')
for y in (min(caps), last):
    n = national[str(y)]
    print(f"    {y}: {n['plants']} plants, {n['operators']} operators, four largest hold {n['top4'] * 100:.1f}% of capacity")
top = sorted(caps[last].items(), key=lambda kv: -kv[1])[:10]
for k, c in top:
    print(f"    {last}  {ops[k]['name']}: {len(ops[k]['sites'][str(last)])} plants, {c:.0f} million gallons")
multi = sorted(k for k, o in ops.items() if not o['label'] and max(len(s) for s in o['sites'].values()) > 1)
print('    grouped by spelling only, more than one plant in a year:', multi)
