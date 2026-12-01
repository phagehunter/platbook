#!/usr/bin/env python3
"""Census Bureau port-level trade files -> farm and food trade by port, country, and year.

Input : data/raw/census-trade/PORTHS6MM<yy>12.ZIP   imports, December file (year-to-date = full year)
        data/raw/census-trade/PORTHS6XM<yy>12.ZIP   exports
        data/raw/census-trade/schedule-d-distcode.html   port codes and names
        data/raw/census-trade/schedule-c-country.txt     country codes and names
        data/raw/bts-border/border-ports.json            land border ports with a latitude and longitude
        data/raw/census-gazetteer/2024_Gaz_place_national.txt   city and town centers
        data/processed/country_points.json               one point per country (59-country-points.mjs)
Output: static/data/trade/index.json          years, goods groups with national totals, ports, countries
        static/data/trade/<goods>.json        per port, per country, and port-country pairs
        static/data/trade/ports/<port>.json   each port's trade by goods group

Amounts are millions of dollars, not adjusted for inflation. Imports are "general imports" by the
port where the goods were unloaded; exports are by the port where they left the country.

Where a port is drawn
  1. Land border ports use the point the Bureau of Transportation Statistics publishes for that code.
  2. Other ports use the center of the city or town in the port's name (Census gazetteer).
  3. Airports, and ports whose name is not a city, use the hand-entered points in HAND below.
Ports sharing one point are spread a short distance apart so each can be selected.
Codes that are not a place (low-value shipments, estimates, mail) are counted in the totals and
reported as not on the map.

Interim mode: python3 scripts/62-trade-ports.py --partial
  The Census download address can fail partway through a file. The files are sorted by product
  code, so the start of a file holds every row for the lowest-numbered chapters. With --partial the
  script also reads the unbroken start of a ".part" download, keeps only the goods groups that
  every file read covers in full, and, when a group is left out, writes a notice into index.json
  that the map shows. A partial
  file cannot be checked against a checksum. Run without the flag once the whole files are on disk.
"""
import csv, glob, html, io, json, math, os, re, struct, sys, zipfile, zlib
from collections import defaultdict

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
RAW = os.path.join(ROOT, 'data/raw/census-trade')
OUT = os.path.join(ROOT, 'static/data/trade')
PAIR_MIN = 1.0  # a port-country pair is listed when it reaches $1 million in some year

