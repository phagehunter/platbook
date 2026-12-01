#!/usr/bin/env python3
"""EIA "U.S. Fuel Ethanol Plant Production Capacity" yearly plant lists -> one GeoJSON with a
feature per plant per year, plus a small yearly summary for the time slider.

Input : data/raw/eia-ethanol-capacity/ethanolcapacity_<year>.xls[x]   (2014 onward)
        data/processed/geojson/fuel_plants.geojson                   (EIA 2021 plant coordinates)
        data/raw/census-gazetteer/2024_Gaz_place_national.txt        (city coordinates, fallback)
Output: data/processed/geojson/ethanol_by_year.geojson
        static/data/ethanol-years.json

The yearly lists carry no coordinates. Each row is placed by, in order:
  1. the EIA 2021 plant point in the same state and city (exact plant location),
  2. the location already found for the same company in the same state in another year,
  3. the Census place point for the city (flagged approx = 1, city center),
and is left off the map, but kept in the yearly totals, when none of these apply.
Requires: python3 with openpyxl and xlrd.
"""
import glob, json, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, 'data/raw/eia-ethanol-capacity')
GEO = os.path.join(ROOT, 'data/processed/geojson')
OUT_SUMMARY = os.path.join(ROOT, 'static/data/ethanol-years.json')

STATES = {
    'ALABAMA': 'AL', 'ALASKA': 'AK', 'ARIZONA': 'AZ', 'ARKANSAS': 'AR', 'CALIFORNIA': 'CA', 'COLORADO': 'CO',
    'CONNECTICUT': 'CT', 'DELAWARE': 'DE', 'FLORIDA': 'FL', 'GEORGIA': 'GA', 'HAWAII': 'HI', 'IDAHO': 'ID',
    'ILLINOIS': 'IL', 'INDIANA': 'IN', 'IOWA': 'IA', 'KANSAS': 'KS', 'KENTUCKY': 'KY', 'LOUISIANA': 'LA',
    'MAINE': 'ME', 'MARYLAND': 'MD', 'MASSACHUSETTS': 'MA', 'MICHIGAN': 'MI', 'MINNESOTA': 'MN',
    'MISSISSIPPI': 'MS', 'MISSOURI': 'MO', 'MONTANA': 'MT', 'NEBRASKA': 'NE', 'NEVADA': 'NV',
    'NEW HAMPSHIRE': 'NH', 'NEW JERSEY': 'NJ', 'NEW MEXICO': 'NM', 'NEW YORK': 'NY', 'NORTH CAROLINA': 'NC',
    'NORTH DAKOTA': 'ND', 'OHIO': 'OH', 'OKLAHOMA': 'OK', 'OREGON': 'OR', 'PENNSYLVANIA': 'PA',
    'RHODE ISLAND': 'RI', 'SOUTH CAROLINA': 'SC', 'SOUTH DAKOTA': 'SD', 'TENNESSEE': 'TN', 'TEXAS': 'TX',
    'UTAH': 'UT', 'VERMONT': 'VT', 'VIRGINIA': 'VA', 'WASHINGTON': 'WA', 'WEST VIRGINIA': 'WV',
    'WISCONSIN': 'WI', 'WYOMING': 'WY',
}
STATE_NAME = {v: k.title() for k, v in STATES.items()}

# Rows whose "site" is a company or plant name. Each maps to the city the plant stands in, taken
# from the company name itself or from later EIA editions that list the city.
SITE_FIXES = {
    ('MO', 'MISSOURI'): 'Laddonia',
    ('WY', 'WYOMING'): 'Torrington',
    ('VA', 'VIREOL'): 'Hopewell',
    ('NE', 'AURORA WEST'): 'Aurora',
    ('MN', 'CENTRAL MN'): 'Little Falls',
    ('VA', 'MXI ENVIRONMENTAL SERVICES LLC'): 'Abingdon',
    ('IN', 'NOBLE AMERICAS SOUTH BEND ETHANOL'): 'South Bend',
    ('IN', 'SOUTHBEND'): 'South Bend',
    ('ND', 'EL DORADO'): 'Hankinson',  # listed under Guardian Hankinson LLC
}


def read_rows(path):
    if path.endswith('.xls'):
        import xlrd
        ws = xlrd.open_workbook(path).sheet_by_index(0)
        return [ws.row_values(i) for i in range(ws.nrows)]
    import openpyxl
    ws = openpyxl.load_workbook(path, read_only=True, data_only=True).worksheets[0]
    return [list(r) for r in ws.iter_rows(values_only=True)]


