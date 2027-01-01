"""Teaches the small part that turns the picture model's numbers into an answer, and tests it on cameras it hasn't met.

  pip install scikit-learn
  python cameras/teach.py <folder of pictures> [labels.csv]

labels.csv has the name of each picture, the camera it's from, and what's on the road: s snowy, w wet, d dry,
x can't tell. The archive pictures in it can be fetched from the Iowa Environmental Mesonet. The live pictures that
head.npz also learned from weren't kept, so this makes a slightly different head than the one in this folder.
"""
import csv
import pathlib
import sys

import cv2
import numpy as np
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import GroupKFold

from look import HERE, SURE, Look, shape

LETTERS = "swdx"
CAREFUL = 0.01  # how strongly the weights are held back; small numbers learn less from each picture


def fit(rows, answers):
    center, scale = rows.mean(0), rows.std(0) + 1e-6
    found = LogisticRegression(C=CAREFUL, max_iter=3000, class_weight="balanced").fit((rows - center) / scale, answers)
    return {"center": center, "scale": scale, "weights": found.coef_, "bias": found.intercept_}


def shares(head, rows):
    score = (rows - head["center"]) / head["scale"] @ head["weights"].T + head["bias"]
    share = np.exp(score - score.max(1, keepdims=True))
    return share / share.sum(1, keepdims=True)


def main(folder, labels=HERE / "labels.csv"):
    look, rows, answers, cameras = Look(threads=4), [], [], []
    for line in csv.DictReader(open(labels)):
        path = pathlib.Path(folder) / f"{line['picture']}.jpg"
        if path.exists():
            rows.append(shape(look.see(cv2.imread(str(path)))))
            answers.append(LETTERS.index(line["road"]))
            cameras.append(line["camera"])
    rows, answers = np.stack(rows), np.array(answers)
    guess = np.zeros((len(rows), 4))
    for known, new in GroupKFold(5).split(rows, answers, cameras):
        guess[new] = shares(fit(rows[known], answers[known]), rows[new])
    best, clear = guess[:, :3].argmax(1), answers < 3
    said = (guess[:, :3].max(1) >= SURE) & (guess[:, 3] < guess[:, :3].max(1))
    print(f"{len(rows)} pictures from {len(set(cameras))} cameras, each tested by a head that never met its camera")
    print(f"Of {clear.sum()} clear pictures it answered {(said & clear).sum()}, {np.mean(best[said & clear] == answers[said & clear]):.0%} of those right")
    np.savez(HERE / "head.npz", **{k: v.astype(np.float32) for k, v in fit(rows, answers).items()})


if __name__ == "__main__":
    main(*sys.argv[1:])
