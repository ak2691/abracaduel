"""Synthetic finger-drawn Enchanter spell shapes + explicit near-miss hard negatives.

Classes:
  none             explicit near-misses (missing lines, half-lines, wrong segment counts, tiny stubs, open arcs) + scribbles
  tri_down         Blight: plain inverted triangle, point down (Dec 16: the line through it was dropped)
  arch             Ward: rounded dome arch with a flat bottom base
  fig8             Time: continuous vertical figure-8 (two closed loops)
  spike_bolt       Fury: crisp 3-segment zigzag bolt (either way round for camera mirror)
  closed_moon      Veil: 2-arc closed crescent moon with two sharp tips (either way round)
  pierced_diamond  Verdict: diamond with a full vertical line straight through top-to-bottom

Reuses features() and N_FEATURES from synth_shapes.py so apps/web/src/shapes.ts runs it directly.
"""

import numpy as np
from scipy.ndimage import gaussian_filter1d
from synth_shapes import N_FEATURES, features

CLASSES = ["none", "tri_down", "arch", "fig8", "spike_bolt", "closed_moon", "pierced_diamond"]


def _poly(pts, rng, n_per_seg=14, wobble=0.016, flip_rev=True):
    """Hand-drawn polyline with natural wobble, corner drift, aspect stretch, and ±12° tilt."""
    pts = np.asarray(pts, float)
    loose = rng.uniform(0, 1.2)
    if len(pts) < 10:
        pts = pts + rng.normal(0, 0.025 * loose, pts.shape)
    out = []
    for a, b in zip(pts[:-1], pts[1:]):
        t = np.linspace(0, 1, n_per_seg, endpoint=False)[:, None]
        seg = a + (b - a) * t
        perp = np.array([-(b[1] - a[1]), b[0] - a[0]])
        bow = rng.normal(0, wobble + 0.02 * loose) * np.sin(np.pi * t)
        out.append(seg + bow * perp + rng.normal(0, 0.005, seg.shape))
    out.append(pts[-1:])
    p = np.vstack(out)
    p = gaussian_filter1d(p, 0.2 + 0.8 * loose, axis=0, mode="nearest")
    p[:, 0] *= np.exp(rng.uniform(-0.32, 0.38))
    ang = np.radians(rng.uniform(-12, 12))
    c, s = np.cos(ang), np.sin(ang)
    p = p @ np.array([[c, -s], [s, c]]).T
    if flip_rev and rng.random() < 0.5:
        p = p[::-1]
    return p


def gen_tri_down(rng):
    """Blight: a plain inverted triangle, started from any corner, either way round."""
    c = [[0.0, 0.15], [1.0, 0.15], [0.5, 0.90]]
    k = int(rng.integers(3))
    pts = c[k:] + c[:k]
    return _poly(pts + [pts[0]], rng, n_per_seg=14)


def gen_arch(rng):
    """Ward: rounded dome arch with a flat bottom base."""
    t = np.linspace(np.pi, 0, 28)
    dome = np.stack([0.5 + 0.45 * np.cos(t), 0.45 - 0.40 * np.sin(t)], 1)
    pts = np.vstack([[[0.05, 0.92]], dome, [[0.95, 0.92], [0.05, 0.92]]])
    return _poly(pts, rng, n_per_seg=3, wobble=0.01)


def gen_fig8(rng):
    """Time: continuous vertical figure-8 (two loops)."""
    t = np.linspace(0, 2 * np.pi, 64)
    # Lemniscate-like vertical 8
    x = 0.5 + 0.35 * np.sin(2 * t) * rng.uniform(0.85, 1.15)
    y = 0.5 - 0.42 * np.cos(t)
    pts = np.stack([x, y], 1)
    shift = rng.integers(len(pts))
    pts = np.vstack([pts[shift:], pts[: shift + 1]])
    return _poly(pts, rng, n_per_seg=2, wobble=0.01)


