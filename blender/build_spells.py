"""Builds every Blender-made spell model into one file the game loads: apps/web/src/arena3d/spellModels.glb.

  blender -b --factory-startup --python blender/build_spells.py            (add: -- --look <folder> for preview pictures)
"""
import json
import os
import struct
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import bpy  # noqa: E402

from creatures import phoenix, reaper, skull  # noqa: E402
from lib import V, reset  # noqa: E402
from rocks import gravestone, greatsword, meteor, slabs, volcano, wave  # noqa: E402

OUT = os.path.join(HERE, "..", "apps", "web", "src", "arena3d", "spellModels.glb")


def shrink(path):
    """Normals, colours, weights and joints as bytes (KHR_mesh_quantization, which three.js reads itself): about half the size."""
    with open(path, "rb") as f:
        raw = f.read()
    n = struct.unpack_from("<I", raw, 12)[0]
    g = json.loads(raw[20:20 + n])
    blob = raw[20 + n + 8:]
    size = {5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4}
    width = {"SCALAR": 1, "VEC2": 2, "VEC3": 3, "VEC4": 4, "MAT4": 16}
    letter = {5120: "b", 5121: "B", 5122: "h", 5123: "H", 5125: "I", 5126: "f"}
    top = {5121: 255, 5123: 65535, 5126: 1}
    use = {}
    for m in g["meshes"]:
        for p in m["primitives"]:
            for k, a in p["attributes"].items():
                use[a] = k
            for t in p.get("targets", []):
                for k, a in t.items():
                    use[a] = "T" + k
    out, views = bytearray(), []
    for i, a in enumerate(g["accessors"]):
        v = g["bufferViews"][a["bufferView"]]
        w, ct = width[a["type"]], a["componentType"]
        at = v.get("byteOffset", 0) + a.get("byteOffset", 0)
        assert "byteStride" not in v or v["byteStride"] == w * size[ct]
        vals = struct.unpack_from(f"<{a['count'] * w}{letter[ct]}", blob, at)
        kind, stride = use.get(i, ""), None
        if kind in ("NORMAL", "TNORMAL"):
            rows = [(*[round(max(-1, min(1, x)) * 127) for x in vals[j:j + 3]], 0) for j in range(0, len(vals), 3)]
            data, stride = struct.pack(f"<{len(rows) * 4}b", *[x for r in rows for x in r]), 4
            a.update(componentType=5120, normalized=True)
        elif kind.startswith(("COLOR", "WEIGHTS")):
            q = [round(max(0, min(1, x / top[ct])) * (65535 if kind[0] == "C" else 255)) for x in vals]
            if kind[0] == "W":  # each vertex's weights still have to add up to exactly 1
                for j in range(0, len(q), 4):
                    big = max(range(j, j + 4), key=lambda z: q[z])
                    q[big] += 255 - sum(q[j:j + 4])
            data = struct.pack(f"<{len(q)}{'H' if kind[0] == 'C' else 'B'}", *q)
            a.update(componentType=5123 if kind[0] == "C" else 5121, normalized=True)
        else:
            data = struct.pack(f"<{len(vals)}{letter[ct]}", *vals)
        for k in ("min", "max"):
            if kind in ("NORMAL", "TNORMAL"):
                a.pop(k, None)
        while len(out) % 4:
            out.append(0)
        nv = {"buffer": 0, "byteOffset": len(out), "byteLength": len(data)}
        if stride:
            nv["byteStride"] = stride
        if "target" in v:
            nv["target"] = v["target"]
        views.append(nv)
        out += data
        a["bufferView"] = i
        a.pop("byteOffset", None)
    while len(out) % 4:
        out.append(0)
    g["bufferViews"] = views
    g["buffers"] = [{"byteLength": len(out)}]
    for k in ("extensionsUsed", "extensionsRequired"):
        g[k] = sorted({*g.get(k, []), "KHR_mesh_quantization"})
    js = json.dumps(g, separators=(",", ":")).encode()
    js += b" " * (-len(js) % 4)
    with open(path, "wb") as f:
        f.write(struct.pack("<III", 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(out)) + struct.pack("<II", len(js), 0x4E4F534A) + js + struct.pack("<II", len(out), 0x004E4942) + out)
    return len(raw), os.path.getsize(path)


