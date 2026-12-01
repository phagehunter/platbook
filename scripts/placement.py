"""Shared by the scripts that build point layers from lists with no coordinates.

A list that gives a ZIP code, a city, or a county is placed at the center of that area, taken from
the Census gazetteer files in data/raw/census-gazetteer/ (ZIP code areas, places, county subdivisions,
and counties). No address is sent to any outside service.
Each point carries `at` ('zip', 'city', or 'county') so the site can say what the point marks.
Records that share one center are spread on a small ring so each can be selected.
"""
import json, math, os, re, unicodedata

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GAZ = os.path.join(ROOT, 'data/raw/census-gazetteer')
OUT = os.path.join(ROOT, 'data/processed/geojson')


def _rows(name):
    with open(os.path.join(GAZ, name), encoding='utf-8') as f:
        head = [h.strip() for h in f.readline().split('\t')]
        for line in f:
            c = [x.strip() for x in line.split('\t')]
            if len(c) >= len(head):
                yield dict(zip(head, c))


_states = json.load(open(os.path.join(ROOT, 'static/data/states.json'), encoding='utf-8'))
USPS = {name.upper(): usps for name, usps, *_ in _states}
USPS.update({usps: usps for _, usps, *_ in _states})
STATE_NAME = {usps: name for name, usps, *_ in _states}

_KIND = re.compile(r'\s+(city|town|village|borough|CDP|municipality|township|city and borough|corporation|'
                   r'consolidated government|metropolitan government|unified government|urban county|metro government|'
                   r'zona urbana|comunidad)(\s+\(balance\))?$')


def fold(name):
    """'St. Mary's city' and 'SAINT MARYS' agree."""
    n = unicodedata.normalize('NFKD', name).encode('ascii', 'ignore').decode()
    n = _KIND.sub('', n).upper().replace('&', ' AND ')
    n = re.sub(r"[.']", '', n)
    n = re.sub(r'[^A-Z0-9]+', ' ', n).strip()
    n = re.sub(r'\bSAINTE?\b', 'ST', n)
    n = re.sub(r'\bMOUNT\b', 'MT', n)
    n = re.sub(r'\bFORT\b', 'FT', n)
    return n


_cache = {}


def zip_centers():
    """ZIP code area -> (lat, lon)"""
    if 'zip' not in _cache:
        _cache['zip'] = {r['GEOID']: (float(r['INTPTLAT']), float(r['INTPTLONG'])) for r in _rows('2024_Gaz_zcta_national.txt')}
    return _cache['zip']


def place_centers():
    """(state, folded name) -> (lat, lon, name as the Census writes it). Where two places in a state
    share a name, an incorporated place is kept over a census-designated one, then the larger."""
    if 'place' not in _cache:
        best = {}
        for r in _rows('2024_Gaz_place_national.txt'):
            key = (r['USPS'], fold(r['NAME']))
            rank = (r['LSAD'] != '57', float(r['ALAND'] or 0))
            if key not in best or rank > best[key][0]:
                best[key] = (rank, (float(r['INTPTLAT']), float(r['INTPTLONG']), _KIND.sub('', r['NAME'])))
        _cache['place'] = {k: v[1] for k, v in best.items()}
    return _cache['place']


_COUNTY = re.compile(r'\s+(County|Parish|Borough|Census Area|Municipality|City and Borough|Municipio|city|Planning Region)$')


def county_centers():
    """(state, folded name without 'County') -> (lat, lon, fips, name)"""
    if 'county' not in _cache:
        out = {}
        for r in _rows('2024_Gaz_counties_national.txt'):
            out.setdefault((r['USPS'], fold(_COUNTY.sub('', r['NAME']))), (float(r['INTPTLAT']), float(r['INTPTLONG']), r['GEOID'], r['NAME']))
        _cache['county'] = out
    return _cache['county']


