#!/usr/bin/env python3
"""USDA lists of livestock markets, bonded packers, and live poultry dealers -> three point layers.

Input : data/raw/aphis/approved-livestock-markets.xlsx   (APHIS Veterinary Services, downloaded by hand)
        data/raw/ams-ps/Bonded Packers.xlsx              (AMS Packers and Stockyards Division)
        data/raw/ams-ps/Poultry Dealers.xlsx
Output: data/processed/geojson/livestock_markets.geojson, bonded_packers.geojson, poultry_dealers.geojson

None of the lists gives coordinates. A market is placed at the center of its city, and a packer or
poultry dealer at the center of its ZIP code area (see placement.py). The market list also holds
telephone numbers, contact names, and mailing addresses; those columns are not read.
Bonded dealers are counted by county in 54-county-series.py and are not drawn as points.
"""
import os, re, sys, warnings
from placement import ROOT, USPS, at_city, at_zip, feature, slug, title, write

warnings.simplefilter('ignore')
import openpyxl


def sheet(path):
    return openpyxl.load_workbook(path, read_only=True, data_only=True).worksheets[0].iter_rows(values_only=True)


def val(v):
    return '' if v is None else str(v).strip()


def markets():
    src = os.path.join(ROOT, 'data/raw/aphis/approved-livestock-markets.xlsx')
    if not os.path.exists(src):
        return print('  skip livestock markets: file not in data/raw/aphis/')
    rows = sheet(src)
    next(rows)
    head = [val(h) for h in next(rows)]
    ix = {h: i for i, h in reversed(list(enumerate(head)))}  # the first of each repeated column name
    species = [('Cattle', ['Bovine']), ('Horses', ['Equine']), ('Swine', ['Porcine Breeding', 'Porcine Slaughter', 'Porcine Feed']),
               ('Sheep and goats', ['Sheep Goat Breeding', 'Sheep Goat Slaughter'])]
    feats, lost = [], 0
    for r in rows:
        mid, name = val(r[ix['Aphis Livestock Market Id']]), val(r[ix['Name']])
        if not mid or not name:
            continue
        city, st = val(r[ix['Prem City']]), val(r[ix['Prem State']]).upper()
        street = val(r[ix['Prem Address']])
        hit, at = at_city(city, st), 'city'
        if not hit:
            # some premises addresses end in a ZIP code
            z = re.search(r'\b(\d{5})(-\d{4})?$', val(r[ix['Physical Address']]))
            hit, at = (at_zip(z.group(1)) if z else None), 'zip'
        if not hit:
            lost += 1
            continue
        handles = ', '.join(label for label, cols in species if any(val(r[ix[c]]) for c in cols))
        feats.append(feature(hit[0], hit[1], {
            'id': mid, 'name': name, 'city': title(city), 'state': st, 'street': street, 'handles': handles,
            'approved': val(r[ix['Approval Date']]), 'at': at}))
    write('livestock_markets.geojson', feats, {'no city match': lost})
    print(f'  livestock_markets.geojson: {len(feats):,} markets; {lost} left out, city not in the Census place file')


def bonded(file, out, name_col, dba_col, zip_col, bond_col, prefix):
    src = os.path.join(ROOT, 'data/raw/ams-ps', file)
    if not os.path.exists(src):
        return print(f'  skip {out}: {file} not in data/raw/ams-ps/')
    rows = sheet(src)
    asof = ''
    for r in rows:
        cells = [val(c) for c in r]
        m = re.search(r'Current as of (.+)', ' '.join(cells))
        if m:
            asof = m.group(1).strip()
        if name_col in cells:
            head = cells
            break
    ix = {h: i for i, h in enumerate(head)}
    feats, lost, seen = [], 0, {}
    for r in rows:
        name = val(r[ix[name_col]])
        if not name:
            continue
        city, st = val(r[ix['City']]), USPS.get(val(r[ix['State']]).upper(), '')
        z = val(r[ix[zip_col]])[:5].zfill(5)
        hit, at = at_zip(z), 'zip'
        if not hit:
            c = at_city(city, st)
            hit, at = (c[:2] if c else None), 'city'
        if not hit:
            lost += 1
            continue
        fid = f'{prefix}-{slug(name, z)}'
        seen[fid] = seen.get(fid, 0) + 1
        if seen[fid] > 1:
            fid += f'-{seen[fid]}'
        bond = val(r[ix[bond_col]]) if bond_col else ''
        feats.append(feature(hit[0], hit[1], {
            'id': fid, 'name': name, 'dba': val(r[ix[dba_col]]), 'city': title(city), 'state': st, 'zip': z,
            'bond': int(float(bond)) if re.fullmatch(r'\d+(\.\d+)?', bond) else None, 'asof': asof, 'at': at}))
    write(out, feats, {'no ZIP or city match': lost})
    print(f'  {out}: {len(feats):,} records current as of {asof}; {lost} left out, no ZIP or city match')


if __name__ == '__main__':
    markets()
    bonded('Bonded Packers.xlsx', 'bonded_packers.geojson', 'Business Name', 'DBAs', 'Zip Code', 'Clause 4 Active Coverage', 'pk')
    bonded('Poultry Dealers.xlsx', 'poultry_dealers.geojson', 'Name', 'DBA', 'Zipcode', None, 'pd')
