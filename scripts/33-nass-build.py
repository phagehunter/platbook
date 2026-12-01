#!/usr/bin/env python3
"""County Census of Agriculture table -> the small files the county layer reads.

The first items are dollar sales for all farms: crops, animals and animal products, and the two
added together. Every farming county has them, so they are the whole-country measures.

Input : data/processed/nass_county_census.tsv           (from 32-nass-extract.py)
        data/processed/geojson/counties_5m.geojson      (county names and land area)
Output: static/data/ag/index.json     items, census years, class breaks
        static/data/ag/<item>.json    { years, v: {fips: [...]}, ops: {fips: [...]} }
        static/data/counties.json     { fips: [name, state, land square miles] }

A value is a number, "D" where USDA withheld it to avoid disclosing one operation, or null where
the census has no row for that county and year. Class breaks are set on density (per square mile
of county land), pooled over every census year, so colors mean the same thing in every year.
The breaks fall at fixed shares of the national total (see SHARES).
"""
import csv, json, math, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TSV = os.path.join(ROOT, 'data/processed/nass_county_census.tsv')
OUT = os.path.join(ROOT, 'static/data/ag')

# id, label, group, unit noun, value row, operations row
ITEMS = [
    ('crop_sales', 'Crops sold', 'All farms', 'dollars', 'CROP TOTALS - SALES, MEASURED IN $', 'CROP TOTALS - OPERATIONS WITH SALES'),
    ('animal_sales', 'Animals and animal products sold', 'All farms', 'dollars', 'ANIMAL TOTALS, INCL PRODUCTS - SALES, MEASURED IN $', 'ANIMAL TOTALS, INCL PRODUCTS - OPERATIONS WITH SALES'),
    ('hogs', 'Hogs and pigs', 'Livestock', 'head', 'HOGS - INVENTORY', 'HOGS - OPERATIONS WITH INVENTORY'),
    ('cattle', 'Cattle and calves', 'Livestock', 'head', 'CATTLE, INCL CALVES - INVENTORY', 'CATTLE, INCL CALVES - OPERATIONS WITH INVENTORY'),
    ('cattle_on_feed', 'Cattle on feed', 'Livestock', 'head', 'CATTLE, ON FEED - INVENTORY', 'CATTLE, ON FEED - OPERATIONS WITH INVENTORY'),
    ('beef_cows', 'Beef cows', 'Livestock', 'head', 'CATTLE, COWS, BEEF - INVENTORY', 'CATTLE, COWS, BEEF - OPERATIONS WITH INVENTORY'),
    ('dairy_cows', 'Milk cows', 'Livestock', 'head', 'CATTLE, COWS, MILK - INVENTORY', 'CATTLE, COWS, MILK - OPERATIONS WITH INVENTORY'),
    ('broilers', 'Broiler chickens sold in the year', 'Livestock', 'head', 'CHICKENS, BROILERS - SALES, MEASURED IN HEAD', 'CHICKENS, BROILERS - OPERATIONS WITH SALES'),
    ('layers', 'Laying hens', 'Livestock', 'head', 'CHICKENS, LAYERS - INVENTORY', 'CHICKENS, LAYERS - OPERATIONS WITH INVENTORY'),
    ('turkeys', 'Turkeys', 'Livestock', 'head', 'TURKEYS - INVENTORY', 'TURKEYS - OPERATIONS WITH INVENTORY'),
    ('sheep', 'Sheep and lambs', 'Livestock', 'head', 'SHEEP, INCL LAMBS - INVENTORY', 'SHEEP, INCL LAMBS - OPERATIONS WITH INVENTORY'),
    ('goats', 'Goats', 'Livestock', 'head', 'GOATS - INVENTORY', 'GOATS - OPERATIONS WITH INVENTORY'),
    ('corn', 'Corn for grain', 'Crops', 'acres', 'CORN, GRAIN - ACRES HARVESTED', 'CORN, GRAIN - OPERATIONS WITH AREA HARVESTED'),
    ('soybeans', 'Soybeans', 'Crops', 'acres', 'SOYBEANS - ACRES HARVESTED', 'SOYBEANS - OPERATIONS WITH AREA HARVESTED'),
    ('wheat', 'Wheat', 'Crops', 'acres', 'WHEAT - ACRES HARVESTED', 'WHEAT - OPERATIONS WITH AREA HARVESTED'),
    ('cotton', 'Cotton', 'Crops', 'acres', 'COTTON - ACRES HARVESTED', 'COTTON - OPERATIONS WITH AREA HARVESTED'),
    ('rice', 'Rice', 'Crops', 'acres', 'RICE - ACRES HARVESTED', 'RICE - OPERATIONS WITH AREA HARVESTED'),
    ('sorghum', 'Sorghum for grain', 'Crops', 'acres', 'SORGHUM, GRAIN - ACRES HARVESTED', 'SORGHUM, GRAIN - OPERATIONS WITH AREA HARVESTED'),
    ('hay', 'Hay and haylage', 'Crops', 'acres', 'HAY & HAYLAGE - ACRES HARVESTED', 'HAY & HAYLAGE - OPERATIONS WITH AREA HARVESTED'),
    ('sugarbeets', 'Sugar beets', 'Crops', 'acres', 'SUGARBEETS - ACRES HARVESTED', 'SUGARBEETS - OPERATIONS WITH AREA HARVESTED'),
    ('sugarcane', 'Sugarcane', 'Crops', 'acres', 'SUGARCANE, SUGAR & SEED - ACRES HARVESTED', 'SUGARCANE, SUGAR & SEED - OPERATIONS WITH AREA HARVESTED'),
    ('potatoes', 'Potatoes', 'Crops', 'acres', 'POTATOES - ACRES HARVESTED', 'POTATOES - OPERATIONS WITH AREA HARVESTED'),
    ('peanuts', 'Peanuts', 'Crops', 'acres', 'PEANUTS - ACRES HARVESTED', 'PEANUTS - OPERATIONS WITH AREA HARVESTED'),
    ('vegetables', 'Vegetables', 'Crops', 'acres', 'VEGETABLE TOTALS, IN THE OPEN - ACRES HARVESTED', 'VEGETABLE TOTALS, IN THE OPEN - OPERATIONS WITH AREA HARVESTED'),
    ('orchards', 'Orchards', 'Crops', 'acres', 'ORCHARDS - ACRES BEARING & NON-BEARING', 'ORCHARDS - OPERATIONS WITH AREA BEARING & NON-BEARING'),
]


