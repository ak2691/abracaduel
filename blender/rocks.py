"""Stone, steel and water: meteor, earthquake slabs, volcano, gravestone, greatsword, tidal wave."""
import math
import random

import bpy

from lib import (V, Z, apply, ball, carve, chisel, clamp, crack_at, fbm, finish, fuse, grid_faces, join, lin, mesh, mix, move,
                 normals_out, paint, shadows, slim, smooth01, tag, tagged, tube)


def meteor():
    """A chiselled, cratered rock split by molten cracks. Radius about 0.5, like the old one."""
    o = ball((0, 0, 0), 1, sub=5)
    chisel(o, 26, 4, 0.74, 0.95)
    rnd = random.Random(9)
    pits = [(V((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 1))).normalized(), rnd.uniform(0.22, 0.42)) for _ in range(9)]

    def sculpt(p, n):
        u = p.normalized()
        for c, r in pits:
            d = (u - c).length / r
            if d < 1.35:
                p = p - u * 0.14 * r / 0.3 * (1 - smooth01(0.3, 0.95, d)) + u * 0.035 * smooth01(0.7, 1.0, d) * (1 - smooth01(1.0, 1.35, d))
        w = p + V((fbm(p * 3), fbm(p * 3 + V((9, 0, 0))), fbm(p * 3 + V((0, 9, 0))))) * 0.1
        c = crack_at(w, 1.55, 3)
        return p - u * 0.09 * (1 - smooth01(0.0, 0.11, c)) + n * fbm(p * 5) * 0.025

    move(o, sculpt)
    slim(o, 5200)
    ao = shadows(o, 0.5)
    cold, warm, molten = lin(0x2b2024), lin(0x6b3f2c), lin(0xff7a1e)

    def col(i, p, n):
        w = p + V((fbm(p * 3), fbm(p * 3 + V((9, 0, 0))), fbm(p * 3 + V((0, 9, 0))))) * 0.1
        g = 1 - smooth01(0.02, 0.1, crack_at(w, 1.55, 3))
        base = mix(cold, warm, 0.5 + fbm(p * 4) * 0.7 + (p.length - 0.85))
        return mix(base, molten, g), g

    paint(o, col, ao)
    o.scale = (0.52, 0.5, 0.56)
    o.name = "meteor"
    apply_scale(o)
    finish(o)
    return o


def apply_scale(o):
    from lib import select
    select(o)
    bpy.ops.object.transform_apply(location=False, rotation=False, scale=True)


def slabs():
    """Three broken slabs of ground for the Earthquake: grassless strata, snapped tops. About 1 tall, base at z = 0."""
    out = []
    for k in range(3):
        rnd = random.Random(20 + k)
        o = ball((0, 0, 0), 1, sub=4)
        # Square it up first, then split it like stone: a few big cuts, then small chips.
        move(o, lambda p, n: V(tuple(math.copysign(min(1, abs(c) * 1.75), c) for c in p)))
        chisel(o, 10, 40 + k, 0.66, 1.0)
        chisel(o, 22, 60 + k, 0.86, 1.15)
        lean, turn_ = rnd.uniform(-0.18, 0.18), rnd.uniform(-0.12, 0.12)

        def shape(p, n):
            h = (p.z + 1) / 2
            taper = 1.12 - 0.34 * h + 0.06 * math.sin(p.z * 7 + k)
            crag = fbm(V((p.x * 2, p.y * 2, p.z * 5 + k * 3))) * 0.05
            q = V((p.x * taper, p.y * taper, p.z)) + n * crag
            q.z += 0.42 * (p.x * math.cos(k * 2.1) + p.y * math.sin(k * 2.1)) * smooth01(0.3, 1, h)  # a slanted, snapped top
            return V((q.x * 0.4 + lean * h, q.y * 0.4 + turn_ * h, (q.z + 1) * 0.5))

        move(o, shape)
        apply(o, "DECIMATE", decimate_type="DISSOLVE", angle_limit=0.16)  # whole faces, like struck stone
        apply(o, "TRIANGULATE")
        slim(o, 420)
        ao = shadows(o, 0.45)
        dark, mid, top = lin(0x5a4026), lin(0xa07a48), lin(0xd9b277)

        def col(i, p, n):
            band = 0.5 + 0.5 * math.sin(p.z * 22 + fbm(p * 3) * 5)
            c = mix(dark, mid, p.z * 1.1 + 0.15 * band)
            c = mix(c, top, smooth01(0.35, 0.85, n.z) * 0.9 + 0.15 * band * p.z)
            return c * (0.9 + 0.3 * fbm(p * 8)), 0

        paint(o, col, ao)
        o.name = f"slab{k}"
        finish(o)
        out.append(o)
    return out


