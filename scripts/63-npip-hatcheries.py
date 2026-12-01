#!/usr/bin/env python3
"""National Poultry Improvement Plan state directories -> hatcheries of chickens, turkeys, and meat-type waterfowl.

Input : data/raw/npip/statesContent/<state>.pdf   one participant directory per state (downloaded by hand)
Output: data/processed/geojson/hatcheries.geojson

Each directory lists hatcheries, dealers, and independent flocks under nine bird categories. Only
hatcheries are read, and only in the six categories that supply egg and meat production: egg-type
and meat-type chickens (multiplier and primary breeding), turkeys, and meat-type waterfowl. Hobby
and exhibition birds, ostriches and emus, and game birds are in the directories and not on the map.

A directory entry runs the participant's name, a contact person, and the street address together.
The contact person's name, the street address, and the telephone number are dropped. A hatchery is
placed at the center of its ZIP code area (see placement.py). A hatchery listed under more than one
category becomes one point.
"""
import glob, os, re, sys
from collections import Counter
from placement import ROOT, at_city, at_zip, city_at_end, feature, title, write

try:
    from pypdf import PdfReader
except ImportError:
    sys.exit('  skip hatcheries: the Python package pypdf is not installed')

KEEP = {'B': 'Egg-type chickens', 'C': 'Meat-type chickens', 'D': 'Turkeys', 'G': 'Egg-type chickens, primary breeding',
        'H': 'Meat-type chickens, primary breeding', 'I': 'Meat-type waterfowl'}
CATEGORY = re.compile(r'^\s*(Hatchery|Dealer|Independent Flocks)\s*$')
START = re.compile(r'^(\d+)\s+([A-Z])\s{2,}(\S.*)$')
SUFFIX = r'(LLC|L\.L\.C\.|INC|INC\.|CO|CO\.|CORP|CORP\.|LTD|LP|LLP|COMPANY|INCORPORATED)'
# a contact person closes the name: 'WAGNER, STEVE', 'SMITH JR, DR. JOHN A.'
CONTACT = re.compile(r"\s+([A-Z][A-Z'\-]*)( (JR|SR|II|III|DVM)\.?)?,\s*((DR|MR|MRS|MS)\.? )?[A-Z][A-Z.'\-]*(\s[A-Z][A-Z.'\-]*)?( & [A-Z][A-Z.'\-]*)?$")
# a word that closes a business name and is not a surname, as in 'TYSON FOODS, MONROE'
TRADE = {'FARMS', 'FARM', 'FOODS', 'FOOD', 'POULTRY', 'HATCHERY', 'HATCHERIES', 'PRIDE', 'GENETICS', 'EGGS', 'BREEDERS', 'COMPLEX',
         'AVIAGEN', 'COBB-VANTRESS', 'TYSON', 'RAEFORD', 'MOUNTAIRE', 'WAYNE-SANDERSON', "PILGRIM'S", 'UNIVERSITY', 'KY', 'NC', 'NA'}
PARTICLE = re.compile(r'\s+(VAN|VON|DE|DEL|DER|DI|LA|LE|ST\.?|MC|MAC|TEN)$')


def business(text):
    """The participant's name without the contact person that follows it: 'WELP HATCHERY WAGNER, STEVE'."""
    name = re.sub(r'\s+', ' ', text).strip(' ,')
    m = CONTACT.search(name)
    if m and m.group(1) not in TRADE and not re.search(r',\s*' + SUFFIX + r'$', name):
                name = PARTICLE.sub('', name[:m.start()]).strip(' ,-')
    # a single bare word after HATCHERY is a contact's surname printed without a first name
    tail = re.fullmatch(r"(.*\bHATCHERY) [A-Z][A-Z'\-]+", name)
    if tail and not re.search(SUFFIX + '$', name):
        name = tail.group(1)
    return name


