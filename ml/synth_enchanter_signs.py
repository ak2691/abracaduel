"""Enchanter hand signs, built from REAL hands (the ASL letter datasets), not a drawn skeleton.

Classes:
  blight   Fangs (Dec 16): index + middle hooked like a snake's fangs, thumb out; ring + pinky curled
  ward     I Love You: thumb, index and pinky out, middle + ring folded (Dec 16: replaced the tripod pinch)
  time     Mystic Ring: real F (thumb + index circle, middle/ring/pinky relaxed up)
  fury     Three Up: real W (index, middle, ring up) with looser variants: spread wider, thumb off the pinky, pinky not fully down
  veil     E (Dec 16, was U + thumb): real E, fingertips curled down onto the thumb.
           U + thumb (straight fingers) and the 5-finger Claw are near-misses now.
  verdict  One: real D, or ASL 1 (D's index with the thumb across or beside the curled fingers, tips untouched); NOT L
  none     explicit near-misses (horns, claw, U + thumb, L with thumb out, U with thumb in, V spread, fists, open 5, 4, O, C, B, I, Y) + transitions

Coordinates: image-like (x right, y down, z negative toward the camera), true proportions, wrist at 0, palm = 1.
"""

import numpy as np

import synth_none as sn
import train_letters as tl
from synth_summon_signs import FISTS, Maker, pools

LABELS = ["blight", "ward", "time", "fury", "veil", "verdict", "none"]
OTHER = FISTS + "BCHILOPQRUVY"  # includes L (wrong Verdict), U (wrong Veil), V, fists, B, O, C


class EnchanterMaker(Maker):
    def fangs(self, g):
        """Blight: Twin Hook with the thumb out to the side (snake fangs). Sometimes only partly out."""
        p = self.twin_hook(g)
        q = p.copy()
        self.thumb_from(q, g, "L")
        p[1:5] += (q[1:5] - p[1:5]) * (1.0 if self.rng.random() < 0.7 else self.rng.uniform(0.6, 1.0))
        return p

    def real_e(self, g):
        """Veil: real E, fingertips resting on the tucked thumb."""
        if not len(g.get("E", [])):  # a signer without E: another signer's
            g = next(q for q in self.pools if len(q.get("E", [])))
        p = self.pick(g, "E")
        return self.square_on(p) if self.rng.random() < 0.5 else p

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

    def ily(self, g):
        """Ward (Dec 16, was the tripod pinch): I Love You. A real Y (thumb and pinky out) with the same
        signer's L index straight up; middle and ring stay folded."""
        p = self.pick(g, "Y")
        q = sn.align(self.pick(g, "L"), p)
        p[5:9] = q[5:9]
        return self.square_on(p) if self.rng.random() < 0.5 else p

    def horns(self, g):
        """Near-miss for Ward: I Love You with the thumb tucked in (index and pinky only)."""
        p = self.ily(g)
        self.thumb_from(p, g, "S")
        return p

    def mystic_ring(self, g):
        """Time: real F (thumb + index circle, 3 fingers relaxed up)."""
        p = self.pick(g, "F")
        return self.square_on(p) if self.rng.random() < 0.5 else p

    def three_up(self, g):
        """Fury: real W (index, middle, ring up). Dec 16: real players' W wasn't read, so it also comes looser:
        fingers spread wider, the thumb resting elsewhere (across the curled pinky, beside the palm), the pinky
        not tucked all the way."""
        r = self.rng
        p = self.pick(g, "W")
        k = r.random()
        if k < 0.3:
            side = np.sign(p[17, 0] - p[5, 0]) or 1.0
            e = r.uniform(0.04, 0.16)
            for b, a in ((5, -e), (13, e)):
                p[b + 1:b + 4] = sn.rot_z(p[b + 1:b + 4] - p[b], side * a) + p[b]
        elif k < 0.6:
            self.thumb_from(p, g, "SAE")
        elif k < 0.8:
            q = self.pick(g, "B")
            q = sn.align(q, p)
            p[18:21] += (q[18:21] - p[18:21]) * r.uniform(0.1, 0.35)
        return self.square_on(p) if r.random() < 0.5 else p

    def two_thumb(self, g):
        """Veil: real U (index + middle pressed together) with outstretched L thumb."""
        p = self.pick(g, "U")
        self.thumb_from(p, g, "L")
        return self.square_on(p) if self.rng.random() < 0.5 else p

    def one_up(self, g):
        """Verdict: real D, or ASL 1 (Dec 16): D's index up with the thumb across or beside the curled fingers,
        not touching their tips. Never L (thumb out)."""
        r = self.rng
        p = self.pick(g, "D")
        k = r.random()
        if k < 0.35:  # Dec 16: a full fist under the index, thumb wrapped over the curled fingers (real S / A / E)
            src = sn.align(self.pick(g, "SAE" if k < 0.25 else "S"), p)
            p[9:21] = src[9:21]
            p[1:5] = src[1:5]
        elif k < 0.7:
            self.thumb_from(p, g, "SA")
        return self.square_on(p) if r.random() < 0.5 else p

    def none_pose(self, g):
        r = self.rng
        k = r.random()
        if k < 0.18:
            # Open 5 (strictly reserved for pen-up / none)
            p = self.four(self.pick(g, "B"), g, r.uniform(0.08, 0.22))
            self.thumb_from(p, g, "L")
            return self.square_on(p)
        if k < 0.30:
            # Explicit near-misses: L (thumb out, wrong Verdict) or U (thumb in, wrong Veil)
            p = self.pick(g, "LU")
            return self.square_on(p) if r.random() < 0.5 else p
        if k < 0.42:
            # 5-finger Claw and straight U + thumb (Dec 16): near Fangs, so they must not read as Blight
            return self.make("wolf") if r.random() < 0.5 else self.two_thumb(g)
        if k < 0.50:
            # Horns: index + pinky with the thumb in (wrong Ward)
            return self.square_on(self.horns(g))
        if k < 0.58:
            # 4 fingers spread (wrong Blight / Ward)
            return self.four(self.pick(g, "B"), g, r.uniform(0.05, 0.20))
        p = self.pick(g, OTHER)
        return self.square_on(p) if r.random() < 0.4 else p


def dataset(held: bool, per: int, seed: int):
    m = EnchanterMaker(pools(held), seed)
    r = m.rng
    fns = [m.fangs, m.ily, m.mystic_ring, m.three_up, m.real_e, m.one_up, m.none_pose]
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
