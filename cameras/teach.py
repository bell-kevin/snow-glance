"""Teaches the small part that turns the picture models' numbers into an answer, and tests it on cameras it hasn't met.

  pip install scikit-learn
  python cameras/teach.py <folder of pictures> [labels.csv]

labels.csv has the name of each picture, the camera it's from, and what's on the road: s snowy, w wet, d dry,
x can't tell. The names that start with IDOT are from the Iowa Environmental Mesonet's archive, and those that start
with ny- from the New York set (README.md links both). The others were live pictures and weren't kept, so this
makes a slightly different head than the one in this folder.
"""
import csv
import pathlib
import sys

import cv2
import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import GroupKFold

from look import HERE, Look, plain, shares

LETTERS = "swdx"
CAREFUL = {1: 0.005, 2: 0.003}  # how strongly the weights are held back; small numbers learn less from each picture


def fit(which, rows, answers):
    center, scale = rows.mean(0), rows.std(0) + 1e-6
    found = LogisticRegression(C=CAREFUL[which], max_iter=3000, class_weight="balanced").fit((rows - center) / scale, answers)
    return {f"center{which}": center, f"scale{which}": scale, f"weights{which}": found.coef_, f"bias{which}": found.intercept_}


def main(folder, labels=HERE / "labels.csv"):
    look, first, both, answers, cameras = Look(threads=4), [], [], [], []
    for line in csv.DictReader(open(labels)):
        path = pathlib.Path(folder) / f"{line['picture']}.jpg"
        if path.exists():
            parts = look.parts(cv2.imread(str(path)))
            first.append(look.see(0, parts))
            both.append(np.concatenate([first[-1], look.see(1, parts)]))
            answers.append(LETTERS.index(line["road"]))
            cameras.append(line["camera"])
    first, both, answers = np.stack(first), np.stack(both), np.array(answers)
    guess = np.zeros((len(answers), 4))
    for known, new in GroupKFold(5).split(first, answers, cameras):
        one = shares(fit(1, first[known], answers[known]), 1, first[new])
        two = shares(fit(2, both[known], answers[known]), 2, both[new])
        guess[new] = np.where([[plain(p)] for p in one], one, two)
    best, clear = np.array(["swd?".index(Look.decide(p)[0]) for p in guess]), answers < 3
    said, snow = best < 3, best == 0
    print(f"{len(answers)} pictures from {len(set(cameras))} cameras, each tested by a head that never met its camera")
    print(f"Of {clear.sum()} clear pictures it answered {(said & clear).sum()}, {np.mean(best[said & clear] == answers[said & clear]):.0%} of those right")
    print(f"Of {(~clear).sum()} unclear ones it answered {(said & ~clear).sum()}")
    print(f"It said snowy {snow.sum()} times, {(snow & (answers == 0)).sum()} of them right, out of {(answers == 0).sum()} snowy roads")
    np.savez(HERE / "head.npz", **{k: v.astype(np.float32) for k, v in {**fit(1, first, answers), **fit(2, both, answers)}.items()})


if __name__ == "__main__":
    main(*sys.argv[1:])
