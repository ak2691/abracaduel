"""Synthetic finger-drawn Runesmith (internal id: enchanter) Elder Futhark runes + explicit near-miss hard negatives.

Classes:
  none     explicit near-misses (wrong orientation, missing arm/triangle, open shape, uneven arms, wrong counts) + scribbles
  ember    Ember (<): sideways V pointing left, two strokes of equal length (Kenaz)
  thorn    Thorn (þ): tall straight vertical line with a small closed triangle on its right side halfway up (Thurisaz)
  vein     Vein (ᛚ): tall straight vertical line with a short stroke slanting down-right from its top (~1/3 length, Laguz)
  uruz     Echo (ᚢ): an arch, up one leg, across the top, down the other (Uruz)
  bulwark  Bulwark (ᛉ): tall straight vertical line with two arms rising out of its middle in a V, 3 tips up (Algiz)

Note: Spark (verdict) uses `line`, which is caught directly by the fast line rule in apps/web/src/shapes.ts.
Reuses features() and N_FEATURES from synth_shapes.py so apps/web/src/shapes.ts runs it directly.
"""

import numpy as np
from scipy.ndimage import gaussian_filter1d
from synth_shapes import N_FEATURES, features

CLASSES = ["none", "ember", "thorn", "vein", "uruz", "bulwark"]


def _poly(pts, rng, n_per_seg=14, wobble=0.016, flip_rev=True, tilt=12):
    """Hand-drawn polyline with natural wobble, corner drift, aspect stretch, and ±tilt° rotation."""
    pts = np.asarray(pts, float)
    loose = rng.uniform(0, 1.1)
    if len(pts) < 10:
        pts = pts + rng.normal(0, 0.022 * loose, pts.shape)
    out = []
    for a, b in zip(pts[:-1], pts[1:]):
        t = np.linspace(0, 1, n_per_seg, endpoint=False)[:, None]
        seg = a + (b - a) * t
        perp = np.array([-(b[1] - a[1]), b[0] - a[0]])
        bow = rng.normal(0, wobble + 0.018 * loose) * np.sin(np.pi * t)
        out.append(seg + bow * perp + rng.normal(0, 0.005, seg.shape))
    out.append(pts[-1:])
    p = np.vstack(out)
    p = gaussian_filter1d(p, 0.2 + 0.7 * loose, axis=0, mode="nearest")
    p[:, 0] *= np.exp(rng.uniform(-0.28, 0.32))
    ang = np.radians(rng.uniform(-tilt, tilt))
    c, s = np.cos(ang), np.sin(ang)
    p = p @ np.array([[c, -s], [s, c]]).T
    if flip_rev and rng.random() < 0.5:
        p = p[::-1]
    return p


def gen_ember(rng):
    """Ember (<): sideways V, two strokes of roughly equal length (either way round for mirrored webcam)."""
    spread = rng.uniform(0.30, 0.48)
    w = rng.uniform(0.42, 0.78)
    pts = np.array([[0.5 + w / 2, 0.5 - spread], [0.5 - w / 2, 0.5], [0.5 + w / 2, 0.5 + spread]], float)
    if rng.random() < 0.5:
        pts[:, 0] = 1.0 - pts[:, 0]
    return _poly(pts, rng, n_per_seg=18)


def gen_thorn(rng):
    """Thorn (þ): tall vertical line with a small closed triangle on its side, halfway up (either way round for mirrored webcam)."""
    x = 0.35
    mid = rng.uniform(0.40, 0.60)
    th = rng.uniform(0.14, 0.25)  # half-height of triangle
    tw = rng.uniform(0.24, 0.44)  # width sticking out
    top, bot = [x, 0.08], [x, 0.92]
    t1, tip, t2 = [x, mid - th], [x + tw, mid + rng.uniform(-0.04, 0.04)], [x, mid + th]
    order = int(rng.integers(4))
    if order == 0:  # top -> bottom -> retrace to t2 -> tip -> t1
        pts = [top, bot, t2, tip, t1]
    elif order == 1:  # top -> t1 -> tip -> t2 -> bottom
        pts = [top, t1, tip, t2, bot]
    elif order == 2:  # bottom -> top -> t1 -> tip -> t2
        pts = [bot, top, t1, tip, t2]
    else:  # bottom -> t2 -> tip -> t1 -> top
        pts = [bot, t2, tip, t1, top]
    pts = np.array(pts, float)
    if rng.random() < 0.5:
        pts[:, 0] = 1.0 - pts[:, 0]
    return _poly(pts, rng, n_per_seg=14)


