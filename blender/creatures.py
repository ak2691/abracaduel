"""The living ones: Doom's skull and reaper, Sunfire's phoenix. The reaper and phoenix are rigged and animated."""
import math
import random

import bpy
from mathutils import Matrix

from lib import (V, X, Y, Z, action, apply, armature, ball, carve, clamp, fbm, finish, fuse, grid_faces, join, lin, mesh, mix, move,
                 normals_out, paint, shadows, skin, slim, smooth01, tag, tagged, tube, turn)

BONE, BONE_LOW = lin(0xe6dcc0), lin(0x7d6a4c)


# ---------- Doom: the skull ----------
def tooth(x, y, z, yaw, w, h, up):
    """A worn peg, wider at the gum, set in the jaw's curve."""
    o = ball((0, 0, 0), (w, .026, h), sub=2)
    o.data.transform(Matrix.Translation((x, y, z)) @ Matrix.Rotation(yaw, 4, "Z"))
    return tag(o, part=1.0)


def skull():
    """Old and angry: heavy slanted brows over deep sockets, hollow cheeks, cracked crown. About 0.9 tall."""
    s2 = (1, -1)
    clay = [ball((0, .1, .17), (.35, .45, .34), sub=4), ball((0, -.12, .19), (.29, .28, .25)), ball((0, -.24, -.19), (.17, .16, .17)), ball((0, -.37, .0), (.042, .05, .12)),
            tube([(math.sin(a) * .15, -.2 - math.cos(a) * .17, -.295) for a in [(i / 8 - .5) * 2.3 for i in range(9)]], [.045] * 9, 8)]  # the gum the teeth sit in
    for s in s2:
        clay += [
            ball((s * .145, -.315, .09), (.145, .075, .046), rot=(.1, s * -.34, s * -.42)),  # brow, low in the middle
            ball((s * .235, -.235, -.115), (.085, .085, .055), rot=(0, s * .35, s * -.6)),  # cheekbone
            tube([(s * .26, -.2, -.11), (s * .315, -.08, -.1), (s * .305, .07, -.08)], [.04, .028, .036], 8),  # arch to the ear
            ball((s * .12, -.31, -.16), (.07, .07, .1)),
            ball((s * .3, .12, -.13), (.06, .08, .09)),
        ]
    o = fuse(clay, "skull", .02, 5)
    cut = []
    for s in s2:
        cut += [
            ball((s * .155, -.40, -.012), (.112, .21, .088), rot=(0, s * -.32, s * .12)),  # eye socket, slanted
            ball((s * .034, -.42, -.155), (.034, .1, .07), rot=(0, s * .28, 0)),  # nose
            ball((s * .43, -.1, .02), (.085, .16, .13)),  # temple
            ball((s * .265, -.2, -.28), (.07, .15, .1)),  # hollow cheek
        ]
    carve(o, cut)
    apply(o, "REMESH", mode="VOXEL", voxel_size=.017)
    apply(o, "SMOOTH", factor=.5, iterations=3)

    def crack(p):
        """A jagged split running over the crown from one brow."""
        if p.z < .12:
            return 0.0
        line = .13 + .07 * math.sin(p.y * 17) + .035 * math.sin(p.y * 41) + p.y * .25
        return 1 - smooth01(0, .02, abs(p.x - line))

    move(o, lambda p, n: p - n * .04 * crack(p) + n * .008 * fbm(p * 9))
    slim(o, 4200)
    tag(o, part=0.0)
    teeth = []
    for i in range(8):
        a = (i / 7 - .5) * 1.75
        teeth.append(tooth(math.sin(a) * .155, -.215 - math.cos(a) * .165, -.345 + .01 * math.sin(i * 5), a, .022, .05, False))
    o = join([o, *teeth], "skull")

    jaw = fuse([
        tube([(.265, .0, .02), (.262, -.02, -.14), (.235, -.1, -.3), (.15, -.3, -.38), (0, -.385, -.4), (-.15, -.3, -.38), (-.235, -.1, -.3), (-.262, -.02, -.14), (-.265, .0, .02)],
             [.034, .05, .062, .058, .064, .058, .062, .05, .034], 10),
        ball((0, -.385, -.43), (.1, .055, .06)),
    ], "jaw", .018, 4)
    slim(jaw, 1100)
    tag(jaw, part=0.0)
    low = []
    for i in range(8):
        a = (i / 7 - .5) * 1.6
        low.append(tooth(math.sin(a) * .145, -.22 - math.cos(a) * .155, -.315 + .01 * math.sin(i * 7), a, .02, .05, True))
    jaw = join([jaw, *low], "jaw")

    for ob, voids in ((o, True), (jaw, False)):
        part = tagged(ob, "part")
        ao = shadows(ob, .24)

        def col(i, p, n):
            c = mix(BONE, lin(0xa8905f), .45 + fbm(p * 6) * .9)
            if part[i] == 1:
                c = mix(lin(0xd8c99c), lin(0x7a5f35), smooth01(.6, -.2, (p.z % .1) * 6))
            if voids:
                d = min((V((s * .155, -.30, -.012)) - p).length for s in s2)
                c = c * mix(.05, 1, smooth01(.07, .16, d))
                c = c * (1 - .85 * crack(p))
            return c, 0

        paint(ob, col, [a * a for a in ao])
        finish(ob)
    jaw.location = (0, .05, -.12)  # its hinge
    return o, jaw


