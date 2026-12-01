#!/usr/bin/env python3
"""EIA "U.S. Feedstocks Consumed for Production of Biofuels" (monthly) -> yearly totals for the
trace pages.

Input : data/raw/eia-feedstocks/PET_PNP_FEEDBIOFUEL_DCU_NUS_M.xls
Output: static/data/biofuel-feedstocks.json
        { year, unit, corn, sorghum, soy_biodiesel, soy_renewable_diesel, canola_biodiesel, corn_oil_biodiesel }

Amounts are million pounds, summed over the twelve months of the latest year that has all twelve.
A month EIA leaves blank (withheld or not reported) makes that series' total None for the year.
Needs the xlrd package for the old .xls format.
"""
import json, os, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SRC = os.path.join(ROOT, 'data/raw/eia-feedstocks/PET_PNP_FEEDBIOFUEL_DCU_NUS_M.xls')
OUT = os.path.join(ROOT, 'static/data/biofuel-feedstocks.json')
# series key in the workbook -> name in the output
KEYS = {
    'M_EPOOBDAFC_YIFBP_NUS_MMLB': 'corn',
    'M_EPOOBDAFS_YIFBP_NUS_MMLB': 'sorghum',
    'M_EPOOBDSOD_YIFBP_NUS_MMLB': 'soy_biodiesel',
    'M_EPOOBDSOR_YIFBP_NUS_MMLB': 'soy_renewable_diesel',
    'M_EPOOBDCOD_YIFBP_NUS_MMLB': 'canola_biodiesel',
    'M_EPOOBDCNOD_YIFBP_NUS_MMLB': 'corn_oil_biodiesel',
}

if not os.path.exists(SRC):
    print('  skip biofuel feedstocks: EIA workbook not downloaded')
    sys.exit(0)
import xlrd

book = xlrd.open_workbook(SRC)
series = {}  # name -> {(year, month): value or None}
for sh in book.sheets():
    if not sh.name.startswith('Data'):
        continue
    keys = sh.row_values(1)
    for col, key in enumerate(keys):
        name = KEYS.get(key)
        if not name:
            continue
        m = series.setdefault(name, {})
        for r in range(3, sh.nrows):
            d, v = sh.cell_value(r, 0), sh.cell_value(r, col)
            if not d:
                continue
            y, mo = xlrd.xldate_as_tuple(d, book.datemode)[:2]
            m[(y, mo)] = float(v) if v != '' else None
years = sorted({y for m in series.values() for (y, _) in m})
full = [y for y in years if all((y, mo) in series['corn'] for mo in range(1, 13))]
year = full[-1]
out = {'year': year, 'unit': 'million pounds'}
for name, m in series.items():
    vals = [m.get((year, mo)) for mo in range(1, 13)]
    out[name] = None if any(v is None for v in vals) else round(sum(vals))
with open(OUT, 'w') as f:
    json.dump(out, f, separators=(',', ':'))
print('  biofuel feedstocks:', out)
