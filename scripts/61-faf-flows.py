#!/usr/bin/env python3
"""Freight Analysis Framework 5 regional database -> small per-commodity flow files.

Input : data/raw/faf/FAF5.7.1.zip   (one CSV, about 1.2 GB unpacked; read as a stream)
Output: static/data/flows/index.json
        static/data/flows/<sctg>.json

Each CSV row is one origin region, destination region, commodity, mode, and trade type, with
thousand tons per year. This pass keeps the farm, food, and fertilizer commodity groups for the
measured years (2017 to 2024, not the forecasts) and sums over modes and trade types:

  od      region to region, where the two differ. For an import, the origin is the region where the
          freight entered the country; for an export, the destination is the region where it left.
  within  freight that starts and ends in the same region
  out/in  each region's total shipped to, and received from, all other regions
  imp/exp tons by region of entry or exit and world region

Pairs that never reach MIN_KTONS in any year are left out of `od` to keep the files small. They
are still counted in out, in, and the national totals.
"""
import csv, io, json, os, sys, zipfile
from collections import defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'data/raw/faf/FAF5.7.1.zip')
OUT = os.path.join(ROOT, 'static/data/flows')
YEARS = list(range(2017, 2025))
MIN_KTONS = 0.5

COMMODITIES = [
    ('02', 'Cereal grains', 'Wheat, corn, rice, sorghum, and other grains.'),
    ('03', 'Other crops', 'Soybeans and other oilseeds, vegetables, fruit, nuts, and other crops that are not cereal grains.'),
    ('01', 'Live animals and fish', 'Live cattle, hogs, poultry, other animals, and live fish.'),
    ('04', 'Animal feed and animal products', 'Feed and forage, pet food, eggs, honey, and raw animal products such as hides.'),
    ('05', 'Meat, poultry, and seafood', 'Fresh, frozen, and prepared meat, poultry, fish, and seafood.'),
    ('06', 'Milled grain and bakery products', 'Flour, malt, breakfast cereal, pasta, and baked goods.'),
    ('07', 'Other prepared foods', 'Dairy products, processed fruit and vegetables, sugar, coffee, soft drinks, and edible fats and oils.'),
    ('08', 'Alcoholic beverages', 'Beer, wine, and spirits.'),
    ('09', 'Tobacco products', 'Cigarettes, cigars, and other manufactured tobacco.'),
    ('22', 'Fertilizers', 'Nitrogen, phosphate, potash, and mixed fertilizers.'),
]
MODES = {'1': 'Truck', '2': 'Rail', '3': 'Water', '4': 'Air', '5': 'Multiple modes and mail', '6': 'Pipeline',
         '7': 'Other and unknown', '8': 'No domestic leg'}
WORLD = {'801': 'Canada', '802': 'Mexico', '803': 'Rest of the Americas', '804': 'Europe', '805': 'Africa',
         '806': 'Southwest and Central Asia', '807': 'Eastern Asia', '808': 'Southeast Asia and Oceania'}

if not os.path.exists(SRC):
    print('  skip freight flows: data/raw/faf/FAF5.7.1.zip not downloaded')
    sys.exit(0)

N = len(YEARS)
zero = lambda: [0.0] * N
keep = {c[0] for c in COMMODITIES}
od = {c: defaultdict(zero) for c in keep}
within = {c: defaultdict(zero) for c in keep}
out_ = {c: defaultdict(zero) for c in keep}
in_ = {c: defaultdict(zero) for c in keep}
imp = {c: defaultdict(zero) for c in keep}
exp = {c: defaultdict(zero) for c in keep}
total = {c: zero() for c in keep}
modes = {c: defaultdict(float) for c in keep}


def add(acc, vals):
    for i in range(N):
        acc[i] += vals[i]


z = zipfile.ZipFile(SRC)
name = next(n for n in z.namelist() if n.lower().endswith('.csv'))
rows = 0
with z.open(name) as raw:
    r = csv.reader(io.TextIOWrapper(raw, encoding='utf-8', newline=''))
    head = next(r)
    ix = {h: i for i, h in enumerate(head)}
    iT = [ix[f'tons_{y}'] for y in YEARS]
    iO, iD, iFO, iFD = ix['dms_orig'], ix['dms_dest'], ix['fr_orig'], ix['fr_dest']
    iS, iTT, iM = ix['sctg2'], ix['trade_type'], ix['dms_mode']
    for c in r:
        rows += 1
        s = c[iS].zfill(2)
        if s not in keep:
            continue
        v = [float(c[i] or 0) for i in iT]
        o, d = int(c[iO]), int(c[iD])
        add(total[s], v)
        modes[s][c[iM]] += v[-1]
        if o == d:
            add(within[s][o], v)
        else:
            add(od[s][(o, d)], v)
            add(out_[s][o], v)
            add(in_[s][d], v)
        if c[iTT] == '2' and c[iFO]:
            add(imp[s][(o, c[iFO])], v)
        elif c[iTT] == '3' and c[iFD]:
            add(exp[s][(d, c[iFD])], v)

rnd = lambda vals: [round(x, 1) if x >= 10 else round(x, 2) for x in vals]
os.makedirs(OUT, exist_ok=True)
index = {'years': YEARS, 'world': WORLD, 'commodities': []}
print(f'  freight flows: read {rows:,} rows')
for code, label, note in COMMODITIES:
    pairs = [[o, d, *rnd(v)] for (o, d), v in sorted(od[code].items()) if max(v) >= MIN_KTONS]
    doc = {
        'years': YEARS,
        'od': pairs,
        'within': {str(k): rnd(v) for k, v in sorted(within[code].items())},
        'out': {str(k): rnd(v) for k, v in sorted(out_[code].items())},
        'in': {str(k): rnd(v) for k, v in sorted(in_[code].items())},
        'imp': [[zone, int(w), *rnd(v)] for (zone, w), v in sorted(imp[code].items()) if max(v) >= 0.05],
        'exp': [[zone, int(w), *rnd(v)] for (zone, w), v in sorted(exp[code].items()) if max(v) >= 0.05],
    }
    path = os.path.join(OUT, f'{code}.json')
    with open(path, 'w', encoding='utf-8') as f:
        json.dump(doc, f, separators=(',', ':'))
    all_modes = sum(modes[code].values()) or 1
    share = sorted(((MODES.get(m, m), round(t / all_modes, 3)) for m, t in modes[code].items()), key=lambda x: -x[1])
    win = [sum(v[i] for v in within[code].values()) for i in range(N)]
    index['commodities'].append({'id': code, 'label': label, 'note': note, 'total': [round(x) for x in total[code]],
                                 'within': [round(x) for x in win], 'modes': [m for m in share if m[1] >= 0.01]})
    kept_t = sum(p[-1] for p in pairs)
    all_t = sum(v[-1] for v in od[code].values()) or 1
    print(f"    {code} {label}: {total[code][-1] / 1000:,.1f} million tons in {YEARS[-1]}, {len(pairs):,} of {len(od[code]):,} "
          f"region pairs kept ({kept_t / all_t * 100:.2f}% of tonnage between regions), {os.path.getsize(path) // 1024} KB")
with open(os.path.join(OUT, 'index.json'), 'w', encoding='utf-8') as f:
    json.dump(index, f, separators=(',', ':'))
