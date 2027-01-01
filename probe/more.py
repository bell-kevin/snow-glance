"""Live pictures that are hard to call: every camera where the last round gave snow a chance, and some at random in the cold.
With both models' numbers, so that they can teach."""
import json, random, sys, time, threading, collections, pathlib
sys.path.insert(0, "cameras")
import numpy as np
from common import Keep
from pictures import newest
from look import EYES, Look
import weather
random.seed(9); keep = Keep("out"); look = Look(threads=4)
L, C, S = (json.load(open(f"data/{f}.json")) for f in ("list", "cameras", "state"))
known = set(json.load(open("probe/known.json"))); again = set(json.load(open("probe/again.json"))); cams = L["cameras"]; W = weather.stations(); now = time.time()
p = {n: s["p"] for n, s in S.items() if "p" in s and n in cams and now - s["at"] < 4 * 3600 and (n not in known or n in again)}
near = {n: weather.near(W, cams[n]["lat"], cams[n]["lng"]) for n in p}
hot = [n for n in p if p[n][0] >= .1]
cold = [n for n in p if p[n][0] < .1 and near[n] and min(c for _, c, _, _ in near[n]) <= 2]
pick = hot + random.sample(cold, 130); print(len(hot), len(cold), len(pick))
own = collections.defaultdict(list); got = []; bad = collections.Counter()
for n in pick: own[cams[n]["owner"]].append(n)
def raw(which, parts):
    eye, session = EYES[which], look.eyes[which]
    x = ((parts - np.float32(eye["mean"])) / np.float32(eye["spread"])).transpose(0, 3, 1, 2)
    f = session.run([eye["output"]], {session.get_inputs()[0].name: x})[0]
    return np.concatenate([f[:, 0], f[:, 1:].mean(1)], 1) if f.ndim == 3 else f
def go(mine):
    for n in mine:
        t = time.time()
        if t - now > 200: bad["late"] += 1; continue
        try: im, _, taken = newest(cams[n]); got.append((n, im, taken))
        except Exception as e: bad[f"{cams[n]['owner']} {type(e).__name__} {e}"[:110]] += 1
        time.sleep(max(0, 1.2 - time.time() + t))
T = [threading.Thread(target=go, args=(v,)) for v in own.values()]; [t.start() for t in T]; [t.join() for t in T]
print(len(got), dict(bad), f"{time.time() - now:.0f} s")
for n, im, taken in got:
    parts = look.parts(im)
    keep.add(n, im, {"clip32q": raw(0, parts), "dinosq": raw(1, parts)}, set="hot" if p[n][0] >= .1 else "cold", before=p[n], taken=taken, at=int(time.time()), near=near[n][:3], **{k: cams[n][k] for k in ("owner", "place", "lat", "lng")})
keep.save(); print(len(keep.meta), f"{time.time() - now:.0f} s")
