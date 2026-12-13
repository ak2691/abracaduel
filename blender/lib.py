"""Shared helpers for building Abracaduel's spell models in Blender (run headless, see README.md).

Axes: front is -Y and up is +Z here, which export to +Z and +Y in three.js (the way lookAt aims).
Colour: every mesh gets one vertex colour, "Col": rgb is the painted colour with its shadows baked in, alpha is how
much the spot glows (lava cracks, carved runes). No textures, so nothing extra to download or sample.
"""
import math
import random

import bmesh
import bpy
from mathutils import Euler, Matrix, Quaternion, Vector, noise
from mathutils.bvhtree import BVHTree

V = Vector
X, Y, Z = V((1, 0, 0)), V((0, 1, 0)), V((0, 0, 1))


def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.context.scene.render.fps = 30


def lin(hex_):
    """sRGB hex to linear rgb (what vertex colours are stored in)."""
    out = []
    for s in (16, 8, 0):
        c = ((hex_ >> s) & 255) / 255
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return V(out)


def clamp(k):
    return max(0.0, min(1.0, k))


def mix(a, b, k):
    return a + (b - a) * clamp(k)


def smooth01(a, b, x):
    k = clamp((x - a) / (b - a))
    return k * k * (3 - 2 * k)


def mesh(name, verts, faces):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], faces)
    me.update()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def ball(loc, r, rot=(0, 0, 0), sub=3):
    """An ellipsoid: the clay everything organic is built from."""
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=sub, radius=1)
    r = (r, r, r) if isinstance(r, (int, float)) else r
    bm.transform(Matrix.Translation(loc) @ Euler(rot).to_matrix().to_4x4() @ Matrix.Diagonal((*r, 1)))
    me = bpy.data.meshes.new("ball")
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new("ball", me)
    bpy.context.scene.collection.objects.link(ob)
    return ob


def tube(points, radii, seg=8, caps=True, squash=1.0):
    """A tube along points with a radius at each."""
    pts = [V(p) for p in points]
    verts, faces = [], []
    ref = V((0, 0, 1))
    d0 = (pts[1] - pts[0]).normalized()
    if abs(d0.dot(ref)) > 0.9:
        ref = V((0, 1, 0))
    n = d0.cross(ref).normalized()
    for i, p in enumerate(pts):
        d = (pts[min(i + 1, len(pts) - 1)] - pts[max(i - 1, 0)]).normalized()
        n = (n - d * n.dot(d)).normalized()
        b = d.cross(n)
        for s in range(seg):
            a = s / seg * math.tau
            verts.append(p + (n * math.cos(a) + b * math.sin(a) * squash) * radii[i])
    for i in range(len(pts) - 1):
        for s in range(seg):
            a, b = i * seg + s, i * seg + (s + 1) % seg
            faces.append((a, b, b + seg, a + seg))
    if caps:
        faces.append(tuple(reversed(range(seg))))
        faces.append(tuple(range((len(pts) - 1) * seg, len(pts) * seg)))
    return mesh("tube", verts, faces)


def grid_faces(rows, cols, wrap=False, flip=False):
    f = []
    for i in range(rows - 1):
        for j in range(cols if wrap else cols - 1):
            a, b = i * cols + j, i * cols + (j + 1) % cols
            q = (a, b, b + cols, a + cols)
            f.append(tuple(reversed(q)) if flip else q)
    return f


def select(*obs):
    bpy.ops.object.select_all(action="DESELECT")
    for o in obs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = obs[0]


def join(obs, name):
    select(*obs)
    if len(obs) > 1:
        bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    o.name = o.data.name = name
    return o


def apply(ob, kind, **props):
    select(ob)
    m = ob.modifiers.new("m", kind)
    for k, v in props.items():
        setattr(m, k, v)
    bpy.ops.object.modifier_apply(modifier=m.name)
    return ob


def fuse(obs, name, voxel, smooth=4):
    """Melts overlapping pieces into one skin: how sculpted shapes are made from balls."""
    o = join(obs, name)
    apply(o, "REMESH", mode="VOXEL", voxel_size=voxel)
    if smooth:
        apply(o, "SMOOTH", factor=0.5, iterations=smooth)
    return o


def carve(ob, cutters):
    for c in cutters:
        apply(ob, "BOOLEAN", operation="DIFFERENCE", object=c, solver="EXACT")
        bpy.data.objects.remove(c)
    return ob


def slim(ob, tris):
    ob.data.calc_loop_triangles()
    n = len(ob.data.loop_triangles)
    if n > tris:
        apply(ob, "DECIMATE", ratio=tris / n)
    return ob


def move(ob, fn):
    """Sculpt: fn(position, normal) returns the new position."""
    ns = [v.normal.copy() for v in ob.data.vertices]
    for v, n in zip(ob.data.vertices, ns):
        v.co = fn(v.co.copy(), n)
    ob.data.update()
    return ob


def normals_out(ob):
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(ob.data)
    bm.free()


def tag(ob, **vals):
    """Per-vertex marks that survive joining, so one paint function can tell the parts apart."""
    for k, v in vals.items():
        a = ob.data.attributes.new(k, "FLOAT", "POINT")
        for i in range(len(ob.data.vertices)):
            a.data[i].value = v(ob.data.vertices[i].co) if callable(v) else v
    return ob


def tagged(ob, k):
    a = ob.data.attributes.get(k)
    n = len(ob.data.vertices)
    return [a.data[i].value for i in range(n)] if a else [0.0] * n


