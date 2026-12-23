"""Runesmith (internal id: enchanter) hand signs, built from REAL tracked hands (ASL letter datasets).

Classes (all palm facing the camera):
  blight   Thorn — "Fangs": index + middle hooked forward like fangs with thumb clearly out to the side; ring + pinky curled
  ward     Bulwark — "Shield": real Fist (ASL A/S/T/M/N closed fist)
  time     Vein — "Drop": real F (thumb + index tips touching in a small ring, other 3 fingers up)
  fury     Ember — "Flame": real W (index, middle, ring up together, thumb holding pinky down) with loose variants
  veil     Echo — "Fork": real V (index and middle up and spread apart)
  verdict  Spark — "Gap": real L (index up, thumb out to the side, rest folded)
  none     explicit near-misses (open 5, B flat palm, U pressed together, D/1 index without thumb,
           E/O/C hollow/curled, 2-finger hook, claw, Y/I/R/K/P/G/H/Q) + transitions

Coordinates: image-like (x right, y down, z negative toward the camera), true proportions, wrist at 0, palm = 1.
"""

import numpy as np

import synth_none as sn
from synth_summon_signs import FISTS, Maker, pools

LABELS = ["blight", "ward", "time", "fury", "veil", "verdict", "none"]
OTHER = "BCEGHIKOPQRUYDX"  # never includes W, F, V, L, or FISTS (A/S/T/M/N)


class RunesmithMaker(Maker):
    def _pick_any(self, g, letters: str):
        avail = [c for c in letters if len(g.get(c, []))]
        if not avail:
            g = next(q for q in self.pools if any(len(q.get(c, [])) for c in letters))
        return self.pick(g, letters)

    def fangs(self, g):
        """Thorn (blight): 2-finger Fangs — index + middle hooked forward, thumb clearly out to the side (distinct from Echo V)."""
        p = self.two_hook(g)
        q = p.copy()
        self.thumb_from(q, g, "L")
        p[1:5] += (q[1:5] - p[1:5]) * (1.0 if self.rng.random() < 0.75 else self.rng.uniform(0.7, 1.0))
        return p

    def shield_fist(self, g):
        """Bulwark (ward): real closed fist (ASL A, plus S/T/M/N natural fist variants)."""
        r = self.rng
        p = self._pick_any(g, "A" if r.random() < 0.65 else FISTS)
        return self.square_on(p) if r.random() < 0.5 else p

    def drop_ring(self, g):
        """Vein (time): Drop — thumb & index tips touching in a small ring, other 3 fingers up (real F)."""
        r = self.rng
        p = self._pick_any(g, "F")
        if r.random() < 0.3:  # slight natural spread on the 3 raised fingers
            side = np.sign(p[17, 0] - p[9, 0]) or 1.0
            e = r.uniform(0.03, 0.12)
            for b, a in ((9, -e), (17, e)):
                p[b + 1:b + 4] = sn.rot_z(p[b + 1:b + 4] - p[b], side * a) + p[b]
        return self.square_on(p) if r.random() < 0.5 else p

    def flame_w(self, g):
        """Ember (fury): Flame — index, middle, ring up together, thumb holding pinky down (real W + looser variants)."""
        r = self.rng
        p = self._pick_any(g, "W")
        k = r.random()
        if k < 0.3:
            side = np.sign(p[17, 0] - p[5, 0]) or 1.0
            e = r.uniform(0.04, 0.16)
            for b, a in ((5, -e), (13, e)):
                p[b + 1:b + 4] = sn.rot_z(p[b + 1:b + 4] - p[b], side * a) + p[b]
        elif k < 0.6:
            self.thumb_from(p, g, "SAE")
        elif k < 0.8:
            q = sn.align(self._pick_any(g, "B"), p)
            p[18:21] += (q[18:21] - p[18:21]) * r.uniform(0.1, 0.32)
        return self.square_on(p) if r.random() < 0.5 else p

    def fork_v(self, g):
        """Echo (veil): Fork — index and middle up and spread apart (real V)."""
        r = self.rng
        p = self._pick_any(g, "V")
        if r.random() < 0.35:  # natural wider or tighter V spread (still clearly wider than U)
            side = np.sign(p[9, 0] - p[5, 0]) or 1.0
            e = r.uniform(-0.04, 0.12)
            for b, a in ((5, -e), (9, e)):
                p[b + 1:b + 4] = sn.rot_z(p[b + 1:b + 4] - p[b], side * a) + p[b]
        return self.square_on(p) if r.random() < 0.5 else p

    def gap_l(self, g):
        """Spark (verdict): Gap — index finger up and thumb out to the side (real L)."""
        r = self.rng
        p = self._pick_any(g, "L")
        if r.random() < 0.3:  # slight natural thumb angle variation (still clearly extended out)
            side = np.sign(p[4, 0] - p[5, 0]) or -1.0
            a = r.uniform(-0.14, 0.14)
            p[2:5] = sn.rot_z(p[2:5] - p[1], side * a) + p[1]
        return self.square_on(p) if r.random() < 0.5 else p

    def two_hook(self, g):
        """2-finger hook WITHOUT thumb out (near-miss for Thorn; also base pose for fangs)."""
        r = self.rng
        p = self._pick_any(g, "UV")
        axes = self.frame(p)
        b1, b2, b3 = r.uniform(0.35, 0.75), r.uniform(0.55, 1.05), r.uniform(0.35, 0.85)
        p[6:9] = self.finger(p, 5, r.uniform(-0.10, 0.04), (b1, b2, b3), axes)
        p[10:13] = self.finger(p, 9, r.uniform(-0.02, 0.12), (b1, b2, b3), axes)
        return self.view(self.square_on(p))

    def two_thumb(self, g):
        """Near-miss for Thorn/Echo: straight U/V fingers with thumb out (missing the fang hook)."""
        p = self._pick_any(g, "U")
        self.thumb_from(p, g, "L")
        return self.square_on(p) if self.rng.random() < 0.5 else p

    def none_pose(self, g):
        r = self.rng
        k = r.random()
        if k < 0.18:
            # Open 5 (strictly reserved for pen-up / cast / parry)
            p = self.four(self._pick_any(g, "B"), g, r.uniform(0.08, 0.22))
            self.thumb_from(p, g, "L")
            return self.square_on(p)
        if k < 0.32:
            # Explicit near-misses: D (straight index without L thumb) or U (fingers together, wrong Echo)
            p = self._pick_any(g, "DU")
            return self.square_on(p) if r.random() < 0.5 else p
        if k < 0.44:
            # Explicit near-misses: E/O/C (curled/hollow, wrong Bulwark fist & wrong Vein ring)
            p = self._pick_any(g, "EOC")
            return self.square_on(p) if r.random() < 0.5 else p
        if k < 0.54:
            # Explicit near-misses: B flat palm / 4 spread (wrong Ember W & wrong Bulwark)
            return self.four(self._pick_any(g, "B"), g, r.uniform(0.02, 0.18))
        if k < 0.68:
            # Explicit near-misses for Thorn Fangs: 2-finger hook with thumb tucked, straight U+thumb, or 5-finger Claw
            j = r.random()
            return self.two_hook(g) if j < 0.34 else self.two_thumb(g) if j < 0.67 else self.make("wolf")
        p = self._pick_any(g, OTHER)
        return self.square_on(p) if r.random() < 0.4 else p


def dataset(held: bool, per: int, seed: int):
    m = RunesmithMaker(pools(held), seed)
    r = m.rng
    fns = [m.fangs, m.shield_fist, m.drop_ring, m.flame_w, m.fork_v, m.gap_l, m.none_pose]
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
