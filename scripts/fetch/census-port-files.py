#!/usr/bin/env python3
"""Download the Census Bureau's port-level trade files (HS6 by port and country), December of each
year. The December file carries year-to-date fields, which are the calendar-year totals.

Usage: python3 scripts/fetch/census-port-files.py 2017 2025      (first year, last year)
       python3 scripts/fetch/census-port-files.py 2017 2025 --first 2
           fetch only the first two pieces of each file. The files are sorted by product code, and
           the first 8 MB holds every farm and food row, which scripts/62-trade-ports.py --partial
           can read while the rest of each file is still to come.
       add --keep-trying to repeat the run every five minutes, for up to six hours, until every
           piece asked for is on disk. The server slows to a stop after about 30 MB and recovers
           after a pause, so a long quiet wait gets further than asking again at once.
Output: data/raw/census-trade/PORTHS6XM<yy>12.ZIP (exports), PORTHS6MM<yy>12.ZIP (imports),
        their checksums in data/raw/census-trade/SHA256SUMS.txt,
        and data/raw/census-trade/download-state.json (which pieces of each file have arrived)

The download address is slow to begin each response and often drops the connection after a minute
with nothing sent. It also stalls requests that arrive several at a time. This script therefore
works on one file at a time, asks for it in 4 MB pieces one after another, writes each piece at
its place in a ".part" file, and records it, so it is safe to stop and run again.
"""
import hashlib, json, os, sys, threading, time, urllib.error, urllib.request, zipfile
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
OUT = os.path.join(ROOT, 'data/raw/census-trade')
STATE = os.path.join(OUT, 'download-state.json')
BASE = 'https://www.census.gov/trade/downloads/{year}/Port/{folder}/{name}'
KINDS = [('ex_hs6_m', 'PORTHS6XM'), ('im_hs6_m', 'PORTHS6MM')]
AGENT = 'food-system-map-research/0.1'
PIECE = 4 * 1024 * 1024
TRIES = 3
WORKERS = 1  # the server answers only a few requests at a time and stalls the rest; more workers are slower

lock = threading.Lock()
stalled = threading.Event()  # set when the server stops answering, to end the pass early
state = json.load(open(STATE)) if os.path.exists(STATE) else {}


def save():
    with open(STATE, 'w') as f:
        json.dump(state, f, indent=1, sort_keys=True)


def ask(url, start, end):
    req = urllib.request.Request(url, headers={'User-Agent': AGENT, 'Range': f'bytes={start}-{end}'})
    with urllib.request.urlopen(req, timeout=75) as r:
        if r.status == 200:
            # the server sometimes ignores the range and sends the whole file
            return r.read(), -1
        total = int(r.headers.get('Content-Range', '*/0').split('/')[-1] or 0)
        return r.read(), total


def patient(url, start, end):
    """One piece, asked for again until it arrives. Returns (bytes, total size) or (None, 404)."""
    for _ in range(TRIES):
        try:
            data, total = ask(url, start, end)
            if data:
                return data, total
        except urllib.error.HTTPError as e:
            if e.code == 404:
                return None, e.code
            print(f'    HTTP {e.code} for bytes {start}-{end}', flush=True)
        except Exception as e:
            print(f'    {type(e).__name__} for bytes {start}-{end}', flush=True)
        time.sleep(10)
    return None, 0


def piece(name, url, i, size):
    start, end = i * PIECE, min(size, (i + 1) * PIECE) - 1
    data, total = patient(url, start, end)
    if not data and total != 404:
        stalled.set()
    whole = bool(data) and total == -1 and len(data) == size
    if not data or (not whole and len(data) != end - start + 1):
        if data:
            print(f'    {name}: an answer of {len(data):,} bytes did not fit piece {i} and was set aside', flush=True)
        return
    fd = os.open(os.path.join(OUT, name + '.part'), os.O_WRONLY)
    try:
        os.pwrite(fd, data, 0 if whole else start)
    finally:
        os.close(fd)
    with lock:
        got = set(range((size + PIECE - 1) // PIECE)) if whole else {i}
        state[name]['done'] = sorted(set(state[name]['done']) | got)
        save()


def finish(name):
    part, dest = os.path.join(OUT, name + '.part'), os.path.join(OUT, name)
    with zipfile.ZipFile(part) as z:
        bad = z.testzip()
    if bad:
        print(f'  {name} failed its zip test at {bad}; left as .part', flush=True)
        return
    os.replace(part, dest)
    digest = hashlib.sha256(open(dest, 'rb').read()).hexdigest()
    with open(os.path.join(OUT, 'SHA256SUMS.txt'), 'a') as f:
        f.write(f'{digest}  {name}\n')
    print(f'  ok {name} {os.path.getsize(dest):,} bytes', flush=True)


def main():
    first, last = int(sys.argv[1]), int(sys.argv[2])
    head = int(sys.argv[sys.argv.index('--first') + 1]) if '--first' in sys.argv else None
    os.makedirs(OUT, exist_ok=True)
    jobs = []
    for year in range(last, first - 1, -1):
        for folder, stem in KINDS:
            name = f'{stem}{year % 100:02d}12.ZIP'
            if os.path.exists(os.path.join(OUT, name)):
                print(f'  have {name}', flush=True)
                continue
            jobs.append((name, BASE.format(year=year, folder=folder, name=name)))

    def prepare(job):
        name, url = job
        part = os.path.join(OUT, name + '.part')
        if name not in state:
            if stalled.is_set():
                return None
            data, total = patient(url, 0, 0)
            if not data and total != 404:
                stalled.set()
            if data and total == -1:
                total = len(data)  # the whole file came back; its length is the size
            if not data:
                print(f'  not available ({total or "no answer"}): {name}', flush=True)
                return None
            with lock:
                # a .part left by the first, one-piece-at-a-time version of this script holds whole pieces from the start
                had = os.path.getsize(part) // PIECE if os.path.exists(part) else 0
                state[name] = {'size': total, 'done': list(range(had))}
                save()
        size = state[name]['size']
        with open(part, 'ab'):
            pass
        os.truncate(part, size)
        print(f'  {name}: {size:,} bytes, {len(state[name]["done"])} pieces on disk', flush=True)
        return name, url, size

    def whole(job):
        """Size one file, fetch the pieces it still lacks, then test and name it."""
        ready = prepare(job)
        if not ready:
            return
        name, url, size = ready
        count = (size + PIECE - 1) // PIECE
        for i in range(min(count, head) if head else count):
            if i not in state[name]['done'] and not stalled.is_set():
                piece(name, url, i, size)
        if len(state[name]['done']) == count:
            finish(name)
        else:
            print(f'  {name}: {len(state[name]["done"])} of {count} pieces; run again to continue', flush=True)

    def lacking():
        n = 0
        for name, _ in jobs:
            if os.path.exists(os.path.join(OUT, name)):
                continue
            st = state.get(name)
            if not st:
                n += 1
                continue
            count = (st['size'] + PIECE - 1) // PIECE
            n += sum(1 for i in range(min(count, head) if head else count) if i not in st['done'])
        return n

    # one worker per file
    for attempt in range(72 if '--keep-trying' in sys.argv else 1):
        stalled.clear()
        with ThreadPoolExecutor(WORKERS) as pool:
            list(pool.map(whole, jobs))
        left = lacking()
        print(f'  pass {attempt + 1}: {left} pieces still to come', flush=True)
        if not left or '--keep-trying' not in sys.argv:
            break
        time.sleep(300)


if __name__ == '__main__':
    main()
