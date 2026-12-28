"""Quick look at the bird from four sides: node scripts/assets/run-blender.mjs scripts/assets/preview_peacock.py <out-dir>"""
import math
import os
import sys

import bpy
from mathutils import Vector

args = sys.argv[sys.argv.index("--") + 1 :]
root, out = args[0], args[1] if len(args) > 1 else args[0]
bpy.ops.wm.open_mainfile(filepath=os.path.join(root, "assets", "source", "peacock.blend"))
sc = bpy.context.scene

for m in bpy.data.materials:
    nt = m.node_tree
    if not nt or m.name == "Lids":
        continue
    b = next(n for n in nt.nodes if n.type == "BSDF_PRINCIPLED")
    a = nt.nodes.new("ShaderNodeVertexColor"); a.layer_name = "Color"
    inp = b.inputs["Base Color"]
    if inp.is_linked:
        src = inp.links[0].from_socket
        mx = nt.nodes.new("ShaderNodeMix"); mx.data_type = "RGBA"; mx.blend_type = "MULTIPLY"
        mx.inputs[0].default_value = 1
        nt.links.new(src, mx.inputs[6]); nt.links.new(a.outputs["Color"], mx.inputs[7]); nt.links.new(mx.outputs[2], inp)
    else:
        nt.links.new(a.outputs["Color"], inp)

w = bpy.data.worlds.new("W"); sc.world = w
w.use_nodes = True
w.node_tree.nodes["Background"].inputs[0].default_value = (0.10, 0.12, 0.13, 1)


def light(loc, energy, size, col=(1, 1, 1)):
    l = bpy.data.lights.new("L", "AREA"); l.energy = energy; l.size = size; l.color = col
    o = bpy.data.objects.new("L", l); o.location = loc; sc.collection.objects.link(o)
    o.rotation_euler = (Vector((0, 0, 3.5)) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()


light((6, -7, 9), 1500, 4, (1, 0.93, 0.82))
light((-7, -3, 5), 500, 5, (0.7, 0.85, 1))
light((2, 9, 8), 1300, 3)

sc.render.engine = "CYCLES"
sc.cycles.samples = 40
sc.cycles.use_denoising = True
sc.cycles.transparent_max_bounces = 24
try:
    p = bpy.context.preferences.addons["cycles"].preferences
    p.compute_device_type = "OPTIX"; p.get_devices()
    for d in p.devices:
        d.use = d.type == "OPTIX"
    sc.cycles.device = "GPU"
except Exception as e:
    print("CPU render", e)
sc.view_settings.view_transform = "AgX"
sc.render.resolution_x = sc.render.resolution_y = 700
cam = bpy.data.objects.new("C", bpy.data.cameras.new("C")); sc.collection.objects.link(cam); sc.camera = cam
for o in bpy.data.objects:
    if o.name.startswith('Lid'):
        o.hide_render = True
for name, loc, target, lens in [
    ("side", (13, 0, 4.0), (0, 0.0, 3.3), 60),
    ("three", (8, -10, 5.0), (0, -0.1, 3.4), 62),
    ("front", (0, -13, 4.4), (0, 0, 3.4), 60),
    ("head", (3.4, -4.6, 6.6), (0, -1.95, 6.15), 75),
]:
    cam.location = loc
    cam.rotation_euler = (Vector(target) - Vector(loc)).to_track_quat("-Z", "Y").to_euler()
    cam.data.lens = lens
    sc.render.filepath = os.path.join(out, f"pv_{name}.png")
    bpy.ops.render.render(write_still=True)
