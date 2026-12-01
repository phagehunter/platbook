#!/usr/bin/env python3
"""USDA NASS Quick Stats bulk files -> a small table of county-level Census of Agriculture totals.

Input : data/raw/nass/qs.animals_products_*.txt.gz, data/raw/nass/qs.crops_*.txt.gz
Output: data/processed/nass_county_census.tsv   (short_desc, year, fips, value)
        data/processed/nass_national_totals.tsv  (short_desc, year, value)   the same rows for the whole country

The bulk files hold every Quick Stats row (tens of millions). This pass keeps only rows that are
from the Census of Agriculture, at county level, for all farms (domain TOTAL), for the commodities
the map uses. Values that NASS withholds to avoid disclosing one farm's data are written as "D";
values too small to round are written as "Z".
"""
import glob, gzip, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'data/processed/nass_county_census.tsv')
OUT_US = os.path.join(ROOT, 'data/processed/nass_national_totals.tsv')

COMMODITIES = {
    'CATTLE', 'HOGS', 'CHICKENS', 'TURKEYS', 'SHEEP', 'GOATS', 'MILK',
    'CORN', 'SOYBEANS', 'WHEAT', 'COTTON', 'RICE', 'HAY & HAYLAGE', 'SUGARBEETS', 'SUGARCANE',
    'VEGETABLE TOTALS', 'ORCHARDS', 'POTATOES', 'PEANUTS', 'SORGHUM',
    # dollar sales of all crops and of all animals and animal products, for the whole-country items
    'CROP TOTALS', 'ANIMAL TOTALS',
}
STATS = {'INVENTORY', 'SALES', 'AREA HARVESTED', 'AREA BEARING & NON-BEARING', 'OPERATIONS'}


def main():
    files = sorted(glob.glob(os.path.join(ROOT, 'data/raw/nass/qs.animals_products_*.txt.gz')) +
                   glob.glob(os.path.join(ROOT, 'data/raw/nass/qs.crops_*.txt.gz')))
    files = [f for f in files if '.part' not in f]
    if not files:
        sys.exit('Missing data/raw/nass/qs.*.txt.gz. The download addresses are in data/sources.json.')
    kept = 0
    with open(OUT, 'w', encoding='utf-8') as out, open(OUT_US, 'w', encoding='utf-8') as us:
        out.write('short_desc\tyear\tfips\tvalue\n')
        us.write('short_desc\tyear\tvalue\n')
        for path in files:
            seen = 0
            with gzip.open(path, 'rt', encoding='utf-8', errors='replace') as f:
                header = f.readline().rstrip('\n').split('\t')
                ix = {h: i for i, h in enumerate(header)}
                iC, iS, iD, iA = ix['COMMODITY_DESC'], ix['STATISTICCAT_DESC'], ix['DOMAIN_DESC'], ix['AGG_LEVEL_DESC']
                iSh, iY, iSt, iCo, iV = ix['SHORT_DESC'], ix['YEAR'], ix['STATE_FIPS_CODE'], ix['COUNTY_CODE'], ix['VALUE']
                for line in f:
                    seen += 1
                    if not line.startswith('CENSUS'):
                        continue
                    c = line.rstrip('\n').split('\t')
                    if len(c) <= iV or c[iA] not in ('COUNTY', 'NATIONAL') or c[iD] != 'TOTAL':
                        continue
                    if c[iC] not in COMMODITIES or c[iS] not in STATS:
                        continue
                    if c[iA] == 'NATIONAL':
                        # the national figure for each item, which the coverage page sets beside the county sum
                        us.write(f"{c[iSh]}\t{c[iY]}\t{c[iV].strip().replace(',', '')}\n")
                        continue
                    county = c[iCo].strip()
                    if not county or county in ('998', '999'):
                        continue
                    v = c[iV].strip().replace(',', '')
                    if v.startswith('('):
                        v = v.strip('()')
                    out.write(f"{c[iSh]}\t{c[iY]}\t{c[iSt].zfill(2)}{county.zfill(3)}\t{v}\n")
                    kept += 1
            print(f'  {os.path.basename(path)}: read {seen:,} rows')
    print(f'  kept {kept:,} county census rows -> {os.path.relpath(OUT, ROOT)}')


if __name__ == '__main__':
    main()