# id, label, heading, HS prefixes, note
GOODS = [
    ('01', 'Live animals', 'Animals and animal products', ['01'], 'Live cattle, hogs, poultry, horses, and other animals.'),
    ('02', 'Meat', 'Animals and animal products', ['02'], 'Fresh, chilled, and frozen meat and poultry.'),
    ('03', 'Fish and seafood', 'Animals and animal products', ['03'], 'Fish, crustaceans, and shellfish, live, fresh, frozen, or dried.'),
    ('04', 'Dairy products, eggs, and honey', 'Animals and animal products', ['04'], 'Milk, cheese, butter, eggs, and natural honey.'),
    ('16', 'Prepared meat and seafood', 'Animals and animal products', ['16'], 'Sausage, canned meat, canned fish, and prepared shellfish.'),
    ('05', 'Other animal products', 'Animals and animal products', ['05'], 'Hair, bones, feathers, casings, and other animal products not classed as food.'),
    ('41', 'Raw hides and skins', 'Animals and animal products', ['4101', '4102', '4103'], 'Raw hides and skins of cattle, sheep, and other animals, before tanning.'),
    ('51', 'Raw wool and animal hair', 'Animals and animal products', ['5101', '5102', '5103'], 'Wool and animal hair that has not been spun.'),
    ('10', 'Cereal grains', 'Crops', ['10'], 'Wheat, corn, rice, sorghum, barley, and oats.'),
    ('12', 'Oilseeds, including soybeans', 'Crops', ['12'], 'Soybeans, other oilseeds, seeds for planting, hops, and fodder.'),
    ('07', 'Vegetables', 'Crops', ['07'], 'Fresh, chilled, frozen, and dried vegetables.'),
    ('08', 'Fruit and nuts', 'Crops', ['08'], 'Fresh and dried fruit, and tree nuts.'),
    ('09', 'Coffee, tea, and spices', 'Crops', ['09'], 'Coffee, tea, and spices.'),
    ('06', 'Live plants and cut flowers', 'Crops', ['06'], 'Nursery plants, bulbs, cut flowers, and foliage.'),
    ('24', 'Tobacco', 'Crops', ['24'], 'Leaf tobacco, cigarettes, cigars, and other tobacco products.'),
    ('52', 'Raw cotton', 'Crops', ['5201', '5202', '5203'], 'Cotton fiber that has not been spun, and cotton waste.'),
    ('13', 'Plant gums and other plant materials', 'Crops', ['13', '14'], 'Gums, resins, plant extracts, and plant materials used for weaving and stuffing.'),
    ('11', 'Flour, malt, and starch', 'Prepared food and drink', ['11'], 'Flour, meal, malt, starch, and wheat gluten.'),
    ('15', 'Fats and oils', 'Prepared food and drink', ['15'], 'Soybean, palm, olive, and other vegetable oils, and animal fats.'),
    ('17', 'Sugar and candy', 'Prepared food and drink', ['17'], 'Cane and beet sugar, molasses, and sugar confectionery.'),
    ('18', 'Cocoa and chocolate', 'Prepared food and drink', ['18'], 'Cocoa beans, cocoa butter and powder, and chocolate.'),
    ('19', 'Baked goods, pasta, and cereal products', 'Prepared food and drink', ['19'], 'Bread, pastry, pasta, breakfast cereal, and infant formula.'),
    ('20', 'Prepared vegetables, fruit, and juice', 'Prepared food and drink', ['20'], 'Canned, frozen, and preserved vegetables and fruit, and juice.'),
    ('21', 'Other prepared foods', 'Prepared food and drink', ['21'], 'Sauces, soups, yeast, coffee extracts, and food preparations not listed elsewhere.'),
    ('22', 'Beverages, spirits, and ethanol', 'Prepared food and drink', ['22'], 'Water, soft drinks, beer, wine, spirits, and ethyl alcohol, which includes fuel ethanol.'),
    ('23', 'Animal feed and milling residues', 'Prepared food and drink', ['23'], 'Soybean meal, distillers grains, other residues of milling, and pet food.'),
    ('31', 'Fertilizers', 'Farm inputs and fuel', ['31'], 'Nitrogen, phosphate, potash, and mixed fertilizers.'),
    ('3826', 'Biodiesel', 'Farm inputs and fuel', ['3826'], 'Biodiesel and biodiesel blends.'),
]
ALL = ('all', 'All farm and food goods', '', [], 'Every group in this list added together.')
PREFIX = {p: g[0] for g in GOODS for p in g[3]}

