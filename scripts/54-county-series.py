#!/usr/bin/env python3
"""County series that are not from the Census of Agriculture, added to the county totals layer.

  snap_stores  SNAP-authorized stores on December 31 of each year, 2005 on
               from data/raw/snap/history/snap-retailer-locator-data2005-2025.zip
  h2a_jobs     H-2A farm jobs certified in each fiscal year, by the county of the first worksite
               from data/processed/h2a_cases.tsv (55-h2a-extract.py)
  bonded_dealers  livestock dealers and market agencies bonded with USDA, by the county of their ZIP code
               from data/raw/ams-ps/Bonded Dealers.xlsx
  cbp_*        establishments by county in sixteen food and farm industries
               from data/raw/census-cbp/cbpYYco.zip (County Business Patterns)

Output: static/data/ag/<id>.json and the matching entries in static/data/ag/index.json.
Run after 33-nass-build.py, which writes index.json afresh.

Counties are matched by state and name. Rows whose county name matches nothing are counted and
reported, and left out. Class breaks use the same rule as the census items.
"""
import csv, io, json, math, os, re, sys, unicodedata, zipfile
from collections import defaultdict
from datetime import date

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
AG = os.path.join(ROOT, 'static/data/ag')
SHARES = (0.02, 0.10, 0.30, 0.55, 0.80)
counties = json.load(open(os.path.join(ROOT, 'static/data/counties.json')))  # fips -> [name, state, sq mi]

SUFFIX = re.compile(r'\s+(COUNTY|PARISH|BOROUGH|CENSUS AREA|MUNICIPALITY|CITY AND BOROUGH|MUNICIPIO)$')


def key(name, st):
    # accents are dropped so that 'Doña Ana' and 'DONA ANA' agree
    n = unicodedata.normalize('NFKD', name).encode('ascii', 'ignore').decode().upper().strip()
    n = n.replace('SAINT ', 'ST ').replace('STE. ', 'STE ').replace('ST. ', 'ST ')
    n = SUFFIX.sub('', n)
    return re.sub(r'[^A-Z]', '', n), st


lookup = {}
for fips, (name, st, _) in counties.items():
    lookup.setdefault(key(name, st), fips)
    if name.lower().endswith(' city'):  # Virginia's independent cities share names with counties
        lookup[(re.sub(r'[^A-Z]', '', name.upper()), st)] = fips


def find(name, st):
    k = key(name, st)
    return lookup.get(k) or lookup.get((k[0] + 'CITY', st)) or (lookup.get((k[0][:-4], st)) if k[0].endswith('CITY') else None)


def nice(x):
    if x <= 0:
        return 0
    if x < 0.005:  # sparse series, such as a few dealers in a large county: keep two digits
        return float(f'{x:.2g}')
    p = 10 ** (math.floor(math.log10(x)) - 1)
    r = round(x / p) * p
    return int(r) if r >= 10 else round(r, 2)


def write(item, years, values):
    """values: {fips: {year: n}}"""
    sqmi = {g: c[2] for g, c in counties.items()}
    pairs = sorted((v / sqmi[g], v) for g, m in values.items() for v in m.values() if v > 0 and sqmi.get(g, 0) > 0)
    total, run, breaks, targets = sum(v for _, v in pairs), 0, [], list(SHARES)
    for dens, v in pairs:
        run += v
        while targets and run / total >= targets[0]:
            targets.pop(0)
            b = nice(dens)
            if b > 0 and (not breaks or b > breaks[-1]):
                breaks.append(b)
    with open(os.path.join(AG, f"{item['id']}.json"), 'w') as f:
        json.dump({'years': years, 'v': {g: [m.get(y, 0) for y in years] for g, m in sorted(values.items())}, 'ops': {}}, f, separators=(',', ':'))
    index = json.load(open(os.path.join(AG, 'index.json')))
    index['items'] = [i for i in index['items'] if i['id'] != item['id']] + [
        {**item, 'row': '', 'years': years, 'breaks': breaks, 'shares': list(SHARES), 'counties': len(values), 'withheld': {}}]
    with open(os.path.join(AG, 'index.json'), 'w') as f:
        json.dump(index, f, separators=(',', ':'))
    print(f"  {item['id']}: {len(values):,} counties, years {years[0]} to {years[-1]}, breaks {breaks} per sq mi;",
          {y: f'{sum(m.get(y, 0) for m in values.values()):,}' for y in (years[0], years[-1])})