def gen_spike_bolt(rng):
    """Fury: crisp 3-segment zigzag bolt, all 3 segments substantial, either way round."""
    mid_y = rng.uniform(0.42, 0.58)
    pts = np.array([
        [rng.uniform(0.60, 0.80), 0.05],
        [rng.uniform(0.18, 0.36), mid_y],
        [rng.uniform(0.64, 0.82), mid_y + rng.uniform(-0.06, 0.06)],
        [rng.uniform(0.20, 0.40), 0.95],
    ], float)
    if rng.random() < 0.5:
        pts[:, 0] = 1.0 - pts[:, 0]
    return _poly(pts, rng, n_per_seg=16, wobble=0.01)


def gen_closed_moon(rng):
    """Veil: 2-arc closed crescent moon with two sharp tips, either way round."""
    t_out = np.linspace(-0.72 * np.pi, 0.72 * np.pi, 26)
    outer = np.stack([0.55 - 0.45 * np.cos(t_out), 0.5 + 0.45 * np.sin(t_out)], 1)
    # Inner arc connecting the same two tips, bowed inward
    p0, p1 = outer[-1], outer[0]
    t_in = np.linspace(0, 1, 22)
    bow = rng.uniform(0.20, 0.34)
    inner = np.stack([
        p0[0] + (p1[0] - p0[0]) * t_in - bow * np.sin(np.pi * t_in),
        p0[1] + (p1[1] - p0[1]) * t_in,
    ], 1)
    pts = np.vstack([outer, inner])
    if rng.random() < 0.5:
        pts[:, 0] = 1.0 - pts[:, 0]
    return _poly(pts, rng, n_per_seg=2, wobble=0.01)


def gen_pierced_diamond(rng):
    """Verdict: diamond + full vertical line straight through top-to-bottom."""
    over = rng.uniform(0.04, 0.16)
    dia = [[0.5, 0.10], [0.88, 0.50], [0.5, 0.90], [0.12, 0.50], [0.5, 0.10]]
    line = [[0.5, 0.10 - over], [0.5, 0.90 + over]]
    if rng.random() < 0.5:
        pts = dia + line
    else:
        pts = line + dia
    return _poly(pts, rng, n_per_seg=14)


