"""The Summoner's familiars: wolf, dragon, golem, fairy, raven. Each is sculpted, painted, rigged and animated here.

Made like the phoenix and the other spell models, so they belong together: big simple shapes, a few large feathers or
tufts, smooth bright paint (vertex colours, no textures), and light where the magic is.
Front is -Y, up is +Z, feet at 0. Clips: "<name>_idle" loops; "<name>_attack" strikes at STRIKE[name] seconds.
"""
import math
import random
from types import SimpleNamespace

import bpy
import numpy as np
from mathutils import Matrix

from lib import (V, X, Y, Z, action, apply, armature, ball, chisel, fuse, grid_faces, join, lin, mesh, mix, move, shadows, skin, slim, smooth01,
                 tag, tagged, tube, turn)
from creatures import feather

MARKS = ("part", "along", "across", "seed", "ax", "ay", "az")
S2 = (1, -1)
c3 = lambda h: np.array(lin(h))


def step(a, b, x):
    k = np.clip((x - a) / (b - a), 0, 1)
    return k * k * (3 - 2 * k)


def blend(a, b, k):
    k = np.clip(k, 0, 1)[:, None]
    return np.asarray(a) * (1 - k) + np.asarray(b) * k


def sided(s, p):
    return V((s * p[0], p[1], p[2]))


def mark(ob, part, along=0.0, across=0.0, seed=0.0, at=None):
    """Tag a piece. at: the spot it hangs from (a tuft follows its root, not its own tip)."""
    tag(ob, part=float(part), along=along, across=across, seed=float(seed))
    if at is None:
        return tag(ob, ax=lambda p: p.x, ay=lambda p: p.y, az=lambda p: p.z)
    return tag(ob, ax=float(at[0]), ay=float(at[1]), az=float(at[2]))


def blade(part, root, along, across, length, width, bend=0.0, seg=3, seed=0.0, at=None):
    """A lock of fur, a leaf, a feather."""
    verts, faces, marks = feather(root, along, across, length, width, bend, seg)
    o = mesh("f", verts, faces)
    a, b = iter(marks), iter(marks)
    return mark(o, part, lambda _p: next(a)[0], lambda _p: next(b)[1], seed, at or root)


def scatter(ob, part, where, flow, spacing, length, width, lift, seed, bend=-.25, seg=3):
    """Locks all over a body. where(p, n): 0 none .. 1 full size. flow(p): which way they lie."""
    rnd = random.Random(seed)
    spots = [(p.center.copy(), p.normal.copy()) for p in ob.data.polygons]
    rnd.shuffle(spots)
    kept, out = [], []
    for p, n in spots:
        k = where(p, n)
        if k <= .05 or any((p - q).length_squared < (spacing * (.6 + .4 * k)) ** 2 for q in kept):
            continue
        kept.append(p)
        d = V(flow(p))
        d = (d - n * d.dot(n)).normalized()
        d = (d + n * lift * rnd.uniform(.7, 1.3) + V((rnd.gauss(0, .1), rnd.gauss(0, .1), rnd.gauss(0, .1)))).normalized()
        out.append(blade(part, p - n * .012, d, d.cross(n), length * k * rnd.uniform(.8, 1.2), width * (.5 + .5 * k), bend, seg, rnd.random()))
    return out


def rig_up(ob, name, bones, allowed, stiff=None, sharp=4):
    """Weights by distance to the bones each part may follow, measured from where the piece hangs."""
    rig = armature(name, bones)
    seg = {b[0]: (V(b[2]), V(b[3])) for b in bones}
    part = tagged(ob, "part")
    at = list(zip(tagged(ob, "ax"), tagged(ob, "ay"), tagged(ob, "az")))

    def near(p, b):
        h, t = seg[b]
        d = t - h
        return (p - h - d * max(0, min(1, (p - h).dot(d) / d.length_squared))).length

    def weight(i, _p):
        if stiff and (w := stiff(i)):
            return w
        p = V(at[i])
        names = allowed(round(part[i]), p)
        ds = sorted((near(p, b), b) for b in names)[:3]
        return {b: (max(.004, d)) ** -sharp for d, b in ds}

    skin(ob, rig, weight)
    return rig


def done(ob):
    for m in MARKS:
        if m in ob.data.attributes:
            ob.data.attributes.remove(ob.data.attributes[m])
    ob.data.materials.clear()
    ob.data.materials.append(bpy.data.materials.get("m") or bpy.data.materials.new("m"))
    for p in ob.data.polygons:
        p.use_smooth = True


def keys(rig, name, frames):
    """frames: {frame: {bone: spins or (spins, at)}}. A bone left out of a frame keeps moving between the ones it has."""
    action(rig, name)
    for f, pose in frames.items():
        for b, v in pose.items():
            spins, at = v if isinstance(v, tuple) and len(v) == 2 and isinstance(v[0], list) else (v, None)
            turn(rig, b, *spins, at=at, frame=f)


