"""Daylight pictures from storms and the days after them: snow on the road, then tracks, then wet and bare roads."""
import json, random, sys, time, datetime as dt, collections, concurrent.futures as cf
from common import *
from pictures import get, decode
import archive_parts as A
part, parts, take = int(sys.argv[1]), int(sys.argv[2]), float(sys.argv[3]); random.seed(200 + part); keep = Keep("out"); start = time.time(); took = []
HOURS = """2024-01-09 21 2024-01-12 17 2024-01-12 20 2024-01-13 16 2023-02-16 17 2023-02-16 20 2020-01-17 21 2020-01-18 16 2021-01-25 21 2021-01-26 15 2021-02-04 17 2021-02-04 20
2022-12-22 15 2022-12-21 21 2022-01-14 21 2022-01-15 16 2023-03-09 21 2023-01-19 15 2023-01-28 20 2023-01-29 16 2025-02-12 17 2025-02-12 20 2025-03-19 20 2025-11-29 16 2025-11-29 19 2025-11-29 21
2025-11-30 15 2019-02-17 18 2019-02-12 15 2019-02-23 21 2020-12-29 20 2020-12-30 15 2021-01-15 17 2021-02-15 16 2022-02-17 18 2024-01-10 15""".split()
times = [dt.datetime.fromisoformat(a) + dt.timedelta(hours=int(b)) for a, b in zip(HOURS[::2], HOURS[1::2])]
random.Random(9).shuffle(times); times = times[part - 1::parts]
def timed(f, *a):
    t = time.time(); r = f(*a); took.append(time.time() - t); return r
def one(f, t):
    if time.time() > start + take * 60: return
    q = f["properties"]
    try: im = decode(timed(get, q["url"])[0])
    except Exception as e: return print(q["url"][-30:], type(e).__name__)
    return None if im is None else (q["url"].split("/")[-1][:-4], im, f["geometry"]["coordinates"][:2], q.get("name"), t)
listed = {}
with cf.ThreadPoolExecutor(3) as pool:
    for t in times:
        if time.time() > start + take * 60: break
        try: fs = [f for f in A.cams(t) if f["properties"].get("url", "").endswith(".jpg") and None not in f["geometry"]["coordinates"][:2]]
        except Exception as e: print("cams", t, type(e).__name__); continue
        for got in pool.map(lambda f: one(f, t), random.sample(fs, min(12, len(fs)))):
            if got: keep.add(got[0], got[1], {}, set="iowa", lat=got[2][1], lng=got[2][0], place=got[3], at=str(got[4]))
keep.save(); print(len(keep.meta), "pictures,", round(np.median(took), 2), "s each", collections.Counter(m["at"][:10] for m in keep.meta))