def gen_vein(rng):
    """Vein (ᛚ): tall vertical line with a short stroke slanting down from its top (~1/3 length, either way round for mirrored webcam)."""
    x = 0.36
    top, bot = [x, 0.08], [x, 0.92]
    dx = rng.uniform(0.20, 0.38)
    dy = rng.uniform(0.16, 0.36)  # ~1/3 of the 0.84 vertical stem
    arm = [x + dx, 0.08 + dy]
    order = int(rng.integers(3))
    if order == 0:  # bottom -> top -> slant down
        pts = [bot, top, arm]
    elif order == 1:  # top -> bottom -> retrace up to top -> slant down
        pts = [top, bot, top, arm]
    else:  # arm tip -> up to top -> down to bottom
        pts = [arm, top, bot]
    pts = np.array(pts, float)
    if rng.random() < 0.5:
        pts[:, 0] = 1.0 - pts[:, 0]
    return _poly(pts, rng, n_per_seg=16)


def gen_uruz(rng):
    """Echo (ᚢ): an arch, legs down, square or slightly rounded top, either direction (Dec 21: was the Fairy's bowtie)."""
    l, r = rng.uniform(0.12, 0.28), rng.uniform(0.72, 0.88)
    t = rng.uniform(0.08, 0.2)
    bl, br = rng.uniform(0.78, 0.94), rng.uniform(0.78, 0.94)
    if rng.random() < 0.35:  # rounded shoulders
        th = np.linspace(np.pi, 0, 9)
        cx, rx, ry = (l + r) / 2, (r - l) / 2, rng.uniform(0.06, 0.16)
        top = [[cx + rx * np.cos(a), t + ry - ry * np.sin(a)] for a in th]
        pts = [[l, bl]] + top + [[r, br]]
    else:
        pts = [[l, bl], [l, t], [r, t], [r, br]]
    if rng.random() < 0.5:
        pts = pts[::-1]
    return _poly(pts, rng, n_per_seg=12)


def gen_bulwark(rng):
    """Bulwark (ᛉ): tall vertical line with two arms rising upward from its middle in a V (3 tips up)."""
    x = 0.5
    mid = rng.uniform(0.44, 0.58)
    arm_w = rng.uniform(0.24, 0.38)
    arm_y = rng.uniform(0.10, 0.24)
    top, bot, mid_p = [x, 0.08], [x, 0.92], [x, mid]
    left, right = [x - arm_w, arm_y], [x + arm_w, arm_y]
    if rng.random() < 0.5:
        left, right = right, left
    order = int(rng.integers(3))
    if order == 0:  # bottom -> top -> mid -> left -> mid -> right
        pts = [bot, top, mid_p, left, mid_p, right]
    elif order == 1:  # bottom -> mid -> left -> mid -> top -> mid -> right
        pts = [bot, mid_p, left, mid_p, top, mid_p, right]
    else:  # left -> mid -> bottom -> mid -> top -> mid -> right
        pts = [left, mid_p, bot, mid_p, top, mid_p, right]
    return _poly(pts, rng, n_per_seg=12)