def main():
    files = sorted(f for f in glob.glob(os.path.join(ROOT, 'data/raw/npip/statesContent/*.pdf')) if '(' not in os.path.basename(f))
    if not files:
        return print('  skip hatcheries: no directories in data/raw/npip/statesContent/')
    found, tally, unread, updated = {}, Counter(), 0, []
    for path in files:
        st = os.path.basename(path)[:2].upper()
        cat, entries = None, []
        for pg in PdfReader(path).pages:
            # layout mode keeps the table's columns apart: number, category letter, name and address, capacity
            lines = (pg.extract_text(extraction_mode='layout') or '').split('\n')
            cur = None
            for l in lines:
                m = re.search(r'Last (?:change made on|update date is) (\w+ \d+, \d{4})', l)
                if m:
                    updated.append(m.group(1))
                c = CATEGORY.match(l)
                if c:
                    cat, cur = c.group(1), None
                    continue
                m = START.match(l)
                if m and cat:
                    cells = re.split(r'\s{3,}', m.group(3).rstrip())
                    first = cells[1].split()[0] if len(cells) > 1 and cells[1].split() else ''
                    cap = int(first) if re.fullmatch(r'\d{3,}', first) else None
                    cur = {'cat': cat, 'number': m.group(1), 'subpart': m.group(2), 'col': m.start(3), 'text': cells[0], 'cap': cap}
                    entries.append(cur)
                elif cur and len(l) > cur['col'] and not l[:cur['col']].strip() and l[cur['col']] != ' ':
                    cur['text'] += ' ' + re.split(r'\s{3,}', l[cur['col']:].rstrip())[0]
                elif not l.strip():
                    cur = None
        for e0 in entries:
            tally[(e0['cat'], e0['subpart'])] += 1
            if e0['cat'] != 'Hatchery' or e0['subpart'] not in KEEP:
                continue
            name, _, addr = e0['text'].partition(' ,')
            z = re.search(r'^(.*?),?\s*([A-Z]{2})\s+(\d{5})(?:-\d{4})?\s*(Phone:|$)', addr)
            if not z:
                unread += 1
                continue
            e = found.setdefault((st, e0['number']), {'name': business(name), 'state': z.group(2), 'zip': z.group(3), 'street_city': z.group(1), 'types': [], 'cap': 0})
            if KEEP[e0['subpart']] not in e['types']:
                e['types'].append(KEEP[e0['subpart']])
            e['cap'] = max(e['cap'], e0['cap'] or 0)
    feats, lost = [], 0
    for (st, number), e in found.items():
        city = city_at_end(e['street_city'], e['state'])
        hit, at = at_zip(e['zip']), 'zip'
        if not hit:
            hit, at = (city[:2] if city else None), 'city'
        if not hit:
            lost += 1
            continue
        feats.append(feature(hit[0], hit[1], {
            'id': f'npip-{st.lower()}-{number}', 'name': title(e['name']), 'city': city[2] if city else '', 'state': e['state'], 'zip': e['zip'],
            'npip': f'{st} {number}', 'birds': '; '.join(e['types']), 'capacity': e['cap'] or None, 'at': at}))
    span = sorted(set(u[-4:] for u in updated))
    write('hatcheries.geojson', feats, {'no ZIP or city match': lost, 'entries not read': unread})
    kept = sum(n for (c, s), n in tally.items() if c == 'Hatchery' and s in KEEP)
    other = sum(n for (c, s), n in tally.items() if c == 'Hatchery' and s not in KEEP)
    print(f'  hatcheries.geojson: {len(feats):,} hatcheries from {kept} entries in {len(files)} state directories (updated {", ".join(span)}); '
          f'{unread} entries not read, {lost} left out for lack of a ZIP or city match')
    print(f'  not drawn: {other} hobby, ratite, and game bird hatchery entries; '
          f"{sum(n for (c, s), n in tally.items() if c == 'Dealer')} dealers; {sum(n for (c, s), n in tally.items() if c == 'Independent Flocks')} independent flocks")


if __name__ == '__main__':
    main()
