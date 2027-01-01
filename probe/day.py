"""Live pictures by daylight, for checking the answers by eye: first a wide sweep, then some of every answer, without saying which."""
import collections, json, pathlib, queue, random, sys, threading, time
sys.path.insert(0, "cameras")
import numpy as np
from common import Keep
from pictures import newest
from look import EYES, Look, plain, shares, small
import weather
owners, seconds, tag = sys.argv[1].split(","), int(sys.argv[2]), sys.argv[3]
random.seed(11); keep = Keep("out"); look = Look(threads=4); old = dict(np.load("probe/old.npz"))
L, N, C, S = (json.load(open(f"data/{f}.json")) for f in ("list", "now", "cameras", "state"))
cams = L["cameras"]; W = weather.stations(); start = time.time(); seen = set(json.load(open("probe/seen.json")))
letter = {r[0]: l for r, l in zip(C["cameras"], N["look"])}
near = {}; own = collections.defaultdict(list)
for n, c in cams.items():
    if c["owner"] in owners and n not in seen and letter.get(n, "-") != "-": near[n] = weather.near(W, c["lat"], c["lng"]); own[c["owner"]].append(n)
def first(n):  # cold ones first, and those where snow had a chance
    p = S.get(n, {}).get("p", [0]); cold = near[n] and min(c for _, c, _, _ in near[n]) <= 2
    return -(p[0] >= .05) - bool(cold) + random.random()
for v in own.values(): v.sort(key=first)
print({o: len(v) for o, v in own.items()})
todo, bad = queue.Queue(), collections.Counter()
def go(mine):
    for n in mine:
        t = time.time()
        if t - start > seconds: break
        try: im, _, taken = newest(cams[n]); todo.put((n, small(im), taken))
        except Exception as e: bad[f"{cams[n]['owner']} {type(e).__name__} {e}"[:90]] += 1
        time.sleep(max(0, 1.1 - time.time() + t))
def raw(which, parts):
    eye, session = EYES[which], look.eyes[which]
    x = ((parts - np.float32(eye["mean"])) / np.float32(eye["spread"])).transpose(0, 3, 1, 2)
    f = session.run([eye["output"]], {session.get_inputs()[0].name: x})[0]
    return np.concatenate([f[:, 0], f[:, 1:].mean(1)], 1) if f.ndim == 3 else f
def form(f): f = f / np.linalg.norm(f, axis=1, keepdims=True); return np.concatenate([f[0], f[1:].mean(0)])
T = [threading.Thread(target=go, args=(v,)) for v in own.values()]; [t.start() for t in T]
got = []
while any(t.is_alive() for t in T) or not todo.empty():
    try: n, im, taken = todo.get(timeout=1)
    except queue.Empty: continue
    parts = look.parts(im); a, b = raw(0, parts), raw(1, parts); p = shares(look.head, 1, form(a))
    if not plain(p): p = shares(look.head, 2, np.concatenate([form(a), form(b)]))
    q = shares(old, 1, form(a))
    if not plain(q): q = shares(old, 2, np.concatenate([form(a), form(b)]))
    was = Look.decide(q, near[n])[0]
    now, sure = Look.decide(p, near[n]); got.append((n, im, taken, a, b, p, now, float(sure), was))
print(len(got), dict(bad.most_common(8)), f"{time.time() - start:.0f} s")
count = collections.Counter((cams[g[0]]["owner"], g[6]) for g in got); print({f"{o} {l}": v for (o, l), v in sorted(count.items())})
count2 = collections.Counter((cams[g[0]]["owner"], g[8]) for g in got); print('before', {f"{o} {l}": v for (o, l), v in sorted(count2.items())}); random.shuffle(got); most = {"s": 120, "w": 60, "d": 80, "?": 50}; took = collections.Counter(); out = []
for g in got:
    hot = g[6] != "s" and g[5][0] >= .15
    k = "olds" if g[8] == "s" and g[6] != "s" else "hot" if hot else g[6]
    if took[k] < (60 if k in ("hot", "olds") else most[g[6]]): took[k] += 1; out.append((g, k))
print(dict(took)); random.shuffle(out)
json.dump({"count": {f"{o} {l}": v for (o, l), v in count.items()}, "all": [(g[0], [round(float(v), 3) for v in g[5]], g[6], g[8]) for g in got]}, open("out/sweep.json", "w"))
for (n, im, taken, a, b, p, now, sure, was), k in out:
    keep.add(n, im, {"clip32q": a, "dinosq": b}, set=tag, why=k, map=letter[n], was=was, now=now, sure=round(sure, 3), p=[round(float(v), 3) for v in p], taken=taken, at=int(time.time()), near=near[n][:3], **{f: cams[n][f] for f in ("owner", "place", "lat", "lng")})
keep.save(); print(len(keep.meta), f"{time.time() - start:.0f} s")
