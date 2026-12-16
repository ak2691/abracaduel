"""Synthetic finger-drawn Summoner spell shapes (one stroke each) + 1-feature-off hard negatives.

Classes:
  none      near-misses (wrong count, upside-down, rounded, incomplete) and scribbles
  h         Heavy Wand (reuses H)
  fangs     Wolf: twin fangs (sharp 4-line W)
  wings     Dragon: open wings (sharp 4-line M)
  diamond   Golem: 4-line diamond (tilted 45 deg, distinct from upright square)
  bowtie    Fairy: sideways hourglass (4-line bowtie)
  zed       Raven: a Z, either way round (the camera's picture is mirrored). Was a V with a flick up the middle:
            its guide and its data drew the flick differently, so real ones failed (Dec 14).

Reuses features() and N_FEATURES from synth_shapes.py so apps/web/src/shapes.ts runs it directly.
"""

import numpy as np
from scipy.ndimage import gaussian_filter1d
from synth_shapes import N_FEATURES, features

CLASSES = ["none", "h", "fangs", "wings", "diamond", "bowtie", "zed"]


def _poly(pts, rng, n_per_seg=18, wobble=0.018):
    """A hand-drawn version of the lines: corners off their spots, bowed lines, rounded corners, wide or narrow."""
    pts = np.asarray(pts, float)
    loose = rng.uniform(0, 1.4)
    if len(pts) < 12:
        pts = pts + rng.normal(0, 0.035 * loose, pts.shape)
    out = []
    for a, b in zip(pts[:-1], pts[1:]):
        t = np.linspace(0, 1, n_per_seg, endpoint=False)[:, None]
        seg = a + (b - a) * t
        perp = np.array([-(b[1] - a[1]), b[0] - a[0]])
        bow = rng.normal(0, wobble + 0.03 * loose) * np.sin(np.pi * t)
        out.append(seg + bow * perp + rng.normal(0, 0.006, seg.shape))
    out.append(pts[-1:])
    p = np.vstack(out)
    p = gaussian_filter1d(p, 0.2 + loose, axis=0, mode="nearest")
    p[:, 0] *= np.exp(rng.uniform(-0.45, 0.55))
    ang = np.radians(rng.uniform(-12, 12))
    c, s = np.cos(ang), np.sin(ang)
    p = p @ np.array([[c, -s], [s, c]]).T
    if rng.random() < 0.5:
        p = p[::-1]
    return p


def gen_h(rng):
    w = rng.uniform(0.55, 0.9)
    mid = rng.uniform(0.42, 0.58)
    return _poly([[0, 0], [0, 1], [0, mid], [w, mid], [w, 0], [w, 1]], rng)


def gen_fangs(rng):
    # Sharp 4-line W
    mid_y = rng.uniform(0.08, 0.35)
    return _poly([[0, 0], [0.25, 1], [0.5, mid_y], [0.75, 1], [1, 0]], rng)


def gen_wings(rng):
    # Sharp 4-line M
    mid_y = rng.uniform(0.55, 0.85)
    return _poly([[0, 1], [0.25, 0], [0.5, mid_y], [0.75, 0], [1, 1]], rng)


def gen_diamond(rng):
    pts = [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5], [0.5, 0]]
    k = rng.integers(4)
    pts = pts[k:4] + pts[:k + 1]
    return _poly(pts, rng)


def gen_bowtie(rng):
    # Sideways hourglass: left-top -> right-bot -> right-top -> left-bot -> left-top
    pts = [[0, 0.1], [1, 0.9], [1, 0.1], [0, 0.9], [0, 0.1]]
    return _poly(pts, rng)


def gen_zed(rng):
    a, b = rng.uniform(-0.12, 0.12, 2)  # the top and bottom lines rarely end level
    pts = np.array([[0, a], [1, 0], [0, 1], [1, 1 + b]], float)
    pts[0, 0] += rng.uniform(-0.1, 0.3)  # ...or reach as far as the slash
    pts[3, 0] += rng.uniform(-0.3, 0.1)
    if rng.random() < 0.5:
        pts[:, 0] = 1 - pts[:, 0]
    return _poly(pts, rng)


