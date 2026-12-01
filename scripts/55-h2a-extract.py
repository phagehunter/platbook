#!/usr/bin/env python3
"""H-2A disclosure files -> a small table of certified farm jobs by worksite county.

Input : data/raw/dol/H-2A_Disclosure_Data_FY<year>_Q4.xlsx  (each holds one full fiscal year)
Output: data/processed/h2a_cases.tsv   (fiscal year, state, county, jobs certified, occupation title)

Only cases that ended in a certification are kept. Nothing that identifies an employer, a contact
person, an agent, or an address is read: the map shows these jobs as county totals only.
The files are large spreadsheets, so this step takes several minutes.
"""
import glob, os, re, sys

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT = os.path.join(ROOT, 'data/processed/h2a_cases.tsv')
files = sorted(glob.glob(os.path.join(ROOT, 'data/raw/dol/H-2A_Disclosure_Data_FY*_Q4.xlsx')))
if not files:
    print('  skip H-2A: no disclosure files in data/raw/dol/')
    sys.exit(0)
import openpyxl

WANT = ['CASE_STATUS', 'TOTAL_WORKERS_H2A_CERTIFIED', 'WORKSITE_STATE', 'WORKSITE_COUNTY', 'SOC_TITLE']
with open(OUT, 'w', encoding='utf-8') as out:
    out.write('fy\tstate\tcounty\tjobs\toccupation\n')
    for f in files:
        fy = re.search(r'FY(\d{4})', f).group(1)
        ws = openpyxl.load_workbook(f, read_only=True).worksheets[0]
        it = ws.iter_rows(values_only=True)
        head = [str(h) for h in next(it)]
        ix = [head.index(c) for c in WANT]
        kept = jobs = 0
        for r in it:
            status, n, st, county, soc = (r[i] for i in ix)
            if not status or 'Certifi' not in str(status):
                continue
            try:
                n = int(float(n or 0))
            except ValueError:
                continue
            if n <= 0:
                continue
            clean = lambda v: ' '.join(str(v or '').split())
            out.write(f'{fy}\t{clean(st)}\t{clean(county)}\t{n}\t{clean(soc)}\n')
            kept += 1
            jobs += n
        print(f'  H-2A fiscal year {fy}: {kept:,} certified cases, {jobs:,} jobs', flush=True)
