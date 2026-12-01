#!/usr/bin/env python3
"""One small file per county for the county profile page, and a name list for the search box.

Input : static/data/ag/*.json                 every county series (census items, SNAP stores, H-2A jobs)
        data/processed/geojson/*.geojson      the point layers, counted inside each county outline
        static/data/trade/{index,all}.json    customs ports, for the nearest ports
Output: static/data/county/<fips>.json        { fips, name, st, sqmi, series, sites, ports }
        static/data/sitenames.json            plants, hubs, ports, and freight regions by name

A site is counted in the county whose outline contains its point. Layers placed at a ZIP code
center, a city center, or a county center (recalls, a few ethanol plants, and the layers in PLACED)
are counted where that point falls.
"""
import glob, json, math, os
from collections import defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GJ = os.path.join(ROOT, 'data/processed/geojson')
OUT = os.path.join(ROOT, 'static/data/county')
load = lambda p: json.load(open(p, encoding='utf-8'))

# layer id, file, label, filter on properties, how to name a site (or None to count only)
LAYERS = [
    ('permits', 'animal_permits.geojson', 'Animal feeding operations on state records', None, None),
    ('fsis', 'fsis_establishments.geojson', 'Meat, poultry, and egg plants', None, lambda p: p.get('name')),
    ('fsisinactive', 'fsis_inactive.geojson', 'Plants that went inactive, 2023 to 2026', None, None),
    ('ethanol', 'ethanol_by_year.geojson', 'Ethanol plants', 'latest', lambda p: p.get('company')),
    ('biodiesel', 'biodiesel_plants.geojson', 'Biodiesel plants', None, None),
    ('foodhubs', 'food_hubs.geojson', 'Food hubs', None, lambda p: p.get('name')),
    ('farmersmarkets', 'farmers_markets.geojson', 'Farmers markets', None, None),
    ('farmdirect', 'farm_direct.geojson', 'Farms selling direct or hosting visitors', None, None),
    ('snap', 'snap_retailers.geojson', 'SNAP-authorized food retailers', None, None),
]
# Layers placed at ZIP code, city, or county centers: layer id, file, label, words for the search list
PLACED = [
    ('hatcheries', 'hatcheries.geojson', 'Chicken, turkey, and duck hatcheries', 'hatchery'),
    ('markets', 'livestock_markets.geojson', 'Livestock markets approved by USDA', 'livestock market'),
    ('poultrydealers', 'poultry_dealers.geojson', 'Live poultry dealers', 'live poultry dealer'),
    ('milkstations', 'milk_stations.geojson', 'Milk receiving and transfer stations', 'milk station'),
    ('shellstock', 'shellstock_shippers.geojson', 'Shellfish shippers', 'shellfish shipper'),
    ('milkplants', 'milk_plants.geojson', 'Milk plants', 'milk plant'),
    ('packers', 'bonded_packers.geojson', 'Bonded meat packers', 'bonded packer'),
    ('shuckers', 'shellfish_packers.geojson', 'Shellfish shucking and packing plants', 'shellfish plant'),
    ('farmgas', 'farm_gas.geojson', 'Farm gas projects', 'farm gas project'),
    ('reshippers', 'shellfish_reshippers.geojson', 'Shellfish reshippers', 'shellfish reshipper'),
]
LAYERS += [(lid, file, label, None, lambda p: p.get('name')) for lid, file, label, _ in PLACED]
KIND = {lid: kind for lid, _, _, kind in PLACED}


def rings(geom):
    polys = [geom['coordinates']] if geom['type'] == 'Polygon' else geom['coordinates']
    return polys


def inside(x, y, poly):
    def in_ring(r):
        c = False
        j = len(r) - 1
        for i in range(len(r)):
            xi, yi = r[i][0], r[i][1]
            xj, yj = r[j][0], r[j][1]
            if (yi > y) != (yj > y) and x < (xj - xi) * (y - yi) / (yj - yi) + xi:
                c = not c
            j = i
        return c
    return in_ring(poly[0]) and not any(in_ring(h) for h in poly[1:])