def at_zip(zip5):
    c = zip_centers().get((zip5 or '')[:5])
    return (c[1], c[0]) if c else None


_TOWN = re.compile(r'\s+(town|township|borough|village|city|plantation|charter township|Town|Reservation)$')


def town_centers():
    """(state, folded name) -> (lat, lon, name) for towns and townships, the county subdivisions
    that New England, New York, New Jersey, Pennsylvania, and the Midwest use as local places.
    A name that two towns in one state share is left out, since the lists do not say which is meant."""
    if 'town' not in _cache:
        path = os.path.join(GAZ, '2024_Gaz_cousubs_national.txt')
        found = {}
        if os.path.exists(path):
            for r in _rows('2024_Gaz_cousubs_national.txt'):
                if not _TOWN.search(r['NAME']) or r['FUNCSTAT'] not in ('A', 'B', 'C', 'G'):
                    continue
                name = _TOWN.sub('', r['NAME'])
                found.setdefault((r['USPS'], fold(name)), []).append((float(r['INTPTLAT']), float(r['INTPTLONG']), name))
        _cache['town'] = {k: v[0] for k, v in found.items() if len(v) == 1}
    return _cache['town']


def at_city(city, st):
    """Center of a city, town, or census-designated place, and failing that of a town or township
    from the county subdivision file. Returns (lon, lat, name) or None."""
    key = (st, fold(city or ''))
    c = place_centers().get(key) or town_centers().get(key)
    return (c[1], c[0], c[2]) if c else None


def at_county(county, st):
    c = county_centers().get((st, fold(_COUNTY.sub('', (county or '').strip()))))
    return (c[1], c[0], c[2], c[3]) if c else None


def city_at_end(text, st):
    """The city at the end of a street address with no comma before it: '1095 WASHINGTON ROAD LEXINGTON'.
    The longest run of closing words that names a place in the state."""
    words = text.replace(',', ' ').split()
    for n in (4, 3, 2, 1):
        if len(words) >= n:
            hit = at_city(' '.join(words[-n:]), st)
            if hit:
                return hit
    return None


def county_of(lon, lat):
    """The county whose outline holds a point, as a five-digit code, or None."""
    if 'shapes' not in _cache:
        shapes, grid = [], {}
        with open(os.path.join(OUT, 'counties_5m.geojson'), encoding='utf-8') as f:
            for k, ft in enumerate(json.load(f)['features']):
                g = ft['geometry']
                polys = [g['coordinates']] if g['type'] == 'Polygon' else g['coordinates']
                xs = [p[0] for poly in polys for p in poly[0]]
                ys = [p[1] for poly in polys for p in poly[0]]
                box = (min(xs), min(ys), max(xs), max(ys))
                shapes.append((ft['properties']['geoid'], box, polys))
                for gx in range(math.floor(box[0] * 2), math.floor(box[2] * 2) + 1):
                    for gy in range(math.floor(box[1] * 2), math.floor(box[3] * 2) + 1):
                        grid.setdefault((gx, gy), []).append(k)
        _cache['shapes'] = (shapes, grid)
    shapes, grid = _cache['shapes']

    def in_ring(r):
        c, j = False, len(r) - 1
        for i in range(len(r)):
            xi, yi, xj, yj = r[i][0], r[i][1], r[j][0], r[j][1]
            if (yi > lat) != (yj > lat) and lon < (xj - xi) * (lat - yi) / (yj - yi) + xi:
                c = not c
            j = i
        return c
    for k in grid.get((math.floor(lon * 2), math.floor(lat * 2)), ()):
        fips, box, polys = shapes[k]
        if box[0] <= lon <= box[2] and box[1] <= lat <= box[3] and any(in_ring(p[0]) and not any(in_ring(h) for h in p[1:]) for p in polys):
            return fips
    return None


