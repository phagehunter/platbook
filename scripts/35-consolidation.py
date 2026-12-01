#!/usr/bin/env python3
"""Consolidation figures for the Learn pages -> static/data/consolidation.json

Three kinds of series, each labeled with its source:

  computed    from files already in this repository
              - Census of Agriculture national rows (farms with each animal, and the share of animals
                on the largest size class), read from data/raw/nass/qs.animals_products_*.txt.gz and
                kept in data/processed/nass_national_census.tsv so the large file is read once
              - ethanol operators, from static/data/operators-ethanol.json
  transcribed copied by hand from two USDA reports saved in data/raw/consolidation/ (HAND below).
              Each entry names the table and page it was copied from.

Nothing here is estimated or interpolated. A year with no figure has no point.
"""
import glob, gzip, json, os

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
CACHE = os.path.join(ROOT, 'data/processed/nass_national_census.tsv')
OUT = os.path.join(ROOT, 'static/data/consolidation.json')

# animal: (label, total row, farms row, size-class domain, classes that make up "largest", wording)
FARM = {
    'hogs': ('Hogs and pigs', 'HOGS - INVENTORY', 'HOGS - OPERATIONS WITH INVENTORY', 'INVENTORY OF HOGS',
             [['(5,000 OR MORE HEAD)']], 'hogs on farms with 5,000 or more head', 'Farms with hogs'),
    'dairy': ('Milk cows', 'CATTLE, COWS, MILK - INVENTORY', 'CATTLE, COWS, MILK - OPERATIONS WITH INVENTORY', 'INVENTORY OF MILK COWS',
              [['(1,000 OR MORE HEAD)'], ['(1,000 TO 2,499 HEAD)', '(2,500 OR MORE HEAD)']], 'milk cows on farms with 1,000 or more cows', 'Farms with milk cows'),
    'feedlots': ('Cattle on feed', 'CATTLE, ON FEED - INVENTORY', 'CATTLE, ON FEED - OPERATIONS WITH INVENTORY', 'INVENTORY OF CATTLE ON FEED',
                 [['(2,500 OR MORE HEAD)']], 'cattle on feed on farms with 2,500 or more head', 'Farms with cattle on feed'),
    'broilers': ('Broiler chickens', 'CHICKENS, BROILERS - SALES, MEASURED IN HEAD', 'CHICKENS, BROILERS - OPERATIONS WITH SALES', 'SALES',
                 [['(500,000 OR MORE HEAD)']], 'broilers sold by farms selling 500,000 or more a year', 'Farms selling broilers'),
}