def shadows(ob, dist, rays=56, blockers=(), two_sided=False):
    """Baked soft shadow at every vertex: the share of the sky it can see, within `dist`."""
    trees = [BVHTree.FromPolygons([v.co for v in o.data.vertices], [p.vertices for p in o.data.polygons]) for o in (ob, *blockers)]
    dirs = []
    for i in range(rays):
        z = math.sqrt(1 - (i + 0.5) / rays)
        a = i * 2.399963
        r = math.sqrt(1 - z * z)
        dirs.append(V((r * math.cos(a), r * math.sin(a), z)))
    out = []
    for v in ob.data.vertices:
        best = 0.0
        for n in ((v.normal, -v.normal) if two_sided else (v.normal,)):
            q = Z.rotation_difference(n)
            o = v.co + n * 0.004
            open_ = 0.0
            for d in dirs:
                w = q @ d
                near = 1.0
                for t in trees:
                    h = t.ray_cast(o, w, dist)
                    if h[0] is not None:
                        near = min(near, h[3] / dist)
                open_ += near
            best = max(best, open_ / rays)
        out.append(best)
    return out


TAGS = {"part", "along", "across", "seed"}


def paint(ob, fn, ao=None, depth=1.0):
    """fn(index, position, normal) -> (linear rgb, glow). Shadows darken the colour but never the glow."""
    me = ob.data
    vals = []
    for i, v in enumerate(me.vertices):
        c, g = fn(i, v.co, v.normal)
        k = 1 - depth * (1 - ao[i]) if ao else 1.0
        vals.append((max(0, c[0] * k), max(0, c[1] * k), max(0, c[2] * k), clamp(g)))
    for n in [a.name for a in me.color_attributes]:
        me.color_attributes.remove(me.color_attributes[n])
    for n in [a.name for a in me.attributes if a.name in TAGS]:
        me.attributes.remove(me.attributes[n])
    col = me.color_attributes.new("Col", "FLOAT_COLOR", "POINT")
    for i, c in enumerate(vals):
        col.data[i].color = c
    me.color_attributes.active_color = col


def fbm(p, octaves=4):
    return noise.fractal(p, 1.0, 2.0, octaves)


def chisel(ob, planes, seed, lo=0.72, hi=0.95):
    """Flat cuts all over, like struck stone: anything past a random plane is pressed flat onto it."""
    rnd = random.Random(seed)
    cuts = []
    for _ in range(planes):
        n = V((rnd.gauss(0, 1), rnd.gauss(0, 1), rnd.gauss(0, 1))).normalized()
        cuts.append((n, rnd.uniform(lo, hi)))

    def f(p, _n):
        for n, d in cuts:
            over = p.dot(n) - d
            if over > 0:
                p = p - n * over
        return p

    return move(ob, f)


def crack_at(p, scale, seed):
    """0 on a crack line, growing away from it (edges between 3D cells)."""
    d, _ = noise.voronoi(p * scale + V((seed, seed * 1.7, seed * 0.3)))
    return d[1] - d[0]


# ---------- rigs ----------
def armature(name, bones):
    """bones: [(name, parent or None, head, tail)]"""
    a = bpy.data.armatures.new(name)
    ob = bpy.data.objects.new(name, a)
    bpy.context.scene.collection.objects.link(ob)
    select(ob)
    bpy.ops.object.mode_set(mode="EDIT")
    for n, parent, h, t in bones:
        b = a.edit_bones.new(n)
        b.head, b.tail = h, t
        if parent:
            b.parent = a.edit_bones[parent]
    bpy.ops.object.mode_set(mode="OBJECT")
    for pb in ob.pose.bones:
        pb.rotation_mode = "QUATERNION"
    return ob


def skin(ob, rig, weight):
    """weight(index, position) -> {bone: weight}"""
    for i, v in enumerate(ob.data.vertices):
        w = {k: x for k, x in weight(i, v.co).items() if x > 0.001}
        t = sum(w.values())
        for k, x in w.items():
            g = ob.vertex_groups.get(k) or ob.vertex_groups.new(name=k)
            g.add([i], x / t, "REPLACE")
    ob.parent = rig
    ob.modifiers.new("rig", "ARMATURE").object = rig


def turn(rig, bone, *spins, at=None, frame=None):
    """Rotate a bone about model axes (not its own), then key it. spins: (axis, radians), applied in order."""
    pb = rig.pose.bones[bone]
    rest = pb.bone.matrix_local.to_quaternion()
    q = Quaternion()
    for ax, a in spins:
        q = Quaternion(ax, a) @ q
    pb.rotation_quaternion = rest.inverted() @ q @ rest
    if at is not None:
        pb.location = rest.inverted() @ V(at)
    if frame is not None:
        pb.keyframe_insert("rotation_quaternion", frame=frame)
        if at is not None:
            pb.keyframe_insert("location", frame=frame)


def action(rig, name):
    rig.animation_data_create()
    a = bpy.data.actions.new(name)
    a.use_fake_user = True
    rig.animation_data.action = a
    for pb in rig.pose.bones:
        pb.rotation_quaternion = (1, 0, 0, 0)
        pb.location = (0, 0, 0)
    return a


def finish(ob):
    ob.data.materials.clear()
    ob.data.materials.append(bpy.data.materials.get("m") or bpy.data.materials.new("m"))
    for p in ob.data.polygons:
        p.use_smooth = True
