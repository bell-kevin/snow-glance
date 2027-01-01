"""As archive.py, but it stops in time: some minutes for finding snowy and wet hours, the rest for pictures."""
import json, random, sys, time, datetime as dt, math, collections
from common import *
from pictures import get, decode
import archive_parts as A
part = int(sys.argv[1]); find, take = float(sys.argv[2]), float(sys.argv[3]); random.seed(100 + part); keep = Keep("out"); start = time.time(); got = []
while time.time() < start + find * 60:
    y = random.choice(range(2019, 2027)); m = random.choice([(y, 1), (y, 2), (y, 12), (y, 1), (y, 2), (y, 3), (y, 11)])
    if m == (2026, 12): continue
    t = dt.datetime(*m, random.randint(1, 28), random.randint(0, 23), random.choice([0, 20, 40]))
    try: r = A.rwis(t)
    except Exception as e: print("rwis", t, e); continue
    txt = [" ".join(str(v) for k, v in x.items() if k.endswith("_text")) for x in r.values()]
    if txt: got.append((sum(bool(A.snow.search(s)) for s in txt) / len(txt), sum(bool(A.wet.search(s)) for s in txt) / len(txt), t, r))
    time.sleep(.3)
print(len(got), "hours in", round(time.time() - start)); got.sort(key=lambda g: -g[0]); n = 40
pick = [x for three in zip(got[:n], sorted(got, key=lambda g: -g[1])[:n], random.sample(got, min(n, len(got)))) for x in three]; end = time.time() + take * 60; seen = set()
for a, b, t, r in pick:
    if time.time() > end: break
    if t in seen: continue
    seen.add(t)
    try: fs = [f for f in A.cams(t) if f["properties"].get("url", "").endswith(".jpg") and None not in f["geometry"]["coordinates"][:2]]
    except Exception as e: print("cams", t, e); continue
    for f in random.sample(fs, min(10, len(fs))):
        if time.time() > end: break
        q = f["properties"]; lng, lat = f["geometry"]["coordinates"][:2]; near = min(r.values(), key=lambda x: math.hypot(float(x["latitude"]) - lat, (float(x["longitude"]) - lng) * .74))
        try:
            im = decode(get(q["url"])[0])
            if im is not None: keep.add(q["url"].split("/")[-1][:-4], im, {}, set="iowa", lat=lat, lng=lng, place=q.get("name"), at=str(t), rwis={k: near[k] for k in near if k.startswith("t") or k == "obtime"}, km=111 * math.hypot(float(near["latitude"]) - lat, (float(near["longitude"]) - lng) * .74))
        except Exception as e: print(q["url"], e)
        time.sleep(.2)
keep.save(); print(len(keep.meta), "pictures from", len(seen), "hours")
