"""Pictures of cameras that the live map calls snowy, and some of each other kind, to check its answers by eye."""
import json, random, sys, time, threading, collections
sys.path.insert(0, "cameras")
from common import *
from pictures import newest
from look import Look
import weather
seed = int(sys.argv[1]); random.seed(seed); keep = Keep("out"); look = Look(threads=4)
L, N, C = (json.load(open(f"data/{f}.json")) for f in ("list", "now", "cameras"))
skip = set(json.load(open("probe/skip.json"))); cams = L["cameras"]; names = [r[0] for r in C["cameras"]]; W = weather.stations()
by = collections.defaultdict(list)
for n, l in zip(names, N["look"]):
    if l != "-" and n not in skip: by[l].append(n)
print({k: len(v) for k, v in by.items()})
pick = []
for l, most in (("s", 220), ("w", 60), ("d", 80), ("?", 30)): pick += [(n, l) for n in random.sample(by[l], min(most, len(by[l])))]
own = collections.defaultdict(list); got = []
for n, l in pick: own[cams[n]["owner"]].append((n, l))
def go(mine):
    for n, l in mine:
        t = time.time()
        try: im, _, taken = newest(cams[n]); got.append((n, l, im, taken))
        except Exception as e: print(n, type(e).__name__)
        time.sleep(max(0, 1 - time.time() + t))
T = [threading.Thread(target=go, args=(v,)) for v in own.values()]; [t.start() for t in T]; [t.join() for t in T]
for n, l, im, taken in got:
    p = look(im); near = weather.near(W, cams[n]["lat"], cams[n]["lng"]); now, sure = Look.decide(p, near)
    keep.add(n, im, {}, set="live", map=l, now=now, sure=round(float(sure), 3), p=[round(float(v), 3) for v in p], taken=taken, at=int(time.time()), celsius=near[0][1] if near else None, **{k: cams[n][k] for k in ("owner", "place", "lat", "lng")})
keep.save(); print(len(keep.meta), collections.Counter((m["map"], m["now"]) for m in keep.meta))
