"""Says what's on the road in one picture: snow, water, nothing, or "can't tell".

Two open picture models (eyes.json has their addresses, licenses and fingerprints) turn a picture into numbers. A small
part of our own (head.npz, taught by teach.py) turns those into four shares that add up to one. The second model is only
asked when the first one alone isn't sure that the road is dry or that nothing can be told.
"""
import hashlib
import json
import math
import pathlib
import urllib.request

import cv2
import numpy as np
import onnxruntime

HERE = pathlib.Path(__file__).parent
EYES = json.loads((HERE / "eyes.json").read_text())
SIZE = 224  # what both models take
# A smaller share than this is too close to call: snowy, wet, dry. Most roads are dry at any moment, so a false alarm
# is likelier than a miss, and it has to be surer before it says snowy or wet.
SURE = (0.7, 0.85, 0.6)
BARE = 0.15  # with a bigger chance of snow than this, it doesn't call a road dry
PLAIN = 0.8  # the first model alone settles it from here on, if it isn't about snow or water


def fetched(eye):
    """One of the picture models, fetched once and checked, so nobody can swap it."""
    path = pathlib.Path("eyes") / eye["file"]
    if not path.exists():
        path.parent.mkdir(exist_ok=True)
        with urllib.request.urlopen(eye["url"], timeout=120) as answer:
            path.write_bytes(answer.read())
    if hashlib.sha256(path.read_bytes()).hexdigest() != eye["sha256"]:
        path.unlink()
        raise SystemExit(f"{eye['name']} isn't the one we tested.")
    return path


def views(seen):
    """The whole picture, squeezed to a square, and its two ends at their real shape."""
    high, wide = seen.shape[:2]
    side = min(high, wide)
    parts = [seen, seen[:, :side], seen[:, wide - side:]] if wide >= high else [seen, seen[:side], seen[high - side:]]
    return [cv2.resize(p, (SIZE, SIZE), interpolation=cv2.INTER_AREA if min(p.shape[:2]) > SIZE else cv2.INTER_LINEAR) for p in parts]


def small(seen, wide=720):
    """As the pictures were when it was taught."""
    return seen if seen.shape[1] <= wide else cv2.resize(seen, (wide, round(seen.shape[0] * wide / seen.shape[1])), interpolation=cv2.INTER_AREA)


def shares(head, which, rows):
    """Four shares that add up to one for each row: snowy, wet, dry, can't tell."""
    score = (rows - head[f"center{which}"]) / head[f"scale{which}"] @ head[f"weights{which}"].T + head[f"bias{which}"]
    share = np.exp(score - score.max(-1, keepdims=True))
    return share / share.sum(-1, keepdims=True)


def plain(share):
    return max(share[2], share[3]) >= PLAIN


class Look:
    WARM = 2.0  # degrees C at the coldest of the closest stations: above this, snow on a road gets less and less likely

    def __init__(self, threads=1):
        options = onnxruntime.SessionOptions()
        options.intra_op_num_threads = threads
        self.eyes = [onnxruntime.InferenceSession(str(fetched(eye)), options, providers=["CPUExecutionProvider"]) for eye in EYES]
        self.head = dict(np.load(HERE / "head.npz"))

    def see(self, which, parts):
        """One row of numbers for a picture: what one model makes of the whole of it, and of its two ends together."""
        eye, session = EYES[which], self.eyes[which]
        x = ((parts - np.float32(eye["mean"])) / np.float32(eye["spread"])).transpose(0, 3, 1, 2)
        found = session.run([eye["output"]], {session.get_inputs()[0].name: x})[0]
        if found.ndim == 3:
            found = np.concatenate([found[:, 0], found[:, 1:].mean(1)], 1)
        found = found / np.linalg.norm(found, axis=1, keepdims=True)
        return np.concatenate([found[0], found[1:].mean(0)])

    @staticmethod
    def parts(seen):
        return np.stack([cv2.cvtColor(v, cv2.COLOR_BGR2RGB) for v in views(small(seen))]).astype(np.float32) / 255

    def __call__(self, seen):
        """Four shares that add up to one: snowy, wet, dry, can't tell."""
        parts = self.parts(seen)
        first = self.see(0, parts)
        share = shares(self.head, 1, first)
        if plain(share):
            return share
        return shares(self.head, 2, np.concatenate([first, self.see(1, parts)]))

    @staticmethod
    def decide(p, near=()):
        """One letter (s snowy, w wet, d dry, ? can't tell) and how sure it is."""
        p = [float(v) for v in p]
        if near and (warm := min(c for _, c, _, _ in near) - Look.WARM) > 0 and p[0] < 1:
            odds = p[0] / (1 - p[0]) * math.exp(-warm / 2)
            p = [odds / (1 + odds), p[1], p[2], p[3] + p[0] - odds / (1 + odds)]  # what it loses becomes doubt
        best = max(range(3), key=lambda i: p[i])
        if p[3] >= p[best] or p[best] < SURE[best] or (best == 2 and p[0] > BARE):
            return "?", max(p[3], 1 - p[best])
        return "swd"[best], p[best]
