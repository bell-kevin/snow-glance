"""What each model makes of the pictures in out/, for as long as there's time."""
import json, sys, time
from common import *
eyes = Eyes(sys.argv[2].split(",") if len(sys.argv) > 2 else None); end = time.time() + float(sys.argv[1]) * 60
meta = json.load(open("out/meta.json")); f = {}; names = []
for m in meta:
    if time.time() > end: break
    for n, v in eyes(cv2.imread(f"out/pic/{m['name']}.jpg")).items(): f.setdefault(n, []).append(v)
    names.append(m["name"])
import os; os.makedirs("feat", exist_ok=True)
np.savez_compressed("feat/feats.npz", names=np.array(names), **{n: np.stack(v).astype(np.float16) for n, v in f.items()})
print(len(names), "of", len(meta), {k: round(v / max(1, len(names)) / 3 * 1000, 1) for k, v in eyes.t.items()}, "ms per view")