def snap():
    src = os.path.join(ROOT, 'data/raw/snap/history/snap-retailer-locator-data2005-2025.zip')
    if not os.path.exists(src):
        return print('  skip snap_stores: history file not in data/raw/snap/history/')
    years = list(range(2005, 2026))
    values, rows, lost = defaultdict(lambda: defaultdict(int)), 0, 0

    def day(s):
        try:
            m, d, y = s.strip().split('/')
            return date(int(y), int(m), int(d))
        except ValueError:
            return None

    z = zipfile.ZipFile(src)
    with z.open(z.namelist()[0]) as raw:
        for r in csv.DictReader(io.TextIOWrapper(raw, encoding='utf-8-sig', errors='replace')):
            rows += 1
            start, end = day(r['Authorization Date']), day(r['End Date'])
            fips = find(r['County'], r['State'].strip())
            if not start or not fips:
                lost += 1
                continue
            for y in years:
                at = date(y, 12, 31)
                if start <= at and (end is None or end > at):
                    values[fips][y] += 1
    print(f'  SNAP history: {rows:,} store records; {lost:,} left out (no county match or no start date)')
    write({'id': 'snap_stores', 'label': 'SNAP-authorized stores', 'group': 'Food retail', 'unit': 'stores', 'stage': 'enduse',
           'note': 'Stores authorized to accept SNAP benefits on December 31 of each year.',
           'series': {'source': 'usda-snap-history', 'publisher': 'USDA Food and Nutrition Service', 'kind': 'SNAP retailer records', 'when': 'on December 31,'}},
          years, values)


def h2a():
    src = os.path.join(ROOT, 'data/processed/h2a_cases.tsv')
    if not os.path.exists(src):
        return print('  skip h2a_jobs: run 55-h2a-extract.py first')
    values, total, lost = defaultdict(lambda: defaultdict(int)), 0, 0
    with open(src, encoding='utf-8') as f:
        for r in csv.DictReader(f, delimiter='\t'):
            n = int(r['jobs'])
            total += n
            fips = find(r['county'], r['state'])
            if not fips:
                lost += n
                continue
            values[fips][int(r['fy'])] += n
    years = sorted({y for m in values.values() for y in m})
    print(f'  H-2A: {total:,} certified jobs; {lost:,} left out for lack of a county match ({lost / max(total, 1) * 100:.1f}%)')
    write({'id': 'h2a_jobs', 'label': 'H-2A farm jobs certified', 'group': 'People', 'unit': 'jobs', 'stage': 'people',
           'note': 'Seasonal farm jobs that the Department of Labor certified for foreign workers, counted at the first worksite county on each application. A fiscal year runs from October through September.',
           'series': {'source': 'dol-h2a', 'publisher': 'U.S. Department of Labor', 'kind': 'H-2A disclosure data', 'when': 'in fiscal year'}},
          years, values)



def bonded_dealers():
    """Livestock dealers and market agencies bonded under the Packers and Stockyards Act, counted by
    the county that holds the center of each one's ZIP code area. Many dealers are individuals, so
    the map shows a count per county and no names. Only the ZIP code, city, and state columns are read."""
    src = os.path.join(ROOT, 'data/raw/ams-ps/Bonded Dealers.xlsx')
    if not os.path.exists(src):
        return print('  skip bonded_dealers: list not in data/raw/ams-ps/')
    import warnings
    warnings.simplefilter('ignore')
    import openpyxl
    from placement import at_zip, county_of
    rows = openpyxl.load_workbook(src, read_only=True, data_only=True).worksheets[0].iter_rows(values_only=True)
    asof, year, head = '', None, None
    for r in rows:
        cells = ['' if c is None else str(c).strip() for c in r]
        m = re.search(r'Current as of (\w+ \d+), (\d{4})', ' '.join(cells))
        if m:
            asof, year = m.group(1), int(m.group(2))
        if 'Zip Code' in cells:
            head = cells
            break
    if not head or not year:
        return print('  skip bonded_dealers: header or date line not found')
    iz, ic, ist = head.index('Zip Code'), head.index('City'), head.index('State')
    from placement import USPS, at_city
    values, total, lost = defaultdict(lambda: defaultdict(int)), 0, 0
    for r in rows:
        z = '' if r[iz] is None else str(r[iz]).strip()[:5].zfill(5)
        if not any(r):
            continue
        total += 1
        # a post office box ZIP code has no area, so the city stands in for it
        at = at_zip(z) or at_city(str(r[ic] or ''), USPS.get(str(r[ist] or '').strip().upper(), ''))
        fips = county_of(at[0], at[1]) if at else None
        if not fips or fips not in counties:
            lost += 1
            continue
        values[fips][year] += 1
    print(f'  bonded dealers: {total:,} on the list; {lost:,} left out (neither ZIP code nor city in the Census files)')
    write({'id': 'bonded_dealers', 'label': 'Bonded livestock dealers and market agencies', 'group': 'Markets', 'unit': 'dealers', 'stage': 'aggregation',
           'note': 'Dealers and market agencies that buy livestock and hold a bond under the Packers and Stockyards Act, counted in the county of their ZIP code. Many are individuals, so the map gives a count and no names.',
           'series': {'source': 'ams-packers-stockyards', 'publisher': 'USDA Agricultural Marketing Service', 'kind': 'Packers and Stockyards records', 'when': f'on {asof},'}},
          [year], values)