PSD = 'Packers and Stockyards Division Annual Report 2020, Table 5, printed page 10'
ERS6 = 'Economic Information Bulletin 256, Table 6, printed page 25'
ERS1 = 'Economic Information Bulletin 256, Table 1, printed page 11'
# 2010 to 2019 from the Packers and Stockyards report; 1980 and 1995 from the Economic Research Service table,
# which cites the same program's earlier annual reports. The two agree for 2010 and 2019.
PSD_YEARS = list(range(2010, 2020))
HAND = [
    {'group': 'processors', 'id': 'cr4-steers', 'title': 'Steers and heifers', 'unit': '%',
     'measure': 'Share of steers and heifers slaughtered by the four largest packers, by head',
     'points': [[1980, 36], [1995, 81]] + list(map(list, zip(PSD_YEARS, [85, 85, 85, 85, 83, 85, 84, 83, 84, 85]))),
     'source': 'usda-psd-annual-report-2020', 'also': 'ers-eib-256', 'from': f'{ERS6} (1980, 1995); {PSD} (2010 to 2019)'},
    {'group': 'processors', 'id': 'cr4-hogs', 'title': 'Hogs', 'unit': '%',
     'measure': 'Share of hogs slaughtered by the four largest packers, by head',
     'points': [[1980, 34], [1995, 46]] + list(map(list, zip(PSD_YEARS, [65, 64, 64, 64, 62, 66, 66, 66, 70, 67]))),
     'source': 'usda-psd-annual-report-2020', 'also': 'ers-eib-256', 'from': f'{ERS6} (1980, 1995); {PSD} (2010 to 2019)'},
    {'group': 'processors', 'id': 'cr4-broilers', 'title': 'Broilers', 'unit': '%',
     'measure': 'Share of broilers processed by the four largest processors, by live weight',
     'points': [[1995, 50]] + list(map(list, zip(PSD_YEARS, [51, 52, 51, 54, 51, 51, 50, 51, 54, 53]))),
     'source': 'usda-psd-annual-report-2020', 'also': 'ers-eib-256', 'from': f'{ERS6} (1995); {PSD} (2010 to 2019)',
     'note': 'The program did not collect poultry figures in the 1980s.'},
    {'group': 'processors', 'id': 'cr4-turkeys', 'title': 'Turkeys', 'unit': '%',
     'measure': 'Share of turkeys processed by the four largest processors, by live weight',
     'points': [[1995, 41]] + list(map(list, zip(PSD_YEARS, [56, 55, 53, 53, 58, 57, 57, 53, 55, 55]))),
     'source': 'usda-psd-annual-report-2020', 'also': 'ers-eib-256', 'from': f'{ERS6} (1995); {PSD} (2010 to 2019)'},
    {'group': 'processors', 'id': 'cr4-cows', 'title': 'Cows and bulls', 'unit': '%',
     'measure': 'Share of cows and bulls slaughtered by the four largest packers, by head',
     'points': list(map(list, zip(PSD_YEARS, [53, 52, 57, 60, 57, 58, 58, 55, 52, 50]))),
     'source': 'usda-psd-annual-report-2020', 'from': PSD},
    {'group': 'processors', 'id': 'cr4-sheep', 'title': 'Sheep and lambs', 'unit': '%',
     'measure': 'Share of sheep and lambs slaughtered by the four largest packers, by head',
     'points': list(map(list, zip(PSD_YEARS, [65, 67, 62, 59, 55, 56, 59, 56, 55, 53]))),
     'source': 'usda-psd-annual-report-2020', 'from': PSD,
     'note': 'The report says that this figure is likely too high, because lambs sold outside traditional markets are left out.'},
    # Sum of the two largest shares printed in the table for each period.
    {'group': 'seed', 'id': 'seed-corn', 'title': 'Corn seed', 'unit': '%',
     'measure': 'Share of retail corn seed sales held by the two largest companies',
     'points': [[2001.5, 47.2, '2000 to 2003'], [2005.5, 52.7, '2004 to 2007'], [2009.5, 65.5, '2008 to 2011'], [2013.5, 70.8, '2012 to 2015'],
                [2016.5, 68.0, '2016 to 2017'], [2019, 71.6, '2018 to 2020']],
     'source': 'ers-eib-256', 'from': ERS1},
    {'group': 'seed', 'id': 'seed-soy', 'title': 'Soybean seed', 'unit': '%',
     'measure': 'Share of retail soybean seed sales held by the two largest companies',
     'points': [[2001.5, 41.8, '2000 to 2003'], [2005.5, 48.3, '2004 to 2007'], [2009.5, 57.5, '2008 to 2011'], [2013.5, 60.9, '2012 to 2015'],
                [2016.5, 60.1, '2016 to 2017'], [2019, 65.9, '2018 to 2020']],
     'source': 'ers-eib-256', 'from': ERS1},
    {'group': 'retail', 'id': 'retail-cr4', 'title': 'Food retail', 'unit': '%',
     'measure': 'Share of national food retail sales held by the four largest retailers',
     'points': [[1990, 13], [2019, 34]],
     'source': 'ers-eib-256', 'from': 'Economic Information Bulletin 256, printed page 36, citing Zeballos and others (2023)',
     'note': 'The report gives these two years in its text. Shoppers choose among local stores, and the same report finds local markets more concentrated than the national figure.'},
]

GROUPS = [
    ('farms', 'Farms', 'Counts and size classes from the Census of Agriculture, taken every five years. A farm is any place that sold, or normally would have sold, $1,000 of farm products in the year.'),
    ('processors', 'Meat and poultry processors', 'The share of animals handled by the four largest firms, as reported by the USDA program that regulates packers.'),
    ('fuel', 'Ethanol plants', 'Plant operators, grouped by the name on each plant\'s filing in federal capacity reports.'),
    ('seed', 'Crop seed', 'Shares of seed sales from a 2023 USDA Economic Research Service report. Each point adds the two largest shares in the report’s table for that period. The 2018 to 2020 figure is the report’s estimate after two mergers, built from 2016 to 2017 shares.'),
    ('retail', 'Food retail', 'The national share of the four largest food retailers, from the same report.'),
]