# ---------- Doom: the reaper ----------
def ragged(a, seed=0):
    """Torn hem: how far (0..1) each spot of the edge is torn away."""
    t = .5 + .5 * math.sin(a * 9 + 1.7 * math.sin(a * 4 + seed) + seed)
    return t ** 1.6 * (.6 + .4 * math.sin(a * 23 + seed * 3))


def robe():
    rows, cols = 22, 72
    verts = []
    for i in range(rows):
        t = i / (rows - 1)  # 0 hem .. 1 neck
        for j in range(cols):
            a = j / cols * math.tau
            w = 1 - t
            wide = .3 + .34 * smooth01(0, .25, w) * (1 - .3 * smooth01(.3, .55, w)) + .62 * smooth01(.45, 1.05, w) ** 1.1
            deep = .22 + .16 * smooth01(0, .3, w) + .62 * smooth01(.4, 1.05, w)
            # Heavy cloth: deep folds that start at the belt and spread, never evenly.
            fold = math.cos(a * 11 + 1.3 * math.sin(a * 3) + 2 * t) * .11 * smooth01(.2, 1, w) + math.cos(a * 5 + 4) * .07 * smooth01(.4, 1, w)
            r = 1 + fold
            p = V((math.cos(a) * wide * r, math.sin(a) * deep * r + .1 * w * w, 3.02 * t))
            if i < 5:
                p.z += ragged(a) * .6 * (1 - i / 5)
            verts.append(p)
    return tag(mesh("robe", verts, grid_faces(rows, cols, wrap=True)), part=0.0, along=lambda p: p.z / 3.02)


def mantle():
    """A short torn cape over the shoulders."""
    rows, cols = 10, 60
    verts = []
    for i in range(rows):
        t = i / (rows - 1)  # 0 neck .. 1 edge
        for j in range(cols):
            a = j / cols * math.tau
            f = 1 + math.cos(a * 9 + 1) * .07 * t
            p = V((math.cos(a) * (.2 + .6 * t ** .6) * f, math.sin(a) * (.19 + .44 * t ** .7) * f, 3.2 - .16 * t - .78 * t ** 2.6))
            if i == rows - 1:
                p.z += ragged(a, 2) * .34
            verts.append(p)
    return tag(mesh("mantle", verts, grid_faces(rows, cols, wrap=True, flip=True)), part=1.0)


def hood():
    """A deep cowl pulled forward over nothing at all."""
    rows, cols = 12, 23
    verts = []
    for i in range(rows):
        t = i / (rows - 1)  # 0 the front rim .. 1 the back
        y = -.46 + 1.0 * t
        half = (.33 + .06 * math.sin(t * 3)) * (1 - smooth01(.55, 1.08, t)) ** .5
        top = 3.98 + .13 * math.sin(t * 2.6) - .5 * smooth01(.45, 1, t) - .05 * (1 - t)
        bottom = 3.06
        for j in range(cols):
            k = j / (cols - 1) * 2 - 1  # -1 one side of the chin, 0 the peak, 1 the other
            a = k * math.pi * .5 * 1.28
            x = math.sin(a) * half * (1 + .08 * math.cos(a * 2))
            h = (math.cos(a) - math.cos(math.pi * .64)) / (1 - math.cos(math.pi * .64))
            z = bottom + (top - bottom) * max(0, h) ** .72
            z += .05 * math.exp(-(k / .16) ** 2) * (1 - .5 * t)  # a pinched seam along the top
            fold = .018 * math.sin(t * 13 + abs(k) * 5)
            verts.append(V((x * (1 + fold), y - .16 * (1 - abs(k)) * (1 - t) + .05 * abs(k), z + fold)))
    o = mesh("hood", verts, grid_faces(rows, cols))
    apply(o, "SOLIDIFY", thickness=.045, offset=0)
    tag(o, part=1.0)
    dark = ball((0, -.04, 3.48), (.27, .25, .39))
    return o, tag(dark, part=3.0)


