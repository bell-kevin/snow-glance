"""Looks through tonight's cold cameras for roads with snow or water on them, which a random pick rarely meets."""
import json, random, sys, time, threading, collections, queue
from common import *
from pictures import picture
import weather
minutes = float(sys.argv[1]); random.seed(5); keep = Keep("out"); H = np.load("probe/first.npz"); eyes = Eyes(["dinos"])
skip = set(json.load(open("probe/skip.json"))); cams = json.load(open("catalog.json")); W = weather.stations(); by = collections.defaultdict(list)
for n, c in cams.items():
    c["wx"] = [(round(k), t, w) for k, t, w, m in weather.near(W, c["lat"], c["lng"])]
    if n not in skip and c["owner"] not in ("texas", "austin", "alabama", "virginia", "maryland", "delaware") and min(t for _, t, _ in c["wx"]) <= 2: by[c["owner"]].append(n)
print({o: len(v) for o, v in by.items()}); end = time.time() + minutes * 60; q = queue.Queue(40)
def go(names):
    bad = 0
    for n in random.sample(names, len(names)):
        t = time.time()
        if t > end or bad > 20: break
        try:
            im = picture(cams[n]); bad = 0
            if im is not None: q.put((n, small(im), int(t)))
        except Exception: bad += 1
        time.sleep(max(0, 1 - time.time() + t))
T = [threading.Thread(target=go, args=(v,)) for v in by.values()]; [t.start() for t in T]
n_, count = 0, collections.Counter()
while any(t.is_alive() for t in T) or not q.empty():
    try: n, im, at = q.get(timeout=2)
    except queue.Empty: continue
    f = eyes(im)["dinos"]; f = (f / np.linalg.norm(f, axis=1, keepdims=True)).mean(0); s = H["w"] @ ((f - H["mu"]) / H["sd"]) + H["b"]; p = np.exp(s - s.max()); p /= p.sum(); n_ += 1
    why = "snow" if p[0] > .12 and count["snow"] < 330 else "wet" if p[1] > .35 and count["wet"] < 90 else "any" if random.random() < .04 and count["any"] < 90 else None
    if why: count[why] += 1; keep.add(n, im, {}, set="hunt", at=at, why=why, guess=[round(float(v), 3) for v in p], **cams[n])
keep.save(); print(n_, "looked at;", dict(count), collections.Counter(m["owner"] for m in keep.meta if m["why"] == "snow"))
