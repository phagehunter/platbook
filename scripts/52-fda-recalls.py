#!/usr/bin/env python3
"""openFDA food enforcement reports -> one point per recalling firm per year.

Input : data/raw/fda-enforcement/food-enforcement-0001-of-0001.json.zip   (openFDA bulk file)
        data/raw/census-gazetteer/2024_Gaz_zcta_national.txt             (ZIP code area centers)
Output: data/processed/geojson/fda_recalls.geojson
        static/data/recall-years.json

FDA publishes one row per recalled product. Rows are grouped into recall events, and events into
one point per firm per year. The reports give the firm's mailing address and no coordinates, so a
firm is placed at the center of its ZIP code area. Firms that share a ZIP code are spread on a
small ring around that center so each can be selected. The address is the recalling firm's, which
may be an office and not the place the food was made.
"""
import json, math, os, re, sys, zipfile
from collections import defaultdict
from placement import scrub


ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, 'data/raw/fda-enforcement/food-enforcement-0001-of-0001.json.zip')
ZCTA = os.path.join(ROOT, 'data/raw/census-gazetteer/2024_Gaz_zcta_national.txt')
OUT = os.path.join(ROOT, 'data/processed/geojson/fda_recalls.geojson')
OUT_YEARS = os.path.join(ROOT, 'static/data/recall-years.json')
FIRST_YEAR = 2012  # the weekly enforcement reports in this file begin in June 2012
MAX_EVENTS = 6     # events listed in full per firm per year
CLASS_RANK = {'Class I': 1, 'Class II': 2, 'Class III': 3}

if not os.path.exists(RAW):
    sys.exit('  skip FDA recalls: bulk file not downloaded')

zips = {}
with open(ZCTA, encoding='utf-8') as f:
    head = [h.strip() for h in f.readline().split('\t')]
    gi, la, lo = head.index('GEOID'), head.index('INTPTLAT'), head.index('INTPTLONG')
    for line in f:
        c = [x.strip() for x in line.split('\t')]
        if len(c) > lo:
            zips[c[gi]] = (float(c[la]), float(c[lo]))

z = zipfile.ZipFile(RAW)
doc = json.load(z.open(z.namelist()[0]))
rows = doc['results']
exported = doc['meta'].get('last_updated', '')


def clean(s, n):
    # label text quoted in a report can carry a telephone number or an email address
    s = scrub(re.sub(r'\s+', ' ', (s or '')).strip())
    return s if len(s) <= n else s[: n - 1].rsplit(' ', 1)[0] + '…'


def firm_key(name):
    k = re.sub(r'[^a-z0-9 ]+', ' ', name.lower())
    k = re.sub(r'\b(llc|llp|lp|inc|co|corp|corporation|company|ltd|the)\b', ' ', k)
    return re.sub(r'\s+', ' ', k).strip()


def iso(d):
    return f'{d[:4]}-{d[4:6]}-{d[6:8]}' if len(d) == 8 else ''


# product rows -> events
events = {}
skipped = defaultdict(int)
for r in rows:
    if r.get('country') != 'United States':
        skipped['firm outside the United States'] += 1
        continue
    d = r.get('recall_initiation_date', '')
    if not re.fullmatch(r'20\d{6}', d) or int(d[:4]) < FIRST_YEAR:
        skipped['before 2012 or no date'] += 1
        continue
    zip5 = (r.get('postal_code') or '')[:5]
    if zip5 not in zips:
        skipped['ZIP code not in the Census file'] += 1
        continue
    e = events.setdefault(r['event_id'], {
        'firm': clean(r['recalling_firm'], 120), 'city': r.get('city', '').strip(), 'st': r.get('state', ''),
        'zip': zip5, 'date': d, 'rows': []})
    e['date'] = min(e['date'], d)
    e['rows'].append(r)

# events -> firm-year
groups = defaultdict(list)
for eid, e in events.items():
    groups[(firm_key(e['firm']), e['zip'], int(e['date'][:4]))].append((eid, e))

# a fixed place for each firm within its ZIP code, the same in every year
by_zip = defaultdict(set)
for fk, zip5, _ in groups:
    by_zip[zip5].add(fk)
place = {}
for zip5, firms in by_zip.items():
    lat, lon = zips[zip5]
    firms = sorted(firms)
    for i, fk in enumerate(firms):
        if len(firms) == 1:
            place[(fk, zip5)] = (lon, lat)
            continue
        # rings of eight, about 400 meters apart
        ring, slot = divmod(i, 8)
        rad = 0.004 * (ring + 1)
        ang = (slot + 0.5 * (ring % 2)) * math.pi / 4
        place[(fk, zip5)] = (lon + rad * math.cos(ang) / math.cos(math.radians(lat)), lat + rad * math.sin(ang))

features = []
years = defaultdict(lambda: {'firms': 0, 'events': 0, 'products': 0, 'class1': 0})
for (fk, zip5, year), evs in sorted(groups.items(), key=lambda kv: (kv[0][2], kv[0][0], kv[0][1])):
    evs.sort(key=lambda x: x[1]['date'])
    detail, worst, products = [], 3, 0
    for eid, e in evs:
        rs = e['rows']
        cls = min((CLASS_RANK.get(r.get('classification'), 3) for r in rs), default=3)
        worst = min(worst, cls)
        products += len(rs)
        first = min(rs, key=lambda r: CLASS_RANK.get(r.get('classification'), 3))
        if len(detail) < MAX_EVENTS:
            detail.append({
                'd': iso(e['date']), 'c': cls, 'n': len(rs),
                'r': clean(first.get('reason_for_recall'), 260),
                'p': clean(first.get('product_description'), 160),
                'w': clean(first.get('distribution_pattern'), 160),
                's': first.get('status', ''),
            })
    last = evs[-1][1]
    lon, lat = place[(fk, zip5)]
    features.append({
        'type': 'Feature',
        'geometry': {'type': 'Point', 'coordinates': [round(lon, 5), round(lat, 5)]},
        'properties': {
            'id': f'{evs[0][0]}-{year}', 'year': year, 'name': last['firm'], 'city': last['city'].title(),
            'state': last['st'], 'zip': zip5, 'events': len(evs), 'products': products, 'cls': worst,
            'detail': json.dumps(detail, ensure_ascii=False, separators=(',', ':')),
        },
    })
    y = years[year]
    y['firms'] += 1
    y['events'] += len(evs)
    y['products'] += products
    y['class1'] += sum(1 for _, e in evs if any(r.get('classification') == 'Class I' for r in e['rows']))

os.makedirs(os.path.dirname(OUT), exist_ok=True)
with open(OUT, 'w', encoding='utf-8') as f:
    json.dump({'type': 'FeatureCollection', 'features': features}, f, ensure_ascii=False, separators=(',', ':'))
with open(OUT_YEARS, 'w', encoding='utf-8') as f:
    json.dump({'source': 'fda-food-enforcement', 'exported': exported,
               'years': [{'year': y, **years[y]} for y in sorted(years)]}, f, separators=(',', ':'))

print(f'  FDA recalls: {len(rows)} product rows -> {len(events)} events -> {len(features)} firm-years')
for k, v in skipped.items():
    print(f'    left out, {k}: {v} rows')
print('    ' + ', '.join(f"{y}: {years[y]['events']}" for y in sorted(years)))