def volcano():
    """A small craggy cone with lava running down it. About 1.5 across the base and 0.95 tall; the crater is open."""
    rows, cols = 26, 56
    runs = [0.5, 1.75, 2.9, 4.0, 5.3]  # where the lava spills over

    def run_at(a, t):
        """How deep in a lava channel (0..1) this angle is; the channels wander and widen going down."""
        best = 0.0
        for j, r in enumerate(runs):
            d = abs((a - r - 0.22 * math.sin(t * 5 + j * 2) + math.pi) % math.tau - math.pi)
            best = max(best, 1 - smooth01(0.07, 0.17 + 0.05 * t, d))
        return best

    verts, marks = [], []
    for i in range(rows):
        t = i / (rows - 1)  # 0 at the bottom of the crater, up over the rim, then down to the ground
        for j in range(cols):
            a = j / cols * math.tau
            c = V((math.cos(a), math.sin(a), 0))
            ridge = fbm(c * 2.2 + V((0, 0, t * 1.5)), 4)
            spur = 0.5 + 0.5 * math.cos(a * 7 + 1.5 * math.sin(a * 2))
            if t < 0.24:
                k = t / 0.24
                r, z = 0.03 + 0.31 * k, 0.6 + 0.35 * k * k + 0.06 * ridge * k
                ch = run_at(a, 0) * smooth01(0.7, 1, k)
            else:
                k = (t - 0.24) / 0.76
                r = 0.34 + 0.16 * k + 0.95 * k ** 1.9
                z = 0.95 * (1 - k) ** 1.35
                ch = run_at(a, k)
                r += (0.16 * spur + 0.22 * ridge) * k * (1 - 0.4 * k)
                z += 0.12 * ridge * (1 - k) * (0.4 + k)
            z -= 0.1 * ch * (1 if t < 0.24 else (1 - 0.6 * k))
            verts.append(V((c.x * r, c.y * r, max(-0.05, z))))
            marks.append((ch, t))
    o = mesh("volcano", verts, grid_faces(rows, cols, wrap=True, flip=True))
    ao = shadows(o, 0.35)
    ash, rock, hot, deep = lin(0x2a1d1c), lin(0x6a4a3c), lin(0xffa028), lin(0xff4a10)

    def col(i, p, n):
        ch, t = marks[i]
        lava = 1.0 if t < 0.17 else smooth01(0.35, 0.75, ch) * (1 - smooth01(0.86, 1.0, t))
        base = mix(ash, rock, 0.35 + p.z * 0.6 + fbm(p * 5) * 0.6)
        return mix(base, mix(hot, deep, t * 1.1), lava), lava

    paint(o, col, ao)
    finish(o)
    return o


def gravestone():
    """A worn headstone with a chipped edge and a carved, glowing cross. Centred like the old one (0.9 wide)."""
    w, d = 0.46, 0.15
    prof = [(-w - 0.03, -0.55), (-w, -0.4), (-w, 0.45)]
    prof += [(-w * math.cos(a), 0.5 + 0.5 * math.sin(a)) for a in [math.pi * i / 14 for i in range(1, 14)]]
    prof += [(w, 0.45), (w, -0.4), (w + 0.03, -0.55)]
    n = len(prof)
    verts = [V((x, -d, z)) for x, z in prof] + [V((x, d, z)) for x, z in prof]
    faces = [tuple(range(n)), tuple(reversed(range(n, 2 * n)))]
    faces += [(i, i + n, (i + 1) % n + n, (i + 1) % n) for i in range(n)]
    o = mesh("gravestone", verts, faces)
    normals_out(o)
    cut = []
    for x, z, sx, sz in ((0, 0.36, 0.055, 0.34), (0, 0.5, 0.19, 0.055)):
        c = ball((0, 0, 0), 1, sub=1)
        bpy.data.objects.remove(c)
        b = mesh("cut", [V((x + sx * a, -d - 0.02 + 0.08 * e, z + sz * c2)) for a in (-1, 1) for e in (-1, 1) for c2 in (-1, 1)],
                 [(0, 1, 3, 2), (4, 6, 7, 5), (0, 4, 5, 1), (2, 3, 7, 6), (0, 2, 6, 4), (1, 5, 7, 3)])
        normals_out(b)
        cut.append(b)
    carve(o, cut)
    apply(o, "REMESH", mode="VOXEL", voxel_size=0.021)
    apply(o, "SMOOTH", factor=0.5, iterations=2)
    chips = [(V((0.5, -0.12, 0.72)), 0.17), (V((-0.5, -0.1, -0.1)), 0.12), (V((0.46, -0.18, -0.35)), 0.13), (V((-0.3, -0.12, 0.98)), 0.1)]

    def wear(p, nn):
        for c, r in chips:
            v = p - c
            if v.length < r:
                p = c + v.normalized() * (r * 0.8 + v.length * 0.2)
        # One long crack wandering down from a chip.
        line = 0.30 - 0.22 * (0.72 - p.z) + 0.03 * math.sin(p.z * 19)
        if -0.35 < p.z < 0.75 and p.y < 0:
            p.y += 0.035 * (1 - smooth01(0, 0.022, abs(p.x - line)))
        return p + nn * 0.012 * fbm(p * 6)

    move(o, wear)
    slim(o, 2600)
    ao = shadows(o, 0.16)
    lo, hi, moss, rune = lin(0x4d4a58), lin(0x9b97a6), lin(0x4c5a3f), lin(0xb48cff)

    def col(i, p, nn):
        cross = (abs(p.x) < 0.05 and 0.03 < p.z < 0.69) or (abs(p.x) < 0.185 and 0.45 < p.z < 0.55)
        g = 1.0 if cross and p.y < -0.02 and p.y > -d + 0.022 else 0.0
        c = mix(lo, hi, 0.55 + fbm(p * 5) * 0.8)
        c = mix(c, moss, smooth01(0.1, 0.5, fbm(p * 3 + V((4, 0, 0))) + 0.25 - p.z * 0.6) * 0.8)
        return mix(c, rune, g), g

    paint(o, col, ao)
    finish(o)
    return o


