"""Summoner hand signs, built from REAL hands (the ASL letter datasets), not a drawn skeleton.

Dec 14: the first version posed a stick-figure hand. Its fist looked so unlike a tracked one that real fists read
as golem 3% of the time. Now every sample starts from a real person's tracked hand:
  golem   real fists as they are (S, A, T, M, N: a fist is a fist, wherever the thumb sits)
  raven   real L and D: index finger up, the thumb out or in. (Was Y / shaka, which is tiring to hold over and over.)
  fairy   real O, plus real palms with every finger bent to meet the thumb, at many heights
  dragon  real I (pinky up, thumb tucked) with the same signer's straight index (from D / L)
  pack    real V, the thumb folded as signed or anywhere out to the side. (Was a Vulcan split: with the thumb out it
          was one finger gap away from an open 5, which means pen up.)
  wolf    real palms with all five fingers hooked at the middle joints (lightly to hard), spread a little or a lot.
          The tracker doesn't show the hooks: a claw facing the camera comes out as short, fanned-out fingers.
  none    the other letters, an open 5, a 4 (even spread), soft relaxed hands, transitions (data/none)
E (fingertips resting on the thumb) sits between golem and fairy, so it's left out of both.

Coordinates: image-like (x right, y down, z negative toward the camera), true proportions, wrist at 0, palm = 1.
"""

import numpy as np

import synth_none as sn
import train_letters as tl

LABELS = ["wolf", "dragon", "golem", "fairy", "raven", "pack", "none"]
L = tl.LETTERS
FINGERS = [5, 9, 13, 17]
FISTS = "SATMN"
OTHER = "BCFHIPQRUWY"  # not K (a V with the thumb between) or G and X (one finger out, sideways or bent)


def pools(held: bool):
    """[{letter: [poses]}] per signer. held: only the signers kept for testing."""
    h, y, sg = tl.load_aslhg()
    test = np.isin(sg, list(tl.HOLDOUT_SIGNERS))
    if held:
        return sn.pools_by_signer(h[test], y[test], sg[test])
    s, sy = tl.load_siruyy()
    return sn.pools_by_signer(h[~test], y[~test], sg[~test]) + sn.pools_by_signer(s, sy, ["siruyy"] * len(s))


