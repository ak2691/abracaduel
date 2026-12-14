"""Train the Summoner spell-shape network on synthetic drawings (synth_summon_shapes.py).

Model: 662 -> 128 -> 64 -> 7 MLP (same JSON layer format as shapes.json).
Usage:  .venv/Scripts/python train_summon_shapes.py
Output: ../apps/web/public/models/summon_shapes.json
"""

import json
import os
from pathlib import Path

import numpy as np
import torch
from sklearn.metrics import classification_report, confusion_matrix
from torch import nn

from synth_summon_shapes import CLASSES, N_FEATURES, dataset

OUT = Path(os.environ.get("SHAPES_OUT", "../apps/web/public/models/summon_shapes.json"))
torch.manual_seed(0)
dev = torch.device("cuda" if torch.cuda.is_available() else "cpu")
print("device:", dev)

print("generating...")
Xtr, Ytr = dataset(2500, seed=1, none_mult=4)
Xte, Yte = dataset(300, seed=999, none_mult=4)
print(Xtr.shape, Xte.shape)

model = nn.Sequential(
    nn.Linear(N_FEATURES, 128), nn.ReLU(), nn.Dropout(0.2),
    nn.Linear(128, 64), nn.ReLU(), nn.Dropout(0.1),
    nn.Linear(64, len(CLASSES)),
).to(dev)
xt, yt = torch.tensor(Xtr, device=dev), torch.tensor(Ytr, dtype=torch.long, device=dev)
xte = torch.tensor(Xte, device=dev)
counts = np.bincount(Ytr, minlength=len(CLASSES))
lossf = nn.CrossEntropyLoss(weight=torch.tensor(counts.sum() / counts / len(CLASSES), dtype=torch.float32, device=dev))
opt = torch.optim.Adam(model.parameters(), 1e-3, weight_decay=1e-5)
sched = torch.optim.lr_scheduler.CosineAnnealingLR(opt, 50)
for ep in range(50):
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
        print(f"epoch {ep + 1}: test acc {acc:.3f}")

model.eval()
with torch.no_grad():
    pred = model(xte).argmax(1).cpu().numpy()
print(classification_report(Yte, pred, target_names=CLASSES, digits=3))
print("confusion (rows = true):", CLASSES)
print(confusion_matrix(Yte, pred))

layers = []
lin = [m for m in model if isinstance(m, nn.Linear)]
for i, m in enumerate(lin):
    w = m.weight.detach().cpu().numpy().T
    layers.append({
        "inputs": w.shape[0], "outputs": w.shape[1],
        "activation": "softmax" if i == len(lin) - 1 else "relu",
        "w": [round(float(v), 5) for v in w.reshape(-1)],
        "b": [round(float(v), 5) for v in m.bias.detach().cpu().numpy()],
    })
OUT.write_text(json.dumps({"labels": CLASSES, "layers": layers}))
print("wrote", OUT)