def gen_none(rng):
    kind = rng.integers(13)
    if kind == 0:  # Upright square (near-miss for diamond)
        return _poly([[0, 0], [1, 0], [1, 1], [0, 1], [0, 0]], rng)
    if kind == 1:  # Circle / oval (near-miss for diamond)
        t = np.linspace(0, 2 * np.pi, 64)
        return _poly(np.stack([np.cos(t), np.sin(t)], 1), rng, n_per_seg=2, wobble=0.01)
    if kind == 2:  # Upright hourglass (near-miss for bowtie)
        return _poly([[0.1, 0], [0.9, 0], [0.1, 1], [0.9, 1], [0.1, 0]], rng)
    if kind == 3:  # Plain V without flick or upside-down ^ (near-miss for zed)
        pts = [[0, 0], [0.5, 1], [1, 0]] if rng.random() < 0.5 else [[0, 1], [0.5, 0], [1, 1]]
        return _poly(pts, rng)
    if kind == 4:  # Rounded U (near-miss for fangs)
        t = np.linspace(0, np.pi, 40)
        return _poly(np.stack([np.cos(t), np.sin(t)], 1), rng, n_per_seg=2)
    if kind == 5:  # 3+ peaks zigzag (near-miss for fangs / wings)
        xs = np.linspace(0, 1, 7)
        ys = [0 if i % 2 == 0 else 1 for i in range(7)]
        return _poly(np.stack([xs, ys], 1), rng)
    if kind == 6:  # Triangle (near-miss for diamond)
        return _poly([[0.5, 0], [1, 1], [0, 1], [0.5, 0]], rng)
    if kind == 7:  # Unclosed X (near-miss for bowtie)
        return _poly([[0, 0], [1, 1], [0.5, 0.5], [1, 0], [0, 1]], rng)
    if kind == 8:  # Incomplete H (no crossbar or 3 posts)
        return _poly([[0, 0], [0, 1], [1, 1], [1, 0]], rng)
    if kind == 9:  # One line short: 7 (near-miss for zed), or a W, M, diamond or bowtie missing its last line
        pts = [[[0, 0], [1, 0], [0.1, 1]], [[0, 0], [0.25, 1], [0.5, 0.2], [0.75, 1]], [[0, 1], [0.25, 0], [0.5, 0.7], [0.75, 0]],
               [[0.5, 0], [1, 0.5], [0.5, 1], [0, 0.5]], [[0, 0.1], [1, 0.9], [1, 0.1], [0, 0.9]]][rng.integers(5)]
        pts = np.array(pts, float)
        if rng.random() < 0.5:
            pts[:, 0] = 1 - pts[:, 0]
        return _poly(pts, rng)
    if kind == 10:  # One line too many: a zigzag down (near-miss for zed)
        n = rng.integers(5, 8)
        return _poly([[i % 2, (i // 2 + (i % 2) * 0.1) / (n // 2)] for i in range(n)], rng)
    if kind == 11:  # N: a Z on its side (near-miss for zed)
        pts = np.array([[0, 1], [0, 0], [1, 1], [1, 0]], float)
        if rng.random() < 0.5:
            pts[:, 0] = 1 - pts[:, 0]
        return _poly(pts, rng)
    # Random scribble
    pts = np.cumsum(rng.normal(0, 0.3, (rng.integers(5, 10), 2)), axis=0)
    return _poly(pts, rng, n_per_seg=10)


GENS = {
    "none": gen_none,
    "h": gen_h,
    "fangs": gen_fangs,
    "wings": gen_wings,
    "diamond": gen_diamond,
    "bowtie": gen_bowtie,
    "zed": gen_zed,
}


def dataset(per_class=2500, seed=1, none_mult=4):
    rng = np.random.default_rng(seed)
    X, Y = [], []
    for idx, cls in enumerate(CLASSES):
        n = per_class * none_mult if cls == "none" else per_class
        gen = GENS[cls]
        for _ in range(n):
            X.append(features(gen(rng)))
            Y.append(idx)
    return np.asarray(X, np.float32), np.asarray(Y, np.int64)
