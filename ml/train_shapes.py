"""Train a spell-shape MLP for Elementalist, Summoner, or Enchanter.

Usage:
  .venv/Scripts/python train_shapes.py                  # elementalist (default)
  .venv/Scripts/python train_shapes.py --cls summoner
  .venv/Scripts/python train_shapes.py --cls enchanter
Env: SHAPES_OUT overrides the output JSON path.
"""

import argparse
import importlib
import json
import os
from pathlib import Path

import numpy as np
import torch
from sklearn.metrics import classification_report, confusion_matrix
from torch import nn

CONFIGS = {
    "elementalist": dict(mod="synth_shapes", out="../apps/web/public/models/shapes.json", h1=192, h2=96, epochs=60, n_tr=5000, n_te=400, none_mult=5, real=True),
    "summoner": dict(mod="synth_summon_shapes", out="../apps/web/public/models/summon_shapes.json", h1=128, h2=64, epochs=50, n_tr=2500, n_te=300, none_mult=4, real=False),
    "enchanter": dict(mod="synth_enchanter_shapes", out="../apps/web/public/models/enchanter_shapes.json", h1=128, h2=64, epochs=50, n_tr=2500, n_te=300, none_mult=5, real=False),
}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--cls", choices=CONFIGS.keys(), default="elementalist")
    args = ap.parse_args()
    cfg = CONFIGS[args.cls]
    synth = importlib.import_module(cfg["mod"])
    CLASSES, N_FEATURES, dataset = synth.CLASSES, synth.N_FEATURES, synth.dataset

    out = Path(os.environ.get("SHAPES_OUT", cfg["out"]))
    torch.manual_seed(0)
    dev = torch.device("cuda" if torch.cuda.is_available() else "cpu")
    print(f"[{args.cls}] device:", dev, flush=True)

    print("generating...", flush=True)
    tr_kw = dict(seed=1, none_mult=cfg["none_mult"], **({"real": True} if cfg["real"] else {}))
    Xtr, Ytr = dataset(cfg["n_tr"], **tr_kw)
    Xte, Yte = dataset(cfg["n_te"], seed=999, none_mult=cfg["none_mult"])
    print(Xtr.shape, Xte.shape, flush=True)

    model = nn.Sequential(
        nn.Linear(N_FEATURES, cfg["h1"]), nn.ReLU(), nn.Dropout(0.2),
        nn.Linear(cfg["h1"], cfg["h2"]), nn.ReLU(), nn.Dropout(0.1),
        nn.Linear(cfg["h2"], len(CLASSES)),
    ).to(dev)
    xt, yt = torch.tensor(Xtr, device=dev), torch.tensor(Ytr, dtype=torch.long, device=dev)
    xte = torch.tensor(Xte, device=dev)
    counts = np.bincount(Ytr, minlength=len(CLASSES))
    lossf = nn.CrossEntropyLoss(weight=torch.tensor(counts.sum() / counts / len(CLASSES), dtype=torch.float32, device=dev))
    opt = torch.optim.Adam(model.parameters(), 1e-3, weight_decay=1e-5)
    sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, cfg["epochs"])
    for ep in range(cfg["epochs"]):
        model.train()
        perm = torch.randperm(len(xt), device=dev)
        for i in range(0, len(xt), 256):
            b = perm[i:i + 256]
            opt.zero_grad()
            lossf(model(xt[b]), yt[b]).backward()
            opt.step()
        sched.step()
        if ep % 10 == 9:
            model.eval()
            with torch.no_grad():
                acc = (model(xte).argmax(1).cpu().numpy() == Yte).mean()
            print(f"epoch {ep + 1}: test acc {acc:.3f}", flush=True)

    model.eval()
    with torch.no_grad():
        pred = model(xte).argmax(1).cpu().numpy()
    print(classification_report(Yte, pred, target_names=CLASSES, digits=3))
    print("confusion (rows = true):", CLASSES)
    print(confusion_matrix(Yte, pred))

    lin = [m for m in model if isinstance(m, nn.Linear)]
    layers = [{
        "inputs": int(m.weight.shape[1]), "outputs": int(m.weight.shape[0]),
        "activation": "softmax" if i == len(lin) - 1 else "relu",
        "w": [round(float(v), 5) for v in m.weight.detach().cpu().numpy().T.reshape(-1)],
        "b": [round(float(v), 5) for v in m.bias.detach().cpu().numpy()],
    } for i, m in enumerate(lin)]
    out.write_text(json.dumps({"labels": CLASSES, "layers": layers}))
    print("wrote", out, flush=True)


if __name__ == "__main__":
    main()