class Maker:
    def __init__(self, pool, seed):
        self.rng = np.random.default_rng(seed)
        self.pools = [p for p in pool if all(len(p.get(k, [])) for k in "BILSVY")]

    def pick(self, g, letters):
        have = [c for c in letters if len(g.get(c, []))]
        k = g[have[self.rng.integers(len(have))]]
        return k[self.rng.integers(len(k))].copy()

    def frame(self, p):
        """The palm's own axes: across (index to pinky), up, and out of the palm (toward the camera)."""
        across = p[17] - p[5]
        across = across / np.linalg.norm(across)
        up = p[9] - p[0]
        up = up - across * (up @ across)
        up = up / np.linalg.norm(up)
        out = np.cross(across, up)
        return across, up, out if out[2] < 0 else -out

    def finger(self, p, b, spread, bends, axes):
        """Pose one finger on its knuckle: its real bone lengths, bent toward the palm at each joint (radians)."""
        across, up, out = axes
        flat = np.cos(spread) * up + np.sin(spread) * across
        lens = [np.linalg.norm(p[b + j + 1] - p[b + j]) for j in range(3)]
        at, a, res = p[b], 0.0, []
        for ln, bend in zip(lens, bends):
            a += bend
            at = at + ln * (np.cos(a) * flat + np.sin(a) * out)
            res.append(at)
        return np.array(res)

    def reach(self, p, target):
        """Bring the thumb's tip to a point, keeping its bone lengths (FABRIK)."""
        j = p[1:5].copy()
        lens = np.linalg.norm(np.diff(j, axis=0), axis=1)
        for _ in range(12):
            j[3] = target
            for i in (2, 1, 0):
                d = j[i] - j[i + 1]
                j[i] = j[i + 1] + d / (np.linalg.norm(d) or 1) * lens[i]
            j[0] = p[1]
            for i in (0, 1, 2):
                d = j[i + 1] - j[i]
                j[i + 1] = j[i] + d / (np.linalg.norm(d) or 1) * lens[i]
        p[1:5] = j

    def view(self, p):
        """Seen by a camera: the hand turned a little, and depth as vague as the tracker's."""
        r = self.rng
        x, y = np.radians(r.uniform(-25, 25)), np.radians(r.uniform(-30, 30))
        rx = np.array([[1, 0, 0], [0, np.cos(x), -np.sin(x)], [0, np.sin(x), np.cos(x)]])
        ry = np.array([[np.cos(y), 0, np.sin(y)], [0, 1, 0], [-np.sin(y), 0, np.cos(y)]])
        p = p @ (ry @ rx).T
        p[:, 2] *= r.uniform(0.35, 1.0)
        return p

    def square_on(self, p):
        """The datasets' palms are mostly turned a little; facing the camera squarely, a palm is wider."""
        k = self.rng.uniform(1.0, 1.35)
        p[:, 0] = p[0, 0] + (p[:, 0] - p[0, 0]) * k
        return p

    def thumb_from(self, p, g, letters):
        t = self.pick(g, letters)
        p[1:5] = sn.align(t, p)[1:5]

    def four(self, p, g, e):
        """B's fingers spread evenly, `e` radians apart."""
        r = self.rng
        side = np.sign(p[17, 0] - p[5, 0]) or 1.0
        for b, a in zip(FINGERS, (-1.5 * e, -0.5 * e, 0.5 * e, 1.5 * e)):
            p[b + 1:b + 4] = sn.rot_z(p[b + 1:b + 4] - p[b], side * (a + r.normal(0, 0.02))) + p[b]
        if r.random() < 0.5:  # thumb elsewhere against the hand, or loosely off it
            self.thumb_from(p, g, "SUVWA")
            if r.random() < 0.5:
                q = p.copy()
                self.thumb_from(q, g, "L")
                p[1:5] += (q[1:5] - p[1:5]) * r.uniform(0, 0.5)
        return p

    def make(self, label):
        r = self.rng
        g = self.pools[r.integers(len(self.pools))]
        if label == "golem":
            return self.pick(g, FISTS if r.random() < 0.6 else "S")
        if label == "raven":
            p = self.pick(g, "D" if r.random() < 0.3 else "L")
            if r.random() < 0.5:  # the thumb rests anywhere, and the folded fingers are a real fist's
                self.thumb_from(p, g, "SUVA")
            if r.random() < 0.5:
                src = sn.align(self.pick(g, "SA"), p)
                p[9:21] = src[9:21]
            return p
        if label == "dragon":
            p = self.pick(g, "I")
            src = sn.align(self.pick(g, "DL"), p)
            p[6:9] = src[6:9] - src[5] + p[5]
            side = np.sign(p[17, 0] - p[5, 0]) or 1.0
            for b, a in ((5, r.uniform(-0.3, 0.05)), (17, r.uniform(-0.05, 0.3))):
                p[b + 1:b + 4] = sn.rot_z(p[b + 1:b + 4] - p[b], side * a) + p[b]
            if r.random() < 0.3:
                self.thumb_from(p, g, "SUV")
            return p
        if label == "pack":
            p = self.pick(g, "V")
            side = np.sign(p[17, 0] - p[5, 0]) or 1.0
            for b, a in ((5, r.uniform(-0.2, 0.04)), (9, r.uniform(-0.04, 0.15))):  # a little or a lot of V
                p[b + 1:b + 4] = sn.rot_z(p[b + 1:b + 4] - p[b], side * a) + p[b]
            if r.random() < 0.35:
                q = p.copy()
                self.thumb_from(q, g, "L")
                p[1:5] += (q[1:5] - p[1:5]) * r.uniform(0.2, 1.0)
            return p
        if label == "fairy":
            if r.random() < 0.25:
                return self.pick(g, "O")
            p = self.square_on(self.pick(g, "B"))
            ax = self.frame(p)
            mid = p[FINGERS].mean(0)
            spot = mid + ax[1] * r.uniform(0.0, 0.5) + ax[2] * r.uniform(0.2, 0.75) - ax[0] * r.uniform(0.0, 0.25)
            droop = r.uniform(0, 0.5)  # the shorter ring and pinky sit lower
            apart = r.uniform(0.02, 0.34)  # the tracker often keeps the tips side by side, not meeting
            for i, b in enumerate(FINGERS):
                goal = spot + ax[0] * (i - 1.2) * apart - ax[1] * droop * i / 3 + r.normal(0, 0.04, 3)
                best = None
                for m in np.linspace(0, 1.5, 10):
                    for q in np.linspace(0.2, 2.4, 12):
                        f = self.finger(p, b, (1.5 - i) * 0.04, (m, q, q * 0.5), ax)
                        d = np.linalg.norm(f[2] - goal)
                        if best is None or d < best[0]:
                            best = (d, f)
                p[b + 1:b + 4] = best[1]
            self.reach(p, p[[8, 12]].mean(0) - ax[1] * r.uniform(0.0, 0.3) + r.normal(0, 0.05, 3))
            return self.view(p)
        if label == "wolf":
            p = self.square_on(self.pick(g, "B"))
            ax = self.frame(p)
            hook, knuckle, wide = r.uniform(0.75, 1.75), r.uniform(-0.25, 0.65), r.uniform(0.3, 1.7)
            for i, b in enumerate(FINGERS):
                pip = hook + r.normal(0, 0.15)
                s = (i - 1.5) / 3 * wide + r.normal(0, 0.05)
                p[b + 1:b + 4] = self.finger(p, b, s, (knuckle + r.normal(0, 0.1), pip, pip * r.uniform(0.35, 0.8)), ax)
            self.thumb_from(p, g, "LYC")
            # The thumb hooks too: its end joints turn in toward the fingers.
            self.reach(p, p[4] + (p[5] - p[4]) * r.uniform(0.0, 0.6) + ax[2] * r.uniform(0.0, 0.3))
            p = self.view(p)
            # A thumb at the index tip is the fairy's sign, not a claw.
            return p if np.linalg.norm((p[4] - p[8])[:2]) > 0.33 else self.make(label)
        kind = r.random()
        if kind < 0.42:
            return self.pick(g, OTHER)
        p = self.pick(g, "B")
        if kind < 0.75:  # open 5: straight, or one finger a touch soft
            p = sn.open5(p, g["L"])
            side = np.sign(p[17, 0] - p[5, 0]) or 1.0
            for b in FINGERS:  # nobody spreads evenly: one gap is often a bit wider
                p[b + 1:b + 4] = sn.rot_z(p[b + 1:b + 4] - p[b], side * r.normal(0, 0.04)) + p[b]
            return self.view(p) if r.random() < 0.5 else p
        if kind < 0.88:  # a 4: spread evenly, thumb in
            return self.four(p, g, r.uniform(0.05, 0.3))
        ax = self.frame(p)  # relaxed: all fingers softly bent, nowhere near a hook
        soft = r.uniform(0.1, 0.4)
        for i, b in enumerate(FINGERS):
            p[b + 1:b + 4] = self.finger(p, b, (i - 1.5) * r.uniform(0, 0.12), np.abs(r.normal(soft, 0.08, 3)), ax)
        self.thumb_from(p, g, "BCL")
        return self.view(p)


def dataset(held: bool, per_class: int, seed: int):
    """Raw hands (n, 21, 3), labels. `data/none` transitions are added by the trainer."""
    m = Maker(pools(held), seed)
    X, Y = [], []
    for i, label in enumerate(LABELS):
        n = per_class * (3 if label == "none" else 1)
        X += [m.make(label) for _ in range(n)]
        Y += [i] * n
    return np.array(X, np.float32), np.array(Y)