# Ports the first two rules cannot place: code -> (longitude, latitude, name as shown).
# Airports sit at the airfield; the rest at the harbor or crossing named. Entered by hand from maps.
HAND = {
    '0417': (-71.0096, 42.3656, 'Logan Airport, Boston, MA'),
    '1012': (-73.7781, 40.6413, 'John F. Kennedy International Airport, NY'),
    '1108': (-75.2424, 39.8744, 'Philadelphia International Airport, PA'),
    '1305': (-76.6684, 39.1774, 'Baltimore-Washington International Airport, MD'),
    '1401': (-76.3300, 36.9300, 'Norfolk-Newport News, VA'),
    '1404': (-77.4360, 37.4500, 'Richmond-Petersburg, VA'),
    '1511': (-76.7000, 34.7180, 'Beaufort-Morehead City, NC'),
    '1603': (-82.2190, 34.8960, 'Greenville-Spartanburg, SC'),
    '1816': (-80.6080, 28.4100, 'Port Canaveral, FL'),
    '1821': (-82.5620, 27.6340, 'Port Manatee, FL'),
    '2095': (-89.9767, 35.0424, 'FedEx hub, Memphis, TN'),
    '2305': (-98.1830, 26.0950, 'Hidalgo-Pharr, TX'),
    '2401': (-106.3200, 31.6720, 'Ysleta, TX'),
    '2504': (-117.0300, 32.5430, 'San Ysidro, CA'),
    '2506': (-116.9380, 32.5500, 'Otay Mesa, CA'),
    '2507': (-115.3880, 32.6740, 'Calexico East, CA'),
    '2720': (-118.4085, 33.9416, 'Los Angeles International Airport, CA'),
    '2721': (-117.6012, 34.0560, 'Ontario International Airport, CA'),
    '2795': (-117.6012, 34.0560, 'UPS hub, Ontario, CA'),
    '2801': (-122.3790, 37.6213, 'San Francisco International Airport, CA'),
    '2829': (-122.3700, 38.0600, 'San Pablo Bay, CA'),
    '2830': (-122.2100, 38.0550, 'Carquinez Strait, CA'),
    '2834': (-121.9290, 37.3639, 'San Jose International Airport, CA'),
    '2895': (-122.2210, 37.7210, 'FedEx hub, Oakland, CA'),
    '2910': (-122.5951, 45.5898, 'Portland International Airport, OR'),
    '3003': (-123.8500, 46.9750, 'Aberdeen-Hoquiam, WA'),
    '3029': (-122.3088, 47.4502, 'Seattle-Tacoma International Airport, WA'),
    '3195': (-149.9982, 61.1743, 'FedEx hub, Anchorage, AK'),
    '3196': (-149.9982, 61.1743, 'UPS hub, Anchorage, AK'),
    '3201': (-157.8700, 21.3070, 'Honolulu, HI'),
    '3205': (-157.9251, 21.3245, 'Honolulu International Airport, HI'),
    '3501': (-93.2223, 44.8848, 'Minneapolis-St. Paul, MN'),
    '3510': (-92.1000, 46.7500, 'Duluth, MN-Superior, WI'),
    '3807': (-83.3554, 42.2162, 'Detroit Metropolitan Airport, MI'),
    '3804': (-83.9000, 43.5400, 'Saginaw-Bay City, MI'),
    '3908': (-90.5800, 41.5100, 'Davenport, IA-Rock Island, IL'),
    '4105': (-83.4800, 41.6800, 'Toledo-Sandusky, OH'),
    '4116': (-87.3500, 37.8500, 'Owensboro-Evansville'),
    '4122': (-80.7000, 41.9200, 'Ashtabula-Conneaut, OH'),
    '4196': (-85.7360, 38.1744, 'UPS hub, Louisville, KY'),
    '4197': (-84.6678, 39.0489, 'DHL hub, Cincinnati, OH'),
    '4198': (-86.2956, 39.7169, 'FedEx hub, Indianapolis, IN'),
    '4913': (-66.0018, 18.4394, 'San Juan International Airport, PR'),
    '5203': (-80.1180, 26.0900, 'Port Everglades, FL'),
    '5206': (-80.2870, 25.7959, 'Miami International Airport, FL'),
    '5210': (-80.1506, 26.0742, 'Fort Lauderdale International Airport, FL'),
    '5295': (-80.2870, 25.7959, 'UPS hub, Miami, FL'),
    '5296': (-80.2870, 25.7959, 'DHL hub, Miami, FL'),
    '5297': (-80.2870, 25.7959, 'FedEx hub, Miami, FL'),
    '5309': (-95.3368, 29.9902, 'Houston Intercontinental Airport, TX'),
    '5501': (-97.0403, 32.8998, 'Dallas-Fort Worth, TX'),
    '2007': (-86.7816, 36.1627, 'Nashville, TN'),
    '2907': (-116.2023, 43.6150, 'Boise, ID'),
    '3502': (-96.7311, 43.5446, 'Sioux Falls, SD'),
    '2018': (-93.7502, 32.5252, 'Shreveport-Bossier City, LA'),
    '1106': (-75.7230, 41.3380, 'Wilkes-Barre-Scranton, PA'),
    '5101': (-64.9307, 18.3419, 'Charlotte Amalie, VI'),
    '5104': (-64.7040, 17.7466, 'Christiansted, VI'),
    '5105': (-64.8830, 17.7130, 'Frederiksted, VI'),
    '5102': (-64.7940, 18.3310, 'Cruz Bay, VI'),
    '2827': (-122.2430, 38.0570, 'Selby, CA'),
    # large seaports whose harbor lies well away from the center of the city
    '2704': (-118.2620, 33.7400, 'Los Angeles, CA'),
    '2709': (-118.2160, 33.7540, 'Long Beach, CA'),
    '1003': (-74.1500, 40.6900, 'Newark, NJ'),
    '1001': (-74.0300, 40.6750, 'New York, NY'),
    '1101': (-75.1400, 39.9050, 'Philadelphia, PA'),
    '1703': (-81.1420, 32.1280, 'Savannah, GA'),
    '5301': (-95.2700, 29.7300, 'Houston, TX'),
    '2002': (-90.0900, 29.9200, 'New Orleans, LA'),
    '2811': (-122.3200, 37.8000, 'Oakland, CA'),
    '5201': (-80.1700, 25.7750, 'Miami, FL'),
    '1303': (-76.5600, 39.2550, 'Baltimore, MD'),
    '3001': (-122.3450, 47.5850, 'Seattle, WA'),
    '3002': (-122.4100, 47.2650, 'Tacoma, WA'),
    '3909': (-89.0972, 42.1954, 'Rockford Airport, IL'),
    '2835': (-121.5908, 38.6954, 'Sacramento International Airport, CA'),
}
# Spelling and wording fixes for names the port list abbreviates or misspells.
RENAME = {'0411': 'Hartford, CT', '3025': 'Metaline Falls, WA', '0901': 'Buffalo-Niagara Falls, NY', '0712': 'Champlain-Rouses Point, NY'}
COUNTRY_SHORT = {
    'Germany (Federal Republic of Germany)': 'Germany', 'Denmark, except Greenland': 'Denmark', 'Moldova (Republic of Moldova)': 'Moldova',
    'Syria (Syrian Arab Republic)': 'Syria', 'Yemen (Republic of Yemen)': 'Yemen', "Laos (Lao People's Democratic Republic)": 'Laos',
    "North Korea (Democratic People's Republic of Korea)": 'North Korea', 'South Korea (Republic of Korea)': 'South Korea',
    'Samoa (Western Samoa)': 'Samoa', 'Micronesia, Federated States of': 'Micronesia', 'Naoero': 'Nauru',
    'Congo, Republic of the Congo': 'Republic of the Congo', 'Tanzania (United Republic of Tanzania)': 'Tanzania',
    'Falkland Islands (Islas Malvinas)': 'Falkland Islands', 'Christmas Island (in the Indian Ocean)': 'Christmas Island',
    'Holy See (Vatican City)': 'Vatican City', "Cote d'Ivoire": "Côte d'Ivoire", 'Curacao': 'Curaçao', 'Reunion': 'Réunion',
}
SUFFIX = re.compile(r' (city|town|village|borough|CDP|municipality|city and borough|zona urbana|comunidad|city \(balance\))$')
SMALL = {'INTL': 'International', 'INTL.': 'International', "INT'L": 'International', 'ARPT': 'Airport', 'AIRP': 'Airport', 'AIRPRT': 'Airport', 'AIRPT': 'Airport', 'REG': 'Regional'}


