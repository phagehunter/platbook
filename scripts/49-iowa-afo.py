#!/usr/bin/env python3
"""Iowa DNR animal feeding operations (an Esri geodatabase) -> rows the permit script can read.

Input : data/raw/state-iowa/AFO.gdb   (table animal_feeding_operations, one row per facility)
Output: data/processed/ia_dnr_afo.ndjson

Iowa reports capacity in animal units, which weight each animal by its size, and lists every
active facility of 300 animal units or more. Street addresses in the file are not carried over.
"""
import json, os, sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from gdbtable import read_table

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GDB = os.path.join(ROOT, 'data/raw/state-iowa/AFO.gdb')
OUT = os.path.join(ROOT, 'data/processed/ia_dnr_afo.ndjson')
# column -> (kind, wording)
SPECIES = {
    'Cattle_Beef_Feeder_Calf': ('cattle', 'beef feeder calves'), 'Cattle_Beef_Finishing': ('cattle', 'beef finishing cattle'),
    'Cow_Calf': ('cattle', 'cow-calf pairs'), 'Cattle_Veal': ('cattle', 'veal calves'),
    'Cattle_Dairy_Heifer___Hut_Calves': ('dairy', 'dairy heifers and calves'), 'Cattle_Dairy_Holstein': ('dairy', 'Holstein dairy cattle'),
    'Cattle_Dairy_Jersey': ('dairy', 'Jersey dairy cattle'),
    'Chicken_Layer_or_Broiler': ('poultry', 'layers or broilers'), 'Chicken_Pullet': ('poultry', 'pullets'), 'Ducks': ('poultry', 'ducks'),
    'Turkey_Finisher': ('poultry', 'finishing turkeys'), 'Turkey_Poult_or_Brooder': ('poultry', 'turkey poults'),
    'Swine_Gestation____Boars_': ('swine', 'gestating sows and boars'), 'Swine_Gilts____Isolation_': ('swine', 'gilts'),
    'Swine_Grow_to_Finish': ('swine', 'grow-to-finish hogs'), 'Swine_Nursery': ('swine', 'nursery pigs'),
    'Swine_Sow_and_Litter': ('swine', 'sows with litters'), 'Swine_Wean_to_Finish': ('swine', 'wean-to-finish hogs'),
    'Goats': ('other', 'goats'), 'Horses': ('other', 'horses'), 'Sheep_and_Lambs': ('other', 'sheep and lambs'),
    'Fish___25_grams_or_more': ('other', 'fish'), 'Fish_____25_grams': ('other', 'small fish'),
}

if not os.path.exists(GDB):
    print('  skip Iowa: data/raw/state-iowa/AFO.gdb not found')
    sys.exit(0)
fields, rows = read_table(os.path.join(GDB, 'a00000009'))
year = lambda s: int(s.rsplit('/', 1)[-1]) if s and s.count('/') == 2 and s.rsplit('/', 1)[-1].isdigit() else None
n = mismatch = 0
with open(OUT, 'w', encoding='utf-8') as out:
    for r in rows:
        g = r.get('Shape')
        if not g:
            continue
        # the file also carries latitude and longitude columns; they should agree with the point
        if r.get('Latitude') and (abs(g[1] - r['Latitude']) > 0.001 or abs(g[0] - r['Longitude']) > 0.001):
            mismatch += 1
        parts = [(SPECIES[c][0], SPECIES[c][1], r[c]) for c in SPECIES if r.get(c)]
        kinds = {k for k, _, _ in parts if k != 'other'} or {'other'}
        out.write(json.dumps({
            '_lon': g[0], '_lat': g[1], 'id': int(r['FacilityID']), 'name': (r.get('FacilityName') or '').strip(),
            'county': (r.get('County') or '').strip(), 'type': (r.get('OpeartionTypes') or '').strip(), 'plan': (r.get('PlanType') or '').strip(),
            'units': round(r.get('TotalAnimalUnitsByFacility') or 0),
            'animals': '; '.join(f'{round(v):,} animal units of {label}' for _, label, v in sorted(parts, key=lambda p: -p[2])),
            'kind': kinds.pop() if len(kinds) == 1 else 'mixed', 'since': year(r.get('First_Plan_date')), 'npdes': year(r.get('NPDESPermitIssueDate')),
        }) + '\n')
        n += 1
print(f'  Iowa: {n:,} facilities read from the geodatabase; {mismatch} where the point and the latitude and longitude columns disagree')
