"""One picture each from cameras in cold places, and a few elsewhere."""
import json, random, sys, time, threading, collections
from common import *
from pictures import picture
import weather
each, warm = int(sys.argv[1]), int(sys.argv[2]); random.seed(int(time.time() // 3600)); eyes = Eyes(); keep = Keep("out")
cams = json.load(open("catalog.json")); W = weather.stations(); print(len(W), "stations")
by = collections.defaultdict(lambda: ([], []))
for n, c in cams.items():
    c["wx"] = [(round(k), t, w) for k, t, w, m in weather.near(W, c["lat"], c["lng"])]
    cold = min(t for _, t, _ in c["wx"]) <= 1.5 or any("SN" in w or "PL" in w or "FZ" in w for _, _, w in c["wx"])
    by[c["owner"]][0 if cold else 1].append(n)
for o, (a, b) in by.items(): print(o, len(a), "cold", len(b), "not", sum(any("SN" in w for _, _, w in cams[n]["wx"]) for n in a), "snow falling near")
lock = threading.Lock(); got = []
def go(names):
    bad = 0
    for n in names:
        t = time.time()
        try: im = picture(cams[n]); bad = 0
        except Exception as e: im = None; bad += 1
        if im is not None:
            with lock: got.append((n, im, int(time.time())))
        if bad > 12: break
        time.sleep(max(0, 1 - time.time() + t))
T = [threading.Thread(target=go, args=(random.sample(a, min(len(a), each)) + random.sample(b, min(len(b), warm)),)) for a, b in by.values()]
[t.start() for t in T]; [t.join() for t in T]
for n, im, at in got: keep.add(n, im, eyes(im), set="live", at=at, **cams[n])
keep.save(); print(len(keep.meta), collections.Counter(m["owner"] for m in keep.meta), {k: round(v / max(1, len(keep.meta)) / 3 * 1000, 1) for k, v in eyes.t.items()}, "ms per view")
