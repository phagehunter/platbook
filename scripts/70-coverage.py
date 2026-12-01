#!/usr/bin/env python3
"""What each layer holds, by state, for the Coverage page and the coverage marks on the map.

Input : data/processed/geojson/*.geojson        the point layers named in 80-cells.mjs
        data/processed/placement.json           records that could not be placed, by layer
        static/data/ag/index.json and item files   the county figures
        data/processed/nass_national_totals.tsv  national Census of Agriculture figures (32-nass-extract.py)
Output: static/data/coverage.json

For each point layer: the number of sites on the map, the count in each state, and the records left
off the map. A layer with one point per site per year is counted in its latest year. Two layers come
from sources that cover only some states, and for those the covered states are listed: the feeding
operation layer (the states whose records were added) and the hatchery layer (the states that have a
directory file). For each county figure: the counties that have a figure in the latest year, the
counties USDA withheld, and, for census items, the county sum beside the national figure.
"""
import csv, glob, json, os, re
from collections import Counter
from datetime import date
from placement import ROOT, USPS, county_of

GJ = os.path.join(ROOT, 'data/processed/geojson')
load = lambda p: json.load(open(p, encoding='utf-8'))


def layer_files():
    """Layer id -> GeoJSON file, read from the list in 80-cells.mjs so the two cannot drift apart."""
    text = open(os.path.join(ROOT, 'scripts/80-cells.mjs'), encoding='utf-8').read()
    block = text[text.index('const LAYERS = {'):text.index('};', text.index('const LAYERS = {'))]
    return re.findall(r"^\s*(\w+): '([\w.-]+\.geojson)'", block, re.M)


def main():
    counties = load(os.path.join(ROOT, 'static/data/counties.json'))  # fips -> [name, state, sq mi]
    states = [[usps, name] for name, usps, *_ in load(os.path.join(ROOT, 'static/data/states.json'))]
    fifty = {u for u, _ in states} - {'DC', 'PR'}
    placement_path = os.path.join(ROOT, 'data/processed/placement.json')
    placement = load(placement_path) if os.path.exists(placement_path) else {}

    layers = []
    for lid, file in layer_files():
        path = os.path.join(GJ, file)
        if not os.path.exists(path):
            continue
        feats = load(path)['features']
        year = None
        if feats and 'year' in feats[0]['properties']:
            year = max(f['properties']['year'] for f in feats)
            feats = [f for f in feats if f['properties']['year'] == year]
        by = Counter()
        for f in feats:
            lon, lat = f['geometry']['coordinates'][:2]
            fips = county_of(lon, lat)
            p = f['properties']
            # a point just offshore falls in no county outline; the state on the record stands in
            st = counties[fips][1] if fips in counties else USPS.get(str(p.get('state') or p.get('st') or '').upper())
            by[st or '??'] += 1
        left = {k: v for k, v in placement.get(file.replace('.geojson', ''), {}).items() if k != 'placed' and v}
        entry = {'id': lid, 'sites': len(feats), 'states': dict(sorted(by.items())), 'left': left}
        if year:
            entry['year'] = year
        if lid == 'permits':
            entry['covered'] = sorted(s for s in by if s in fifty)
        if lid == 'hatcheries':
            files = glob.glob(os.path.join(ROOT, 'data/raw/npip/statesContent/*.pdf'))
            entry['covered'] = sorted({os.path.basename(f)[:2].upper() for f in files} & fifty)
        layers.append(entry)
        print(f"  {lid}: {len(feats):,} sites in {sum(1 for s in by if s in fifty)} states" + (f", {len(entry['covered'])} covered" if 'covered' in entry else ''))

    national = {}
    us = os.path.join(ROOT, 'data/processed/nass_national_totals.tsv')
    if os.path.exists(us):
        with open(us, encoding='utf-8') as f:
            for r in csv.DictReader(f, delimiter='\t', quoting=csv.QUOTE_NONE):
                try:
                    national[(r['short_desc'], int(r['year']))] = float(r['value'])
                except ValueError:
                    pass
    figures = []
    index = load(os.path.join(ROOT, 'static/data/ag/index.json'))
    for it in index['items']:
        d = load(os.path.join(ROOT, f"static/data/ag/{it['id']}.json"))
        y = d['years'][-1]
        col = [v[-1] for v in d['v'].values()]
        nums = [v for v in col if isinstance(v, (int, float)) and v > 0]
        row = {'id': it['id'], 'year': y, 'counties': len(nums), 'withheld': sum(1 for v in col if v == 'D'), 'sum': round(sum(nums))}
        parts = [national.get((desc, y)) for desc in it.get('row', '').split(' + ')] if it.get('row') else []
        if parts and all(p is not None for p in parts):
            row['national'] = round(sum(parts))
        figures.append(row)

    out = {'built': date.today().isoformat(), 'counties': len(counties), 'states': states, 'layers': layers, 'figures': figures}
    with open(os.path.join(ROOT, 'static/data/coverage.json'), 'w', encoding='utf-8') as f:
        json.dump(out, f, ensure_ascii=False, separators=(',', ':'))
    with_us = sum(1 for r in figures if 'national' in r)
    print(f'  wrote static/data/coverage.json: {len(layers)} point layers, {len(figures)} county figures, {with_us} with a national figure beside them')


if __name__ == '__main__':
    main()