def key(name, st):
    return re.sub(r'[^a-z]', '', name.lower().replace('saint ', 'st ').replace('ft. ', 'fort ').replace('ft ', 'fort ')), st


def title(name):
    m = re.match(r'^(.*?)[,.]\s*([A-Z]{2})$', name)
    body, st = (m.group(1), m.group(2)) if m else (name, '')
    words = [SMALL.get(w, w if w in ('UPS', 'DHL', 'TNT', 'IBC', 'JFK') else w.capitalize()) for w in body.split()]
    body = re.sub(r"([-/(])([a-z])", lambda x: x.group(1) + x.group(2).upper(), ' '.join(words))
    return f'{body}, {st}' if st else body


def read_ports():
    s = open(os.path.join(RAW, 'schedule-d-distcode.html'), encoding='utf-8', errors='replace').read()
    rows = re.findall(r'<tr>\s*<td[^>]*>(.*?)</td>\s*<td[^>]*>(.*?)</td>\s*<td[^>]*>(.*?)</td>', s, re.S)
    clean = lambda x: ' '.join(html.unescape(re.sub(r'<[^>]+>', '', x)).split())
    return {clean(c): clean(n) for n, c, k in rows if clean(k).lower() == 'port'}


def read_countries():
    out = {}
    for line in open(os.path.join(RAW, 'schedule-c-country.txt'), encoding='latin-1'):
        m = re.match(r'^(\d{4})\s*\|\s*(.*?)\s*\|', line)
        if m:
            name = m.group(2)
            if name.startswith('Congo, Democratic'):
                name = 'Democratic Republic of the Congo'
            out[m.group(1)] = COUNTRY_SHORT.get(name, name)
    return out