# ---------- the wolf ----------
def wolf():
    """A moonlit wolf: deep chest, narrow waist, heavy ruff. Its mane and tail fade out into pale light."""
    clay = [
        ball((0, -.27, .74), (.2, .26, .27)), ball((0, .0, .73), (.185, .36, .225)), ball((0, .3, .77), (.14, .26, .165)), ball((0, .48, .77), (.165, .2, .19)),
        tube([(0, -.36, .86), (0, -.5, 1.0), (0, -.62, 1.1)], [.2, .165, .13], 14),
        ball((0, -.68, 1.14), (.125, .15, .118)), tube([(0, -.76, 1.12), (0, -.9, 1.085), (0, -1.02, 1.07)], [.088, .062, .046], 12), ball((0, -1.035, 1.085), (.034, .03, .026)),
    ]
    for s in S2:
        clay += [
            ball((s * .075, -.72, 1.08), (.07, .1, .075)), ball((s * .05, -.79, 1.17), (.04, .07, .025), rot=(-.4, 0, s * .2)),
            ball((s * .14, -.3, .68), (.075, .15, .2), rot=(.25, 0, 0)), ball((s * .11, .47, .68), (.095, .17, .21), rot=(-.3, 0, 0)),
            tube([(s * .14, -.31, .6), (s * .145, -.25, .46), (s * .14, -.27, .24), (s * .14, -.29, .06)], [.1, .074, .052, .052], 10),
            ball((s * .14, -.335, .042), (.06, .09, .045)),
            tube([(s * .13, .46, .62), (s * .15, .4, .47), (s * .145, .58, .3), (s * .14, .56, .16), (s * .14, .53, .05)], [.125, .092, .055, .05, .052], 10),
            ball((s * .14, .485, .042), (.058, .088, .045)),
        ]
    body = fuse(clay, "wolf_mesh", .02, 4)
    slim(body, 2600)
    mark(body, 0)
    jaw = mark(tube([(0, -.72, 1.03), (0, -.86, 1.02), (0, -.985, 1.02)], [.06, .044, .026], 10, squash=.6), 1)
    bits = [jaw]
    for s in S2:
        bits.append(mark(ball((s * .068, -.805, 1.145), (.022, .03, .016), rot=(.3, 0, s * .45), sub=2), 2))
        ear = tube([(s * .07, -.63, 1.2), (s * .092, -.615, 1.3), (s * .11, -.6, 1.4)], [.062, .046, .004], 8, squash=.45)
        bits.append(mark(ear, 3, along=lambda p: (p.z - 1.2) / .2, across=lambda p: p.y))
        for y, h in ((-.975, .05), (-.94, .028), (-.91, .024)):  # teeth, seen when it bites
            bits.append(mark(tube([(s * .03, y, 1.058), (s * .032, y - .004, 1.058 - h)], [.011, .002], 5), 4, at=(0, -.95, 1.12)))
            bits.append(mark(tube([(s * .022, y + .012, 1.03), (s * .024, y + .012, 1.03 + h * .7)], [.009, .002], 5), 5))

    flow = lambda p: (p.x * .6, 1, -.35 if p.z < 1 else .1)

    def ruff(p, n):
        neck = smooth01(-.02, -.3, p.y) * smooth01(.5, .72, p.z) * (1 - smooth01(-.66, -.74, p.y))
        back = smooth01(.2, .8, n.z) * .55 * smooth01(.75, .85, p.z) * (1 - smooth01(-.6, -.68, p.y))
        haunch = .5 * smooth01(.35, .55, p.y) * smooth01(.42, .6, p.z)
        under = .45 * smooth01(-.4, -.9, n.z) * smooth01(.45, .55, p.z) * (1 - smooth01(-.6, -.68, p.y))
        return max(neck, back, haunch, under)

    bits += scatter(body, 6, ruff, flow, .115, .34, .17, .16, 4)
    path = [(0, .6, .86), (0, .78, .84), (0, .98, .74), (0, 1.16, .62), (0, 1.32, .58)]
    core = tube(path, [.06, .085, .095, .07, .01], 10)
    mark(core, 7, along=lambda p: (p.y - .6) / .72)
    bits.append(core)
    rnd = random.Random(8)
    for i in range(26):
        k = (i / 25) ** .8
        j = min(3, int(k * 4))
        a, b = V(path[j]), V(path[j + 1])
        p = a.lerp(b, k * 4 - j)
        d = (b - a).normalized()
        g = i * 2.4
        n = V((math.cos(g), 0, math.sin(g)))
        bits.append(blade(7, p + n * .05, (d + n * .38).normalized(), d.cross(n), rnd.uniform(.26, .36), .16, -.2, 3, rnd.random()))
    for v in bits:
        if tagged(v, "part")[0] == 7 and v is not core:
            base = v
            at = tagged(base, "ay")[0]
            for a in base.data.attributes["along"].data:
                a.value = (at - .6) / .72 + a.value * .3
    o = join([body, *bits], "wolf_mesh")

    def paint(t):
        (x, y, z), part, up = t.P.T, t.part, t.N[:, 2]
        navy, blue, ice, white = c3(0x22366e), c3(0x4f7fc6), c3(0xa9d8fa), c3(0xf2faff)
        k = np.clip(.5 + .45 * up + .8 * (z - .78) * step(.35, .6, z), 0, 1)  # dark along the back, pale underneath
        col = blend(blend(white, ice, step(0, .35, k)), blend(blue, navy, step(.65, 1, k)), step(.3, .75, k))
        col = blend(col, ice, step(.6, .3, z) * (part == 0) * .75)
        col = blend(col, white, step(-.66, -.8, y) * (part < 6) * step(1.14, 1.06, z) * .9)  # muzzle
        locks = part >= 6
        tail = part == 7
        col = blend(col, blend(blue, ice, step(.2, .9, t.along)), locks * step(.1, .8, t.along) * .75)
        col = blend(col, white, np.where(tail, step(.5, 1.1, t.along), locks * step(.75, 1, t.along) * .7))
        col[(part == 0) & (np.linalg.norm(t.P - (0, -1.05, 1.09), axis=1) < .045)] = c3(0x10152a)
        col[part == 1] = c3(0xcfe4f6)
        col[(part == 4) | (part == 5)] = c3(0xfff6e0)
        col[part == 2] = c3(0x7fd4ff)
        glow = np.where(tail, step(.45, 1.1, t.along) * .8, np.where(part == 6, step(.6, 1, t.along) * .35, 0))
        return col, np.where(part == 2, 1, glow)

    bones = [
        ("hips", None, (0, .42, .78), (0, .62, .8)), ("spine", "hips", (0, .42, .78), (0, .02, .78)), ("chest", "spine", (0, .02, .78), (0, -.32, .82)),
        ("neck", "chest", (0, -.36, .88), (0, -.58, 1.07)), ("head", "neck", (0, -.6, 1.1), (0, -1.0, 1.1)), ("jaw", "head", (0, -.72, 1.06), (0, -.98, 1.02)),
        ("tail1", "hips", (0, .6, .86), (0, .84, .82)), ("tail2", "tail1", (0, .84, .82), (0, 1.08, .68)), ("tail3", "tail2", (0, 1.08, .68), (0, 1.35, .58)),
    ]
    for s, n in ((1, "L"), (-1, "R")):
        bones += [("arm" + n, "chest", (s * .14, -.31, .66), (s * .145, -.25, .46)), ("shin" + n, "arm" + n, (s * .145, -.25, .46), (s * .14, -.28, .2)), ("paw" + n, "shin" + n, (s * .14, -.28, .16), (s * .14, -.36, .04)),
                  ("thigh" + n, "hips", (s * .13, .48, .66), (s * .15, .4, .47)), ("calf" + n, "thigh" + n, (s * .15, .4, .47), (s * .145, .58, .3)), ("foot" + n, "calf" + n, (s * .145, .58, .3), (s * .14, .52, .04))]

    def allowed(part, p):
        if part in (1, 5):
            return ["jaw"]
        if part in (2, 3, 4):
            return ["head"]
        if part == 7:
            return ["tail1", "tail2", "tail3"]
        n = "L" if p.x > 0 else "R"
        if p.z < .62:
            return [b + n for b in (("arm", "shin", "paw") if p.y < .1 else ("thigh", "calf", "foot"))]
        return ["hips", "spine", "chest", "neck", "head"] + [b + n for b in ("arm", "thigh") if p.z < .74]

    def animate(rig):
        loop = {}
        for f in range(0, 61, 6):
            a = f / 60 * math.tau
            b = math.sin(a)
            loop[f] = {
                "chest": ([(X, .025 * b)], (0, 0, .012 * b)), "neck": [(X, .05 * math.sin(a - .5)), (Z, .1 * math.sin(a))], "head": [(X, -.04 * math.sin(a - .6)), (Z, .12 * math.sin(a - .3))], "jaw": [(X, .05 + .04 * b)],
                "tail1": [(Z, .16 * math.sin(a * 2)), (X, -.1)], "tail2": [(Z, .2 * math.sin(a * 2 - .8))], "tail3": [(Z, .26 * math.sin(a * 2 - 1.6))], "hips": ([], (0, 0, .006 * b)),
            }
        keys(rig, "wolf_idle", loop)
        legs = lambda a, sh, th, ca, ft: {**{"arm" + n: [(X, a)] for n in "LR"}, **{"shin" + n: [(X, sh)] for n in "LR"}, **{"thigh" + n: [(X, th)] for n in "LR"}, **{"calf" + n: [(X, ca)] for n in "LR"}, **{"foot" + n: [(X, ft)] for n in "LR"}}
        pose = lambda at, hip, sp, nk, hd, jw, tl, lg: {"hips": ([(X, hip)], at), "spine": [(X, sp)], "chest": [(X, sp)], "neck": [(X, nk)], "head": [(X, hd)], "jaw": [(X, jw)], "tail1": [(X, tl)], "tail2": [(X, tl * .7)], "tail3": [(X, tl * .6)], **legs(*lg)}
        rest = pose((0, 0, 0), 0, 0, 0, 0, .05, -.1, (0, 0, 0, 0, 0))
        keys(rig, "wolf_attack", {
            0: rest,
            3: pose((0, .16, -.16), .12, .1, -.25, .12, .25, .3, (.35, -.7, -.5, .75, -.5)),  # gathers itself
            6: pose((0, -.45, .3), -.28, -.02, .3, -.4, 1.0, .35, (-1.15, .5, .7, -.5, .5)),  # leaps, jaws wide
            8: pose((0, -.72, .24), -.08, .06, .35, -.1, -.02, .2, (-.8, .1, .9, -.4, .5)),  # snaps shut
            11: pose((0, -.74, .0), .1, .06, .3, .1, .0, .1, (-.1, -.2, .3, .0, .1)),
            16: pose((0, -.4, -.04), .05, .05, .1, .0, .1, .2, (.2, -.35, -.3, .4, -.25)),
            24: rest,
        })

    return Creature(o, "wolf", paint, bones, allowed, animate, ao=.22, two_sided=True)