def look(folder, things):
    """Preview pictures, painted colours only."""
    s = bpy.context.scene
    s.render.engine = "BLENDER_WORKBENCH"
    s.display.shading.light = "STUDIO"
    s.display.shading.color_type = "VERTEX"
    s.display.shading.show_cavity = False
    s.render.resolution_x, s.render.resolution_y = 560, 480
    s.world = bpy.data.worlds.new("w")
    s.display.shading.background_type = "VIEWPORT"
    s.display.shading.background_color = (.09, .08, .14)
    s.view_settings.view_transform = "Standard"
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    s.collection.objects.link(cam)
    s.camera = cam
    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    for name, obs, act, frame, eye, at, lens in things:
        for m in meshes:
            m.hide_render = not any(m.name == o or (m.parent and m.parent.name == o) for o in obs)
        if act:
            rig = bpy.data.objects[obs[0]]
            rig.animation_data.action = bpy.data.actions[act]
            s.frame_set(frame)
        cam.data.lens = lens
        cam.location = eye
        cam.rotation_euler = (V(at) - V(eye)).to_track_quat("-Z", "Y").to_euler()
        s.render.filepath = os.path.join(folder, name + ".png")
        bpy.ops.render.render(write_still=True)


reset()
made = [meteor(), *slabs(), volcano(), gravestone(), greatsword(), wave(), *skull(), reaper(), phoenix()]
CLIPS = {"reaper": ("lift", "swing"), "phoenix": ("flap", "spit")}
for rig, clips in CLIPS.items():  # the exporter only takes clips that sit on a track
    data = bpy.data.objects[rig].animation_data
    data.action = None
    for c in clips:
        data.nla_tracks.new().strips.new(c, 0, bpy.data.actions[c])
bpy.ops.object.select_all(action="SELECT")
os.makedirs(os.path.dirname(OUT), exist_ok=True)
bpy.ops.export_scene.gltf(
    filepath=OUT, export_format="GLB", use_selection=True, export_apply=False, export_animations=True, export_animation_mode="ACTIONS",
    export_force_sampling=True, export_optimize_animation_size=True, export_morph_normal=False, export_materials="NONE", export_yup=True,
)
for rig in CLIPS:
    data = bpy.data.objects[rig].animation_data
    for t in list(data.nla_tracks):
        data.nla_tracks.remove(t)
for o in bpy.data.objects:
    if o.type == "MESH":
        o.data.calc_loop_triangles()
        print(f"MADE {o.name}: {len(o.data.vertices)} verts, {len(o.data.loop_triangles)} tris")
before, after = shrink(OUT)
print(f"MADE file: {before // 1024} KB -> {after // 1024} KB")

if "--look" in sys.argv:
    folder = sys.argv[sys.argv.index("--look") + 1]
    look(folder, [
        ("meteor", ["meteor"], None, 0, (1.2, -2, .9), (0, 0, 0), 60),
        ("slab0", ["slab0"], None, 0, (1.4, -2.2, 1.4), (0, 0, .5), 50),
        ("slab1", ["slab1"], None, 0, (1.4, -2.2, 1.4), (0, 0, .5), 50),
        ("volcano", ["volcano"], None, 0, (1.6, -3.6, 2.2), (0, 0, .4), 42),
        ("gravestone", ["gravestone"], None, 0, (.9, -2.6, .7), (0, 0, .25), 50),
        ("greatsword", ["greatsword"], None, 0, (2.2, -6, -1), (0, 0, -1.5), 42),
        ("wave", ["wave"], None, 0, (2.6, -5, 2), (0, -.2, .8), 45),
        ("wave_back", ["wave"], None, 0, (-2.6, 5, 2.6), (0, -.2, .8), 45),
        ("skull", ["skull", "jaw"], None, 0, (.35, -2.4, .05), (0, 0, -.03), 70),
        ("skull_side", ["skull", "jaw"], None, 0, (-1.8, -1.6, .4), (0, 0, -.03), 70),
        ("reaper0", ["reaper"], "lift", 0, (-.8, -11, 2.6), (0, 0, 2.5), 50),
        ("reaper1", ["reaper"], "lift", 75, (-.8, -11, 2.6), (0, 0, 2.7), 46),
        ("reaper2", ["reaper"], "swing", 5, (-.8, -11, 2.6), (0, 0, 2.5), 46),
        ("reaper3", ["reaper"], "swing", 9, (-.8, -11, 2.6), (0, 0, 2.3), 46),
        ("reaper_face", ["reaper"], "lift", 10, (-1, -5, 3.2), (0, 0, 2.9), 60),
        ("phoenix0", ["phoenix"], "flap", 0, (2.5, -8, 2.6), (0, .3, .3), 42),
        ("phoenix1", ["phoenix"], "flap", 6, (2.5, -8, 2.6), (0, .3, .3), 42),
        ("phoenix2", ["phoenix"], "flap", 12, (2.5, -8, 2.6), (0, .3, .3), 42),
        ("phoenix_back", ["phoenix"], "flap", 2, (-2, 7, 2.6), (0, .3, .3), 42),
        ("phoenix_head", ["phoenix"], "spit", 23, (1.8, -3, 1), (0, -.7, .5), 60),
    ])