def blade():
    """The scythe's head: thick at the spine, honed along the inside of the curve, pointing to -X."""
    n = 26
    verts, marks = [], []
    for i in range(n):
        t = i / (n - 1)
        spine = V((.12 - 2.05 * t, 0, .12 + .62 * math.sin(t * 2.0) * (1 - .1 * t) - .78 * t * t))
        wide = .40 * (1 - t) ** .62 * (.82 + .25 * math.sin(t * 5 + .6)) + .004
        down = V((-.28 * t - .05, 0, -1)).normalized()
        thick = .035 * (1 - .75 * t)
        for k, (d, y) in enumerate(((0, -1), (.45, -.85), (.8, -.45), (1, 0), (.8, .45), (.45, .85), (0, 1))):
            verts.append(spine + down * wide * d + V((0, thick * y, 0)))
            marks.append(d)
    o = mesh("blade", verts, grid_faces(n, 7, wrap=True))
    normals_out(o)
    it = iter(marks)
    return tag(o, part=5.0, along=lambda p: next(it))


def finger(points, r):
    return tube(points, [r * 1.15, r, r * 1.1, r * .95, r * .55], 6)


def grip_hand(z, side):
    """Bare finger bones wrapped round the handle. The handle runs up through (.1, -.62)."""
    c = V((.1, -.62, z))
    parts = [ball(c + V((side * .035, .105, 0)), (.07, .045, .105), sub=2)]
    for i in range(4):
        h = .085 - .056 * i
        arc = [(.085, .115), (.125, .03), (.085, -.075), (-.005, -.1), (-.07, -.06)]
        parts.append(finger([c + V((side * x, y, h - .012 * k)) for k, (x, y) in enumerate(arc)], .02))
    parts.append(finger([c + V((side * x, y, h)) for x, y, h in ((-.0, .11, .05), (-.07, .07, .085), (-.095, 0, .1), (-.07, -.06, .1), (-.03, -.09, .1))], .022))
    return parts


SHOULDER = {s: V((s * .47, .02, 2.86)) for s in (1, -1)}
ELBOW = {1: V((.78, -.28, 2.28)), -1: V((-.78, -.3, 2.5))}
WRIST = {1: V((.16, -.5, 2.02)), -1: V((.04, -.5, 2.74))}


def sleeve(s):
    a, b, c = SHOULDER[s], ELBOW[s], WRIST[s]
    pts, rad = [], []
    for i in range(6):
        pts.append(a.lerp(b, i / 5))
        rad.append(.15 + .035 * math.sin(i * 1.9))
    for i in range(1, 7):
        pts.append(b.lerp(c, i / 6 * .78))
        rad.append(.17 + .13 * (i / 6) ** 1.5 + .012 * math.sin(i * 2.6))
    o = tube(pts, rad, 16, caps=False)
    n = len(pts)
    for i, v in enumerate(o.data.vertices):  # the cuff hangs open and torn
        ring = i // 16
        if ring >= n - 4:
            k = (ring - (n - 5)) / 4
            low = clamp((pts[ring].z - v.co.z) / .25)
            v.co.z -= low * .38 * k * k * (.7 + .5 * ragged(i % 16 / 16 * math.tau, 1))
    tag(o, part=0.0)
    bones = [tube([b.lerp(c, .25) + off, b.lerp(c, .7) + off, c + off * .6], [.03, .024, .036], 6) for off in (V((0, .02, .03)), V((0, -.02, -.03)))]
    return o, [tag(x, part=2.0) for x in bones]