# ---------- the dragon ----------
def dragon():
    """A young fire drake: heavy brow, swept horns, and a belly lit from inside by the fire it is holding."""
    neck = [(0, -.2, .82), (0, -.4, 1.0), (0, -.45, 1.2), (0, -.5, 1.38)]
    tail = [(0, .5, .5), (.02, .78, .34), (.12, 1.04, .2), (.32, 1.22, .13), (.56, 1.22, .13), (.72, 1.06, .16)]
    clay = [
        ball((0, -.1, .68), (.26, .3, .3)), ball((0, .14, .58), (.25, .34, .26)), ball((0, .38, .54), (.22, .24, .23)),
        tube(neck, [.21, .155, .125, .11], 14), tube(tail, [.18, .13, .095, .07, .045, .02], 12),
        ball((0, -.56, 1.45), (.135, .165, .11)), ball((0, -.74, 1.415), (.085, .17, .062)), ball((0, -.88, 1.42), (.068, .06, .05)),
    ]
    for s in S2:
        clay += [
            ball((s * .075, -.63, 1.525), (.052, .125, .036), rot=(-.42, 0, s * -.3)), ball((s * .036, -.91, 1.46), (.026, .032, .024)), ball((s * .1, -.55, 1.4), (.06, .1, .07)),
            ball((s * .2, -.14, .66), (.1, .15, .2)), tube([(s * .22, -.16, .6), (s * .26, -.1, .4), (s * .24, -.2, .2), (s * .24, -.23, .06)], [.11, .08, .06, .058], 10),
            ball((s * .24, -.27, .05), (.075, .1, .05)),
            ball((s * .21, .36, .44), (.12, .2, .2), rot=(-.3, 0, 0)), tube([(s * .24, .3, .36), (s * .27, .46, .2), (s * .26, .36, .06)], [.1, .07, .06], 10), ball((s * .26, .28, .05), (.08, .13, .05)),
        ]
        for i in (-1, 0, 1):
            clay += [ball((s * .24 + i * .045, -.35, .035), (.026, .05, .03), sub=2), ball((s * .26 + i * .05, .17, .035), (.028, .055, .03), sub=2)]
    body = fuse(clay, "dragon_mesh", .022, 4)
    slim(body, 3000)
    mark(body, 0)
    bits = [mark(tube([(0, -.56, 1.36), (0, -.74, 1.34), (0, -.91, 1.355)], [.085, .062, .034], 10, squash=.6), 1)]
    for s in S2:
        bits.append(mark(ball((s * .104, -.665, 1.475), (.024, .036, .02), rot=(.2, 0, s * .3), sub=2), 2))
        horn = [(s * .07, -.5, 1.53), (s * .13, -.37, 1.63), (s * .19, -.2, 1.68), (s * .2, -.05, 1.76)]
        bits.append(mark(tube(horn, [.045, .038, .025, .003], 8), 3, along=lambda p: max(0, (p.y + .5) / .45), at=(0, -.6, 1.45)))
        for j, (z, ln) in enumerate(((1.46, .18), (1.37, .14))):  # cheek spikes
            bits.append(mark(tube([(s * .1, -.49, z), (s * (.15 + ln * .35), -.49 + ln * .8, z + .03)], [.034, .003], 6), 3, along=lambda p: max(0, (p.y + .5) / .16), at=(0, -.6, 1.45)))
        for y, h in ((-.895, .045), (-.84, .03), (-.79, .028), (-.74, .025)):
            bits.append(mark(tube([(s * .05, y, 1.385), (s * .052, y, 1.385 - h)], [.012, .002], 5), 4, at=(0, -.75, 1.45)))
        for cx, cy in ((.24, -.39), (.26, .12)):
            for i in (-1, 0, 1):
                bits.append(mark(tube([(s * cx + i * .046, cy, .045), (s * cx + i * .05, cy - .055, .012)], [.018, .003], 6), 3, along=lambda _p: .7))
    # Spines from brow to tail, biggest over the shoulders.
    line_ = [V(p) for p in (neck[::-1] + [(0, .1, .84), (0, .35, .76)] + tail)]
    rad = [.1, .12, .15, .2, .0, .0, .17, .12, .09, .065, .04, .015]
    for i in range(13):
        k = i / 12 * (len(line_) - 1.01)
        j = int(k)
        p = line_[j].lerp(line_[j + 1], k - j)
        d = (line_[j + 1] - line_[j]).normalized()
        n = (Z - d * d.z) if abs(d.z) < .8 else Y - d * d.y
        n = (n if j >= 3 else V((0, 1, .25))).normalized()
        r = mix(rad[j], rad[j + 1], k - j)
        ln = .08 + .15 * math.sin(math.pi * min(1, (i + 2) / 12.5)) ** 1.2
        root = p + n * (r - .025)
        w = ln * .38
        o = mesh("sp", [root - d * w, root + V((.02, 0, 0)), root + d * w, root - V((.02, 0, 0)), root + n * ln + d * ln * .7], [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4)])
        bits.append(mark(o, 3, along=lambda q, a=root, b=ln: min(1, (q - a).length / b), at=root))
    tip = V(tail[-1])
    e = (V(tail[-1]) - V(tail[-2])).normalized()
    g = e.cross(Z).normalized()
    spade = mesh("spade", [tip - e * .03, tip + e * .05 + g * .1, tip + e * .24, tip + e * .05 - g * .1, tip + e * .07 + Z * .03, tip + e * .07 - Z * .03], [(0, 1, 4), (1, 2, 4), (2, 3, 4), (3, 0, 4), (1, 0, 5), (2, 1, 5), (3, 2, 5), (0, 3, 5)])
    bits.append(mark(spade, 3, along=.6, at=tip))

    W = {"root": V((.13, .06, .86)), "elbow": V((.42, .22, 1.2)), "wrist": V((.58, .02, 1.62)), "a": V((1.16, .3, 1.72)), "b": V((1.2, .52, 1.2)), "c": V((.86, .6, .78)), "end": V((.16, .42, .66))}
    for s, n in ((1, "L"), (-1, "R")):
        w = {k: sided(s, v) for k, v in W.items()}
        arm = fuse([tube([w["root"], w["elbow"], w["wrist"]], [.07, .05, .04], 8), ball(w["root"], .075), ball(w["elbow"], .056), ball(w["wrist"], .05)], "arm", .016, 3)
        slim(arm, 420)
        bits.append(mark(arm, 5))
        bits.append(mark(tube([w["wrist"], w["wrist"] + sided(s, (-.02, -.11, .09))], [.028, .003], 6), 3, along=.8, at=w["wrist"]))

        def bow(a, b, t, k=.09):
            return a.lerp(b, t) + V((0, 0, 1)) * k * math.sin(math.pi * t)

        for f in "abc":
            bits.append(mark(tube([bow(w["wrist"], w[f], t) for t in (0, .25, .5, .75, 1)], [.028, .022, .018, .012, .003], 6), 5))
        rows, cols = 7, 7
        spans = [("a", "b"), ("b", "c"), ("c", "end")]
        for i, (f, g_) in enumerate(spans):
            verts, al, ac = [], [], []
            for r in range(rows):
                t = r / (rows - 1)
                for c in range(cols):
                    u = c / (cols - 1)
                    if g_ == "end":  # the last panel runs back along the arm to the flank
                        p0 = bow(w["wrist"], w[f], t)
                        p1 = w["wrist"].lerp(w["elbow"], t * 2) if t < .5 else w["elbow"].lerp(w["end"], t * 2 - 1)
                    else:
                        p0, p1 = bow(w["wrist"], w[f], t), bow(w["wrist"], w[g_], t)
                    p = p0.lerp(p1, u)
                    mid = math.sin(math.pi * u)
                    p = p.lerp(w["wrist"].lerp(w["elbow"], .3), .16 * mid * t * t)  # the edge hangs in from tip to tip
                    p += V((0, .05 * mid * t, 0))
                    verts.append(p)
                    al.append(t)
                    ac.append(u)
            m = mesh("web", verts, grid_faces(rows, cols))
            ia, ic = iter(al), iter(ac)
            bits.append(mark(m, 6, along=lambda _p, q=ia: next(q), across=lambda _p, q=ic: next(q), seed=i))
    o = join([body, *bits], "dragon_mesh")

    def paint(t):
        (x, y, z), part, up = t.P.T, t.part, t.N[:, 2]
        crimson, red, orange, gold, white = c3(0x7c0d1c), c3(0xd42a14), c3(0xff7a14), c3(0xffc43a), c3(0xfff6cf)
        k = np.clip(.5 + .5 * up, 0, 1)
        col = blend(blend(orange, red, step(0, .4, k)), crimson, step(.5, 1, k) * .85)
        # The belly and throat, gold and lit: this is what brightens as its breath builds.
        front = step(.1, .7, -t.N[:, 1] * step(.3, .6, z) - up) * step(.22, .1, np.abs(x)) * (z < 1.36) * (part == 0) * step(.75, .5, y)
        col = blend(col, blend(orange, gold, step(.3, 1, front)), front)
        glow = front * .3
        # Wings: light through them at the root, dark at the edge, like the phoenix's feathers.
        web = part == 6
        leather = blend(blend(gold, orange, step(0, .3, t.along)), blend(red, crimson, step(.75, 1, t.along)), step(.3, .75, t.along))
        col = np.where(web[:, None], leather, col)
        glow = np.where(web, .3 * (1 - t.along), glow)
        horn = part == 3
        col = np.where(horn[:, None], blend(c3(0x8a4a2a), c3(0xffe9a8), step(.1, .9, t.along)), col)
        col[part == 4] = white
        col[part == 1] = blend(red, gold, step(.2, .9, up))[part == 1]
        col[part == 2] = c3(0xffc02a)
        return col, np.where(part == 2, 1, glow)

    bones = [
        ("hips", None, (0, .4, .56), (0, .55, .5)), ("chest", "hips", (0, .3, .62), (0, -.15, .74)), ("neck1", "chest", (0, -.2, .84), (0, -.42, 1.04)), ("neck2", "neck1", (0, -.42, 1.04), (0, -.48, 1.34)),
        ("head", "neck2", (0, -.5, 1.4), (0, -.86, 1.43)), ("jaw", "head", (0, -.56, 1.39), (0, -.86, 1.35)),
        ("tail1", "hips", tail[0], tail[1]), ("tail2", "tail1", tail[1], tail[2]), ("tail3", "tail2", tail[2], tail[4]), ("tail4", "tail3", tail[4], tail[5]),
    ]
    for s, n in ((1, "L"), (-1, "R")):
        w = {k: sided(s, v) for k, v in W.items()}
        bones += [("wing" + n, "chest", w["root"], w["elbow"]), ("fore" + n, "wing" + n, w["elbow"], w["wrist"]), ("fa" + n, "fore" + n, w["wrist"], w["a"]), ("fb" + n, "fore" + n, w["wrist"], w["b"]), ("fc" + n, "fore" + n, w["wrist"], w["c"]),
                  ("arm" + n, "hips", (s * .22, -.16, .6), (s * .24, -.24, .04)), ("leg" + n, "hips", (s * .23, .34, .4), (s * .26, .28, .04))]

    def allowed(part, p):
        n = "L" if p.x > 0 else "R"
        if part == 1:
            return ["jaw"]
        if part in (2, 4):
            return ["head"]
        if part == 6:
            return [b + n for b in ("wing", "fore", "fa", "fb", "fc")] + (["chest"] if p.x * (1 if p.x > 0 else -1) < .3 else [])
        if part == 5 or part == 3 and abs(p.x) > .4 and p.z > .9:
            return [b + n for b in ("wing", "fore", "fa", "fb", "fc")]
        if p.y > .52:
            return ["hips", "tail1", "tail2", "tail3", "tail4"]
        if p.z > 1.3:
            return ["head", "neck2"]
        if p.z > .78 and p.y < -.05:
            return ["chest", "neck1", "neck2"]
        if p.z < .42:
            return [("arm" if p.y < .04 else "leg") + n]
        return ["chest", "hips"] + [b + n for b in ("arm", "leg") if abs(p.x) > .15 and p.z < .6]

    def animate(rig):
        def wings(a, b, spread=0.0, sweep=0.0):
            out = {}
            for s, n in ((1, "L"), (-1, "R")):
                out["wing" + n] = [(Y, -s * a), (Z, -s * sweep)]
                out["fore" + n] = [(Y, -s * b)]
                for f, k in (("fa", 1), ("fb", .4), ("fc", -.4)):
                    out[f + n] = [(Y, -s * (b * .7 + spread * k))]
            return out

        loop = {}
        for f in range(0, 73, 6):
            a = f / 72 * math.tau
            b = math.sin(a)
            loop[f] = {
                "hips": ([], (0, 0, .01 * b)), "chest": [(X, .03 * b)], "neck1": [(X, .06 * math.sin(a - .6)), (Z, .07 * math.sin(a))], "neck2": [(X, -.05 * math.sin(a - .9))], "head": [(X, .05 * math.sin(a - 1.2)), (Z, .1 * math.sin(a - .4))], "jaw": [(X, -.03 + .03 * b)],
                **wings(.1 * math.sin(a - .3), .12 * math.sin(a - .9), .05 * math.sin(a - 1.3)),
                "tail1": [(Z, .06 * b)], "tail2": [(Z, .1 * math.sin(a - .7))], "tail3": [(Z, .14 * math.sin(a - 1.4))], "tail4": [(Z, .25 * math.sin(a - 2))],
            }
        keys(rig, "dragon_idle", loop)
        pose = lambda at, ch, n1, n2, hd, jw, wg, tl: {"hips": ([(X, ch * .35)], at), "chest": [(X, ch)], "neck1": [(X, n1)], "neck2": [(X, n2)], "head": [(X, hd)], "jaw": [(X, jw)], **wings(*wg), "tail1": [(X, tl)], "tail2": [(X, tl)], "tail3": [(X, tl * .6)], "tail4": []}
        rest = pose((0, 0, 0), 0, 0, 0, 0, -.03, (0, 0, 0), 0)
        blast = lambda j: pose((0, -.16, -.05 + j), .16, .62, .42, -.72, .6, (-.5, -.35, .3, .25), -.12)
        keys(rig, "dragon_attack", {
            0: rest,
            3: pose((0, .1, .04), -.22, -.5, -.45, .7, .2, (.42, .45, .25, -.2), .12),  # rears, wings up
            6: blast(0), 9: blast(.012), 12: blast(-.006), 15: blast(.01), 18: blast(0),  # holds through the fire
            24: pose((0, -.03, 0), .03, .15, .1, -.1, .15, (.12, .1, 0), 0),
            32: rest,
        })

    return Creature(o, "dragon", paint, bones, allowed, animate, ao=.3, two_sided=True)


