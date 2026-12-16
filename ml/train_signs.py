"""Train a class hand-sign classifier (Summoner or Enchanter) from real tracked hands.

Usage:
  .venv/Scripts/python train_signs.py --cls summoner
  .venv/Scripts/python train_signs.py --cls enchanter
Env: SIGN_DIMS=2|3, SIGN_OUT=path, SIGN_PER=N, SIGN_SEED=N
"""

import argparse
import importlib
import json
import os
from pathlib import Path

import numpy as np
import torch
from scipy.spatial import cKDTree
from torch import nn

import synth_none as sn
import train_letters as tl

CONFIGS = {
    "summoner": dict(mod="synth_summon_signs", out="../apps/web/public/models/summon_signs.json", per=4000, te_per=500, te_tr=400, tilt=50, check_extra="EOYBCLDVWUGX"),
    "enchanter": dict(mod="synth_enchanter_signs", out="../apps/web/public/models/enchanter_signs.json", per=3000, te_per=400, te_tr=300, tilt=45, check_letters="FWDLUVBSOYIEA"),
}


def feats(P):
    return np.array([tl.features(p) for p in P], np.float32)


def transitions(kind, X, Y, n, none_idx):
    """Half-made hands from the letter model's 'none' set, minus any that sit among our signs."""
    P = np.load("data/none/none.npz")[kind]
    P = P[np.random.default_rng(0).permutation(len(P))[: n * 2]]
    P = np.array([(p - p[0]) / (np.linalg.norm(p[9, :2] - p[0, :2]) or 1.0) for p in P], np.float32)
    F, S = feats(P), feats(X[Y != none_idx])
    mu, sd = S.mean(0), S.std(0) + 1e-6
    tree = cKDTree((S - mu) / sd)
    near = np.percentile(tree.query((S[::7] - mu) / sd, k=2)[0][:, 1], 95)
    return P[tree.query((F - mu) / sd)[0] > near * 1.8][:n]


def messy(p, tilt):
    a = np.radians(tl.rng.uniform(-tilt, tilt))
    return sn.rot_z(tl.augment(p), a) + tl.rng.normal(0, 0.015, p.shape)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--cls", choices=CONFIGS.keys(), required=True)
    args = ap.parse_args()
    cfg = CONFIGS[args.cls]
    synth = importlib.import_module(cfg["mod"])
    LABELS, dataset, pools = synth.LABELS, synth.dataset, synth.pools

    out = Path(os.environ.get("SIGN_OUT", cfg["out"]))
    dims = tl.DIMS = int(os.environ.get("SIGN_DIMS", 2))
    none_min = 0.8
    per_tr = int(os.environ.get("SIGN_PER", cfg["per"]))
    none_idx = LABELS.index("none")
    dev = "cuda" if torch.cuda.is_available() else "cpu"
    torch.manual_seed(int(os.environ.get("SIGN_SEED", 0)))
    tl.STRETCH_AUG = 0.3

    print(f"[{args.cls}] device", dev, "dims", dims, flush=True)
    sets = {}
    for name, held, per, n in (("train", False, per_tr, per_tr), ("test", True, cfg["te_per"], cfg["te_tr"])):
        X, Y = dataset(held, per, 2 if held else 1)
        T = transitions(name, X, Y, n, none_idx)
        print(name, "transitions kept", len(T), flush=True)
        sets[name] = np.concatenate([X, T]).astype(np.float32), np.concatenate([Y, np.full(len(T), none_idx)])
    (Xtr, Ytr), (Xte, Yte) = sets["train"], sets["test"]
    both = np.concatenate([Xtr, Xtr * np.array([-1, 1, 1], np.float32)])
    F = np.concatenate([feats(both)] + [feats([messy(p, cfg["tilt"]) for p in both]) for _ in range(2)])
    x, y = torch.tensor(F, device=dev), torch.tensor(np.tile(Ytr, 6), dtype=torch.long, device=dev)
    net = nn.Sequential(
        nn.Linear(F.shape[1], 192), nn.ReLU(), nn.Dropout(0.15),
        nn.Linear(192, 96), nn.ReLU(), nn.Dropout(0.1),
        nn.Linear(96, len(LABELS)),
    ).to(dev)
    weight = torch.tensor([1.0] * none_idx + [0.5], device=dev)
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
        if not len(P):
            return
        with torch.no_grad():
            p = net(torch.tensor(feats(P), device=dev)).softmax(1).cpu().numpy()
        sure = np.where(p.max(1) >= 0.75, p.argmax(1), len(LABELS))
        share = np.bincount(sure, minlength=len(LABELS) + 1) / len(P)
        print(f"{name:8s}", " ".join(f"{v:7.1%}" for v in share))

    print("\nunseen signers. columns:", *LABELS, "unsure")
    for i, l in enumerate(LABELS):
        row(l, Xte[Yte == i])
        row("  messy", [messy(p, cfg["tilt"]) for p in Xte[Yte == i]])
    held = pools(True)
    letters = cfg.get("check_letters") or (getattr(synth, "FISTS", "") + cfg.get("check_extra", ""))
    print("their real letters, untouched")
    for c in letters:
        row(c, [p for g in held for p in g.get(c, [])])

    lin = [m for m in net if isinstance(m, nn.Linear)]
    layers = [{
        "inputs": m.in_features, "outputs": m.out_features,
        "activation": "softmax" if m is lin[-1] else "relu",
        "w": [round(float(v), 5) for v in m.weight.detach().cpu().numpy().T.reshape(-1)],
        "b": [round(float(v), 5) for v in m.bias.detach().cpu().numpy()],
    } for m in lin]
    out.write_text(json.dumps({"labels": LABELS, "noneMin": none_min, "dims": dims, "pairs": tl.PAIRS, "layers": layers}))
    print("wrote", out)


if __name__ == "__main__":
    main()
