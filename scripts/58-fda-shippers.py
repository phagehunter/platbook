#!/usr/bin/env python3
"""FDA lists of interstate milk shippers and certified shellfish shippers -> point layers.

Input : data/raw/fda-ims/*.pdf     Interstate Milk Shippers list (quarterly); the latest file is read
        data/raw/fda-icssl/*.pdf   Interstate Certified Shellfish Shippers List (monthly); the latest file
Output: data/processed/geojson/milk_plants.geojson, milk_stations.geojson,
        shellstock_shippers.geojson, shellfish_packers.geojson, shellfish_reshippers.geojson

Both lists give a name, a city, and a state, with no street address. Each record is placed at the
center of its city (see placement.py). A record whose city is not in the Census place file is left
out and counted. Names are kept as the lists print them.

Milk list: an entry with any product code other than raw milk is a plant. Entries marked (RS) or
(TS) are receiving and transfer stations. Bulk tank units, which are groups of farms listed under
the office of their cooperative, are not drawn. Shippers outside the United States are not read,
and neither are the closing pages of laboratories and officials.

Shellfish list: dealers in the fifty states and the District of Columbia, split by the first
activity code. The list prints the name and city with nothing between them, so the city is taken
as the longest run of closing words that names a place in that state.
"""
import glob, os, re, sys
from collections import Counter
from placement import ROOT, STATE_NAME, USPS, at_city, city_at_end, feature, slug, write

try:
    from pypdf import PdfReader
except ImportError:
    sys.exit('  skip FDA shipper lists: the Python package pypdf is not installed')


def latest(folder, stamp):
    files = glob.glob(os.path.join(ROOT, 'data/raw', folder, '*.pdf'))
    return max(files, key=stamp) if files else None


MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december']


def by_name_date(path):
    """Order the files by the month and year in their names."""
    n = os.path.basename(path).lower()
    y = re.search(r'20\d\d', n)
    m = next((i for i, mo in enumerate(MONTHS) if mo in n), 0)
    return (int(y.group(0)) if y else 0, m)


# ---------------------------------------------------------------- milk
RAW_CODES = {'1', '31', '37'}  # raw cow, goat, and sheep milk for pasteurization
TAIL = re.compile(r'\s+(\d+|-)\s+(\d+|-)\s+(\d+|-)\s+(\d+|-)\s+([A-Z][A-Z &./]*?)\s+(\d{2}/\d{2}/\d{4})(\s+\S+)?\s*$')
CODES = re.compile(r'\s+(\d+(?:-\d+)?(?:\s*,\s*\d+(?:-\d+)?)*),?\s*$')
BOILER = re.compile(r'^(NAME/CITY|CODES|RAW|MILK|RS/TR|STATN|RATING|AGENCY|EXP RATING|DATE|HACCP|LIST|PAGE:|SANITATION COMPLIANCE)')


def milk():
    src = latest('fda-ims', by_name_date)
    if not src:
        return print('  skip milk plants: no PDF in data/raw/fda-ims/')
    pages = [pg.extract_text() or '' for pg in PdfReader(src).pages]
    edition = re.sub(r'\s+', ' ', re.search(r'INTERSTATE MILK SHIPPERS\s+([A-Z]+ \d+, \d{4})', pages[0]).group(1)).title()
    products = {}
    for t in pages[:8]:
        for m in re.finditer(r'^(\d{1,2})\. (\S.+)$', t, re.M):
            # names are kept whole: 'Whey (Liquid)' and 'Whey (Dry)' are different products
            products.setdefault(m.group(1), re.sub(r'\s+', ' ', m.group(2)).strip())
    entries, state, code, prev, odd = {}, None, None, None, 0
    kinds = Counter()
    for t in pages:
        if 'located outside the United States' in t:
            break
        for l in t.split('\n'):
            m = re.match(r'^([A-Z][A-Z .]+?)\s+\(STATECODE\s+(\d+)\)', l)
            if m:
                state, code, prev = USPS.get(m.group(1).strip()), m.group(2), None
                continue
            if not state or not l.strip() or BOILER.match(l.strip()):
                continue
            tail = TAIL.search(l) if l.startswith('  ') else None
            if not tail or prev is None:
                prev = l.strip() if not tail else None
                odd += bool(tail)
                continue
            name, head = prev, l[:tail.start()]
            prev = None
            cm = CODES.search(head)
            if not cm:
                odd += 1
                continue
            codes = [c.strip() for c in cm.group(1).split(',')]
            parts = head[:cm.start()].split()
            if len(parts) < 2:
                odd += 1
                continue
            number, city = parts[-1], ' '.join(parts[:-1])
            st = state
            sm = re.search(r'[,\s]\s*\(?([A-Z]{2})\)?$', city)
            if sm and sm.group(1) in STATE_NAME and at_city(city[:sm.start()].strip(' ,'), sm.group(1)):
                st, city = sm.group(1), city[:sm.start()].strip(' ,')
            base = {c.split('-')[0] for c in codes}
            kind = ('btu' if re.search(r'\bBTU\b', name) else
                    'station' if re.search(r'\((RS|TS)\)|\b(RS|TS)$', name) else
                    'plant' if base - RAW_CODES else 'raw')
            kinds[kind] += 1
            if kind in ('plant', 'station'):
                e = entries.setdefault((kind, state, number, city), {'names': [], 'codes': set(), 'st': st, 'code': code})
                e['names'].append(re.sub(r'\s+', ' ', name))
                e['codes'] |= base
    out, lost = {'plant': [], 'station': []}, Counter()
    for (kind, state, number, city), e in entries.items():
        hit = at_city(city, e['st'])
        if not hit:
            lost[kind] += 1
            continue
        made = '; '.join(products[c] for c in sorted(e['codes'], key=int) if c in products and c not in RAW_CODES)
        station = 'Transfer station' if any('(TS)' in n for n in e['names']) else 'Receiving station'
        out[kind].append(feature(hit[0], hit[1], {
            'id': f"{'mp' if kind == 'plant' else 'ms'}-{e['code']}-{slug(number, city)}", 'name': min(e['names'], key=len),
            'city': hit[2], 'state': e['st'], 'code': f"{e['code']}-{number}", 'products': made if kind == 'plant' else '',
            'kind': station if kind == 'station' else '', 'listed_by': STATE_NAME.get(state, '') if state != e['st'] else '',
            'asof': edition, 'at': 'city'}))
    write('milk_plants.geojson', out['plant'], {'no city match': lost['plant']})
    write('milk_stations.geojson', out['station'], {'no city match': lost['station']})
    print(f"  milk list of {edition} ({os.path.basename(src)}): {dict(kinds)} entries; {odd} lines not read")
    print(f"  milk_plants.geojson: {len(out['plant']):,} plants; {lost['plant']} left out, city not in the Census place file")
    print(f"  milk_stations.geojson: {len(out['station']):,} stations; {lost['station']} left out")