def greatsword():
    """Execute's sword: point down (-Z), hilt up, origin at the guard, 4 long below it, like the old one."""
    rows = []
    stations = [(0, .13), (-.12, .25), (-.3, .2), (-.9, .215), (-2.4, .19), (-3.2, .2), (-3.5, .17), (-3.8, .085), (-4.0, .003)]
    for z, w in stations:
        e = max(0.0, 1 + z / 4.0)
        t = 0.05 * (0.35 + 0.65 * e)
        full = 1 - smooth01(2.3, 2.9, -z) if z < -0.25 else 0  # the groove down the middle stops before the point
        mid = t * (1 - 0.75 * full)
        ring = [(-w, 0), (-w * .82, -t * .45), (-w * .3, -t), (-w * .16, -mid), (w * .16, -mid), (w * .3, -t), (w * .82, -t * .45),
                (w, 0), (w * .82, t * .45), (w * .3, t), (w * .16, mid), (-w * .16, mid), (-w * .3, t), (-w * .82, t * .45)]
        rows.append([V((x, y, z)) for x, y in ring])
    nc = 14
    blade = mesh("blade", [v for r in rows for v in r], grid_faces(len(rows), nc, wrap=True))
    apply(blade, "SUBSURF", levels=1, subdivision_type="SIMPLE")
    tag(blade, part=0.0)
    horn = lambda s: tube([(0, 0, .06), (s * .25, 0, .08), (s * .5, 0, .03), (s * .72, 0, -.1), (s * .86, 0, -.3), (s * .9, 0, -.46)], [.12, .1, .085, .075, .045, .004], 8, squash=.8)
    guard = fuse([ball((0, 0, .05), (.2, .13, .16)), horn(1), horn(-1)], "guard", .022, 2)
    slim(guard, 900)
    tag(guard, part=1.0)
    grip = tube([(0, 0, .12 + i * .06) for i in range(13)], [.062 + .012 * (i % 2) for i in range(13)], 8)
    tag(grip, part=2.0)
    # A little skull for a pommel: it's the Unholy blade.
    pom = fuse([ball((0, 0, 1.0), (.13, .14, .13)), ball((0, -.05, .89), (.085, .08, .07))], "pommel", .016, 2)
    carve(pom, [ball((s * .05, -.14, .99), (.036, .06, .034)) for s in (1, -1)])
    slim(pom, 500)
    tag(pom, part=1.0)
    o = join([blade, guard, grip, pom], "greatsword")
    normals_out(o)
    part = tagged(o, "part")
    ao = shadows(o, .25)
    steel, edge, iron, wrap, rune = lin(0x8d86a6), lin(0xe9e4ff), lin(0x3b3149), lin(0x4a1f3c), lin(0xc070ff)

    def col(i, p, n):
        if part[i] == 1:
            return mix(iron, steel, .25 + .5 * max(0, n.z)), 0
        if part[i] == 2:
            return wrap, 0
        w = abs(p.x)
        groove = w < .045 and -2.75 < p.z < -.3
        g = (0.55 + 0.45 * math.sin(p.z * 14)) if groove else 0
        return mix(mix(steel, edge, smooth01(.13, .2, w)), rune, g * .9), g * .9

    paint(o, col, ao)
    finish(o)
    return o