def locate(names):
    """code -> [display name, lon, lat, how]; how 0 = border point, 1 = city or town center, 2 = by hand."""
    border = {}
    p = os.path.join(ROOT, 'data/raw/bts-border/border-ports.json')
    if os.path.exists(p):
        for r in sorted(json.load(open(p)), key=lambda r: r.get('latest', '')):
            if r.get('latitude') and r.get('longitude'):
                border[r['port_code']] = (float(r['longitude']), float(r['latitude']))
    gaz = {}
    with open(os.path.join(ROOT, 'data/raw/census-gazetteer/2024_Gaz_place_national.txt'), encoding='utf-8') as f:
        r = csv.reader(f, delimiter='\t')
        head = [x.strip() for x in next(r)]
        for c in r:
            d = dict(zip(head, [x.strip() for x in c]))
            k = key(SUFFIX.sub('', d['NAME']), d['USPS'])
            if k not in gaz or int(d['ALAND']) > gaz[k][2]:
                gaz[k] = (float(d['INTPTLONG']), float(d['INTPTLAT']), int(d['ALAND']))
    out = {}
    for code, raw in names.items():
        shown = RENAME.get(code) or title(raw)
        if code in HAND:
            lon, lat, shown = HAND[code]
            out[code] = [shown, lon, lat, 2]
            continue
        if code in border:
            out[code] = [shown, border[code][0], border[code][1], 0]
            continue
        m = re.match(r'^(.*?)[,.]\s*([A-Z]{2})$', raw)
        if m:
            # "FEDEX, MEMPHIS, TN" and "MIDLAND INTL AIRPORT, MIDLAND, TX": the city is the last part before the state
            for cand in (m.group(1), m.group(1).split(',')[-1].strip(), re.split(r'[-/]', m.group(1))[0].strip()):
                g = gaz.get(key(cand, m.group(2)))
                if g:
                    out[code] = [shown, g[0], g[1], 1]
                    break
    # spread ports that share a point
    by_point = defaultdict(list)
    for code, v in out.items():
        by_point[(round(v[1], 3), round(v[2], 3))].append(code)
    for codes in by_point.values():
        if len(codes) > 1:
            for i, code in enumerate(sorted(codes)):
                a = 2 * math.pi * i / len(codes)
                out[code][1] += 0.035 * math.cos(a) / math.cos(math.radians(out[code][2]))
                out[code][2] += 0.035 * math.sin(a)
    for v in out.values():
        v[1], v[2] = round(v[1], 4), round(v[2], 4)
    return out


PIECE = 4 * 1024 * 1024  # as in scripts/fetch/census-port-files.py


def whole_lines(path):
    with zipfile.ZipFile(path) as z:
        name = max(z.namelist(), key=lambda n: z.getinfo(n).file_size)
        with z.open(name) as raw:
            yield from io.TextIOWrapper(raw, encoding='latin-1')


def partial_lines(path, pieces):
    """Complete lines from the unbroken start of a .part download (the first `pieces` pieces)."""
    with open(path, 'rb') as f:
        b = f.read(pieces * PIECE)
    name_len, extra_len = struct.unpack('<HH', b[26:30])
    text = zlib.decompressobj(-15).decompress(b[30 + name_len + extra_len:]).decode('latin-1')
    yield from text[:text.rfind('\n') + 1].splitlines(keepends=True)


