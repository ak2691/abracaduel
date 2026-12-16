"""The Enchanter's solid pieces (Dec 16): Hex Bomb, Expose's crystal, Blight's glob, Jinx's crescent and shackle,
Doom's clock frame and hand. Same rules as rocks.py: front is -Y, up is +Z, vertex colours, alpha = glow."""
import math

import bpy

from lib import V, apply, ball, crack_at, fbm, finish, fuse, join, lin, mesh, mix, move, normals_out, paint, shadows, slim, smooth01, tag, tagged, tube


def torus(loc, R, r, rot=(0, 0, 0), maj=24, mn=8):
    bpy.ops.mesh.primitive_torus_add(major_radius=R, minor_radius=r, major_segments=maj, minor_segments=mn, location=loc, rotation=rot)
    return bpy.context.active_object


def hexbomb():
    """A round iron bomb (radius 0.5) held by riveted bands, red hex runes glowing through cracks, a fuse on top (+Z)."""
    body = ball((0, 0, 0), .5, sub=4)
    tag(body, part=0.0)
    bands = [torus((0, 0, 0), .5, .035, (0, math.pi / 2, a), 40, 6) for a in (0, math.pi / 3, 2 * math.pi / 3)]
    rivets = [ball((math.cos(a) * .52, math.sin(a) * .52, 0), .045, sub=1) for a in [i * math.pi / 6 for i in range(12)]]
    metal = join(bands + rivets, "bands")
    tag(metal, part=1.0)
    cap = tube([(0, 0, .44), (0, 0, .56), (0, 0, .6)], [.16, .15, .12], 12)
    tag(cap, part=1.0)
    fuse_ = tube([(0, 0, .58), (.03, 0, .68), (.1, 0, .76), (.18, 0, .78)], [.035, .032, .03, .028], 6)
    tag(fuse_, part=2.0)
    o = join([body, metal, cap, fuse_], "hexbomb")
    normals_out(o)
    part = tagged(o, "part")
    ao = shadows(o, .2)
    iron, rim, rune, rope = lin(0x2a1a22), lin(0x5a4650), lin(0xff4a5a), lin(0x6a4a2a)

    def col(i, p, n):
        if part[i] == 1:
            return mix(iron, rim, .4 + .6 * max(0, n.z)), 0
        if part[i] == 2:
            return rope, .2
        g = 1 - smooth01(.015, .06, crack_at(p * 1.0, 3.2, 7))
        return mix(mix(iron, rim, .2 + fbm(p * 6) * .5), rune, g), g

    paint(o, col, ao)
    finish(o)
    return o


def crystal():
    """Expose's spear: one long six-sided crystal pointing at -Y (length 1.4) with three small ones at its back."""
    def shard(base, tip, r, sides=6, twist=0.0):
        base, tip = V(base), V(tip)
        d = (tip - base).normalized()
        a0 = V((1, 0, 0)) if abs(d.x) < .9 else V((0, 0, 1))
        u = d.cross(a0).normalized()
        w = d.cross(u)
        mid = base + (tip - base) * .72
        back = base - d * r * 1.2
        verts = [back, tip]
        for c in (base, mid):
            for s in range(sides):
                a = s / sides * math.tau + twist
                verts.append(c + (u * math.cos(a) + w * math.sin(a)) * r * (1 if c is base else .9))
        f = []
        for s in range(sides):
            t = (s + 1) % sides
            f.append((0, 2 + t, 2 + s))
            f.append((2 + s, 2 + t, 2 + sides + t, 2 + sides + s))
            f.append((2 + sides + s, 2 + sides + t, 1))
        return mesh("shard", verts, f)

    main = shard((0, .45, 0), (0, -.95, 0), .13)
    tag(main, part=0.0)
    small = [shard((0, .5, 0), (math.cos(a) * .22, .1, math.sin(a) * .22), .06, 5, a) for a in (0.3, 2.4, 4.4)]
    for s in small:
        tag(s, part=1.0)
    o = join([main, *small], "crystal")
    normals_out(o)
    part = tagged(o, "part")
    deep, ice, edge = lin(0x1d6f9e), lin(0x63d2ff), lin(0xe8fbff)

    def col(i, p, n):
        rad = math.hypot(p.x, p.z)
        k = smooth01(.0, .14, rad)
        g = .9 if part[i] == 0 and abs(p.y) < .5 else .6
        return mix(edge, mix(ice, deep, .3 + .5 * max(0, -n.z)), k), g

    paint(o, col)
    for p in o.data.polygons:
        p.use_smooth = False
    o.data.materials.append(bpy.data.materials.get("m") or bpy.data.materials.new("m"))
    return o


