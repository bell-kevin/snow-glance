"""Says what's on the road in one picture: snow, water, nothing, or "can't tell".

An open picture model (eyes.json has its address, license and fingerprint) turns a picture into numbers. A small
part of our own (head.npz, taught by teach.py) turns those into four shares that add up to one.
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
SURE = 0.55  # a smaller share than this is too close to call


def eyes():
    """The picture model, fetched once and checked, so nobody can swap it."""
    path = pathlib.Path("eyes") / EYES["file"]
    if not path.exists():
        path.parent.mkdir(exist_ok=True)
        with urllib.request.urlopen(EYES["url"], timeout=120) as answer:
            path.write_bytes(answer.read())
    if hashlib.sha256(path.read_bytes()).hexdigest() != EYES["sha256"]:
        path.unlink()
        raise SystemExit("The picture model isn't the one we tested.")
    return path


def views(seen):
    """The whole picture, squeezed to a square, and its two ends at their real shape."""
    high, wide = seen.shape[:2]
    side = min(high, wide)
    parts = [seen, seen[:, :side], seen[:, wide - side:]] if wide >= high else [seen, seen[:side], seen[high - side:]]
    return [cv2.resize(p, (EYES["size"], EYES["size"]), interpolation=cv2.INTER_AREA if min(p.shape[:2]) > EYES["size"] else cv2.INTER_LINEAR) for p in parts]


def small(seen, wide=720):
    """As the pictures were when it was taught."""
    return seen if seen.shape[1] <= wide else cv2.resize(seen, (wide, round(seen.shape[0] * wide / seen.shape[1])), interpolation=cv2.INTER_AREA)


def shape(found):
    """One row of numbers for a picture: the whole of it, and its two ends together."""
    found = found / np.linalg.norm(found, axis=1, keepdims=True)
    return np.concatenate([found[0], found[1:].mean(0)])


class Look:
    WARM = 2.0  # degrees C at the coldest of the closest stations: above this, snow on a road gets less and less likely

    def __init__(self, threads=2):
        options = onnxruntime.SessionOptions()
        options.intra_op_num_threads = threads
        self.eyes = onnxruntime.InferenceSession(str(eyes()), options, providers=["CPUExecutionProvider"])
        self.takes = self.eyes.get_inputs()[0].name
        self.gives = [EYES["output"]]
        self.mean, self.spread = (np.float32(EYES[k]) for k in ("mean", "spread"))
        self.head = dict(np.load(HERE / "head.npz"))

    def see(self, seen):
        """What the picture model makes of the views of one picture."""
        parts = np.stack([cv2.cvtColor(v, cv2.COLOR_BGR2RGB) for v in views(small(seen))]).astype(np.float32) / 255
        found = self.eyes.run(self.gives, {self.takes: ((parts - self.mean) / self.spread).transpose(0, 3, 1, 2)})[0]
        return found if found.ndim == 2 else np.concatenate([found[:, 0], found[:, 1:].mean(1)], 1)

    def __call__(self, seen):
        """Four shares that add up to one: snowy, wet, dry, can't tell."""
        row = (shape(self.see(seen)) - self.head["center"]) / self.head["scale"]
        score = self.head["weights"] @ row + self.head["bias"]
        share = np.exp(score - score.max())
        return share / share.sum()

    @staticmethod
    def decide(p, near=()):
        """One letter (s snowy, w wet, d dry, ? can't tell) and how sure it is."""
        p = [float(v) for v in p]
        if near and (warm := min(c for _, c, _, _ in near) - Look.WARM) > 0 and p[0] < 1:
            odds = p[0] / (1 - p[0]) * math.exp(-warm / 2)
            p = [odds / (1 + odds), p[1], p[2], p[3] + p[0] - odds / (1 + odds)]  # what it loses becomes doubt
        best = max(range(3), key=lambda i: p[i])
        if p[3] >= p[best] or p[best] < SURE:
            return "?", max(p[3], 1 - p[best])
        return "swd"[best], p[best]
