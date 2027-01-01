"""Daylight pictures from storms and the days after them: snow on the road, then tracks, then wet and bare roads."""
import json, random, sys, time, datetime as dt, collections, concurrent.futures as cf
from common import *
from pictures import get, decode
import archive_parts as A
part, parts, take = int(sys.argv[1]), int(sys.argv[2]), float(sys.argv[3]); random.seed(200 + part); keep = Keep("out"); start = time.time(); took = []
STORMS = "2020-01-17 2020-01-24 2020-02-12 2020-12-29 2021-01-25 2021-02-04 2021-12-10 2022-01-14 2022-02-17 2022-12-22 2023-01-18 2023-02-16 2023-03-09 2024-01-09 2024-01-12 2024-02-10 2025-01-05 2025-02-12 2025-02-18 2026-01-10 2026-01-24 2026-02-05".split()
RAIN = "2020-03-19 2022-03-22 2023-02-27 2023-12-25 2024-01-25 2024-12-27 2026-03-04".split()
times = [dt.datetime.fromisoformat(d) + dt.timedelta(days=k, hours=h, minutes=random.choice([0, 20, 40])) for d in STORMS for k, h in ((0, random.choice([15, 18])), (0, 21), (1, random.choice([15, 17, 20])), (2, random.choice([16, 19])))]
times += [dt.datetime.fromisoformat(d) + dt.timedelta(hours=h) for d in RAIN for h in (16, 20)]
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