def glob():
    """Blight's glob: a lumpy, dripping blob of poison (radius about 0.45) with bubbles pushing out of it."""
    parts = [ball((0, 0, 0), .42, sub=3), ball((0, .22, -.08), (.3, .38, .28), sub=3), ball((0, .55, -.15), .12, sub=2), ball((.05, .1, -.42), (.1, .1, .16), sub=2)]
    bubbles = [ball((math.cos(a) * .36, math.sin(a) * .2 - .05, math.sin(a * 2.3) * .3), .09 + .03 * (k % 2), sub=2) for k, a in enumerate([.4, 1.7, 2.9, 4.0, 5.2])]
    o = fuse(parts + bubbles, "glob", .028, 3)
    move(o, lambda p, n: p + n * fbm(p * 4) * .015)
    slim(o, 2400)
    ao = shadows(o, .25)
    dark, slime, bile = lin(0x1c3f12), lin(0x4c9a2a), lin(0xc8ff6a)

    def col(i, p, n):
        bub = 1 - smooth01(.0, .05, crack_at(p, 4.5, 3))
        k = .4 + fbm(p * 5) * .8 + max(0, n.z) * .4
        return mix(mix(dark, slime, k), bile, bub), .25 + bub * .75

    paint(o, col, ao)
    finish(o)
    return o


def crescent():
    """Jinx's moon: a thick carved crescent in the XZ plane (facing -Y), points up and down, a rune groove inside."""
    n = 26
    pts, rad = [], []
    for i in range(n + 1):
        t = i / n
        a = math.pi * (.15 + 1.7 * t) + math.pi / 2
        pts.append((math.cos(a) * .5 + .12, 0, math.sin(a) * .5))
        rad.append(.012 + .17 * math.sin(t * math.pi) ** .9)
    o = tube(pts, rad, 10, squash=.45)
    apply(o, "SUBSURF", levels=1)
    normals_out(o)
    ao = shadows(o, .2)
    shadow, violet, glow = lin(0x2b1450), lin(0x8a5ad8), lin(0xe0c8ff)

    def col(i, p, n):
        inner = smooth01(.38, .3, math.hypot(p.x - .12, p.z))
        groove = smooth01(.5, .9, math.sin(math.atan2(p.z, p.x - .12) * 9) * .5 + .5) * (1 - abs(n.y))
        return mix(mix(shadow, violet, .4 + .6 * abs(n.y)), glow, max(inner, groove * .6)), max(inner, groove * .6)

    paint(o, col, ao)
    o.name = o.data.name = "crescent"
    finish(o)
    return o


def clock():
    """Doom's clock frame in the XZ plane (facing -Y), radius 0.82: a gold rim, studs for the hours, a crown on top."""
    rim = torus((0, 0, 0), .82, .06, (math.pi / 2, 0, 0), 48, 8)
    inner = torus((0, 0, 0), .7, .025, (math.pi / 2, 0, 0), 48, 6)
    studs = []
    for h in range(12):
        a = h / 12 * math.tau
        big = h % 3 == 0
        studs.append(ball((math.sin(a) * .62, -.02, math.cos(a) * .62), (.05, .03, .09) if big else .035, (0, -a, 0), sub=1 if not big else 2))
    crown = [ball((0, 0, .95), .09, sub=2), torus((0, 0, 1.08), .08, .022, (math.pi / 2, 0, 0), 16, 6)]
    spikes = [tube([(math.sin(a) * .86, 0, math.cos(a) * .86), (math.sin(a) * 1.02, 0, math.cos(a) * 1.02)], [.05, .002], 6) for a in [i * math.tau / 12 + math.tau / 24 for i in range(12)]]
    o = join([rim, inner, *studs, *crown, *spikes], "clock")
    normals_out(o)
    gold, deep, shine = lin(0xb8862a), lin(0x5a3a10), lin(0xfff0b0)

    def col(i, p, n):
        k = .5 + .5 * -n.y
        return mix(mix(deep, gold, k), shine, smooth01(.7, 1, k) * .6), .35

    paint(o, col)
    finish(o)
    hand = tube([(0, -.03, -.12), (0, -.03, .3), (0, -.03, .5), (0, -.03, .62)], [.03, .03, .07, .002], 4, squash=.4)
    hand.name = hand.data.name = "clockhand"
    paint(hand, lambda i, p, n: (lin(0xfff6d8), .8))
    finish(hand)
    return [o, hand]


def shackle():
    """Jinx's shackle: a ring of 16 chain links lying flat (radius 0.85), dark iron with violet rune light."""
    links = []
    for i in range(16):
        a = i / 16 * math.tau
        links.append(torus((math.cos(a) * .85, math.sin(a) * .85, 0), .12, .03, (0 if i % 2 else math.pi / 2, 0, a + math.pi / 2), 14, 6))
        bpy.ops.transform.resize(value=(1.6, 1, 1), orient_type="LOCAL")
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)
    o = join(links, "shackle")
    normals_out(o)
    iron, edge, rune = lin(0x2a2236), lin(0x6a5a80), lin(0xb58cff)

    def col(i, p, n):
        g = smooth01(.6, .95, math.sin(math.atan2(p.y, p.x) * 6) * .5 + .5)
        return mix(mix(iron, edge, max(0, n.z)), rune, g * .7), g * .7

    paint(o, col)
    finish(o)
    return o


def enchanter():
    return [hexbomb(), crystal(), glob(), crescent(), *clock(), shackle()]