# County Business Patterns industries shown on the map: id, NAICS code as the file writes it, label, stage.
# Only industries that the county file carries in a few hundred counties or more are listed. The file
# leaves out any county with fewer than three establishments in an industry, so narrow industries
# (rendering, cotton ginning, livestock wholesalers, flour milling) are too thin to map by county.
CBP = [
    ('cbp_crop_support', '1151//', 'Businesses that support crop production', 'production'),
    ('cbp_animal_support', '1152//', 'Businesses that support animal production', 'production'),
    ('cbp_farm_supplies', '424910', 'Farm supply wholesalers', 'inputs'),
    ('cbp_farm_machinery', '423820', 'Farm and garden machinery wholesalers', 'inputs'),
    ('cbp_farm_products', '4245//', 'Farm product wholesalers: grain, livestock, and other raw products', 'aggregation'),
    ('cbp_grain', '424510', 'Grain and field bean wholesalers', 'aggregation'),
    ('cbp_food_mfg', '311///', 'Food manufacturers of every kind', 'transformation'),
    ('cbp_meat', '3116//', 'Animal slaughter and meat processing', 'transformation'),
    ('cbp_dairy', '3115//', 'Dairy product manufacturers', 'transformation'),
    ('cbp_fruit_veg', '3114//', 'Fruit and vegetable processors', 'transformation'),
    ('cbp_sugar', '3113//', 'Sugar and confectionery manufacturers', 'transformation'),
    ('cbp_bakeries', '3118//', 'Bakeries and tortilla makers', 'transformation'),
    ('cbp_beverage', '3121//', 'Beverage manufacturers', 'transformation'),
    ('cbp_grocery_wholesale', '4244//', 'Grocery wholesalers', 'distribution'),
    ('cbp_grocery', '4451//', 'Grocery and convenience stores', 'enduse'),
    ('cbp_food_service', '722///', 'Restaurants, bars, and other food service', 'enduse'),
]
CBP_GROUP = {'production': 'Businesses: farm support', 'inputs': 'Businesses: inputs', 'aggregation': 'Businesses: aggregation',
             'transformation': 'Businesses: transformation', 'distribution': 'Businesses: distribution', 'enduse': 'Businesses: end uses'}


def business_patterns():
    """Establishments by county and industry from the Census Bureau's County Business Patterns."""
    files = sorted(f for f in os.listdir(os.path.join(ROOT, 'data/raw/census-cbp')) if re.fullmatch(r'cbp\d\dco\.zip', f)) \
        if os.path.isdir(os.path.join(ROOT, 'data/raw/census-cbp')) else []
    if not files:
        return print('  skip business patterns: no cbpYYco.zip in data/raw/census-cbp/')
    year = 2000 + int(files[-1][3:5])
    want = {code: iid for iid, code, _, _ in CBP}
    values = {iid: defaultdict(lambda: defaultdict(int)) for iid, *_ in CBP}
    statewide = defaultdict(int)
    z = zipfile.ZipFile(os.path.join(ROOT, 'data/raw/census-cbp', files[-1]))
    with z.open(z.namelist()[0]) as raw:
        for r in csv.DictReader(io.TextIOWrapper(raw, encoding='latin-1')):
            iid = want.get(r['naics'])
            if not iid:
                continue
            fips = r['fipstate'] + r['fipscty']
            if fips in counties:
                values[iid][fips][year] += int(r['est'])
            else:
                statewide[iid] += int(r['est'])  # county code 999: establishments with no fixed county
    for iid, code, label, stage in CBP:
        if not values[iid]:
            print(f'  no rows for {iid} ({code})')
            continue
        write({'id': iid, 'label': label, 'group': CBP_GROUP[stage], 'unit': 'establishments', 'stage': stage,
               'note': f'Places of business with paid employees, in the industry that the Census Bureau codes as {code.strip("/")}. The file leaves out a county that has fewer than three in an industry, so an unshaded county can have none, one, or two.',
               'series': {'source': 'census-cbp', 'publisher': 'U.S. Census Bureau', 'kind': 'County Business Patterns', 'when': 'in'}},
              [year], values[iid])
        if statewide[iid]:
            print(f'      {statewide[iid]:,} more are counted statewide with no county')


PARTS = {'snap': snap, 'h2a': h2a, 'bonded': bonded_dealers, 'cbp': business_patterns}
# name one or more parts to run only those: python3 scripts/54-county-series.py bonded cbp
for part in sys.argv[1:] or PARTS:
    PARTS[part]()