# Items made by adding two census rows. They come first in the list, so the map opens on a measure
# that every farming county has. id, label, group, unit noun, the items added together
SUMS = [
    ('farm_sales', 'All farm products sold', 'All farms', 'dollars', ('crop_sales', 'animal_sales')),
]

# Rows that stand in where the census changed how it reports an item.
ALSO = {
    # through 2017 the census listed cane for sugar and cane for seed apart; 2022 combines them
    'SUGARCANE, SUGAR - ACRES HARVESTED': 'sugarcane:v',
    'SUGARCANE, SUGAR - OPERATIONS WITH AREA HARVESTED': 'sugarcane:ops',
}
NOTES = {
    'sugarcane': 'Through 2017 the figure is cane harvested for sugar. The 2022 census reports cane for sugar and for seed together.',
    'broilers': 'Broilers are counted as birds sold during the year. The other livestock items count animals on hand at the end of the year.',
    'farm_sales': 'The figure adds two census rows: crops sold, and animals and animal products sold. A county is marked withheld where USDA withheld either row. Dollars are those of each census year, with no adjustment for inflation.',
    'crop_sales': 'Crops include nursery and greenhouse products. Dollars are those of each census year, with no adjustment for inflation.',
    'animal_sales': 'Dollars are those of each census year, with no adjustment for inflation.',
}

# The lowest class holds the sparsest counties that together have 2% of the total, and so on up.
SHARES = (0.02, 0.10, 0.30, 0.55, 0.80)


def nice(x):
    """Round a break to two significant digits."""
    if x <= 0:
        return 0
    p = 10 ** (math.floor(math.log10(x)) - 1)
    r = round(x / p) * p
    return int(r) if r >= 10 else round(r, 2)