def spread(features, step=0.012):
    """Move features that share one center onto a ring around it, about a mile across at most."""
    groups = {}
    for f in features:
        groups.setdefault(tuple(f['geometry']['coordinates']), []).append(f)
    for (lon, lat), fs in groups.items():
        if len(fs) < 2:
            continue
        r = min(step, 0.004 + 0.0012 * len(fs))
        k = 1 / max(math.cos(math.radians(lat)), 0.2)
        for i, f in enumerate(fs):
            a = 2 * math.pi * i / len(fs)
            ring = r * (1 + (i // 24) * 0.6)  # a second ring once the first holds two dozen
            f['geometry']['coordinates'] = [round(lon + ring * k * math.cos(a), 5), round(lat + ring * math.sin(a), 5)]
    return features


def feature(lon, lat, props):
    return {'type': 'Feature', 'geometry': {'type': 'Point', 'coordinates': [round(lon, 5), round(lat, 5)]},
            'properties': {k: v for k, v in props.items() if v not in (None, '')}}


def write(name, features, unplaced=None):
    """Write a layer and, beside it, the count of records that could not be placed and why."""
    os.makedirs(OUT, exist_ok=True)
    with open(os.path.join(OUT, name), 'w', encoding='utf-8') as f:
        json.dump({'type': 'FeatureCollection', 'features': spread(features)}, f, ensure_ascii=False, separators=(',', ':'))
    log = os.path.join(ROOT, 'data/processed/placement.json')
    doc = json.load(open(log)) if os.path.exists(log) else {}
    doc[name.replace('.geojson', '')] = {'placed': len(features), **(unplaced or {})}
    with open(log, 'w', encoding='utf-8') as f:
        json.dump(doc, f, indent=1, sort_keys=True)


def title(s):
    """'SAND MOUNTAIN STOCKYARD, LLC' reads as 'Sand Mountain Stockyard, LLC'. Mixed-case text is left alone."""
    s = re.sub(r'\s+', ' ', s or '').strip()
    if not s or s != s.upper():
        return s
    keep = {'LLC', 'LLP', 'LP', 'USA', 'US', 'II', 'III', 'IV', 'DFA', 'AMPI', 'PLC', 'NA', 'JBS', 'DBA', 'OK', 'AVS'}
    small = {'OF', 'AND', 'THE', 'AT', 'IN', 'FOR', 'DE', 'LA'}

    def word(m):
        w = m.group(0)
        if w in keep:
            return w
        if w in small and m.start() > 0:
            return w.lower()
        return w[0] + w[1:].lower()
    return re.sub(r"(?<![0-9])[A-Z][A-Z']*", word, s)


_EMAIL = r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}"
_PHONE = r"(?:\+?1[-. ])?\(?\b[0-9]{3}\)?[-. ][0-9]{3}[-. ][0-9]{4}\b(?:\s*(?:ext|x)\.?\s*[0-9]+)?"
_CONTACT = re.compile(
    r"\s*[-,;:]?\s*(?:\b(?:office|customer service|contact)\s+)?(?:\b(?:e-?mail(?:\s+address)?|call|phone(?:\s+number)?|tel(?:ephone)?|fax)\b)?"
    r"\s*[:#]?\s*(?:" + _EMAIL + "|" + _PHONE + r")(?:\s*\(provided[^)]*\))?", re.I)


def has_contact(text):
    return bool(re.search(_EMAIL + "|" + _PHONE, text or ''))


def scrub(text):
    """Take email addresses and telephone numbers out of a line of text, with a label such as
    'Email:' or 'Call' in front of them. Listings and labels sometimes carry them in fields meant
    for a name, an address, or a product, and this site leaves contact details out."""
    if not text or not has_contact(text):
        return text
    return re.sub(r'\s{2,}', ' ', _CONTACT.sub('', text)).strip(' ,;:-')


def slug(*parts):
    return re.sub(r'[^a-z0-9]+', '-', ' '.join(str(p) for p in parts if p).lower()).strip('-')[:60]