# ---------- the golem ----------
def golem():
    """The Earth spell's own rock, stood up: faceted boulders held together by the light between them."""
    stones = []

    def rock(bone, at, r, seed, rot=(0, 0, 0), planes=24, tris=330, lo=.74):
        o = ball((0, 0, 0), 1, sub=4)
        chisel(o, planes, seed, lo, .95)
        o.data.transform(Matrix.Translation(at) @ Matrix.Diagonal((*r, 1)))
        o.data.update()
        apply(o, "DECIMATE", decimate_type="DISSOLVE", angle_limit=.16)  # whole faces, like struck stone
        apply(o, "TRIANGULATE")
        slim(o, tris // 2)
        stones.append((mark(o, 0, seed=len(stones), along=float(seed % 7) / 7, at=at), bone))

    rock("chest", (0, .02, 1.1), (.5, .36, .4), 3, planes=30, tris=820)
    rock("chest", (0, .14, 1.36), (.36, .26, .2), 11, tris=340)  # hump
    rock("hips", (0, .02, .64), (.3, .23, .19), 5, tris=360)
    rock("head", (0, -.3, 1.4), (.18, .17, .19), 8, tris=360)
    rock("head", (0, -.39, 1.475), (.2, .1, .062), 13, tris=200)  # brow
    rock("head", (0, -.33, 1.28), (.15, .12, .085), 17, tris=200)  # chin
    for s, n in ((1, "L"), (-1, "R")):
        k = 20 if s > 0 else 60
        big = 1.1 if s > 0 else .95  # one shoulder bigger than the other
        rock("arm" + n, (s * .58, .03, 1.3), (.27 * big, .27 * big, .24 * big), k, tris=420)
        rock("arm" + n, (s * .69, .0, .98), (.14, .15, .17), k + 1, tris=240)
        rock("fore" + n, (s * .73, -.09, .62), (.2, .21, .26), k + 2, tris=420)
        rock("fist" + n, (s * .72, -.16, .27), (.18, .18, .15), k + 3, tris=300)
        for i in range(3):
            rock("fist" + n, (s * .72 + (i - 1) * .1, -.31, .25), (.055, .075, .085), k + 5 + i, tris=90, planes=12)
        rock("leg" + n, (s * .24, .0, .42), (.16, .17, .16), k + 10, tris=260)
        rock("leg" + n, (s * .27, -.06, .14), (.2, .25, .15), k + 11, tris=340)
    who = [b for _, b in stones]
    pieces = [o for o, _ in stones]

    def extra(o, part, bone, **k):
        pieces.append(mark(o, part, seed=len(who), **k))
        who.append(bone)

    for s, n in ((1, "L"), (-1, "R")):
        extra(ball((s * .078, -.47, 1.392), (.046, .03, .02), rot=(0, s * -.38, 0), sub=2), 1, "head")
        extra(ball((s * .66, .01, 1.13), .085, sub=2), 2, "arm" + n)
        extra(ball((s * .71, -.04, .82), .085, sub=2), 2, "fore" + n)
        extra(ball((s * .725, -.13, .42), .085, sub=2), 2, "fist" + n)
        extra(ball((s * .25, -.02, .29), .08, sub=2), 2, "leg" + n)
    extra(ball((0, .02, .8), (.19, .16, .12), sub=2), 2, "hips")
    extra(ball((0, -.14, 1.36), (.12, .09, .09), sub=2), 2, "head")
    # A few crystals on the bigger shoulder and the hump.
    rnd = random.Random(5)
    for at, bone, n in (((.6, .1, 1.5), "armL", 3), ((-.02, .25, 1.5), "chest", 2)):
        for i in range(n):
            d = V((rnd.gauss(0, .35), rnd.gauss(.1, .35), 1)).normalized()
            p = V(at) + V((rnd.gauss(0, .07), rnd.gauss(0, .06), -.06))
            h = (.4, .27, .2)[i]
            w = h * .24
            o = tube([p, p + d * h * .72, p + d * h], [w * .8, w, .002], 5)
            extra(o, 3, bone, along=lambda q, a=p, b=h: (q - a).length / b)
    stone = join([p for p, _ in stones], "golem_mesh")
    o = join([stone, *pieces[len(stones):]], "golem_mesh")
    follow = [who[round(x)] for x in tagged(o, "seed")]

    def paint(t):
        z, part, up = t.P[:, 2], t.part, t.N[:, 2]
        low, mid, top = c3(0x5a4226), c3(0xa8824e), c3(0xe0b878)  # the Earth rock's colours
        own = np.clip(.5 + .5 * up + .25 * (z - t.az), 0, 1)
        col = blend(blend(low, mid, own * 2), top, own * 2 - 1)
        col = col * (.86 + .28 * ((t.seed * .618) % 1))[:, None]  # no two stones quite alike
        col = blend(col, c3(0x7d9a3c), (part == 0) * step(.45, .9, up) * step(1.2, 1.45, z) * .75)  # moss on its shoulders
        lit = (part == 1) | (part == 2)
        col[lit] = c3(0xffb03c)
        cr = part == 3
        col = np.where(cr[:, None], blend(c3(0xc8641a), c3(0xffe08a), t.along), col)
        return col, np.where(part == 1, 1, np.where(part == 2, .75, np.where(cr, .25 + .55 * t.along, 0)))

    bones = [
        ("hips", None, (0, 0, .62), (0, 0, .8)), ("chest", "hips", (0, 0, .82), (0, 0, 1.4)), ("head", "chest", (0, -.16, 1.36), (0, -.42, 1.42)),
    ]
    for s, n in ((1, "L"), (-1, "R")):
        bones += [("arm" + n, "chest", (s * .5, .02, 1.3), (s * .7, -.02, .84)), ("fore" + n, "arm" + n, (s * .7, -.02, .84), (s * .72, -.13, .44)), ("fist" + n, "fore" + n, (s * .72, -.13, .42), (s * .72, -.22, .2)), ("leg" + n, None, (s * .22, 0, .56), (s * .26, -.02, .1))]

    def animate(rig):
        loop = {}
        for f in range(0, 91, 9):
            a = f / 90 * math.tau
            b = math.sin(a)
            loop[f] = {"hips": ([], (0, 0, .014 * b)), "chest": ([(X, .03 * b), (Y, .02 * math.sin(a - .5))], (0, 0, .01 * b)), "head": ([(Z, .16 * math.sin(a - .4)), (X, -.03 * b)], (0, 0, .012 * math.sin(a - .8)))}
            for s, n in ((1, "L"), (-1, "R")):
                loop[f].update({"arm" + n: ([(X, .05 * math.sin(a - .8 - s * .3)), (Y, s * .03 * b)], (0, 0, .014 * math.sin(a - 1))), "fore" + n: ([(X, -.07 - .05 * math.sin(a - 1.3))], (0, 0, .01 * math.sin(a - 1.6))), "fist" + n: ([], (0, 0, .012 * math.sin(a - 2.2))), "leg" + n: []})
        keys(rig, "golem_idle", loop)
        arms = lambda a, f, w, k: {**{"arm" + n: ([(X, a), (Z, s * w)], (0, 0, 0)) for s, n in ((1, "L"), (-1, "R"))}, **{"fore" + n: ([(X, f)], (0, 0, 0)) for n in "LR"}, **{"fist" + n: ([(X, k)], (0, 0, 0)) for n in "LR"}}
        pose = lambda at, hp, ch, hd, am: {"hips": ([(X, hp)], at), "chest": ([(X, ch)], (0, 0, 0)), "head": ([(X, hd)], (0, 0, 0)), **arms(*am), "legL": [], "legR": []}
        rest = pose((0, 0, 0), 0, 0, 0, (0, -.07, 0, 0))
        keys(rig, "golem_attack", {
            0: rest,
            4: pose((0, .12, -.04), -.1, -.3, .2, (-.5, -1.3, -.25, 0)),  # leans back, hands up behind the stone
            7: pose((0, -.2, -.05), .14, .34, -.3, (-1.75, -.1, .22, .3)),  # shoves it
            10: pose((0, -.24, -.08), .16, .42, -.34, (-1.7, .05, .25, .4)),
            16: pose((0, -.12, -.04), .08, .2, -.1, (-.9, -.2, .1, .1)),
            27: rest,
        })

    c = Creature(o, "golem", paint, bones, None, animate, ao=.3, two_sided=False)
    c.stiff = follow
    return c


# ---------- the fairy ----------
def fairy():
    """A small sprite with a luna moth's long-tailed wings, and a skirt of petals."""
    H = 1.72  # chin height
    clay = [
        ball((0, -.01, H + .12), (.125, .125, .135)), ball((0, -.06, H + .05), (.085, .075, .07)),
        tube([(0, 0, H + .02), (0, .005, H - .06)], [.035, .035], 8), ball((0, 0, H - .13), (.085, .058, .08)), ball((0, .005, H - .24), (.055, .045, .08)), ball((0, .01, H - .34), (.085, .07, .07)),
    ]
    hand = {}
    for s in S2:
        e, w = V((s * .17, -.04, H - .22)), V((s * .2, -.17, H - .14) if s > 0 else (s * .19, -.14, H - .3))
        hand[s] = (e, w)
        clay += [tube([(s * .07, 0, H - .1), e, w], [.03, .022, .017], 8), ball(w, (.024, .03, .022), sub=2), ball((s * .118, 0, H + .1), (.02, .03, .035), sub=2),
                 tube([(s * .045, .01, H - .36), (s * .05, -.04, H - .56), (s * .045, .04, H - .76), (s * .04, .02, H - .87)], [.045, .032, .022, .012], 8)]
    body = fuse(clay, "fairy_mesh", .0125, 3)
    slim(body, 2000)
    mark(body, 0)
    bits = []
    for s in S2:
        bits.append(mark(ball((s * .045, -.129, H + .122), .009, sub=1), 7, at=(0, 0, H + .12)))
        bits.append(mark(ball((s * .052, -.113, H + .105), (.028, .016, .038), rot=(0, 0, s * .25), sub=2), 1, at=(0, 0, H + .12), along=lambda p: (p.z - H - .067) / .076))
    # Hair: big swept locks, longer behind.
    rnd = random.Random(2)
    for i in range(30):
        a = rnd.uniform(0, math.tau)
        up = rnd.uniform(-.25, 1)
        n = V((math.cos(a) * math.sqrt(1 - up * up), math.sin(a) * math.sqrt(1 - up * up), up))
        if n.y < -.35 and up < .4:
            continue
        p = V((0, .0, H + .125)) + V((n.x * .122, n.y * .122, n.z * .132))
        back = smooth01(-.5, .8, n.y)
        d = (V((n.x * .9, .55 + .5 * back, -.35 - .9 * back + .5 * up)) + n * .25).normalized()
        bits.append(blade(2, p, d, d.cross(n), .15 + .22 * back, .13, -.35, 4, rnd.random(), at=(0, 0, H + .12)))
    for k in (-.85, -.5, -.2, .1, .4, .75):  # fringe
        bits.append(blade(2, (k * .1, -.06 + .03 * k * k, H + .24), (k * .8, -.85, -.5), (1, 0, 0), .135, .08, -.55, 4, rnd.random(), at=(0, 0, H + .12)))
    for s in S2:  # antennae
        path = [V((s * .04, -.06, H + .24)), V((s * .09, -.12, H + .36)), V((s * .17, -.15, H + .44)), V((s * .26, -.15, H + .46))]
        bits.append(mark(tube(path, [.011, .009, .008, .007], 5), 3, at=(0, 0, H + .2)))
        bits.append(mark(ball(path[-1], .024, sub=2), 3, at=(0, 0, H + .2)))
    for row, (z, ln, n, out) in enumerate(((H - .3, .3, 8, .42), (H - .27, .22, 7, .62))):  # petals
        for i in range(n):
            a = (i + row * .5) / n * math.tau
            c = V((math.cos(a), math.sin(a) * .85, 0))
            r = .05 if row < 2 else .06
            d = (c * out + V((0, 0, -1 if row < 2 else -.5))).normalized()
            bits.append(blade(4, V((0, .005, z)) + c * r, d, d.cross(c), ln, .18, .25, 4, row + i / n * .9, at=(0, 0, H - .3 if row < 2 else H - .12)))

    # Wings: each a fan of rays from the shoulder, its outline drawn as a length for every angle.
    fore = [(1.36, .34), (1.2, .78), (1.02, 1.0), (.84, 1.0), (.6, .86), (.36, .72), (.12, .6), (-.1, .46)]
    hind = [(.12, .44), (-.14, .62), (-.4, .72), (-.64, .76), (-.82, .84), (-.94, 1.12), (-1.02, 1.42), (-1.085, 1.5), (-1.14, 1.4), (-1.2, 1.0), (-1.27, .62), (-1.42, .44)]
    ROOT = V((.035, .06, H - .12))
    for s in S2:
        for w, (shape, y, sc) in enumerate(((fore, .0, .98), (hind, .03, .78))):
            rows, sub = 8, 4
            rays = []
            for (a0, r0), (a1, r1) in zip(shape, shape[1:]):
                rays += [(mix(a0, a1, i / sub), mix(r0, r1, i / sub)) for i in range(sub)]
            rays.append(shape[-1])
            verts, al, ac = [], [], []
            for r in range(rows):
                t = r / (rows - 1)
                for i, (a, ln) in enumerate(rays):
                    d = ln * sc * (.03 + .97 * t)
                    bend = a if w == 0 or ln < .9 else a - .1 * t * t  # tails sweep out
                    p = ROOT + V((math.cos(bend) * d, y + .12 * t * t + .1 * d, math.sin(bend) * d))
                    verts.append(sided(s, p))
                    al.append(t)
                    ac.append(i / (len(rays) - 1))
            m = mesh("wing", verts, grid_faces(rows, len(rays), flip=s < 0))
            ia, ic = iter(al), iter(ac)
            bits.append(mark(m, 5 + w, along=lambda _p, q=ia: next(q), across=lambda _p, q=ic: next(q), at=sided(s, ROOT + V((.15, 0, .1 if w == 0 else -.1)))))
        for side in S2:  # one round spot on each upper wing, both faces of it
            for part, size, off in ((8, .1, .008), (9, .05, .013)):
                a, d = .8, .64
                c = ROOT + V((math.cos(a) * d, .12 * .43 + .1 * d, math.sin(a) * d))
                out, across = V((math.cos(a), .25, math.sin(a))).normalized(), V((-math.sin(a), 0, math.cos(a)))
                n = out.cross(across).normalized() * off * side
                ring = [c + n + out * size * math.cos(i / 14 * math.tau) + across * size * math.sin(i / 14 * math.tau) for i in range(14)]
                dot = mesh("spot", [sided(s, p) for p in [c + n, *ring]], [(0, i + 1, (i + 1) % 14 + 1) for i in range(14)])
                bits.append(mark(dot, part, at=sided(s, ROOT + V((.15, 0, .1)))))
    o = join([body, *bits], "fairy_mesh")

    def paint(t):
        (x, y, z), part = t.P.T, t.part
        plum, pink, pale, mint = c3(0x9c2f96), c3(0xff6fc0), c3(0xffe0f2), c3(0xa8ffe0)
        body_ = part == 0
        col = blend(c3(0xffd2c2), c3(0xff9aa8), body_ * (y < -.05) * step(.05, .015, np.hypot(np.abs(x) - .07, z - H - .06)) * .7)
        col = blend(col, blend(plum, pink, step(H - .3, H - .1, z)), body_ * step(H - .06, H - .09, z) * (np.abs(x) < .1) * (z > H - .44))
        col = blend(col, plum, body_ * step(H - .58, H - .66, z))
        soft = (part == 2) | (part == 4)  # hair and petals
        col = np.where(soft[:, None], blend(blend(plum, pink, step(0, .55, t.along)), pale, step(.6, 1, t.along)), col)
        glow = np.where(soft, step(.5, 1, t.along) * .35, 0)
        wing = (part == 5) | (part == 6)
        w = blend(blend(pale, pink, step(0, .3, t.along)), mint, step(.35, .85, t.along))
        w = blend(w, plum, step(.86, 1, t.along) * .8)
        col = np.where(wing[:, None], w, col)
        glow = np.where(wing, .35 * step(1, .5, t.along) + .1, glow)
        for k, c, g in ((1, 0x3a1048, 0), (3, 0xffe9a8, .5), (7, 0xffffff, 1), (8, 0xffe27a, .6), (9, 0x7a2a8c, 0)):
            col[part == k] = c3(c)
            glow = np.where(part == k, g, glow)
        col = blend(col, pink, (part == 1) * step(.5, .05, t.along) * .9)
        return col, glow

    bones = [("root", None, (0, .01, H - .34), (0, .01, H - .24)), ("chest", "root", (0, 0, H - .24), (0, 0, H - .05)), ("head", "chest", (0, 0, H), (0, 0, H + .2)), ("skirt", "root", (0, 0, H - .3), (0, 0, H - .5))]
    for s, n in ((1, "L"), (-1, "R")):
        e, w = hand[s]
        bones += [("arm" + n, "chest", (s * .07, 0, H - .1), e), ("hand" + n, "arm" + n, e, w), ("leg" + n, "root", (s * .045, .01, H - .38), (s * .05, -.04, H - .56)), ("shin" + n, "leg" + n, (s * .05, -.04, H - .56), (s * .04, .02, H - .87)),
                  ("fore" + n, "chest", sided(s, ROOT), sided(s, ROOT + V((.5, .05, .5)))), ("hind" + n, "chest", sided(s, ROOT), sided(s, ROOT + V((.4, .05, -.4))))]

    def allowed(part, p):
        n = "L" if p.x > 0 else "R"
        if part in (1, 2, 3, 7):
            return ["head"]
        if part == 4:
            return ["skirt"] if p.z < H - .2 else ["chest"]
        if part in (5, 6, 8, 9):
            return [("hind" if part == 6 else "fore") + n]
        if p.z > H:
            return ["head"]
        if p.z < H - .37:
            return ["leg" + n, "shin" + n]
        if abs(p.x) > .085:
            return ["arm" + n, "hand" + n]
        return ["root", "chest"]

    def animate(rig):
        def wings(a, b, extra=0.0):
            # They beat about the upright axis, like a moth held facing you.
            return {**{"fore" + n: [(Z, s * a), (Y, -s * extra)] for s, n in ((1, "L"), (-1, "R"))}, **{"hind" + n: [(Z, s * b), (Y, s * extra * .6)] for s, n in ((1, "L"), (-1, "R"))}}

        loop = {}
        for f in range(0, 49, 2):  # four beats
            a = f / 12 * math.tau
            slow = f / 48 * math.tau
            loop[f] = {**wings(.38 + .42 * math.sin(a), .34 + .34 * math.sin(a - .7)), "root": ([(X, .08)], (0, 0, -.02 * math.sin(a))), "skirt": [(X, .1 * math.sin(slow)), (Y, .06 * math.sin(slow - 1))], "head": [(Y, .1 * math.sin(slow)), (Z, .12 * math.sin(slow - .6))], "chest": [(X, -.05)],
                       "legL": [(X, .12 + .1 * math.sin(slow))], "legR": [(X, -.05 + .1 * math.sin(slow + 1))], "shinL": [(X, .35 + .1 * math.sin(slow - .5))], "shinR": [(X, .2 + .1 * math.sin(slow + .6))],
                       "armL": [(X, .06 * math.sin(slow))], "armR": [(X, -.06 * math.sin(slow))], "handL": [], "handR": []}
        keys(rig, "fairy_idle", loop)
        pose = lambda at, rt, ch, hd, aL, aR, wg, lg: {"root": (rt, at), "chest": ch, "head": hd, "armL": aL, "armR": aR, "handL": [], "handR": [], **wings(*wg), "legL": [(X, lg)], "legR": [(X, lg * .6)], "shinL": [(X, lg + .3)], "shinR": [(X, lg + .2)], "skirt": [(X, lg * .6)]}
        rest = pose((0, 0, 0), [(X, .08)], [(X, -.05)], [], [], [], (.38, .34), .1)
        keys(rig, "fairy_attack", {
            0: rest,
            3: pose((0, .08, .05), [(X, -.2)], [(Z, .5)], [(Z, -.3)], [(X, .5), (Z, .9)], [(Z, -.4)], (1.0, .9, .1), .4),  # winds round
            6: pose((0, -.16, .06), [(X, .3)], [(Z, -.55)], [(Z, .4)], [(X, -1.2), (Z, -.5)], [(X, -.6), (Z, .5)], (-.25, -.15, .15), -.35),  # flings the dust, wings snap open
            9: pose((0, -.18, .05), [(X, .3)], [(Z, -.7)], [(Z, .5)], [(X, -1.3), (Z, -.9)], [(X, -.5), (Z, .6)], (.5, .5, .1), -.4),
            13: pose((0, -.1, .03), [(X, .2)], [(Z, -.4)], [(Z, .25)], [(X, -.8), (Z, -.5)], [(X, -.3)], (-.1, .0), -.2),
            17: pose((0, -.04, .01), [(X, .12)], [(Z, -.15)], [(Z, .1)], [(X, -.3)], [], (.7, .6), 0),
            22: rest,
        })

    return Creature(o, "fairy", paint, bones, allowed, animate, ao=.12, two_sided=True)


# ---------- the raven ----------
SH, EL, WR, TP = V((.07, -.05, .06)), V((.34, .06, .16)), V((.62, -.1, .18)), V((.84, -.04, .16))


def raven():
    """The phoenix's dark cousin, always on the wing: the same layered feathers, night blue running out to violet light."""
    C = V((0, 0, 1.6))
    clay = [
        ball(C + V((0, .0, 0)), (.135, .27, .135)), ball(C + V((0, -.14, .03)), (.145, .18, .15)), ball(C + V((0, .22, -.01)), (.08, .17, .07)),
        tube([C + V(p) for p in ((0, -.22, .07), (0, -.33, .15), (0, -.4, .2))], [.13, .115, .1], 12), ball(C + V((0, -.43, .215)), (.1, .125, .1)),
    ]
    m0 = lambda s, p: C + V((s * p.x, p.y, p.z))
    for s in S2:
        clay += [tube([m0(s, p) for p in (V((.02, -.05, .04)), SH, EL, WR, TP)], [.07, .065, .045, .034, .012], 8, squash=.75), ball(C + V((s * .05, -.5, .255)), (.03, .05, .016), rot=(.3, 0, s * -.35))]
        clay += [tube([C + V((s * .06, .06, -.1)), C + V((s * .065, .02, -.19)), C + V((s * .065, .07, -.26))], [.045, .026, .013], 8)]
    body = fuse(clay, "raven_mesh", .0165, 3)
    slim(body, 1800)
    mark(body, 0)
    H = C + V((0, -.43, .21))
    bits = [
        mark(tube([C + V(p) for p in ((0, -.51, .222), (0, -.6, .226), (0, -.68, .208), (0, -.735, .16))], [.052, .043, .026, .003], 8), 1),
        mark(tube([C + V(p) for p in ((0, -.5, .178), (0, -.6, .175), (0, -.69, .168))], [.036, .025, .003], 8), 2),
    ]
    for s in S2:
        bits.append(mark(ball(C + V((s * .08, -.49, .228)), (.017, .027, .019), rot=(.2, 0, s * .25), sub=2), 3, at=H))
        for a in (-.5, 0, .5, math.pi):  # toes
            f = C + V((s * .065, .07, -.262))
            d = V((math.sin(a) * .8, -math.cos(a), -.5)).normalized()
            bits.append(mark(tube([f, f + d * .05, f + d * .085 + V((0, 0, -.03))], [.012, .01, .002], 5), 1, at=f))
    rnd = random.Random(3)
    for s in S2:
        m = lambda p: V((s * p.x, p.y, p.z))

        def add(part, p, ang, ln, w, bend, seg, z=0.0):
            d = V((math.cos(ang), math.sin(ang), -.02))
            bits.append(blade(part, C + m(p + V((0, .01, z))), m(d), m(V((-math.sin(ang), math.cos(ang), 0))), ln, w, bend, seg, rnd.random(), at=C + m(p)))

        for i in range(9):  # fingers of the wing, long and split
            k = i / 8
            add(4, TP.lerp(WR, k), mix(-.2, 1.2, k), .6 - .18 * abs(k - .25), .115, .09, 6, -.005 * i)
        for i in range(8):
            k = i / 7
            add(4, WR.lerp(EL, k), mix(1.25, 1.6, k), .43 - .05 * k, .115, .05, 5, -.012 - .002 * i)
        for i in range(5):
            k = i / 4
            add(4, EL.lerp(SH, k * .95), mix(1.6, 1.8, k), .38 - .06 * k, .115, .04, 5, -.014)
        for part, ln, z in ((5, .25, .022), (6, .15, .04)):
            for i in range(12):
                k = i / 11
                p = TP.lerp(WR, k / .3) if k < .3 else WR.lerp(EL, (k - .3) / .35) if k < .65 else EL.lerp(SH, (k - .65) / .35)
                add(part, p + V((0, -.015, 0)), mix(.35, 1.65, smooth01(0, .7, k)) + rnd.uniform(-.06, .06), ln, .1, .05, 4, z)
    for i in range(9):  # wedge tail
        k = i / 8 * 2 - 1
        bits.append(blade(7, C + V((k * .035, .3, .0 + .006 * (i % 2))), (k * .5, 1, -.12), (1, -k * .5, 0), .62 - .2 * abs(k), .115, -.03, 6, rnd.random()))
    bits += scatter(body, 8, lambda p, n: smooth01(1.62, 1.72, p.z) * smooth01(-.1, -.24, p.y) * (abs(p.x) < .16) * (1 - smooth01(-.44, -.5, p.y)) * .9 + .6 * smooth01(-.1, -.2, p.y) * smooth01(.2, .6, -n.y) * (p.z < 1.75),
                    lambda p: (p.x, 1, -.5 if p.z < 1.72 else .05), .085, .17, .1, .3, 5)  # shaggy throat and nape
    for k in (-1, -.4, .4, 1):  # crest
        bits.append(blade(8, H + V((k * .03, .02, .088)), (k * .35, 1, .55), (1, 0, 0), .15 - .03 * abs(k), .045, -.3, 4, .5, at=H))
    o = join([body, *bits], "raven_mesh")

    def paint(t):
        part, up = t.part, t.N[:, 2]
        ink, night, violet, pale = c3(0x1d1640), c3(0x35307c), c3(0x7a4dff), c3(0xd9c8ff)
        col = blend(ink, night, .5 + .5 * up)
        big, small = (part == 4) | (part == 7), (part == 5) | (part == 6) | (part == 8)
        col = np.where(big[:, None], blend(blend(ink, night, step(0, .4, t.along)), violet, step(.35, .9, t.along)), col)
        col = np.where(small[:, None], blend(ink, blend(night, violet, .45 * np.ones(len(up))), step(.2, 1, t.along)), col)
        quill = (1 - np.abs(t.across)) * np.where(big, .35, .12)
        col = blend(col, pale, np.where(big | small, quill, 0) + big * step(.85, 1.05, t.along) * .5)
        col[(part == 1) | (part == 2)] = c3(0x6a6488)
        col[part == 3] = c3(0xb48aff)
        glow = np.where(big, .15 + step(.5, 1, t.along) * .6, np.where(small, step(.6, 1, t.along) * .25, 0))
        return col, np.where(part == 3, 1, glow)

    b = [("root", None, C, C + V((0, .2, 0))), ("chest", "root", C + V((0, -.02, 0)), C + V((0, -.2, .04))), ("neck", "chest", C + V((0, -.22, .07)), C + V((0, -.36, .17))), ("head", "neck", C + V((0, -.36, .18)), C + V((0, -.52, .22))), ("beak", "head", C + V((0, -.47, .19)), C + V((0, -.68, .17))),
         ("tail1", "root", C + V((0, .26, 0)), C + V((0, .5, -.02))), ("tail2", "tail1", C + V((0, .5, -.02)), C + V((0, .9, -.07))), ("feet", "root", C + V((0, .05, -.1)), C + V((0, .05, -.26)))]
    for s, n in ((1, "L"), (-1, "R")):
        b += [("upper" + n, "chest", m0(s, SH), m0(s, EL)), ("fore" + n, "upper" + n, m0(s, EL), m0(s, WR)), ("hand" + n, "fore" + n, m0(s, WR), m0(s, TP)), ("tip" + n, "hand" + n, m0(s, TP), m0(s, TP + V((.35, .1, 0))))]

    def animate(rig):
        def beat(p, amp=1.0, lift=0.0):
            out = {}
            rising = max(0, math.sin(p - math.pi))
            for s, n in ((1, "L"), (-1, "R")):
                ax = -Y * s
                out["upper" + n] = [(ax, lift + .12 + .55 * amp * math.cos(p)), (X, .12 * amp * math.sin(p))]
                out["fore" + n] = [(ax, -.06 + .3 * amp * math.cos(p - .75)), (Z, -s * .28 * rising)]
                out["hand" + n] = [(ax, .34 * amp * math.cos(p - 1.35)), (Z, -s * .4 * rising)]
                out["tip" + n] = [(ax, .34 * amp * math.cos(p - 2.0))]
            return out

        loop = {}
        for f in range(0, 41, 2):  # two beats
            p = f / 20 * math.tau
            w = f / 40 * math.tau
            loop[f] = {**beat(p), "root": ([(X, -.32 + .05 * math.sin(p))], (0, 0, -.06 * math.cos(p - .4))), "neck": [(X, .16)], "head": [(X, .18 - .04 * math.sin(p)), (Z, .16 * math.sin(w))], "beak": [(X, .03)], "tail1": [(X, .12 * math.cos(p - 1.2))], "tail2": [(X, .16 * math.cos(p - 2)), (Z, .08 * math.sin(w))], "feet": [(X, .5)], "chest": []}
        keys(rig, "raven_idle", loop)

        def fold(up, fo, ha, sweep):
            out = {}
            for s, n in ((1, "L"), (-1, "R")):
                ax = -Y * s
                out.update({"upper" + n: [(ax, up), (Z, s * sweep)], "fore" + n: [(ax, fo), (Z, s * sweep * .4)], "hand" + n: [(ax, ha), (Z, s * sweep * .5)], "tip" + n: [(ax, ha * .5)]})
            return out

        pose = lambda at, rt, nk, hd, bk, wg, tl: {"root": ([(X, rt)], at), "chest": [], "neck": [(X, nk)], "head": [(X, hd)], "beak": [(X, bk)], **fold(*wg), "tail1": [(X, tl)], "tail2": [(X, tl)], "feet": [(X, .5)]}
        rest = pose((0, 0, 0), -.32, .16, .18, .03, (.67, .16, .07, 0), .04)
        keys(rig, "raven_attack", {
            0: rest,
            2: pose((0, .14, .12), -.75, -.1, .6, .3, (1.0, .4, .3, -.15), -.25),  # throws its wings up
            5: pose((0, -.35, -.1), .3, .25, -.2, .8, (.25, -.1, -.15, .95), .1),  # folds and dives, beak open
            7: pose((0, -.5, -.16), .26, .3, -.1, .15, (.15, -.15, -.2, 1.05), .12),
            10: pose((0, -.42, -.1), -.1, .1, .1, .05, (.0, -.3, -.4, .35), .3),
            15: pose((0, -.16, .03), -.6, .05, .4, .03, (.9, .35, .3, 0), -.1),
            21: rest,
        })

    def allowed(part, p):
        n = "L" if p.x > 0 else "R"
        q = p - C
        if part == 2:
            return ["beak"]
        if part in (1, 3) and q.y < -.3:
            return ["head"]
        if part == 1:
            return ["feet"]
        if part == 7:
            return ["tail1"]
        if part in (4, 5, 6):
            return [x + n for x in ("upper", "fore", "hand")]
        if abs(q.x) > .15:
            return [x + n for x in ("upper", "fore", "hand")]
        if q.z < -.12:
            return ["feet"]
        return ["root", "chest"] if q.y > -.15 else ["chest", "neck", "head"]

    c = Creature(o, "raven", paint, b, allowed, animate, ao=.12, two_sided=True)
    c.bend = {4: "tip", 7: "tail2"}  # long feathers bend: their ends lag behind
    return c


# ---------- loose pieces for the attacks ----------
def fangs():
    """One jaw of a spirit wolf: a curved row of teeth on a thin gum, pointing down. The lower jaw is this one flipped."""
    parts = []
    for i in range(9):
        k = i / 8 * 2 - 1
        a = k * 1.35
        p = V((math.sin(a) * .42, -math.cos(a) * .62 + .2, 0))
        h = {1: .34, 7: .34}.get(i, .34 if abs(abs(k) - .5) < .13 else .16)
        parts.append(tube([p + V((0, 0, .04)), p + V((0, .0, -h * .5)), p + V((0, .05, -h))], [.055, .042, .003], 7))
    gum = tube([(math.sin(a) * .42, -math.cos(a) * .62 + .2, .05) for a in np.linspace(-1.45, 1.45, 13)], [.02] + [.05] * 11 + [.02], 7)
    return join([gum, *parts], "fangs")


def quill():
    """One long feather, tip forward."""
    verts, faces, _ = feather((0, .4, 0), -Y, X, .8, .17, .05, 8)
    return mesh("quill", verts, faces)


# ---------- putting one together ----------
class Creature:
    def __init__(self, ob, name, paint, bones, allowed, animate, ao, two_sided):
        self.ob, self.name, self.paint, self.bones, self.allowed, self.animate = ob, name, paint, bones, allowed, animate
        self.ao, self.two_sided = ao, two_sided
        self.stiff = None
        self.bend = {}

    def build(self):
        o = self.ob
        ao = np.array(shadows(o, self.ao, rays=40, two_sided=self.two_sided))
        me = o.data
        t = SimpleNamespace(P=np.array([v.co[:] for v in me.vertices]), N=np.array([v.normal[:] for v in me.vertices]), **{m: np.array(tagged(o, m)) for m in MARKS})
        t.part = np.round(t.part)
        col, glow = self.paint(t)
        col = col * (1 - .75 * (1 - ao) * (glow < .9))[:, None]  # as deep as the phoenix's shadows
        layer = me.color_attributes.new("Col", "FLOAT_COLOR", "POINT")
        layer.data.foreach_set("color", np.column_stack([np.clip(col, 0, 1), np.clip(glow, 0, 1)]).ravel())
        me.color_attributes.active_color = layer
        me.calc_loop_triangles()
        print(f"MADE {self.name}: {len(me.loop_triangles)} tris")
        follow = self.stiff
        part, along = tagged(o, "part"), tagged(o, "along")
        rig = rig_up(o, self.name, self.bones, self.allowed, (lambda i: {follow[i]: 1}) if follow else None)
        for k, bone in self.bend.items():
            for v in o.data.vertices:
                if round(part[v.index]) == k:
                    w = smooth01(.25, 1, along[v.index]) * .8
                    b = bone if bone[-1].isdigit() else bone + ("L" if v.co.x > 0 else "R")
                    old = [(g.group, g.weight) for g in v.groups]
                    if bone == "tip" and o.vertex_groups[max(old, key=lambda g: g[1])[0]].name[:-1] != "hand":
                        continue
                    for g, x in old:
                        o.vertex_groups[g].add([v.index], x * (1 - w), "REPLACE")
                    (o.vertex_groups.get(b) or o.vertex_groups.new(name=b)).add([v.index], w, "REPLACE")
        done(o)
        self.animate(rig)
        return rig


ALL = {"wolf": wolf, "dragon": dragon, "golem": golem, "fairy": fairy, "raven": raven}