def gen_none(rng):
    """Explicit near-misses and wrong variations marked as none."""
    kind = int(rng.integers(15))
    if kind == 0:  # Ember near-miss: upright V or inverted ^ (wrong orientation)
        pts = [[0.2, 0.15], [0.5, 0.85], [0.8, 0.15]] if rng.random() < 0.5 else [[0.2, 0.85], [0.5, 0.15], [0.8, 0.85]]
        return _poly(pts, rng)
    if kind == 1:  # Ember near-miss: very uneven arms (tiny stub on one side)
        pts = np.array([[0.75, 0.15], [0.25, 0.5], [0.38, 0.5 + rng.uniform(0.08, 0.16)]], float)
        if rng.random() < 0.5:
            pts[:, 0] = 1.0 - pts[:, 0]
        return _poly(pts, rng)
    if kind == 2:  # Ember near-miss: closed triangle (extra closing stroke)
        pts = np.array([[0.75, 0.15], [0.25, 0.5], [0.75, 0.85], [0.75, 0.15]], float)
        if rng.random() < 0.5:
            pts[:, 0] = 1.0 - pts[:, 0]
        return _poly(pts, rng)
    if kind == 3:  # Thorn near-miss: open hook on side (missing closing triangle edge)
        pts = np.array([[0.35, 0.08], [0.35, 0.92], [0.35, 0.35], [0.70, 0.50]], float)
        if rng.random() < 0.5:
            pts[:, 0] = 1.0 - pts[:, 0]
        return _poly(pts, rng)
    if kind == 4:  # Thorn near-miss: huge D / triangle spanning full height (no vertical tails)
        pts = np.array([[0.25, 0.10], [0.25, 0.90], [0.78, 0.50], [0.25, 0.10]], float)
        if rng.random() < 0.5:
            pts[:, 0] = 1.0 - pts[:, 0]
        return _poly(pts, rng)
    if kind == 5:  # Vein near-miss: L shape (stroke at bottom instead of top)
        pts = np.array([[0.35, 0.10], [0.35, 0.90], [0.75, 0.90]], float)
        if rng.random() < 0.5:
            pts[:, 0] = 1.0 - pts[:, 0]
        return _poly(pts, rng)
    if kind == 6:  # Vein near-miss: 7 shape (horizontal top bar instead of down slant)
        pts = np.array([[0.25, 0.12], [0.75, 0.12], [0.40, 0.90]], float)
        if rng.random() < 0.5:
            pts[:, 0] = 1.0 - pts[:, 0]
        return _poly(pts, rng)
    if kind == 7:  # Vein near-miss: slant way too long (>75% of stem, looks like ^)
        pts = np.array([[0.30, 0.90], [0.30, 0.10], [0.78, 0.80]], float)
        if rng.random() < 0.5:
            pts[:, 0] = 1.0 - pts[:, 0]
        return _poly(pts, rng)
    if kind == 8:  # Echo near-miss: upside-down arch (a cup)
        return _poly([[0.2, 0.1], [0.2, 0.88], [0.8, 0.88], [0.8, 0.1]], rng)
    if kind == 9:  # Echo near-miss: sideways arch
        pts = np.array([[0.88, 0.2], [0.15, 0.2], [0.15, 0.8], [0.88, 0.8]], float)
        if rng.random() < 0.5:
            pts[:, 0] = 1.0 - pts[:, 0]
        return _poly(pts, rng)
    if kind == 10:  # Echo near-miss: one leg only (an upside-down L)
        pts = np.array([[0.2, 0.9], [0.2, 0.12], [0.8, 0.12]], float)
        if rng.random() < 0.5:
            pts[:, 0] = 1.0 - pts[:, 0]
        return _poly(pts, rng)
    if kind == 11:  # Bulwark near-miss: plain Y (MISSING center top stem!)
        return _poly([[0.5, 0.92], [0.5, 0.50], [0.18, 0.12], [0.5, 0.50], [0.82, 0.12]], rng)
    if kind == 12:  # Bulwark near-miss: cross / + (horizontal arms instead of upward V)
        return _poly([[0.5, 0.08], [0.5, 0.92], [0.5, 0.50], [0.15, 0.50], [0.85, 0.50]], rng)
    if kind == 13:  # Bulwark near-miss: upside-down Algiz (arms pointing DOWN)
        return _poly([[0.5, 0.08], [0.5, 0.92], [0.5, 0.50], [0.18, 0.88], [0.5, 0.50], [0.82, 0.88]], rng)
    # Random scribble / circle / square
    if rng.random() < 0.4:
        t = np.linspace(0, 2 * np.pi, 40)
        return _poly(np.stack([0.5 + 0.38 * np.cos(t), 0.5 + 0.38 * np.sin(t)], 1), rng, n_per_seg=2)
    n = int(rng.integers(4, 10))
    return _poly(rng.uniform(0, 1, (n, 2)), rng, n_per_seg=10)


GENS = {
    "none": gen_none,
    "ember": gen_ember,
    "thorn": gen_thorn,
    "vein": gen_vein,
    "uruz": gen_uruz,
    "bulwark": gen_bulwark,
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