def wave():
    """The Tidal Wave: a breaker that rears up, its lip folding over into foam fingers (after Hokusai's Great Wave).
    The second shape, "crash", is the same wave with its lip thrown forward and down. UV: across, and up the profile."""
    import bpy as b
    W, cols = 3.3, 46
    # Back foot, up the back, over the crest, out to the lip, then under it and down the hollow front.
    rear = [(-1.25, 0), (-.85, .3), (-.5, .75), (-.2, 1.2), (.12, 1.56), (.5, 1.72), (.86, 1.64), (1.06, 1.42), (.94, 1.36), (.72, 1.4), (.46, 1.28), (.28, .98), (.24, .6), (.36, .25), (.62, 0)]
    crash = [(-1.3, 0), (-.8, .34), (-.4, .72), (0, 1.02), (.42, 1.2), (.86, 1.2), (1.24, .98), (1.42, .56), (1.28, .58), (1.06, .84), (.8, .9), (.56, .72), (.46, .46), (.52, .2), (.75, 0)]

    def curve(pts, t):
        x = t * (len(pts) - 1)
        i = min(int(x), len(pts) - 2)
        f = x - i
        p = [V((*pts[max(0, min(len(pts) - 1, i + k))], 0)) for k in (-1, 0, 1, 2)]
        return 0.5 * ((2 * p[1]) + (p[2] - p[0]) * f + (2 * p[0] - 5 * p[1] + 4 * p[2] - p[3]) * f * f + (3 * p[1] - p[0] - 3 * p[2] + p[3]) * f ** 3)

    rows = 40

    def at(u, t, pts):
        """u across (-1..1), t along the profile (0 back foot .. 1 front foot)"""
        c = curve(pts, t)
        e = 1 - abs(u) ** 2.6  # lower and flatter toward its ends
        # The crest isn't a straight bar: three peaks, the middle one tallest and furthest ahead.
        peak = 0.86 + 0.14 * math.cos(u * 7.5) + 0.05 * math.sin(u * 17)
        lip = math.exp(-((t - .5) / .09) ** 2)
        finger = lip * (0.5 + 0.5 * math.cos(u * 34 + 2 * math.sin(u * 9))) ** 2
        y = c.y * (.22 + .78 * e) * (1 - (1 - peak) * smooth01(.1, .4, t))
        z = c.x * (.45 + .55 * e) + .16 * e * smooth01(.2, .5, t) + finger * .16 * e
        y -= finger * .13 * e
        groove = .035 * math.sin(u * 26 + t * 5) * smooth01(.05, .25, t) * (1 - smooth01(.4, .5, t))
        return V((u * W / 2, -z, max(0, y + groove)))

    us = [-1 + 2 * j / (cols - 1) for j in range(cols)]
    base = [at(u, i / (rows - 1), rear) for i in range(rows) for u in us]
    over = [at(u, i / (rows - 1), crash) for i in range(rows) for u in us]
    uv = [((u + 1) / 2, i / (rows - 1)) for i in range(rows) for u in us]
    faces = grid_faces(rows, cols)
    # Clumps of foam riding the lip and thrown just ahead of it.
    rnd = random.Random(5)
    for _ in range(46):
        u = rnd.uniform(-.86, .86)
        t = rnd.uniform(.4, .55)
        r = rnd.uniform(.035, .1) * (1 - .5 * abs(u))
        off = V((rnd.gauss(0, .03), -abs(rnd.gauss(0, .09)), rnd.gauss(0, .06)))
        clump = ball((0, 0, 0), r, sub=1)
        s = len(base)
        a, c = at(u, t, rear) + off, at(u, t, crash) + off * 1.8
        for v in clump.data.vertices:
            j = V(v.co) * (1 + .25 * fbm(V(v.co) * 20))
            base.append(a + j)
            over.append(c + j)
            uv.append(((u + 1) / 2, .5))  # all foam
        faces += [tuple(s + q for q in p.vertices) for p in clump.data.polygons]
        b.data.objects.remove(clump)
    o = mesh("wave", base, faces)
    ao = shadows(o, .7)
    paint(o, lambda i, p, n: (V((1, 1, 1)), 0), ao)
    layer = o.data.uv_layers.new(name="UVMap")
    for l in o.data.loops:
        layer.data[l.index].uv = uv[l.vertex_index]
    o.shape_key_add(name="Basis")
    k = o.shape_key_add(name="crash")
    for i, p in enumerate(over):
        k.data[i].co = p
    finish(o)
    return o
