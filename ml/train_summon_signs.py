"""Train the Summoner hand-sign classifier (data: synth_summon_signs.py, from real tracked hands).

The test set is made only from signers the model never trains on. Also scored: their real fists, O and Y, untouched.
Usage:  .venv/Scripts/python train_summon_signs.py      (SIGN_DIMS=3 also uses depth; SIGN_OUT=path to write elsewhere)
Output: ../apps/web/public/models/summon_signs.json
"""

import json
import os
from pathlib import Path

import numpy as np
import torch
from scipy.spatial import cKDTree
from torch import nn

import synth_none as sn
import train_letters as tl
from synth_summon_signs import FISTS, LABELS, dataset, pools

OUT = Path(os.environ.get("SIGN_OUT", "../apps/web/public/models/summon_signs.json"))
# No depth: the tracker's depth is a guess, and a live webcam's is on another scale (Recognition.md).
DIMS = tl.DIMS = int(os.environ.get("SIGN_DIMS", 2))
NONE_MIN = 0.8  # "none" wins only when this sure; otherwise the best sign is reported, with its (lower) probability
PER = int(os.environ.get("SIGN_PER", 4000))
NONE = LABELS.index("none")
dev = "cuda" if torch.cuda.is_available() else "cpu"
torch.manual_seed(int(os.environ.get("SIGN_SEED", 0)))
tl.STRETCH_AUG = 0.3  # wide and narrow palms, for every sign


def feats(P):
    return np.array([tl.features(p) for p in P], np.float32)


def transitions(kind, X, Y, n):
    """Half-made hands from the letter model's "none" set, minus any that sit among our signs."""
    P = np.load("data/none/none.npz")[kind]
    P = P[np.random.default_rng(0).permutation(len(P))[: n * 2]]
    P = np.array([(p - p[0]) / (np.linalg.norm(p[9, :2] - p[0, :2]) or 1.0) for p in P], np.float32)
    F, S = feats(P), feats(X[Y != NONE])
    mu, sd = S.mean(0), S.std(0) + 1e-6
    tree = cKDTree((S - mu) / sd)
    near = np.percentile(tree.query((S[::7] - mu) / sd, k=2)[0][:, 1], 95)
    return P[tree.query((F - mu) / sd)[0] > near * 1.8][:n]


def messy(p, tilt=50):
    """The letter model's jitter, plus a tilted wrist. Well past the 30 degrees a quick throw asks for: at 32, some
    people's fairy read as "none" from 40."""
    a = np.radians(tl.rng.uniform(-tilt, tilt))
    return sn.rot_z(tl.augment(p), a) + tl.rng.normal(0, 0.015, p.shape)


def main():
    print("device", dev, "dims", DIMS, flush=True)
    sets = {}
    for name, held, per, n in (("train", False, PER, PER), ("test", True, 500, 400)):
        X, Y = dataset(held, per, 2 if held else 1)
        T = transitions(name, X, Y, n)
        print(name, "transitions kept", len(T), flush=True)
        sets[name] = np.concatenate([X, T]).astype(np.float32), np.concatenate([Y, np.full(len(T), NONE)])
    (Xtr, Ytr), (Xte, Yte) = sets["train"], sets["test"]
    # Every hand both ways round: with right-handed drawing it's the left hand that signs.
    both = np.concatenate([Xtr, Xtr * np.array([-1, 1, 1], np.float32)])
    F = np.concatenate([feats(both)] + [feats([messy(p) for p in both]) for _ in range(2)])
    x, y = torch.tensor(F, device=dev), torch.tensor(np.tile(Ytr, 6), dtype=torch.long, device=dev)
    net = nn.Sequential(nn.Linear(F.shape[1], 192), nn.ReLU(), nn.Dropout(0.15), nn.Linear(192, 96), nn.ReLU(),
                        nn.Dropout(0.1), nn.Linear(96, len(LABELS))).to(dev)
    weight = torch.tensor([1.0] * NONE + [0.5], device=dev)  # none has several times the rows
    loss = nn.CrossEntropyLoss(weight=weight, label_smoothing=0.02)
    opt = torch.optim.AdamW(net.parameters(), 1e-3, weight_decay=1e-3)
    epochs = 60
    sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, epochs)
    for _ in range(epochs):
        net.train()
        for b in torch.randperm(len(x), device=dev).split(512):
            opt.zero_grad()
            loss(net(x[b]), y[b]).backward()
            opt.step()
        sched.step()
    net.eval()

    def row(name, P):
        with torch.no_grad():
            p = net(torch.tensor(feats(P), device=dev)).softmax(1).cpu().numpy()
        sure = np.where(p.max(1) >= 0.75, p.argmax(1), len(LABELS))  # what the game acts on (CHARGE_PROB)
        share = np.bincount(sure, minlength=len(LABELS) + 1) / len(P)
        print(f"{name:8s}", " ".join(f"{v:7.1%}" for v in share))

    print("\nunseen signers. columns:", *LABELS, "unsure")
    for i, l in enumerate(LABELS):
        row(l, Xte[Yte == i])
        row("  messy", [messy(p) for p in Xte[Yte == i]])
    held = pools(True)
    print("their real letters, untouched")
    for c in FISTS + "EOYBCLDVWUGX":
        row(c, [p for g in held for p in g.get(c, [])])

    lin = [m for m in net if isinstance(m, nn.Linear)]
    layers = [{"inputs": m.in_features, "outputs": m.out_features, "activation": "softmax" if m is lin[-1] else "relu",
               "w": [round(float(v), 5) for v in m.weight.detach().cpu().numpy().T.reshape(-1)],
               "b": [round(float(v), 5) for v in m.bias.detach().cpu().numpy()]} for m in lin]
    OUT.write_text(json.dumps({"labels": LABELS, "noneMin": NONE_MIN, "dims": DIMS, "pairs": tl.PAIRS, "layers": layers}))
    print("wrote", OUT)


if __name__ == "__main__":
    main()
