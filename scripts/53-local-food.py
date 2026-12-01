#!/usr/bin/env python3
"""USDA Local Food Directories -> farmers markets and food hubs.

Input : data/raw/lfd/farmersmarket_*.xlsx, data/raw/lfd/foodhub_*.xlsx  (downloaded by hand from
        the directories' data sharing page)
Output: data/processed/geojson/farmers_markets.geojson, data/processed/geojson/food_hubs.geojson

Each listing was entered by the market or hub itself. An email address or telephone number typed into the name or address box is taken out. A listing is kept when it has a latitude and
longitude inside the United States. The free-text description of each listing is not carried over.
The three farm-based directories (on-farm markets, community supported agriculture, agritourism)
are farms that chose to list themselves for customers. They go into one layer, farm_direct.geojson,
with the directory each came from as its type.
"""
import glob, json, os, re, sys
from placement import scrub


ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, 'data/raw/lfd')
OUT = os.path.join(ROOT, 'data/processed/geojson')


def rows(pattern):
    files = sorted(glob.glob(os.path.join(RAW, pattern)))
    if not files:
        return None, []
    import openpyxl
    ws = openpyxl.load_workbook(files[-1], read_only=True).worksheets[0]
    it = ws.iter_rows(values_only=True)
    head = [str(h) for h in next(it)]
    return os.path.basename(files[-1]), [dict(zip(head, r)) for r in it]


def val(v):
    s = '' if v is None else str(v).strip()
    return '' if s in ('None', 'NULL') else s


def items(v):
    """'Fresh fruits;Fresh vegetables;;' -> 'Fresh fruits, Fresh vegetables'"""
    return ', '.join(x.strip() for x in val(v).split(';') if x.strip())


def number(v):
    m = re.search(r'-?\d+(\.\d+)?', val(v))
    return float(m.group(0)) if m else None


STATES = {name: name for name, *_ in json.load(open(os.path.join(ROOT, 'static/data/states.json')))}
STATES.update({usps: name for name, usps, *_ in json.load(open(os.path.join(ROOT, 'static/data/states.json')))})
STATES.update({'Puerto Rico': 'Puerto Rico', 'PR': 'Puerto Rico'})
_END = re.compile(r'(?:^|\s)(' + '|'.join(sorted(map(re.escape, STATES), key=len, reverse=True)) + r')$')


def place(address):
    """City and state from the end of an address, which listings write in several ways:
    '300 Conti, Mobile, Alabama 36602', '1400 Main St., Great Bend, KS, 67530', 'Beaumont Texas 77707'."""
    parts = [re.sub(r'\s*\d{5}(-\d{4})?$', '', p).strip() for p in address.split(',')]
    parts = [p for p in parts if p]
    for k in range(len(parts) - 1, -1, -1):
        m = _END.search(parts[k])
        if not m:
            continue
        before = parts[k][:m.start()].strip()
        # "Nashville, Tennessee TN": the part before the abbreviation is the state again, not a city
        if before in STATES:
            before = ''
        city = before or (parts[k - 1] if k else '')
        return ('' if any(ch.isdigit() for ch in city) else city), STATES[m.group(1)]
    return '', ''


def build(pattern, out, extra):
    name, data = rows(pattern)
    if not name:
        print(f'  skip {out}: no {pattern} in data/raw/lfd/')
        return
    feats, no_point = [], 0
    for r in data:
        lon, lat = number(r.get('location_x')), number(r.get('location_y'))
        if lon is None or lat is None or not (-180 <= lon <= -60 and 15 <= lat <= 72):
            no_point += 1
            continue
        address = scrub(val(r.get('location_address')))
        city, state = place(address)
        props = {'id': val(r.get('listing_id')), 'name': scrub(val(r.get('listing_name'))), 'address': address, 'city': city, 'state': state,
                 'programs': items(r.get('FNAP')), 'updated': val(r.get('update_time'))[:10], **extra(r)}
        feats.append({'type': 'Feature', 'geometry': {'type': 'Point', 'coordinates': [round(lon, 5), round(lat, 5)]},
                      'properties': {k: v for k, v in props.items() if v}})
    if out is None:
        return feats
    os.makedirs(OUT, exist_ok=True)
    with open(os.path.join(OUT, out), 'w', encoding='utf-8') as f:
        json.dump({'type': 'FeatureCollection', 'features': feats}, f, ensure_ascii=False, separators=(',', ':'))
    years = sorted(p['properties'].get('updated', '')[:4] for p in feats)
    print(f'  {out}: {len(feats):,} listings from {name}; {no_point} left out for lack of a usable point; '
          f'half were last updated in {years[len(years) // 2]} or earlier')


build('farmersmarket_*.xlsx', 'farmers_markets.geojson',
      lambda r: {'site': items(r.get('location_site')), 'indoor': items(r.get('location_indoor')), 'ebt': items(r.get('SNAP_option'))})
build('foodhub_*.xlsx', 'food_hubs.geojson',
      lambda r: {'since': val(r.get('establish_year')), 'legal': items(r.get('legal_status')), 'season': val(r.get('season_month')),
                 'products': items(r.get('products')), 'services': items(r.get('service_opservice')), 'sells_to': items(r.get('saleschannel_wholesale'))})

# ---- farms that sell direct or host visitors: three directories, one layer
farms = []
for pattern, kind in (('onfarmmarket_*.xlsx', 'On-farm market'), ('csa_*.xlsx', 'Community supported agriculture'), ('agritourism_*.xlsx', 'Agritourism')):
    got = build(pattern, None, lambda r, kind=kind: {'type': kind}) or []
    for f in got:
        f['properties']['id'] = f"{kind[0].lower()}{f['properties']['id']}"
    print(f'  {kind}: {len(got):,} listings')
    farms += got
if farms:
    with open(os.path.join(OUT, 'farm_direct.geojson'), 'w', encoding='utf-8') as f:
        json.dump({'type': 'FeatureCollection', 'features': farms}, f, ensure_ascii=False, separators=(',', ':'))
    print(f'  farm_direct.geojson: {len(farms):,} listings')