def main():
    if not os.path.exists(TSV):
        sys.exit('Missing data/processed/nass_county_census.tsv. Run scripts/32-nass-extract.py first.')
    with open(os.path.join(ROOT, 'data/processed/geojson/counties_5m.geojson')) as f:
        counties = {ft['properties']['geoid']: ft['properties'] for ft in json.load(f)['features']}
    sqmi = {g: p['aland'] / 2589988.11 for g, p in counties.items()}

    want = {}
    for it in ITEMS:
        want[it[4]] = (it[0], 'v')
        want[it[5]] = (it[0], 'ops')
    for desc, target in ALSO.items():
        want[desc] = tuple(target.split(':'))
    data = {it[0]: {'v': {}, 'ops': {}} for it in ITEMS}
    years, seen_desc = set(), {}
    with open(TSV, encoding='utf-8') as f:
        for r in csv.DictReader(f, delimiter='\t', quoting=csv.QUOTE_NONE):
            seen_desc[r['short_desc']] = seen_desc.get(r['short_desc'], 0) + 1
            hit = want.get(r['short_desc'])
            if not hit or r['fips'] not in counties:
                continue
            y = int(r['year'])
            years.add(y)
            val = r['value']
            if val in ('D', 'Z'):
                v = 'D' if val == 'D' else 0
            else:
                try:
                    v = float(val)
                    v = int(v) if v == int(v) else v
                except ValueError:
                    continue
            data[hit[0]][hit[1]].setdefault(r['fips'], {})[y] = v
    years = sorted(years)

    # A sum is withheld where either part is withheld. A part with no row for a county counts as zero.
    rows = {it[0]: it[4] for it in ITEMS}
    order = list(ITEMS)
    for sid, label, group, unit, parts in reversed(SUMS):
        a, b = (data[p]['v'] for p in parts)
        summed = {}
        for g in set(a) | set(b):
            for y in set(a.get(g, {})) | set(b.get(g, {})):
                x, z = a.get(g, {}).get(y), b.get(g, {}).get(y)
                summed.setdefault(g, {})[y] = 'D' if 'D' in (x, z) else (x or 0) + (z or 0)
        data[sid] = {'v': summed, 'ops': {}}
        order.insert(0, (sid, label, group, unit, ' + '.join(rows[p] for p in parts), ''))
    parts_of = {s[0]: list(s[4]) for s in SUMS}

    os.makedirs(OUT, exist_ok=True)
    index = {'years': years, 'items': []}
    for it in order:
        iid, label, group, unit, vdesc, odesc = it
        d = data[iid]
        if not d['v']:
            print(f'  no rows for {iid}: "{vdesc}"')
            near = sorted(k for k in seen_desc if k.split(' - ')[0].split(',')[0] == vdesc.split(' - ')[0].split(',')[0])
            for k in near[:40]:
                print('      available:', k, seen_desc[k])
            continue
        item_years = sorted({y for m in d['v'].values() for y in m})
        # Breaks by share of the animals or acres, not by share of counties: sort county-years from
        # sparse to dense and cut where the running total passes each share. Most counties hold very
        # little, so equal-count classes would hide where production is concentrated.
        pairs = sorted((v / sqmi[g], v) for g, m in d['v'].items() for v in m.values() if isinstance(v, (int, float)) and v > 0 and sqmi.get(g, 0) > 0)
        total, run, breaks, targets = sum(v for _, v in pairs), 0, [], list(SHARES)
        for dens, v in pairs:
            run += v
            while targets and run / total >= targets[0]:
                targets.pop(0)
                b = nice(dens)
                if b > 0 and (not breaks or b > breaks[-1]):
                    breaks.append(b)
        pack = lambda m: {g: [row.get(y) for y in item_years] for g, row in sorted(m.items())}
        with open(os.path.join(OUT, f'{iid}.json'), 'w') as f:
            json.dump({'years': item_years, 'v': pack(d['v']), 'ops': pack(d['ops'])}, f, separators=(',', ':'))
        totals = {y: sum(v for m in d['v'].values() for yy, v in m.items() if yy == y and isinstance(v, (int, float))) for y in item_years}
        withheld = {y: sum(1 for m in d['v'].values() if m.get(y) == 'D') for y in item_years}
        index['items'].append({'id': iid, 'label': label, 'group': group, 'unit': unit, 'row': vdesc, 'years': item_years, 'breaks': breaks, 'shares': list(SHARES),
                               'counties': len(d['v']), 'withheld': withheld, **({'parts': parts_of[iid]} if iid in parts_of else {}), **({'note': NOTES[iid]} if iid in NOTES else {})})
        print(f"  {iid}: {len(d['v'])} counties, years {item_years}, breaks {breaks} per sq mi, withheld {withheld}")
        print('      county sum by year (excludes withheld):', {y: f'{int(t):,}' for y, t in totals.items()})
    with open(os.path.join(OUT, 'index.json'), 'w') as f:
        json.dump(index, f, separators=(',', ':'))
    with open(os.path.join(ROOT, 'static/data/counties.json'), 'w') as f:
        json.dump({g: [p['namelsad'], p['state'], round(sqmi[g], 1)] for g, p in sorted(counties.items())}, f, separators=(',', ':'))
    print(f"  wrote static/data/ag/ ({len(index['items'])} items) and static/data/counties.json")


if __name__ == '__main__':
    main()
