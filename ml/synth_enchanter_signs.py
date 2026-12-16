"""Enchanter hand signs, built from REAL hands (the ASL letter datasets), not a drawn skeleton.

Classes:
  blight   Twin Hook: index + middle softly hooked forward, ring + pinky curled, thumb relaxed on side
  ward     Tripod Pinch: thumb, index, and middle fingertips lightly pinched together; ring + pinky curled
  time     Mystic Ring: real F (thumb + index circle, middle/ring/pinky relaxed up)
  fury     Three Up: real W (index, middle, ring straight up, thumb over pinky)
  veil     Two + Thumb: real U (index + middle up together) with the same signer's outstretched L thumb
  verdict  One Up (Closed): real D (index straight up, thumb closed against curled fingers — NOT L)
  none     explicit near-misses (L with thumb out, U with thumb in, V spread, fists, open 5, 4, O, C, B, I, Y) + transitions

Coordinates: image-like (x right, y down, z negative toward the camera), true proportions, wrist at 0, palm = 1.
"""

import numpy as np

import synth_none as sn
import train_letters as tl
from synth_summon_signs import FISTS, Maker, pools

LABELS = ["blight", "ward", "time", "fury", "veil", "verdict", "none"]
OTHER = FISTS + "BCHILOPQRUVY"  # includes L (wrong Verdict), U (wrong Veil), V, fists, B, O, C


class EnchanterMaker(Maker):
    def twin_hook(self, g):
        """Blight: index + middle softly hooked forward like fangs, ring + pinky curled, thumb on side."""
        r = self.rng
        p = self.pick(g, "UV")
        axes = self.frame(p)
        b1 = r.uniform(0.35, 0.75)
        b2 = r.uniform(0.55, 1.05)
        b3 = r.uniform(0.35, 0.85)
        p[6:9] = self.finger(p, 5, r.uniform(-0.12, 0.04), (b1, b2, b3), axes)
        p[10:13] = self.finger(p, 9, r.uniform(-0.02, 0.14), (b1 + r.normal(0, 0.08), b2 + r.normal(0, 0.08), b3), axes)
        return self.view(self.square_on(p))

    def tripod_pinch(self, g):
        """Ward: thumb, index, and middle tips pinched together in a point; ring + pinky curled."""
        r = self.rng
        p = self.pick(g, "UVD")
        axes = self.frame(p)
        across, up, out = axes
        # Bring index & middle forward into a tight pinch point in front of the palm
        target = p[5] * 0.55 + p[9] * 0.45 + up * r.uniform(0.42, 0.68) + out * r.uniform(0.35, 0.65)
        p[6:9] = self.finger(p, 5, r.uniform(-0.05, 0.12), (r.uniform(0.4, 0.8), r.uniform(0.5, 0.9), r.uniform(0.2, 0.5)), axes)
        p[10:13] = self.finger(p, 9, r.uniform(-0.18, -0.02), (r.uniform(0.45, 0.85), r.uniform(0.5, 0.9), r.uniform(0.2, 0.5)), axes)
        # Pull tips together toward their midpoint and bring thumb tip to meet them
        mid = 0.5 * (p[8] + p[12])
        p[8] = p[8] * 0.25 + mid * 0.75 + r.normal(0, 0.015, 3)
        p[12] = p[12] * 0.25 + mid * 0.75 + r.normal(0, 0.015, 3)
        self.reach(p, mid + r.normal(0, 0.02, 3))
        return self.view(self.square_on(p))

    def mystic_ring(self, g):
        """Time: real F (thumb + index circle, 3 fingers relaxed up)."""
        p = self.pick(g, "F")
        return self.square_on(p) if self.rng.random() < 0.5 else p

    def three_up(self, g):
        """Fury: real W (index, middle, ring straight up)."""
        p = self.pick(g, "W")
        return self.square_on(p) if self.rng.random() < 0.5 else p

    def two_thumb(self, g):
        """Veil: real U (index + middle pressed together) with outstretched L thumb."""
        p = self.pick(g, "U")
        self.thumb_from(p, g, "L")
        return self.square_on(p) if self.rng.random() < 0.5 else p

    def one_up(self, g):
        """Verdict: real D (index straight up, thumb closed against curled fingers — never L)."""
        p = self.pick(g, "D")
        return self.square_on(p) if self.rng.random() < 0.5 else p

    def none_pose(self, g):
        r = self.rng
        k = r.random()
        if k < 0.20:
            # Open 5 (strictly reserved for pen-up / none)
            p = self.four(self.pick(g, "B"), g, r.uniform(0.08, 0.22))
            self.thumb_from(p, g, "L")
            return self.square_on(p)
        if k < 0.35:
            # Explicit near-misses: L (thumb out, wrong Verdict) or U (thumb in, wrong Veil)
            p = self.pick(g, "LU")
            return self.square_on(p) if r.random() < 0.5 else p
        if k < 0.50:
            # 4 fingers spread (wrong Blight / Ward)
            return self.four(self.pick(g, "B"), g, r.uniform(0.05, 0.20))
        p = self.pick(g, OTHER)
        return self.square_on(p) if r.random() < 0.4 else p


def dataset(held: bool, per: int, seed: int):
    m = EnchanterMaker(pools(held), seed)
    r = m.rng
    fns = [m.twin_hook, m.tripod_pinch, m.mystic_ring, m.three_up, m.two_thumb, m.one_up, m.none_pose]
    X, Y = [], []
    for idx, fn in enumerate(fns):
        n = per * 2 if idx == len(fns) - 1 else per
        for _ in range(n):
            g = m.pools[r.integers(len(m.pools))]
            p = fn(g)
            p = (p - p[0]) / (np.linalg.norm(p[9, :2] - p[0, :2]) or 1.0)
            X.append(p)
            Y.append(idx)
    return np.array(X, np.float32), np.array(Y, np.int64)