def national_rows():
    if os.path.exists(CACHE):
        return [l.rstrip('\n').split('\t') for l in open(CACHE, encoding='utf-8')]
    files = [f for f in sorted(glob.glob(os.path.join(ROOT, 'data/raw/nass/qs.animals_products_*.txt.gz'))) if '.part' not in f]
    if not files:
        return []
    want = {v[1] for v in FARM.values()} | {v[2] for v in FARM.values()}
    rows = []
    with gzip.open(files[-1], 'rt', encoding='utf-8', errors='replace') as f:
        ix = {h: i for i, h in enumerate(f.readline().rstrip('\n').split('\t'))}
        for line in f:
            if not line.startswith('CENSUS'):
                continue
            c = line.rstrip('\n').split('\t')
            if c[ix['AGG_LEVEL_DESC']] == 'NATIONAL' and c[ix['SHORT_DESC']] in want:
                rows.append([c[ix['SHORT_DESC']], c[ix['DOMAIN_DESC']], c[ix['DOMAINCAT_DESC']], c[ix['YEAR']], c[ix['VALUE']].strip()])
    with open(CACHE, 'w', encoding='utf-8') as f:
        f.write('\n'.join('\t'.join(r) for r in rows) + '\n')
    return rows


def num(s):
    try:
        return int(s.replace(',', ''))
    except ValueError:
        return None


def farm_series():
    rows = national_rows()
    if not rows:
        print('  consolidation: no NASS file, farm series left out')
        return []
    get = {}
    for sd, dom, cat, y, v in rows:
        get[(sd, dom, cat.replace(dom + ': ', ''), int(y))] = num(v)
    years = sorted({k[3] for k in get})
    out = []
    for aid, (label, total, farms, dom, tops, wording, farms_title) in FARM.items():
        counts, shares, animals = [], [], []
        for y in years:
            n, t = get.get((farms, 'TOTAL', 'NOT SPECIFIED', y)), get.get((total, 'TOTAL', 'NOT SPECIFIED', y))
            if n:
                counts.append([y, n])
            if t:
                animals.append([y, t])
            for classes in tops:
                parts = [get.get((total, dom, c, y)) for c in classes]
                if t and all(p is not None for p in parts):
                    shares.append([y, round(sum(parts) / t * 100, 1)])
                    break
        out.append({'group': 'farms', 'id': f'{aid}-farms', 'title': farms_title, 'unit': 'farms', 'measure': 'Count at each Census of Agriculture, United States',
                    'points': counts, 'animals': animals, 'source': 'nass-census-of-agriculture', 'from': f'Census of Agriculture, national row "{farms}"'})
        out.append({'group': 'farms', 'id': f'{aid}-share', 'title': f'{label} on the largest farms', 'unit': '%', 'measure': f'Share of {wording}',
                    'points': shares, 'source': 'nass-census-of-agriculture', 'from': f'Census of Agriculture, national rows "{total}" by size class'})
        print(f'  {aid}: farms {counts[0]} to {counts[-1]}; share {shares[0]} to {shares[-1]}')
    return out


def fuel_series():
    p = os.path.join(ROOT, 'static/data/operators-ethanol.json')
    if not os.path.exists(p):
        return []
    nat = json.load(open(p))['national']
    ys = sorted(nat, key=int)
    return [
        {'group': 'fuel', 'id': 'ethanol-top4', 'title': 'Ethanol capacity of the four largest operators', 'unit': '%',
         'measure': 'Share of listed fuel ethanol capacity held by the four largest operators',
         'points': [[int(y), round(nat[y]['top4'] * 100 if nat[y]['top4'] <= 1 else nat[y]['top4'], 1)] for y in ys],
         'source': 'eia-ethanol-capacity', 'from': 'Computed from the yearly plant lists',
         'note': 'Plants are grouped by filed name only. Ownership through parent companies is not traced, so true shares can be higher.'},
        {'group': 'fuel', 'id': 'ethanol-operators', 'title': 'Ethanol plant operators', 'unit': 'operators',
         'measure': 'Operators of fuel ethanol plants, counted by filed name',
         'points': [[int(y), nat[y]['operators']] for y in ys], 'source': 'eia-ethanol-capacity', 'from': 'Computed from the yearly plant lists'},
    ]


def main():
    series = farm_series() + HAND + fuel_series()
    doc = {'groups': [{'id': g, 'title': t, 'intro': intro, 'series': [s for s in series if s['group'] == g]} for g, t, intro in GROUPS]}
    doc['groups'] = [g for g in doc['groups'] if g['series']]
    with open(OUT, 'w', encoding='utf-8') as f:
        json.dump(doc, f, separators=(',', ':'), ensure_ascii=False)
    print(f"  wrote static/data/consolidation.json ({sum(len(g['series']) for g in doc['groups'])} series in {len(doc['groups'])} groups)")


if __name__ == '__main__':
    main()