def reaper():
    body = robe()
    cape = mantle()
    cowl, dark = hood()
    handle_pts = [(.1 + .05 * math.sin(i * .7) * (i / 12), -.62 + .02 * math.sin(i * 1.3), .5 + i * .335) for i in range(13)]
    handle = tag(tube(handle_pts, [.045 + .007 * math.sin(i * 2.3) for i in range(13)], 8), part=4.0)
    edge = blade()
    top = V(handle_pts[-1])
    edge.data.transform(Matrix.Translation(top + V((0, 0, -.22))))
    collar = tag(ball(top + V((0, 0, -.12)), (.09, .075, .16), sub=2), part=5.0, along=.5)

    who = {}  # which bone group each piece follows
    pieces = [(body, "robe"), (cape, "cape"), (cowl, "head"), (dark, "head"), (handle, "scythe"), (edge, "scythe"), (collar, "scythe")]
    for s in (1, -1):
        cloth, bones = sleeve(s)
        hand = tag(join(grip_hand(WRIST[s].z, s), "hand"), part=2.0)
        pieces += [(cloth, f"arm{s}"), *[(x, f"arm{s}") for x in bones], (hand, "scythe")]
    names = []
    for ob, w in pieces:
        if w not in names:
            names.append(w)
        tag(ob, seed=float(names.index(w)))
    o = join([p for p, _ in pieces], "reaper_body")
    which = tagged(o, "seed")
    part, along = tagged(o, "part"), tagged(o, "along")
    who = [names[round(w)] for w in which]
    ao = shadows(o, .55, two_sided=True)
    black, cloth, trim = lin(0x0d0a13), lin(0x3a3050), lin(0x5a4878)
    wood, steel, honed = lin(0x3e2a20), lin(0x6d6784), lin(0xf0ebff)

    def col(i, p, n):
        k = part[i]
        if k == 3:
            return V((.0008, .0004, .0015)), 0
        if k == 2:
            return mix(BONE, BONE_LOW, .3 + fbm(p * 14)), 0
        if k == 4:
            return wood * (1 + .6 * fbm(V((p.x * 20, p.y * 20, p.z * 3)))), 0
        if k == 5:
            e = along[i]
            return mix(steel, honed, smooth01(.55, .95, e)), .35 * smooth01(.8, 1, e)
        c = mix(black, cloth, .35 + .5 * p.z / 3.4 + .35 * fbm(p * 4))
        return mix(c, trim, .5 if k == 1 else .12), 0

    paint(o, col, [a ** 1.3 for a in ao])
    finish(o)

    rig = armature("reaper", [
        ("root", None, (0, 0, 0), (0, 0, .5)),
        ("torso", "root", (0, 0, 1.6), (0, 0, 2.9)),
        ("head", "torso", (0, .02, 3.05), (0, -.05, 3.7)),
        ("hemL", "root", (.35, 0, 1.6), (.85, .05, .2)),
        ("hemR", "root", (-.35, 0, 1.6), (-.85, .05, .2)),
        ("hemB", "root", (0, .25, 1.6), (0, .9, .2)),
        ("scythe", "root", (.1, -.62, 2.4), (.1, -.62, 3.2)),
        ("gripL", "scythe", WRIST[1], WRIST[1] + V((0, 0, .15))),
        ("gripR", "scythe", WRIST[-1], WRIST[-1] + V((0, 0, .15))),
        ("upperL", "torso", SHOULDER[1], ELBOW[1]), ("foreL", "upperL", ELBOW[1], WRIST[1]),
        ("upperR", "torso", SHOULDER[-1], ELBOW[-1]), ("foreR", "upperR", ELBOW[-1], WRIST[-1]),
    ])

    def weigh(i, p):
        w = who[i]
        if w == "scythe":
            return {"scythe": 1}
        if w == "head":
            return {"head": 1}
        if w == "cape":
            return {"torso": 1}
        if w.startswith("arm"):
            s, n = (1, "L") if w == "arm1" else (-1, "R")
            a, b, c = SHOULDER[s], ELBOW[s], WRIST[s]
            k = smooth01(-.16, .16, (p - b).dot((c - b).normalized()) - (p - b).dot((a - b).normalized()))
            return {"upper" + n: 1 - k, "fore" + n: k}
        up = smooth01(1.2, 2.1, p.z)
        low = 1 - smooth01(.2, 1.7, p.z)
        side = p.x / max(.3, abs(p.x) + abs(p.y))
        back = clamp(p.y / .6)
        return {"torso": up, "root": (1 - up) * (1 - low * .9), "hemL": low * clamp(side) * (1 - back * .6), "hemR": low * clamp(-side) * (1 - back * .6),
                "hemB": low * back}

    def weigh_clean(i, p):
        return {k: v for k, v in weigh(i, p).items() if v > .001} or {"root": 1}

    skin(o, rig, weigh_clean)
    # Both hands stay on the scythe: the arms are solved from it, so only the scythe and body are animated by hand.
    for n, s in (("L", 1), ("R", -1)):
        ik = rig.pose.bones["fore" + n].constraints.new("IK")
        ik.target, ik.subtarget, ik.chain_count = rig, "grip" + n, 2

    def sway(f, amt=1.0):
        t = f / 30 * math.tau
        turn(rig, "hemL", (Y, -.07 * amt * math.sin(t * .8)), (X, .05 * amt * math.sin(t * .55)), frame=f)
        turn(rig, "hemR", (Y, -.07 * amt * math.sin(t * .8 + .9)), (X, .05 * amt * math.sin(t * .55 + 1)), frame=f)
        turn(rig, "hemB", (X, .09 * amt * math.sin(t * .7 + .5)), frame=f)

    # "lift": 2.5 s, the clock the target reads. Slow, then held high and trembling at the end.
    action(rig, "lift")
    END = 75
    for f in range(0, END + 1, 5):
        k = f / END
        e = smooth01(0, .9, k)
        shake = .018 * smooth01(.75, 1, k) * (1 if (f // 5) % 2 else -1)
        turn(rig, "scythe", (Z, .25 * e), (Y, mix(-.5, .62, e) + shake), (X, -.16 * e), at=(mix(-.06, .34, e), mix(.02, -.02, e), mix(-.3, .34, e)), frame=f)
        turn(rig, "torso", (X, mix(.1, -.1, e)), (Z, .22 * e), (Y, .07 * e), frame=f)
        turn(rig, "head", (X, mix(.2, -.04, e)), (Z, -.2 * e), frame=f)
        turn(rig, "root", at=(0, 0, .05 * math.sin(k * 9)), frame=f)
        sway(f)
    # "swing": a quick cock back, then down and across through the target, and the cloth thrown after it.
    action(rig, "swing")
    keys = [  # frame, scythe (turn, tilt, pitch), where, body (bend, twist)
        (0, (.25, .62, -.16), (.34, -.02, .34), (-.1, .22)),
        (2, (.35, .78, -.24), (.38, .04, .42), (-.18, .34)),
        (4, (-.1, -.5, .5), (-.12, -.3, .25), (.22, -.15)),
        (6, (-.5, -1.45, .75), (-.35, -.38, -.35), (.4, -.5)),
        (9, (-.62, -1.85, .7), (-.4, -.3, -.5), (.42, -.62)),
        (15, (-.6, -1.75, .62), (-.38, -.28, -.46), (.36, -.56)),
    ]
    for f, (a, b, c), at, (bend, twist) in keys:
        turn(rig, "scythe", (Z, a), (Y, b), (X, c), at=at, frame=f)
        turn(rig, "torso", (X, bend), (Z, twist), frame=f)
        turn(rig, "head", (X, bend * .4), (Z, -twist * .5), frame=f)
        late = clamp((f - 3) / 6)
        turn(rig, "root", at=(-.1 * late, -.45 * late, -.08 * late), frame=f)
        for h in ("hemL", "hemR"):
            turn(rig, h, (Y, .3 * late), (X, -.3 * late), frame=f)
        turn(rig, "hemB", (X, -.45 * late), frame=f)
    return rig


# ---------- Sunfire: the phoenix ----------
def feather(root, along, across, length, width, bend=0.0, seg=6, split=.0):
    """One feather: root, pointing `along`, its flat side spread `across`. Returns verts, faces, (t, side)."""
    along, across = V(along).normalized(), V(across).normalized()
    up = along.cross(across).normalized()
    verts, marks = [], []
    for i in range(seg + 1):
        t = i / seg
        w = width * (math.sin(math.pi * min(1, (t * .86 + .1)) ** .8) ** .75) * (1 if t < 1 else .02)
        p = V(root) + along * length * t + up * bend * length * t * t + across * .12 * length * t * t
        for s in (-1, 0, 1):
            verts.append(p + across * w * .5 * s + up * width * .14 * (1 - abs(s)))
            marks.append((t, s))
    return verts, grid_faces(seg + 1, 3), marks


SH, EL, WR, TP = V((.17, -.12, .1)), V((.82, .06, .12)), V((1.5, -.26, .12)), V((2.02, -.16, .1))


def phoenix():
    """Front is -Y. A lean bird with an S neck, hooked beak and swept crest; layered flight feathers; a long fanned tail."""
    clay = [
        ball((0, .02, 0), (.22, .48, .23), sub=4), ball((0, -.24, .0), (.235, .3, .26), sub=4), ball((0, .46, .03), (.12, .3, .1)),
        tube([(0, -.36, .08), (0, -.58, .24), (0, -.68, .44), (0, -.71, .62), (0, -.78, .76)], [.2, .155, .12, .1, .1], 12),
        ball((0, -.83, .8), (.11, .15, .115)), ball((0, -.92, .79), (.07, .1, .075)),
    ]
    for s in (1, -1):
        clay += [tube([V((s * p.x, p.y, p.z)) for p in (V((.05, -.1, .05)), SH, EL, WR, TP)], [.16, .13, .085, .062, .02], 10, squash=.7),
                 ball((s * .075, -.88, .85), (.035, .07, .022), rot=(.2, 0, s * -.35))]
    body = fuse(clay, "body", .028, 4)
    slim(body, 3400)
    tag(body, part=0.0, along=0.0, across=0.0)
    hook = [tube([(0, -.96, .80), (0, -1.06, .805), (0, -1.15, .775), (0, -1.195, .70)], [.062, .05, .03, .004], 8)]
    tag(hook[0], part=1.0, along=0.0, across=0.0)
    under = tag(tube([(0, -.95, .755), (0, -1.04, .74), (0, -1.11, .725)], [.045, .03, .004], 8), part=1.0, along=0.0, across=0.0)
    eyes = [tag(ball((s * .088, -.9, .815), (.022, .04, .017), rot=(.35, 0, s * .2), sub=2), part=2.0, along=0.0, across=0.0) for s in (1, -1)]

    groups, pieces = [], []

    def add(part, bone, verts, faces, marks):
        o = mesh("f", verts, faces)
        it, it2 = iter(marks), iter(marks)
        tag(o, part=part, along=lambda _p: next(it)[0], across=lambda _p: next(it2)[1])
        pieces.append(o)
        groups.append(bone)

    rnd = random.Random(3)
    for s in (1, -1):
        n = "L" if s > 0 else "R"
        m = lambda p: V((s * p.x, p.y, p.z))
        # Primaries: ten long blades fanned off the hand, from nearly straight out to back.
        for i in range(10):
            k = i / 9
            ang = mix(-.16, 1.2, k)
            d = V((math.cos(ang), math.sin(ang), .02))
            ln = 1.62 - .12 * abs(k - .2) * 4 - .38 * k
            add(3.0, "hand" + n, *feather(m(TP.lerp(WR, k) + V((0, .02, -.012 * i))), m(d), m(V((-math.sin(ang), math.cos(ang), 0))), ln, .3, .07 * 1))
        # Secondaries along the forearm, tertials to the body.
        for i in range(9):
            k = i / 8
            ang = mix(1.25, 1.62, k)
            d = V((math.cos(ang), math.sin(ang), -.02))
            add(3.0, "fore" + n, *feather(m(WR.lerp(EL, k) + V((0, .03, -.02 - .004 * i))), m(d), m(V((-math.sin(ang), math.cos(ang), 0))), 1.12 - .12 * k, .27, .05))
        for i in range(5):
            k = i / 4
            ang = mix(1.6, 1.8, k)
            d = V((math.cos(ang), math.sin(ang), -.03))
            add(3.0, "upper" + n, *feather(m(EL.lerp(SH, k * .95) + V((0, .04, -.03))), m(d), m(V((-math.sin(ang), math.cos(ang), 0))), .98 - .18 * k, .27, .04))
        # Two rows of short coverts over the roots, so the wing has thickness and the joints never show.
        for row, (ln, z) in enumerate(((.62, .05), (.36, .085))):
            for i in range(13):
                k = i / 12
                p, bone = (TP.lerp(WR, k / .3), "hand") if k < .3 else (WR.lerp(EL, (k - .3) / .35), "fore") if k < .65 else (EL.lerp(SH, (k - .65) / .35), "upper")
                ang = mix(.35, 1.65, smooth01(0, .7, k)) + rnd.uniform(-.05, .05)
                d = V((math.cos(ang), math.sin(ang), -.03))
                add(4.0 + row, bone + n, *feather(m(p + V((0, -.03, z))), m(d), m(V((-math.sin(ang), math.cos(ang), 0))), ln, .24, .05, seg=4))
    # Tail: seven long plumes in a fan, the outer ones sweeping wide.
    for i in range(7):
        k = i / 6 * 2 - 1
        d = V((k * .46, 1, -.1 - .05 * (1 - abs(k))))
        add(6.0, "tail", *feather((k * .07, .62, .02 + .012 * (i % 2)), d, V((1, -k * .46, 0)), 2.15 - .55 * abs(k), .24, -.02, seg=9))
    # Crest: five feathers swept back off the crown.
    for i in range(5):
        k = i / 4 * 2 - 1
        add(7.0, "head", *feather((k * .04, -.8, .885 - .02 * abs(k)), V((k * .3, 1, .42 - .2 * abs(k))), V((1, 0, 0)) if abs(k) > .1 else V((.8, .3, 0)), .52 - .12 * abs(k), .1, -.25, seg=5))

    all_, names = [body, hook[0], under, *eyes, *pieces], []
    bones = ["body", "head", "jaw", "head", "head", *groups]
    for ob, w in zip(all_, bones):
        if w not in names:
            names.append(w)
        tag(ob, seed=float(names.index(w)))
    o = join(all_, "phoenix_body")
    part, along, across = (tagged(o, k) for k in ("part", "along", "across"))
    who = [names[round(w)] for w in tagged(o, "seed")]
    ao = shadows(o, .3, two_sided=True)
    white, gold, orange, red, crimson = lin(0xfff6cf), lin(0xffc43a), lin(0xff7a14), lin(0xe2340c), lin(0x8c0f14)

    def col(i, p, n):
        k, t, c = part[i], along[i], abs(across[i])
        if k == 1:
            return lin(0xffe9a8), .35
        if k == 2:
            return lin(0xffffff), 1
        if k == 0:  # breast gold, back burning orange
            c0 = mix(gold, orange, smooth01(-.2, .9, n.z) * .9 + .1 * fbm(p * 9))
            return mix(c0, white, .5 * smooth01(.2, -.8, n.z)), .25
        quill = (1 - c) * .35
        if k == 3:
            c0 = mix(mix(gold, orange, smooth01(.05, .4, t)), mix(red, crimson, smooth01(.75, 1, t)), smooth01(.4, .8, t))
        elif k == 6:
            # Each plume ends in an eye, like a peacock's.
            c0 = mix(mix(gold, orange, t * 2), red, smooth01(.4, .75, t))
            c0 = mix(c0, white, (1 - smooth01(.04, .12, abs(t - .9))) * (1 - c * .7))
        else:
            c0 = mix(gold if k != 4 else mix(gold, orange, .6), red if k == 4 else orange, smooth01(.35, 1, t))
        return mix(c0, white, quill * (1 - t)), .2 + .25 * (1 - t)

    paint(o, col, ao, depth=.75)
    # uv: along the feather, and 1 on feathers (so the shader can burn their tips), 0 on the body.
    uv = [(along[i], 1.0 if part[i] >= 3 else 0.0) for i in range(len(part))]
    layer = o.data.uv_layers.new(name="UVMap")
    for l in o.data.loops:
        layer.data[l.index].uv = uv[l.vertex_index]
    finish(o)

    b = [("root", None, (0, 0, 0), (0, .3, 0)), ("chest", "root", (0, -.1, 0), (0, -.4, .05)),
         ("neck1", "chest", (0, -.4, .12), (0, -.64, .34)), ("neck2", "neck1", (0, -.64, .34), (0, -.72, .64)), ("head", "neck2", (0, -.73, .7), (0, -.95, .8)),
         ("jaw", "head", (0, -.93, .77), (0, -1.1, .73)),
         ("tail1", "root", (0, .5, .02), (0, 1.1, -.02)), ("tail2", "tail1", (0, 1.1, -.02), (0, 1.8, -.1)), ("tail3", "tail2", (0, 1.8, -.1), (0, 2.6, -.15))]
    for s, n in ((1, "L"), (-1, "R")):
        m = lambda p: V((s * p.x, p.y, p.z))
        b += [("upper" + n, "chest", m(SH), m(EL)), ("fore" + n, "upper" + n, m(EL), m(WR)), ("hand" + n, "fore" + n, m(WR), m(TP)), ("tip" + n, "hand" + n, m(TP), m(TP + V((.7, .2, 0))))]
    rig = armature("phoenix", b)

    def weigh(i, p):
        w, t = who[i], along[i]
        if w[:-1] == "hand":  # the long feathers bend: their ends follow the lagging tip bone
            k = smooth01(.25, 1, t) * .8 if part[i] == 3 else 0
            return {w: 1 - k, "tip" + w[-1]: k}
        if w == "tail":
            y = p.y
            a, c = smooth01(.8, 1.4, y), smooth01(1.5, 2.2, y)
            return {"tail1": 1 - a, "tail2": a * (1 - c), "tail3": a * c}
        if w != "body":
            return {w: 1}
        x = abs(p.x)
        n = "L" if p.x > 0 else "R"
        if x > .2:
            u = smooth01(.2, .42, x)
            f, h = smooth01(.68, .96, x), smooth01(1.38, 1.62, x)
            return {"chest": 1 - u, "upper" + n: u * (1 - f), "fore" + n: u * f * (1 - h), "hand" + n: u * f * h}
        if p.y > .3:
            k = smooth01(.35, .7, p.y)
            return {"root": 1 - k, "tail1": k}
        n1, n2, hd = smooth01(.02, .24, p.z - .3 * (p.y + .3)) if p.y < -.4 else 0, smooth01(.3, .46, p.z), smooth01(.62, .74, p.z)
        if p.y > -.4:
            return {"chest": smooth01(.2, -.2, p.y), "root": 1 - smooth01(.2, -.2, p.y)}
        return {"chest": 1 - n1, "neck1": n1 * (1 - n2), "neck2": n1 * n2 * (1 - hd), "head": n1 * n2 * hd}

    skin(o, rig, weigh)

    # "flap": one full wingbeat, 24 frames, loops. Each joint follows the one before it a beat late, and the hand
    # folds in on the way up, which is what makes it a wing and not a hinge.
    action(rig, "flap")
    for f in range(0, 25, 2):
        p = f / 24 * math.tau
        up = math.cos(p)  # 1 at the top
        rising = max(0, math.sin(p - math.pi))  # on the upstroke
        for s, n in ((1, "L"), (-1, "R")):
            ax = -Y * s
            turn(rig, "upper" + n, (ax, .26 + .5 * up), (X, .1 * math.sin(p)), frame=f)
            turn(rig, "fore" + n, (ax, -.08 + .27 * math.cos(p - .75)), (Z, -s * .26 * rising), frame=f)
            turn(rig, "hand" + n, (ax, .32 * math.cos(p - 1.35)), (Z, -s * .42 * rising), frame=f)
            turn(rig, "tip" + n, (ax, .34 * math.cos(p - 2.0)), frame=f)
        turn(rig, "root", (X, .05 * math.sin(p)), at=(0, 0, -.16 * math.cos(p - .4)), frame=f)
        turn(rig, "tail1", (X, .12 * math.cos(p - 1.2)), frame=f)
        turn(rig, "tail2", (X, .16 * math.cos(p - 2.0)), (Z, .06 * math.sin(p)), frame=f)
        turn(rig, "tail3", (X, .2 * math.cos(p - 2.8)), (Z, .1 * math.sin(p - .8)), frame=f)
    # "spit": coils its neck back while the sun gathers, then strikes forward with its beak open. 0.7 s up, 0.5 s after.
    action(rig, "spit")
    for f, n1, n2, hd, jaw in ((0, 0, 0, 0, 0), (8, -.3, -.35, .4, .1), (17, -.6, -.6, .75, .35), (20, -.62, -.62, .75, .5), (23, .55, .5, -.45, .75), (27, .4, .4, -.3, .6), (36, 0, 0, 0, 0)):
        turn(rig, "neck1", (X, n1), frame=f)
        turn(rig, "neck2", (X, n2), frame=f)
        turn(rig, "head", (X, hd), frame=f)
        turn(rig, "jaw", (X, jaw), frame=f)
    return rig
