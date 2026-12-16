"""Builds every Blender-made spell model into one file the game loads: apps/web/src/arena3d/spellModels.glb.

  blender -b --factory-startup --python blender/build_spells.py            (add: -- --look <folder> for preview pictures)
"""
import os
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)

import bpy  # noqa: E402

from creatures import phoenix, reaper, skull  # noqa: E402
from enchant import enchanter  # noqa: E402
from glb import shrink  # noqa: E402
from lib import V, reset  # noqa: E402
from rocks import gravestone, greatsword, meteor, slabs, volcano, wave  # noqa: E402

OUT = os.path.join(HERE, "..", "apps", "web", "src", "arena3d", "spellModels.glb")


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
made = [meteor(), *slabs(), volcano(), gravestone(), greatsword(), wave(), *skull(), reaper(), phoenix(), *enchanter()]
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
        ("hexbomb", ["hexbomb"], None, 0, (1, -1.6, .8), (0, 0, .1), 60),
        ("crystal", ["crystal"], None, 0, (1.6, -.8, .9), (0, -.1, 0), 50),
        ("glob", ["glob"], None, 0, (1.2, -1.2, .7), (0, .1, 0), 60),
        ("crescent", ["crescent"], None, 0, (0, -2.4, .2), (.1, 0, 0), 50),
        ("clock", ["clock", "clockhand"], None, 0, (0, -3, .4), (0, 0, .1), 50),
        ("shackle", ["shackle"], None, 0, (0, -2.4, 1.6), (0, 0, 0), 50),
        ("phoenix_head", ["phoenix"], "spit", 23, (1.8, -3, 1), (0, -.7, .5), 60),
    ])