def source_for(stem, y, partial, state):
    """(line reader, True if the file is whole) for one flow and year, or None."""
    name = f'{stem}{y % 100:02d}12.ZIP'
    path = os.path.join(RAW, name)
    if os.path.exists(path):
        return whole_lines(path), True
    done = set(state.get(name, {}).get('done', []))
    pieces = next(i for i in range(10 ** 6) if i not in done)
    if partial and pieces and os.path.exists(path + '.part'):
        return partial_lines(path + '.part', pieces), False
    return None


def read_year(lines, yi, acc):
    """Add one year's file into acc[goods] = {'p': port, 'c': country, 'pc': pair, 'ves': port, 'air': port}.
    Returns (rows kept, last product code read)."""
    rows, last = 0, ''
    for line in lines:
        code = line[0:6]
        if code < last:
            sys.exit(f'  product codes are not in order near {code}; a partial file cannot be trusted')
        last = code
        g = PREFIX.get(line[0:2]) or PREFIX.get(line[0:4])
        if not g:
            continue
        try:
            v = int(line[125:140])
        except ValueError:
            continue
        if not v:
            continue
        rows += 1
        cty, port = line[6:10], line[10:14]
        ves, air = int(line[170:185] or 0), int(line[140:155] or 0)
        a = acc[g]
        a['p'][port][yi] += v
        a['c'][cty][yi] += v
        a['pc'][(port, cty)][yi] += v
        a['ves'][port][yi] += ves
        a['air'][port][yi] += air
    return rows, last


