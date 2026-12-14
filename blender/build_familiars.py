"""Builds the Summoner's familiars into apps/web/src/arena3d/familiarModels.glb.

  blender -b --factory-startup --python blender/build_familiars.py            (add: -- --look <folder> for preview pictures,
                                                                               --only wolf,raven for just those)
With --only, the .glb is left alone and the pictures are the only thing to look at.
"""
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import bpy  # noqa: E402

from familiars import ALL, done, fangs, quill  # noqa: E402
from glb import shrink  # noqa: E402
from lib import V, reset  # noqa: E402

arg = lambda k: sys.argv[sys.argv.index(k) + 1] if k in sys.argv else None
only = arg("--only")
names = only.split(",") if only else list(ALL)
folder = arg("--look")
OUT = os.path.join(HERE, "..", "apps", "web", "src", "arena3d", "familiarModels.glb")


def look(to):
    """Each one from the front, side and back, then partway through its attack."""
    s = bpy.context.scene
    s.render.engine = "BLENDER_EEVEE"
    s.eevee.use_bloom = True
    s.eevee.bloom_intensity = .04
    s.eevee.taa_render_samples = 16
    s.render.resolution_x = s.render.resolution_y = 520
    s.view_settings.view_transform = "Standard"
    s.world = bpy.data.worlds.new("w")
    s.world.use_nodes = True
    s.world.node_tree.nodes["Background"].inputs[0].default_value = (.11, .12, .2, 1)
    for loc, e, c in (((3, -4, 6), 420, (1, .93, .82)), ((-4, 3, 4), 260, (.55, .65, 1)), ((-3, -4, 1.5), 90, (.8, .85, 1))):
        l = bpy.data.objects.new("l", bpy.data.lights.new("l", "AREA"))
        l.data.energy, l.data.color, l.data.size, l.location = e, c, 2, loc
        l.rotation_euler = (V((0, 0, .9)) - V(loc)).to_track_quat("-Z", "Y").to_euler()
        s.collection.objects.link(l)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    s.collection.objects.link(cam)
    s.camera = cam
    cam.data.lens = 55
    meshes = [o for o in bpy.data.objects if o.type == "MESH"]
    for n in names:
        m = bpy.data.materials.new(n)
        m.use_nodes = True
        t = m.node_tree
        bsdf = t.nodes["Principled BSDF"]
        bsdf.inputs["Roughness"].default_value = .75
        c = t.nodes.new("ShaderNodeVertexColor")
        c.layer_name = "Col"
        t.links.new(c.outputs[0], bsdf.inputs["Base Color"])
        t.links.new(c.outputs[0], bsdf.inputs["Emission"])
        add = t.nodes.new("ShaderNodeMath")
        add.operation = "ADD"
        add.inputs[1].default_value = .35
        t.links.new(c.outputs[1], add.inputs[0])
        t.links.new(add.outputs[0], bsdf.inputs["Emission Strength"])
        ob = bpy.data.objects[n + "_mesh"]
        ob.data.materials[0] = m
        for q in meshes:
            q.hide_render = q is not ob
        rig = bpy.data.objects[n]
        mid = 1.55 if n in ("fairy", "raven") else .85
        far = {"wolf": 4.0, "raven": 3.9, "dragon": 5.0, "golem": 4.6, "fairy": 4.4}[n]
        for shot, act, f, d in (("front", "idle", 0, (.75, -1, .25)), ("side", "idle", 12, (1, -.12, .15)), ("back", "idle", 6, (-.35, 1, .45)), ("hit1", "attack", 3, (.9, -.8, .2)), ("hit2", "attack", 6, (.9, -.8, .2)), ("face", "idle", 0, (.45, -1, .15))):
            rig.animation_data.action = bpy.data.actions[f"{n}_{act}"]
            s.frame_set(f)
            at = V((0, 0, mid))
            k = far
            if shot == "face":
                at = V({"wolf": (0, -.75, 1.1), "dragon": (0, -.6, 1.35), "golem": (0, -.3, 1.3), "fairy": (0, 0, 1.75), "raven": (0, -.4, 1.75)}[n])
                k = 1.9
            cam.location = at + V(d).normalized() * k
            cam.rotation_euler = (at - cam.location).to_track_quat("-Z", "Y").to_euler()
            s.render.filepath = os.path.join(to, f"{n}_{shot}.png")
            bpy.ops.render.render(write_still=True)


reset()
for n in names:
    ALL[n]().build()
if not only:
    for o in (fangs(), quill()):
        done(o)
    for n in names:  # the exporter only takes clips that sit on a track
        data = bpy.data.objects[n].animation_data
        data.action = None
        for c in ("idle", "attack"):
            data.nla_tracks.new().strips.new(c, 0, bpy.data.actions[f"{n}_{c}"])
    bpy.ops.object.select_all(action="SELECT")
    bpy.ops.export_scene.gltf(
        filepath=OUT, export_format="GLB", use_selection=True, export_apply=False, export_animations=True, export_animation_mode="ACTIONS",
        export_force_sampling=True, export_optimize_animation_size=True, export_morph_normal=False, export_materials="NONE", export_yup=True,
    )
    before, after = shrink(OUT)
    print(f"MADE file: {before // 1024} KB -> {after // 1024} KB")
if folder:
    for n in names:
        data = bpy.data.objects[n].animation_data
        for t in list(data.nla_tracks):
            data.nla_tracks.remove(t)
    look(folder)
