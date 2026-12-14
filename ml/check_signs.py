"""Check a Summoner sign model before shipping it (why each check exists: ../Training Hand Models.md).

Usage:  .venv/Scripts/python check_signs.py [model.json] [label=photo.png ...]
Each photo shows one hand making that sign. Use photos BEFORE making data for a new sign, too.
Prints:  each photo's score, as either hand; each sign with a tilted wrist; an open 5 (must never read as a sign).
Output:  preview/signs.png, the training hands next to the tracked photos. They should look alike.
"""

import mediapipe as mp  # before the rest: the other order can fail to load on Windows
from mediapipe.tasks.python import BaseOptions
from mediapipe.tasks.python.vision import HandLandmarker, HandLandmarkerOptions, RunningMode

import json
import sys

import matplotlib
import numpy as np
from PIL import Image, ImageOps

import synth_none as sn
import synth_summon_signs as sg
import train_letters as tl

matplotlib.use("Agg")
import matplotlib.pyplot as plt

SURE = 0.75  # CHARGE_PROB in the game
BONES = [[0, 1, 2, 3, 4], [0, 5, 6, 7, 8], [9, 10, 11, 12], [13, 14, 15, 16], [0, 17, 18, 19, 20], [5, 9, 13, 17]]


def track(path):
    """The photo's hand as the app sees it: true proportions, wrist at 0, palm = 1. None if no hand is found."""
    im = Image.open(path).convert("RGB")
    im = ImageOps.expand(im, border=int(max(im.size) * 0.3), fill=(0, 0, 0))  # tight crops lose the hand
    opt = HandLandmarkerOptions(base_options=BaseOptions(model_asset_path="data/hand_landmarker.task"),
                                running_mode=RunningMode.IMAGE, num_hands=1, min_hand_detection_confidence=0.3)
    with HandLandmarker.create_from_options(opt) as d:
        r = d.detect(mp.Image(image_format=mp.ImageFormat.SRGB, data=np.array(im)))
    if not r.hand_landmarks:
        return None
    k = im.width / im.height
    p = np.array([[q.x * k, q.y, q.z * k] for q in r.hand_landmarks[0]])
    return (p - p[0]) / np.linalg.norm(p[9, :2] - p[0, :2])


def probs(model, hands):
    x = np.array([tl.features(p) for p in hands])
    for q in model["layers"]:
        x = x @ np.array(q["w"]).reshape(q["inputs"], q["outputs"]) + np.array(q["b"])
        if q["activation"] == "relu":
            x = np.maximum(x, 0)
    e = np.exp(x - x.max(1, keepdims=True))
    return e / e.sum(1, keepdims=True)


def main():
    args = sys.argv[1:]
    path = next((a for a in args if a.endswith(".json")), "../apps/web/public/models/summon_signs.json")
    photos = dict(a.split("=", 1) for a in args if "=" in a)
    with open(path) as f:
        model = json.load(f)
    tl.DIMS = model.get("dims", 3)
    labels = model["labels"]
    maker = sg.Maker(sg.pools(True), 9)  # signers the model never trained on
    seen = {}
    for label, f in photos.items():
        p = seen[label] = track(f)
        if p is None:
            print(f"photo {label}: no hand found")
            continue
        for hand, q in (("as shown", p), ("mirrored", p * [-1, 1, 1])):
            s = probs(model, [q])[0]
            print(f"photo {label} {hand}: reads {labels[s.argmax()]} {s.max():.0%}", "" if s.max() >= SURE else "(too unsure to count)")

    made = {l: [maker.make(l) for _ in range(300)] for l in sg.LABELS}
    print("\nread right, by wrist tilt")
    for l in labels:
        cells = []
        for a in (0, -25, 25, -40, 40):
            s = probs(model, [sn.rot_z(p, np.radians(a)) for p in made[l]])
            cells.append(f"{a:+d} {(s[:, labels.index(l)] >= SURE).mean():.0%}")
        print(f"  {l:8s}", "  ".join(cells))
    five = [sn.open5(maker.pick(g, "B"), g["L"]) for g in maker.pools for _ in range(200)]
    s = probs(model, five)
    print("open 5 read as a sign:", "  ".join(f"{l} {(s[:, i] >= SURE).mean():.1%}" for i, l in enumerate(labels) if l != "none"))

    _, ax = plt.subplots(len(labels), 9, figsize=(18, 2 * len(labels)))
    for i, l in enumerate(labels):
        for j in range(9):
            a = ax[i, j]
            a.set(aspect="equal", xlim=(-1.5, 1.5), ylim=(0.2, -2.3))
            a.axis("off")
            p = seen.get(l) if j == 0 else made[l][j]
            if j == 0:
                a.set_title(l + (" (photo)" if p is not None else ""))
            if p is not None:
                for b in BONES:
                    a.plot(p[b, 0], p[b, 1], lw=2)
    plt.tight_layout()
    plt.savefig("preview/signs.png", dpi=60)
    print("wrote preview/signs.png")


if __name__ == "__main__":
    main()
