"""A small reader for Esri file geodatabase tables (.gdbtable with its .gdbtablx index), enough
for point layers with plain attribute fields. Written because no geodatabase tool is installed.
It follows the publicly documented layout of the format (Even Rouault's FileGDB specification).

    fields, rows = read_table('AFO.gdb/a00000009')      # path without the extension
    fields: [{'name', 'type', 'nullable', ...}]; a geometry field also has 'wkt', 'xorigin', ...
    rows:   dicts keyed by field name; a point geometry is an (x, y) tuple in the layer's own
            coordinate system, or None
"""
import struct

INT16, INT32, FLOAT32, FLOAT64, STRING, DATETIME, OBJECTID, GEOMETRY, BINARY, RASTER, UUID1, UUID2, XML = range(13)


def _varuint(b, i):
    shift = n = 0
    while True:
        c = b[i]
        i += 1
        n |= (c & 0x7F) << shift
        if not c & 0x80:
            return n, i
        shift += 7


def _utf16(b, i, nchars):
    return b[i:i + 2 * nchars].decode('utf-16-le'), i + 2 * nchars


def _fields(b, start, zm_extent):
    """Parse the field descriptions. `zm_extent` says whether a Z or M range follows the XY extent,
    which varies between versions of the format; the caller tries both."""
    i = start
    size, version = struct.unpack_from('<ii', b, i)
    end = start + 4 + size
    i += 8
    i += 4  # layout flags
    (count,) = struct.unpack_from('<h', b, i)
    i += 2
    out = []
    for _ in range(count):
        n = b[i]; name, i = _utf16(b, i + 1, n)
        n = b[i]; alias, i = _utf16(b, i + 1, n)
        t = b[i]; i += 1
        f = {'name': name, 'alias': alias, 'type': t, 'nullable': True}
        if t == STRING:
            (f['width'],) = struct.unpack_from('<i', b, i); i += 4
            flag = b[i]; i += 1
            n, i = _varuint(b, i); i += n
        elif t == OBJECTID:
            i += 2
            flag = 0
        elif t == GEOMETRY:
            i += 1
            flag = b[i]; i += 1
            (n,) = struct.unpack_from('<h', b, i); i += 2
            f['wkt'] = b[i:i + n].decode('utf-16-le'); i += n
            magic = b[i]; i += 1
            has_m, has_z = bool(magic & 2), bool(magic & 4)
            f['xorigin'], f['yorigin'], f['xyscale'] = struct.unpack_from('<ddd', b, i); i += 24
            if has_m: i += 16
            if has_z: i += 16
            i += 8  # xy tolerance
            if has_m: i += 8
            if has_z: i += 8
            f['extent'] = struct.unpack_from('<dddd', b, i); i += 32
            if zm_extent:
                if has_z: i += 16
                if has_m: i += 16
            i += 1
            (n,) = struct.unpack_from('<i', b, i); i += 4 + 8 * n
            f['has_z'], f['has_m'] = has_z, has_m
        elif t in (BINARY, UUID1, UUID2, XML):
            i += 1
            flag = b[i]; i += 1
        elif t in (INT16, INT32, FLOAT32, FLOAT64, DATETIME):
            i += 1
            flag = b[i]; i += 1
            n = b[i]; i += 1 + n
        else:
            raise ValueError(f'field type {t} is not handled')
        f['nullable'] = bool(flag & 1) and t != OBJECTID
        if not name or not all(c.isalnum() or c in '_.' for c in name):
            raise ValueError(f'unexpected field name {name!r}')
        out.append(f)
    if i != end:
        raise ValueError('field section did not end where its header says')
    return out


def read_table(base):
    b = open(base + '.gdbtable', 'rb').read()
    (start,) = struct.unpack_from('<q', b, 32)
    fields = None
    for zm_extent in (False, True):
        try:
            fields = _fields(b, start, zm_extent)
            break
        except (ValueError, struct.error, IndexError, UnicodeDecodeError):
            continue
    if fields is None:
        raise ValueError(f'could not read the field descriptions of {base}')
    x = open(base + '.gdbtablx', 'rb').read()
    _, blocks, total, osize = struct.unpack_from('<iiii', x, 0)
    nullable = [f for f in fields if f['nullable']]
    rows = []
    for r in range(min(total, blocks * 1024)):
        off = int.from_bytes(x[16 + r * osize:16 + (r + 1) * osize], 'little')
        if not off:
            continue
        (length,) = struct.unpack_from('<i', b, off)
        if length <= 0:
            continue
        i = off + 4
        nbytes = (len(nullable) + 7) // 8
        flags = b[i:i + nbytes]; i += nbytes
        row, k = {'OBJECTID': r + 1}, 0
        for f in fields:
            t = f['type']
            if t == OBJECTID:
                continue
            if f['nullable']:
                null = bool(flags[k >> 3] & (1 << (k & 7))); k += 1
                if null:
                    row[f['name']] = None
                    continue
            if t == INT16: (v,) = struct.unpack_from('<h', b, i); i += 2
            elif t == INT32: (v,) = struct.unpack_from('<i', b, i); i += 4
            elif t == FLOAT32: (v,) = struct.unpack_from('<f', b, i); i += 4
            elif t in (FLOAT64, DATETIME): (v,) = struct.unpack_from('<d', b, i); i += 8
            elif t in (STRING, XML):
                n, i = _varuint(b, i); v = b[i:i + n].decode('utf-8', 'replace'); i += n
            elif t in (UUID1, UUID2): v = b[i:i + 16].hex(); i += 16
            elif t == BINARY:
                n, i = _varuint(b, i); v = b[i:i + n]; i += n
            elif t == GEOMETRY:
                n, i = _varuint(b, i); g = b[i:i + n]; i += n
                gt, j = _varuint(g, 0)
                v = None
                if gt & 0xFF in (1, 9, 11, 21) and n > 2:
                    vx, j = _varuint(g, j); vy, j = _varuint(g, j)
                    if vx and vy:
                        v = ((vx - 1) / f['xyscale'] + f['xorigin'], (vy - 1) / f['xyscale'] + f['yorigin'])
            row[f['name']] = v
        rows.append(row)
    return fields, rows