def clean(v):
    return re.sub(r'\s+', ' ', str(v)).strip() if v is not None else ''


def state_code(text):
    t = clean(text).upper()
    t = re.sub(r'^[A-Z]{2} (?=[A-Z])', '', t) if t[3:] in STATES or t[3:].strip() in STATES else t
    return STATES.get(t)


def is_num(v):
    return isinstance(v, (int, float)) and not isinstance(v, bool)


def parse_year(path, year):
    """Yield (state, company, site, capacity_mgy) for each plant row."""
    out, state = [], None
    for row in read_rows(path):
        cells = [c for c in row if clean(c) != '']
        if len(cells) < 3:
            continue
        head = clean(cells[0]).upper()
        if head.startswith('PADD') or 'TOTAL' in head or head.startswith('STATE'):
            continue
        texts = [c for c in cells if not is_num(c)]
        nums = [c for c in cells if is_num(c)]
        texts = [t for t in texts if clean(t) != '(s)']
        if len(texts) == 3:
            code = state_code(texts[0])
            if not code:
                continue
            state, company, site = code, clean(texts[1]), clean(texts[2])
        elif len(texts) == 2 and state:
            company, site = clean(texts[0]), clean(texts[1])
        else:
            continue
        cap = float(nums[0]) if nums else None
        out.append((state, company, site, cap))
    return out