# ---------------------------------------------------------------- shellfish
ROW = re.compile(r'^(.+?)\s+([A-Z]{2})\s+(\S+)\s+([A-Z]{2,3}(?:\s*,\s*[A-Z]{2,3})*)\s+(\d{2}/\d{2}/\d{4})\s*$')
SKIP = re.compile(r'^(Interstate Certified|Name City State|No\. Symbol|Date$|\d+$)')
ACTIVITY = {'SS': 'Shellstock shipper', 'SP': 'Shucker-packer', 'RP': 'Repacker', 'RS': 'Reshipper', 'DP': 'Depuration processor',
            'AQ': 'Aquaculture', 'WS': 'Wet storage', 'PHP': 'Post-harvest processing'}
LAYER = {'SS': 'shellstock_shippers', 'SP': 'shellfish_packers', 'RP': 'shellfish_packers', 'DP': 'shellfish_packers', 'RS': 'shellfish_reshippers'}
HEADING_WORDS = set(' '.join(n.upper() for n in STATE_NAME.values()).split()) | {'OF'}


def shellfish():
    src = latest('fda-icssl', by_name_date)
    if not src:
        return print('  skip shellfish dealers: no PDF in data/raw/fda-icssl/')
    pages = [pg.extract_text() or '' for pg in PdfReader(src).pages]
    edition = re.sub(r'\s+', ' ', re.search(r'([A-Z]+ 20\d\d)', pages[0]).group(1)).title()
    out = {name: [] for name in set(LAYER.values())}
    lost, foreign, seen, pending = Counter(), 0, Counter(), ''
    for t in pages[3:]:
        if 'REGULATORY OFFICIALS' in t:
            break
        for l in t.split('\n'):
            l = l.strip()
            if not l or SKIP.match(l):
                continue
            # a long name wraps: the first line ends before the state code
            if pending and not set(pending.split()) <= HEADING_WORDS:
                l = f'{pending} {l}'
            pending = ''
            m = ROW.match(l)
            if not m:
                pending = l
                continue
            text, st, cert, symbols, expires = m.groups()
            if st not in STATE_NAME:
                foreign += 1
                continue
            codes = [s.strip() for s in symbols.split(',')]
            layer = LAYER.get(codes[0])
            if not layer:
                lost['no activity code'] += 1
                continue
            hit = city_at_end(text, st)
            if not hit:
                lost[layer] += 1
                continue
            words = len(hit[2].replace('.', '').split())
            name = ' '.join(text.replace(',', ' , ').split()[:-words]).replace(' ,', ',').strip(' ,') if len(text.split()) > words else text
            fid = f'sf-{st.lower()}-{slug(cert)}-{codes[0].lower()}'
            seen[fid] += 1
            out[layer].append(feature(hit[0], hit[1], {
                'id': fid if seen[fid] == 1 else f'{fid}-{seen[fid]}', 'name': name, 'city': hit[2], 'state': st, 'cert': f'{st} {cert}',
                'activities': ', '.join(ACTIVITY.get(c, c) for c in codes), 'expires': expires, 'asof': edition, 'at': 'city'}))
    for layer, feats in out.items():
        write(f'{layer}.geojson', feats, {'no city match': lost[layer]})
        print(f'  {layer}.geojson: {len(feats):,} dealers; {lost[layer]} left out, city not in the Census place file')
    print(f'  shellfish list of {edition}: {foreign} dealers outside the United States not read')


if __name__ == '__main__':
    milk()
    shellfish()