def gen_none(rng):
    """Explicit near-misses and wrong variations marked as none."""
    kind = rng.integers(16)
    if kind == 0:  # Verdict near-miss: plain diamond MISSING vertical line
        return _poly([[0.5, 0.10], [0.88, 0.50], [0.5, 0.90], [0.12, 0.50], [0.5, 0.10]], rng)
    if kind == 1:  # Verdict near-miss: diamond with vertical line only HALFWAY through
        dia = [[0.5, 0.10], [0.88, 0.50], [0.5, 0.90], [0.12, 0.50], [0.5, 0.10]]
        half = rng.uniform(0.35, 0.58)
        line = [[0.5, 0.10], [0.5, half]] if rng.random() < 0.5 else [[0.5, 0.90], [0.5, 1.0 - half]]
        return _poly(dia + line, rng)
    if kind == 2:  # Fury near-miss: only 2 segments (7 or <)
        pts = np.array([[0.7, 0.1], [0.25, 0.5], [0.75, 0.5]], float)
        if rng.random() < 0.5:
            pts[:, 0] = 1.0 - pts[:, 0]
        return _poly(pts, rng)
    if kind == 3:  # Fury near-miss: 4 segments instead of 3
        pts = np.array([[0.7, 0.05], [0.25, 0.30], [0.75, 0.35], [0.25, 0.65], [0.75, 0.95]], float)
        if rng.random() < 0.5:
            pts[:, 0] = 1.0 - pts[:, 0]
        return _poly(pts, rng)
    if kind == 4:  # Fury near-miss: 3 segments but last segment is SUPER SMALL stub
        pts = np.array([[0.7, 0.1], [0.25, 0.5], [0.75, 0.5], [0.68, 0.5 + rng.uniform(0.06, 0.15)]], float)
        if rng.random() < 0.5:
            pts[:, 0] = 1.0 - pts[:, 0]
        return _poly(pts, rng)
    if kind == 5:  # Blight near-miss: an open triangle (last side missing) or the old pierced one (an extra line)
        if rng.random() < 0.5:
            return _poly([[0.0, 0.15], [1.0, 0.15], [0.5, 0.90]], rng)
        return _poly([[0.0, 0.15], [1.0, 0.15], [0.5, 0.90], [0.0, 0.15], [0.5, 0.05], [0.5, 1.0]], rng)
    if kind == 6:  # Blight near-miss: inverted triangle with vertical line only HALFWAY
        tri = [[0.0, 0.15], [1.0, 0.15], [0.5, 0.90], [0.0, 0.15]]
        return _poly(tri + [[0.5, 0.15], [0.5, rng.uniform(0.38, 0.56)]], rng)
    if kind == 7:  # Blight near-miss: upright triangle (wrong orientation)
        return _poly([[0.5, 0.10], [1.0, 0.90], [0.0, 0.90], [0.5, 0.10]], rng)
    if kind == 8:  # Veil near-miss: single OPEN C arc (missing inner closing arc)
        t = np.linspace(-0.72 * np.pi, 0.72 * np.pi, 32)
        pts = np.stack([0.55 - 0.45 * np.cos(t), 0.5 + 0.45 * np.sin(t)], 1)
        if rng.random() < 0.5:
            pts[:, 0] = 1.0 - pts[:, 0]
        return _poly(pts, rng, n_per_seg=2)
    if kind == 9:  # Time / Veil near-miss: single circle / oval
        t = np.linspace(0, 2 * np.pi, 48)
        return _poly(np.stack([0.5 + 0.4 * np.cos(t), 0.5 + 0.4 * np.sin(t)], 1), rng, n_per_seg=2)
    if kind == 10:  # Time near-miss: horizontal infinity (sideways 8)
        t = np.linspace(0, 2 * np.pi, 64)
        pts = np.stack([0.5 - 0.42 * np.cos(t), 0.5 + 0.35 * np.sin(2 * t)], 1)
        return _poly(pts, rng, n_per_seg=2)
    if kind == 11:  # Time / Fury near-miss: open smooth S curve
        t = np.linspace(0, 1.5 * np.pi, 48)
        pts = np.stack([0.5 + 0.35 * np.sin(2 * t), 0.1 + 0.8 * (t / (1.5 * np.pi))], 1)
        return _poly(pts, rng, n_per_seg=2)
    if kind == 12:  # Ward near-miss: open arch MISSING flat base
        t = np.linspace(np.pi, 0, 28)
        dome = np.stack([0.5 + 0.45 * np.cos(t), 0.45 - 0.40 * np.sin(t)], 1)
        pts = np.vstack([[[0.05, 0.92]], dome, [[0.95, 0.92]]])
        return _poly(pts, rng, n_per_seg=3)
    if kind == 13:  # Ward / Verdict near-miss: upright square (with or without line)
        sq = [[0.1, 0.1], [0.9, 0.1], [0.9, 0.9], [0.1, 0.9], [0.1, 0.1]]
        if rng.random() < 0.5:
            sq = sq + [[0.5, 0.05], [0.5, 0.95]]
        return _poly(sq, rng)
    if kind == 14:  # Ward near-miss: upside-down U with flat top
        t = np.linspace(0, np.pi, 28)
        cup = np.stack([0.5 + 0.45 * np.cos(t), 0.55 + 0.40 * np.sin(t)], 1)
        pts = np.vstack([[[0.95, 0.10]], cup, [[0.05, 0.10], [0.95, 0.10]]])
        return _poly(pts, rng, n_per_seg=3)
    # Random scribble
    n = rng.integers(5, 11)
    return _poly(rng.uniform(0, 1, (n, 2)), rng, n_per_seg=10)


GENS = {
    "none": gen_none,
    "tri_down": gen_tri_down,
    "arch": gen_arch,
    "fig8": gen_fig8,
    "spike_bolt": gen_spike_bolt,
    "closed_moon": gen_closed_moon,
    "pierced_diamond": gen_pierced_diamond,
}


def dataset(per_class=2500, seed=1, none_mult=5):
    rng = np.random.default_rng(seed)
    X, Y = [], []
    for idx, cls in enumerate(CLASSES):
        n = per_class * none_mult if cls == "none" else per_class
        fn = GENS[cls]
        for _ in range(n):
            X.append(features(fn(rng)))
            Y.append(idx)
    return np.array(X, np.float32), np.array(Y, np.int64)