def main():
    partial = '--partial' in sys.argv
    sp = os.path.join(RAW, 'download-state.json')
    state = json.load(open(sp)) if os.path.exists(sp) else {}
    FLOWS = (('imp', 'PORTHS6MM'), ('exp', 'PORTHS6XM'))
    years = [y for y in range(2000, 2100) if all(source_for(stem, y, partial, state) for _, stem in FLOWS)]
    if not years:
        print('  skip trade by port: no complete Census port files in data/raw/census-trade/ (run scripts/fetch/census-port-files.py)')
        return
    N = len(years)
    zero = lambda: [0] * N
    new = lambda: {'p': defaultdict(zero), 'c': defaultdict(zero), 'pc': defaultdict(zero), 'ves': defaultdict(zero), 'air': defaultdict(zero)}
    ids = [g[0] for g in GOODS] + ['all']
    data = {'imp': {g: new() for g in ids}, 'exp': {g: new() for g in ids}}
    reach = '999999'  # the lowest "last product code read" among partial files
    for yi, y in enumerate(years):
        for flow, stem in FLOWS:
            lines, whole = source_for(stem, y, partial, state)
            n, last = read_year(lines, yi, data[flow])
            if not whole:
                reach = min(reach, last)
            print(f'  {y} {flow}: {n:,} farm and food rows{"" if whole else f" (partial file, read through product code {last})"}', flush=True)
    # A group is kept when every file read holds all of its rows: its highest possible code sorts before the last code read.
    left_out = [g for g in GOODS if any((p + '999999')[:6] >= reach for p in g[3])]
    kept = [g for g in GOODS if g not in left_out]
    for flow in data:
        for g in kept:
            for k, m in data[flow][g[0]].items():
                for key, vals in m.items():
                    t = data[flow]['all'][k][key]
                    for i in range(N):
                        t[i] += vals[i]
    # The map shows a notice only when a group had to be left out. A partial build that covers every
    # group holds the same rows as a whole file; it is reported here and on the Sources page.
    notice = None
    if reach != '999999':
        if left_out:
            notice = ('Interim figures read from files that had not finished downloading. Left out for now: '
                      + ', '.join(g[1].lower() for g in left_out) + '.')
        print(f'  PARTIAL BUILD: some files were read from an unfinished download, through product code {reach} at the least.',
              f'Left out: {[g[1] for g in left_out]}' if left_out else 'Every goods group is covered.')

    names = read_ports()
    countries = read_countries()
    where = locate(names)
    M = lambda vals: [round(v / 1e6, 1) if v >= 1e7 else round(v / 1e6, 2) for v in vals]
    used_ports, used_cty = set(), set()
    os.makedirs(os.path.join(OUT, 'ports'), exist_ok=True)
    index_goods, per_port = [], defaultdict(lambda: {'imp': {}, 'exp': {}})
    for g in [ALL] + kept:
        gid = g[0]
        doc = {'years': years}
        entry = {'id': gid, 'label': g[1], 'group': g[2], 'note': g[4], 'hs': g[3]}
        for flow in ('imp', 'exp'):
            a = data[flow][gid]
            on = {p: v for p, v in a['p'].items() if p in where}
            off = [sum(v[i] for p, v in a['p'].items() if p not in where) for i in range(N)]
            used_ports |= set(on)
            used_cty |= set(a['c'])
            doc[flow] = {
                'p': {p: M(v) for p, v in sorted(on.items())},
                'c': {c: M(v) for c, v in sorted(a['c'].items()) if max(v) >= 5e4},
                'pc': [[p, c, *M(v)] for (p, c), v in sorted(a['pc'].items()) if p in where and max(v) >= PAIR_MIN * 1e6],
                'ves': {p: M(v) for p, v in sorted(a['ves'].items()) if p in on and max(v) > 0},
                'air': {p: M(v) for p, v in sorted(a['air'].items()) if p in on and max(v) > 0},
                'off': M(off),
            }
            entry[flow] = M([sum(v[i] for v in a['p'].values()) for i in range(N)])
            if gid != 'all':
                for p, v in on.items():
                    per_port[p][flow][gid] = M(v)
        path = os.path.join(OUT, f'{gid}.json')
        with open(path, 'w', encoding='utf-8') as f:
            json.dump(doc, f, separators=(',', ':'), ensure_ascii=False)
        index_goods.append(entry)
        print(f"    {gid} {g[1]}: imports ${entry['imp'][-1]:,.0f}M, exports ${entry['exp'][-1]:,.0f}M in {years[-1]}; "
              f"{len(doc['imp']['pc']) + len(doc['exp']['pc']):,} pairs; {os.path.getsize(path) // 1024} KB")
    for p, doc in per_port.items():
        with open(os.path.join(OUT, 'ports', f'{p}.json'), 'w', encoding='utf-8') as f:
            json.dump(doc, f, separators=(',', ':'))

    # what is not on the map, by value, so gaps in HAND are visible
    a = data['imp']['all']['p'], data['exp']['all']['p']
    missing = sorted(((sum(a[0].get(p, zero())) + sum(a[1].get(p, zero()))) / 1e6, p) for p in (set(a[0]) | set(a[1])) - set(where))
    total = sum(sum(v) for v in a[0].values()) + sum(sum(v) for v in a[1].values())
    print(f'  ports on the map: {len(used_ports)}; codes not placed: {len(missing)} holding {sum(m[0] for m in missing) * 1e6 / total * 100:.2f}% of value')
    for v, p in missing[::-1][:25]:
        print(f'      {p} {names.get(p, "(not in the port list)")}: ${v:,.0f}M over all years')
    cp = os.path.join(ROOT, 'data/processed/country_points.json')
    points = json.load(open(cp)) if os.path.exists(cp) else {}
    index = {
        'years': years,
        'goods': index_goods,
        'ports': {p: where[p] for p in sorted(used_ports)},
        'countries': {c: countries.get(c, f'Country code {c}') for c in sorted(used_cty)},
        'pairMin': PAIR_MIN,
        # where a line to each country ends; a country with no point gets no line
        'points': {c: points[c] for c in sorted(used_cty) if c in points},
        **({'notice': notice} if notice else {}),
    }
    with open(os.path.join(OUT, 'index.json'), 'w', encoding='utf-8') as f:
        json.dump(index, f, separators=(',', ':'), ensure_ascii=False)
    unnamed = sorted(c for c in used_cty if c not in countries)
    print(f'  wrote static/data/trade/ ({len(index_goods)} goods files, {len(per_port)} port files); country codes without a name: {unnamed}')


if __name__ == '__main__':
    main()