def miles(a, b):
    import math
    lon1, lat1, lon2, lat2 = map(math.radians, (a[0], a[1], b[0], b[1]))
    h = math.sin((lat2 - lat1) / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin((lon2 - lon1) / 2) ** 2
    return 3958.8 * 2 * math.asin(math.sqrt(h))


def norm_city(s):
    s = s.upper()
    s = re.sub(r'\b(PLANT|FACILITY|BIOREFINERY|ETHANOL)\b', ' ', s)
    s = s.replace('SAINT ', 'ST ').replace('ST. ', 'ST ').replace('MT. ', 'MOUNT ').replace('FT. ', 'FORT ')
    return re.sub(r'[^A-Z0-9]+', ' ', s).strip()


def norm_company(s):
    s = s.upper()
    s = re.sub(r'\b(LLC|LLP|LP|INC|CO|CORP|CORPORATION|COMPANY|LTD|THE|OF|RESRCS|RESOURCES|PRCSG|PROCESSING)\b', ' ', s)
    return re.sub(r'[^A-Z0-9]+', ' ', s).strip()


def tokens(s):
    return set(norm_company(s).split())


def title_company(s):
    """EIA older files are upper case. Title-case them, keeping common acronyms and suffixes."""
    if s != s.upper():
        return re.sub(r'\bLlc\b', 'LLC', re.sub(r'\bLlp\b', 'LLP', s))
    keep = {'LLC', 'LLP', 'LP', 'ADM', 'POET', 'USA', 'US', 'NC', 'II', 'III', 'IV', 'KAAPA', 'NEDAK', 'NUGEN', 'E', 'ICM'}
    words = []
    for w in s.split(' '):
        words.append(w if w in keep else w.capitalize() if w.isalpha() or "'" in w else w.title())
    return ' '.join(words)


def main():
    files = sorted(glob.glob(os.path.join(RAW, 'ethanolcapacity_20*.xls*')))
    if not files:
        sys.exit('Missing data/raw/eia-ethanol-capacity/. The download addresses are in data/sources.json.')

    # 1. EIA 2021 plant points, by state + city
    ref = {}
    with open(os.path.join(GEO, 'fuel_plants.geojson')) as f:
        for ft in json.load(f)['features']:
            p = ft['properties']
            if p['kind'] != 'ethanol':
                continue
            st = STATES.get(str(p['state']).upper())
            ref.setdefault((st, norm_city(p['name'])), []).append((p['company'], ft['geometry']['coordinates'], p.get('capacity_mgy')))

    # 3. Census place points, by state + name
    places = {}
    with open(os.path.join(ROOT, 'data/raw/census-gazetteer/2024_Gaz_place_national.txt'), encoding='utf-8') as f:
        header = [h.strip() for h in f.readline().split('\t')]
        ix = {h: i for i, h in enumerate(header)}
        for line in f:
            c = [x.strip() for x in line.split('\t')]
            name = re.sub(r'(\s+(\([a-z ]+\)|[a-z]+|CDP))+$', '', c[ix['NAME']])
            places.setdefault((c[ix['USPS']], norm_city(name)), (float(c[ix['INTPTLONG']]), float(c[ix['INTPTLAT']])))

    rows = []
    for path in files:
        year = int(re.search(r'_(\d{4})\.', path).group(1))
        for state, company, site, cap in parse_year(path, year):
            site = SITE_FIXES.get((state, site.upper()), site)
            rows.append({'year': year, 'state': state, 'company': company, 'site': site, 'cap': cap})

    # Pass 1: exact plant point, else city point
    for r in rows:
        key = (r['state'], norm_city(r['site']))
        cands = ref.get(key)
        if cands:
            if len(cands) == 1:
                best = cands[0]
            else:  # several plants in one city: match on company words, then on capacity
                tk = tokens(r['company'])
                best = max(cands, key=lambda c: (len(tk & tokens(c[0])), -abs((c[2] or 0) - (r['cap'] or 0))))
            r['lonlat'], r['how'] = best[1], 'plant'
        elif key in places:
            r['lonlat'], r['how'] = places[key], 'city'

    # Pass 1b: a row placed at a city center moves to the EIA 2021 plant point when that plant is in
    # the same state and either within 5 miles, or within 15 miles with a matching company word.
    ref_by_state = {}
    for (st, _), cands in ref.items():
        ref_by_state.setdefault(st, []).extend(cands)
    for r in rows:
        if r.get('how') != 'city':
            continue
        tk = tokens(r['company'])
        best = None
        for c in ref_by_state.get(r['state'], []):
            d = miles(r['lonlat'], c[1])
            shared = len(tk & tokens(c[0]))
            if d <= 5 or (d <= 15 and shared >= 1):
                score = (shared, -d)
                if best is None or score > best[0]:
                    best = (score, c)
        if best:
            r['lonlat'], r['how'] = best[1][1], 'plant'

    # Pass 2: same company and state in another year
    by_company = {}
    for r in rows:
        if 'lonlat' in r:
            by_company.setdefault((r['state'], norm_company(r['company'])), []).append(r)
    for r in rows:
        if 'lonlat' in r:
            continue
        hits = by_company.get((r['state'], norm_company(r['company'])), [])
        hits = sorted(hits, key=lambda h: (abs((h['cap'] or 0) - (r['cap'] or 0)), abs(h['year'] - r['year'])))
        if hits:
            r['lonlat'], r['how'], r['site_from'] = hits[0]['lonlat'], hits[0]['how'], hits[0]['site']

    features, summary, unplaced = [], {}, []
    for i, r in enumerate(rows):
        s = summary.setdefault(r['year'], {'year': r['year'], 'plants': 0, 'capacity_mgy': 0, 'placed': 0, 'approx': 0})
        s['plants'] += 1
        s['capacity_mgy'] += r['cap'] or 0
        if 'lonlat' not in r:
            unplaced.append(r)
            continue
        s['placed'] += 1
        s['approx'] += 1 if r['how'] == 'city' else 0
        city = r.get('site_from', r['site'])
        features.append({
            'type': 'Feature',
            'geometry': {'type': 'Point', 'coordinates': [round(r['lonlat'][0], 5), round(r['lonlat'][1], 5)]},
            'properties': {
                'id': f"eth-{r['year']}-{i}",
                'year': r['year'],
                'name': city.title() if city == city.upper() else city,
                'company': title_company(r['company']),
                'capacity_mgy': r['cap'],
                'state': STATE_NAME[r['state']],
                'st': r['state'],
                'approx': 1 if r['how'] == 'city' else 0,
            },
        })

    years = [summary[y] for y in sorted(summary)]
    for s in years:
        s['capacity_mgy'] = round(s['capacity_mgy'])
    os.makedirs(os.path.dirname(OUT_SUMMARY), exist_ok=True)
    with open(OUT_SUMMARY, 'w') as f:
        json.dump({'source': 'eia-ethanol-capacity', 'years': years}, f, separators=(',', ':'))
    with open(os.path.join(GEO, 'ethanol_by_year.geojson'), 'w') as f:
        json.dump({'type': 'FeatureCollection', 'features': features}, f, separators=(',', ':'))

    print(f'  {len(rows)} plant-year rows from {len(files)} yearly files; {len(features)} placed, {len(unplaced)} not placed')
    for s in years:
        print(f"    {s['year']}: {s['plants']} plants, {s['capacity_mgy']:,} MMgal/yr, placed {s['placed']} (city-level {s['approx']})")
    if unplaced:
        print('  not placed:')
        for r in unplaced:
            print(f"    {r['year']} {r['state']} | {r['company']} | {r['site']}")


if __name__ == '__main__':
    main()