def main():
    counties = load(os.path.join(GJ, 'counties_5m.geojson'))['features']
    shapes, grid = [], defaultdict(list)
    for k, f in enumerate(counties):
        polys = rings(f['geometry'])
        xs = [p[0] for poly in polys for p in poly[0]]
        ys = [p[1] for poly in polys for p in poly[0]]
        box = (min(xs), min(ys), max(xs), max(ys))
        shapes.append((f['properties']['geoid'], box, polys))
        for gx in range(math.floor(box[0] * 2), math.floor(box[2] * 2) + 1):
            for gy in range(math.floor(box[1] * 2), math.floor(box[3] * 2) + 1):
                grid[(gx, gy)].append(k)

    def county_of(x, y):
        for k in grid.get((math.floor(x * 2), math.floor(y * 2)), ()):
            fips, box, polys = shapes[k]
            if box[0] <= x <= box[2] and box[1] <= y <= box[3] and any(inside(x, y, p) for p in polys):
                return fips
        return None

    sites = defaultdict(dict)   # fips -> layer -> {'n', 'names'}
    names = []                  # the search list
    for lid, file, label, flt, namer in LAYERS:
        path = os.path.join(GJ, file)
        if not os.path.exists(path):
            continue
        feats = load(path)['features']
        if flt == 'latest':
            top = max(f['properties']['year'] for f in feats)
            feats = [f for f in feats if f['properties']['year'] == top]
        placed = 0
        for f in feats:
            x, y = f['geometry']['coordinates'][:2]
            p = f['properties']
            fips = county_of(x, y)
            if fips:
                placed += 1
                d = sites[fips].setdefault(lid, {'n': 0, 'names': []})
                d['n'] += 1
                if namer and namer(p) and len(d['names']) < 40:
                    d['names'].append(namer(p))
            if lid == 'fsis':
                names.append([p['name'], f"{p.get('city', '')}, {p.get('state', '')}, plant {p.get('est', '')}", 'fsis', p['id'], round(y, 4), round(x, 4)])
            elif lid == 'ethanol' and p.get('company'):
                names.append([p['company'], f"{p.get('name', '')}, {p.get('st', '')}, ethanol plant", 'ethanol', p['id'], round(y, 4), round(x, 4)])
            elif lid in KIND and p.get('name'):
                names.append([p['name'], ', '.join(v for v in (p.get('city') or p.get('county'), p.get('state'), KIND[lid]) if v), lid, p['id'], round(y, 4), round(x, 4)])
            elif lid == 'foodhubs':
                names.append([p['name'], ', '.join(v for v in (p.get('city'), p.get('state'), 'food hub') if v), 'foodhubs', p['id'], round(y, 4), round(x, 4)])
        print(f'  {lid}: {placed:,} of {len(feats):,} points fall inside a county', flush=True)

    # customs ports and freight regions, for the search list and the nearest ports
    ports = []
    ti = os.path.join(ROOT, 'static/data/trade/index.json')
    if os.path.exists(ti):
        index, allgoods = load(ti), load(os.path.join(ROOT, 'static/data/trade/all.json'))
        year = index['years'][-1]
        for code, (pname, lon, lat, _) in index['ports'].items():
            imp = (allgoods['imp']['p'].get(code) or [0])[-1]
            exp = (allgoods['exp']['p'].get(code) or [0])[-1]
            names.append([pname, 'Customs port', 'port', code, lat, lon])
            if imp + exp > 0:
                ports.append((code, pname, lon, lat, imp, exp))
    zp = os.path.join(ROOT, 'static/data/flows/zones.json')
    if os.path.exists(zp):
        for z, (zname, lon, lat) in load(zp).items():
            names.append([zname, 'Freight region', 'zone', z, lat, lon])
    with open(os.path.join(ROOT, 'static/data/sitenames.json'), 'w', encoding='utf-8') as f:
        json.dump(names, f, ensure_ascii=False, separators=(',', ':'))

    def miles(a, b):
        la1, la2 = math.radians(a[1]), math.radians(b[1])
        h = math.sin((la2 - la1) / 2) ** 2 + math.cos(la1) * math.cos(la2) * math.sin(math.radians(b[0] - a[0]) / 2) ** 2
        return 3958.8 * 2 * math.asin(math.sqrt(h))

    agindex = load(os.path.join(ROOT, 'static/data/ag/index.json'))
    series = {i['id']: load(os.path.join(ROOT, f"static/data/ag/{i['id']}.json")) for i in agindex['items']}
    names_by_fips = load(os.path.join(ROOT, 'static/data/counties.json'))
    os.makedirs(OUT, exist_ok=True)
    labels = {l[0]: l[2] for l in LAYERS}
    for fips, box, polys in shapes:
        info = names_by_fips.get(fips)
        if not info:
            continue
        center = ((box[0] + box[2]) / 2, (box[1] + box[3]) / 2)
        near = sorted(ports, key=lambda p: miles(center, (p[2], p[3])))[:3]
        doc = {
            'fips': fips, 'name': info[0], 'st': info[1], 'sqmi': info[2], 'center': [round(center[0], 4), round(center[1], 4)],
            'series': [{'id': i['id'], 'label': i['label'], 'group': i['group'], 'unit': i['unit'], 'years': series[i['id']]['years'],
                        'v': series[i['id']]['v'].get(fips), 'ops': series[i['id']]['ops'].get(fips)}
                       for i in agindex['items'] if fips in series[i['id']]['v']],
            'sites': [{'layer': lid, 'label': labels[lid], 'n': d['n'], **({'names': sorted(set(d['names']))} if d['names'] else {})}
                      for lid, d in sites.get(fips, {}).items()],
            'ports': [{'code': c, 'name': n, 'miles': round(miles(center, (lon, lat))), 'imp': imp, 'exp': exp} for c, n, lon, lat, imp, exp in near],
            'portYear': index['years'][-1] if ports else None,
        }
        with open(os.path.join(OUT, f'{fips}.json'), 'w', encoding='utf-8') as f:
            json.dump(doc, f, ensure_ascii=False, separators=(',', ':'))
    total = sum(os.path.getsize(p) for p in glob.glob(os.path.join(OUT, '*.json')))
    print(f'  wrote {len(shapes):,} county profiles ({total / 1e6:.1f} MB) and {len(names):,} names for search')


if __name__ == '__main__':
    main()
