#!/usr/bin/env python3
"""Argonne National Laboratory's renewable natural gas project database -> farm gas projects.

Input : data/raw/rng/ANL_RNG_Database_*_public.xlsx   sheet "Livestock, agriculture"
Output: data/processed/geojson/farm_gas.geojson

The sheet lists projects that turn manure and farm waste into pipeline gas or vehicle fuel.
Projects listed as operational or under construction are kept; cancelled and shut down projects
are not. The database gives a county and no address, so a project is placed at the center of its
county (see placement.py). The database was assembled by Argonne and Energy Vision, mostly from
press accounts and other public information.
"""
import glob, os, re, sys, warnings
from placement import ROOT, at_county, feature, slug, write

warnings.simplefilter('ignore')
import openpyxl


def val(v):
    return '' if v is None else re.sub(r'\s+', ' ', str(v)).strip()


def main():
    files = sorted(glob.glob(os.path.join(ROOT, 'data/raw/rng/ANL_RNG_Database_*_public.xlsx')))
    if not files:
        return print('  skip farm gas projects: workbook not in data/raw/rng/')
    year = re.search(r'Database_(\d{4})', files[-1]).group(1)
    ws = openpyxl.load_workbook(files[-1], read_only=True, data_only=True)['Livestock, agriculture']
    rows = ws.iter_rows(values_only=True)
    for r in rows:
        if val(r[0]) == 'Farm/Project Name':
            head = [val(h) for h in r]
            break
    col = lambda start: next(i for i, h in enumerate(head) if h.startswith(start))
    iName, iStatus, iType, iCounty, iState = 0, col('Projected status'), col('Farm Type'), col('Farm County'), col('State')
    iBegan, iDigester, iAnimals = col('Gas production began'), col('Digester Type'), col('Population Feeding')
    feats, lost, section, seen = [], 0, '', {}
    for r in rows:
        name = val(r[iName])
        if name and not val(r[iStatus]) and not val(r[iCounty]):
            section = name.upper()
            continue
        if not name or not (section.startswith('OPERATIONAL') or section.startswith('UNDER CONSTRUCTION')):
            continue
        st = val(r[iState]).upper()[:2]
        county = re.split(r'[,/;&]| and ', val(r[iCounty]))[0].strip()
        hit = at_county(county, st)
        if not hit:
            lost += 1
            continue
        began = val(r[iBegan])
        began = began[:4] if re.fullmatch(r'\d{4}-\d{2}-\d{2}.*', began) else began
        animals = val(r[iAnimals])
        fid = f'gas-{slug(name, st)}'
        seen[fid] = seen.get(fid, 0) + 1
        feats.append(feature(hit[0], hit[1], {
            'id': fid if seen[fid] == 1 else f'{fid}-{seen[fid]}', 'name': name, 'county': hit[3], 'state': st,
            'status': 'Operational' if section.startswith('OPERATIONAL') else 'Under construction',
            'farm': val(r[iType]) if val(r[iType]) != 'None' else '', 'digester': val(r[iDigester]),
            'animals': int(float(animals)) if re.fullmatch(r'\d+(\.\d+)?', animals) else None, 'began': began[:40],
            'asof': f'December 31, {year}', 'at': 'county'}))
    write('farm_gas.geojson', feats, {'no county match': lost})
    print(f'  farm_gas.geojson: {len(feats):,} projects as of December 31, {year}; {lost} left out, no county given or matched')


if __name__ == '__main__':
    main()
