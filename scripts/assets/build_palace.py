"""The hall the peacock stands in, rendered once in Cycles as a 360 degree photograph.

Original geometry and materials: a ring of dark marble columns, cusped arches edged in gold,
brass lamps and moonlit stone lattice. The website uses the picture twice, as the background
and as the light that the feathers and the gold reflect.

  blender -b -P scripts/assets/build_palace.py -- [width] [samples]

Writes assets/source/palace-band.png (what the camera can see, 25 degrees below the horizon to
36 above) and assets/source/palace-light.hdr (the whole room, small, for lighting).
"""
import math
import os
import random
import sys

import bpy
from mathutils import Vector

args = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
WIDTH = int(args[0]) if args else 6144
SAMPLES = int(args[1]) if len(args) > 1 else 96
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", ".."))
SOURCE = os.path.join(ROOT, "assets", "source")
BAND = (0.36, 0.70)  # the part of the picture that is kept, as fractions of its height
random.seed(11)

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
N, R, H = 12, 15.0, 15.5  # bays, ring radius, wall height


# ---------------------------------------------------------------- materials
def material(name):
    m = bpy.data.materials.new(name)
    if hasattr(m, "use_nodes"):
        m.use_nodes = True
    t = m.node_tree
    return m, t, t.nodes["Principled BSDF"]


def marble(name, dark, light, rough, scale=1.0, gold=False):
    m, t, b = material(name)
    co = t.nodes.new("ShaderNodeTexCoord")
    warp = t.nodes.new("ShaderNodeTexNoise"); warp.inputs["Scale"].default_value = 0.55 * scale; warp.inputs["Detail"].default_value = 9
    vein = t.nodes.new("ShaderNodeTexNoise"); vein.inputs["Scale"].default_value = 0.9 * scale; vein.inputs["Detail"].default_value = 12; vein.inputs["Distortion"].default_value = 2.6
    ramp = t.nodes.new("ShaderNodeValToRGB")
    e = ramp.color_ramp.elements
    e[0].position, e[0].color = 0.36, (*dark, 1)
    e[1].position, e[1].color = 0.72, (*[d * 1.9 for d in dark], 1)
    line = e.new(0.505); line.color = (*light, 1)
    for p in (0.492, 0.518):
        k = e.new(p); k.color = (*[d * 1.35 for d in dark], 1)
    t.links.new(co.outputs["Object"], vein.inputs["Vector"])
    t.links.new(co.outputs["Object"], warp.inputs["Vector"])
    t.links.new(vein.outputs["Fac"], ramp.inputs["Fac"])
    t.links.new(ramp.outputs["Color"], b.inputs["Base Color"])
    rr = t.nodes.new("ShaderNodeMapRange")
    rr.inputs["To Min"].default_value, rr.inputs["To Max"].default_value = rough * 0.6, rough * 1.7
    t.links.new(warp.outputs["Fac"], rr.inputs["Value"])
    t.links.new(rr.outputs["Result"], b.inputs["Roughness"])
    return m


def metal(name, colour, rough):
    m, t, b = material(name)
    b.inputs["Base Color"].default_value = (*colour, 1)
    b.inputs["Metallic"].default_value = 1
    n = t.nodes.new("ShaderNodeTexNoise"); n.inputs["Scale"].default_value = 6; n.inputs["Detail"].default_value = 8
    rr = t.nodes.new("ShaderNodeMapRange"); rr.inputs["To Min"].default_value, rr.inputs["To Max"].default_value = rough * 0.6, rough * 1.6
    t.links.new(n.outputs["Fac"], rr.inputs["Value"])
    t.links.new(rr.outputs["Result"], b.inputs["Roughness"])
    return m


def glow(name, colour, strength):
    m, _, b = material(name)
    b.inputs["Base Color"].default_value = (0, 0, 0, 1)
    b.inputs["Emission Color"].default_value = (*colour, 1)
    b.inputs["Emission Strength"].default_value = strength
    return m


STONE = marble("Stone", (0.006, 0.030, 0.032), (0.10, 0.21, 0.18), 0.30)
FLOOR = marble("Floor", (0.004, 0.018, 0.020), (0.16, 0.20, 0.13), 0.10, 0.6)
COLUMN = marble("Column", (0.004, 0.040, 0.036), (0.22, 0.30, 0.20), 0.16, 1.6)
GOLD = metal("Gold", (0.94, 0.62, 0.20), 0.26)
BRASS = metal("Brass", (0.72, 0.42, 0.13), 0.34)
LAMP = glow("Lamp", (1.0, 0.50, 0.14), 55)
FLAME = glow("Flame", (1.0, 0.46, 0.10), 90)


def night(name, colour, low, high):
    """Moonlight that is strong at the crown of the arch and gone by the floor."""
    m, t, b = material(name)
    b.inputs["Base Color"].default_value = (0, 0, 0, 1)
    b.inputs["Emission Color"].default_value = (*colour, 1)
    geo = t.nodes.new("ShaderNodeNewGeometry")
    xyz = t.nodes.new("ShaderNodeSeparateXYZ")
    mist = t.nodes.new("ShaderNodeTexNoise"); mist.inputs["Scale"].default_value = 0.16; mist.inputs["Detail"].default_value = 5
    ramp = t.nodes.new("ShaderNodeMapRange")
    ramp.interpolation_type = "SMOOTHSTEP"
    ramp.inputs["From Min"].default_value, ramp.inputs["From Max"].default_value = 0.5, 11.5
    ramp.inputs["To Min"].default_value, ramp.inputs["To Max"].default_value = low, high
    mul = t.nodes.new("ShaderNodeMath"); mul.operation = "MULTIPLY"
    gain = t.nodes.new("ShaderNodeMapRange"); gain.inputs["From Min"].default_value, gain.inputs["From Max"].default_value = 0.32, 0.68
    gain.inputs["To Min"].default_value, gain.inputs["To Max"].default_value = 0.35, 1.5
    t.links.new(geo.outputs["Position"], xyz.inputs["Vector"])
    t.links.new(geo.outputs["Position"], mist.inputs["Vector"])
    t.links.new(xyz.outputs["Z"], ramp.inputs["Value"])
    t.links.new(mist.outputs["Fac"], gain.inputs["Value"])
    t.links.new(ramp.outputs["Result"], mul.inputs[0])
    t.links.new(gain.outputs["Result"], mul.inputs[1])
    t.links.new(mul.outputs["Value"], b.inputs["Emission Strength"])
    return m


SKY = night("Moonlight", (0.012, 0.16, 0.60), 0.05, 1.35)
DUSK = night("Dusk", (0.004, 0.27, 0.27), 0.05, 1.2)


def link(obj, mat):
    scene.collection.objects.link(obj)
    if mat:
        obj.data.materials.append(mat)
    return obj


def lathe(name, profile, seg, mat, flute=0.0, flutes=20):
    verts, faces = [], []
    for r, z, f in profile:
        for i in range(seg):
            a = 2 * math.pi * i / seg
            rr = r * (1 - flute * f * (0.5 + 0.5 * math.cos(a * flutes)))
            verts.append((rr * math.cos(a), rr * math.sin(a), z))
    for j in range(len(profile) - 1):
        for i in range(seg):
            k = (i + 1) % seg
            faces.append((j * seg + i, j * seg + k, (j + 1) * seg + k, (j + 1) * seg + i))
    me = bpy.data.meshes.new(name)
    me.from_pydata(verts, [], faces)
    for p in me.polygons:
        p.use_smooth = True
    return link(bpy.data.objects.new(name, me), mat)


def copy_to(obj, loc, rot=0.0, scale=1.0):
    o = obj.copy()
    o.location, o.rotation_euler, o.scale = loc, (0, 0, rot), (scale,) * 3
    scene.collection.objects.link(o)
    return o


# ---------------------------------------------------------------- arches
HALF = R * math.tan(math.pi / N) + 0.05
SPRING, CROWN, OPEN = 6.2, 11.6, HALF - 1.05


def cusped(open_w, spring, crown, lobes=9, bite=0.34):
    """Right side of a pointed arch with scalloped cusps, mirrored to make the whole."""
    pts = []
    steps = lobes * 10
    for i in range(steps + 1):
        u = i / steps
        a = u * math.pi / 2
        x = open_w * math.cos(a) ** 0.86
        z = spring + (crown - spring) * (math.sin(a) ** 0.92) * (1 + 0.10 * u ** 5)
        inward = Vector((x, z - spring * 0.72)).normalized()
        k = abs(math.sin(u * math.pi * lobes / 2 * 1.0))
        d = bite * (1 - k)
        pts.append((x - inward.x * d, z - inward.y * d))
    right = [(open_w, -0.2), *pts]
    return right + [(-x, z) for x, z in reversed(right[:-1])]


def curve(name, splines, mat, extrude=0.0, bevel=0.0, fill=True, cyclic=True):
    c = bpy.data.curves.new(name, "CURVE")
    c.dimensions = "2D" if fill else "3D"
    if fill:
        c.fill_mode = "BOTH"
    c.extrude, c.bevel_depth, c.bevel_resolution = extrude, bevel, 3
    for pts in splines:
        s = c.splines.new("POLY")
        s.points.add(len(pts) - 1)
        for p, (x, y) in zip(s.points, pts):
            p.co = (x, y, 0, 1)
        s.use_cyclic_u = cyclic
    return link(bpy.data.objects.new(name, c), mat)


arch = cusped(OPEN, SPRING, CROWN)
frame = cusped(OPEN + 0.42, SPRING, CROWN + 0.5, bite=0.0)
wall = curve("Wall", [[(-HALF, -0.2), (HALF, -0.2), (HALF, H), (-HALF, H)], arch], STONE, 0.55, 0.05)
edge = curve("ArchEdge", [arch], GOLD, 0, 0.055, fill=False, cyclic=False)
rim = curve("ArchRim", [frame], GOLD, 0, 0.035, fill=False, cyclic=False)
panel = curve("Panel", [[(-HALF + 0.75, 12.75), (HALF - 0.75, 12.75), (HALF - 0.75, 14.5), (-HALF + 0.75, 14.5)]], GOLD, 0, 0.04, fill=False)

# jali: a pierced stone lattice behind every arch, with the night behind it
holes = []
for iz in range(26):
    for ix in range(-7, 8):
        x = ix * 0.56 + (0.28 if iz % 2 else 0)
        z = 0.5 + iz * 0.485
        if abs(x) < HALF - 0.3:
            holes.append([(x + 0.215 * math.cos(math.pi / 3 * k + math.pi / 6), z + 0.215 * math.sin(math.pi / 3 * k + math.pi / 6)) for k in range(6)])
lattice = curve("Jali", [[(-HALF, -0.2), (HALF, -0.2), (HALF, H), (-HALF, H)], *holes], STONE, 0.07, 0.015)
sky = curve("Night", [[(-HALF * 1.3, -1), (HALF * 1.3, -1), (HALF * 1.3, H), (-HALF * 1.3, H)]], SKY)

column = lathe("Column", [(1.05, 0, 0), (1.05, 0.5, 0), (0.86, 0.62, 0), (0.95, 0.9, 0), (0.66, 1.25, 0.4), (0.62, 1.5, 1), (0.54, 5.6, 1), (0.52, 5.8, 0.4), (0.74, 6.1, 0), (0.62, 6.3, 0), (0.98, 6.95, 0), (1.05, 7.2, 0)], 80, COLUMN, 0.09)
rings = [lathe(f"Ring{i}", [(r, z - h, 0), (r + 0.05, z, 0), (r, z + h, 0)], 64, GOLD) for i, (r, z, h) in enumerate([(0.93, 0.62, 0.07), (0.68, 1.3, 0.06), (0.55, 5.72, 0.08), (0.76, 6.12, 0.06), (1.03, 7.1, 0.07)])]

masters = [wall, edge, rim, panel, lattice, sky, column, *rings]
for b in range(N):
    a = 2 * math.pi * b / N
    out = Vector((math.cos(a), math.sin(a), 0))
    turn = a + math.pi / 2
    for o, push, lift in ((wall, 0, 0), (edge, -0.56, 0), (rim, -0.60, 0), (panel, -0.60, 0), (lattice, 3.4, 0), (sky, 5.2, 0)):
        c = copy_to(o, out * (R + push))
        c.rotation_euler = (math.pi / 2, 0, turn)
        if o is sky and b % 3 == 1:
            c.data = c.data.copy()
            c.data.materials.clear()
            c.data.materials.append(DUSK)
    ca = a + math.pi / N
    spot = Vector((math.cos(ca), math.sin(ca), 0)) * (R / math.cos(math.pi / N) - 1.25)
    for o in (column, *rings):
        copy_to(o, spot)
for o in masters:
    bpy.data.objects.remove(o, do_unlink=True)

# ---------------------------------------------------------------- floor and ceiling
bpy.ops.mesh.primitive_circle_add(vertices=96, radius=30, fill_type="NGON", location=(0, 0, 0))
bpy.context.object.data.materials.append(FLOOR)
for r, w in ((5.2, 0.05), (5.6, 0.02), (10.6, 0.05), (11.0, 0.02)):
    bpy.ops.mesh.primitive_torus_add(major_radius=r, minor_radius=w, major_segments=160, minor_segments=8, location=(0, 0, 0.004))
    bpy.context.object.scale.z = 0.12
    bpy.context.object.data.materials.append(GOLD)
bpy.ops.mesh.primitive_uv_sphere_add(segments=96, ring_count=48, radius=22, location=(0, 0, 8))
dome = bpy.context.object
dome.scale.z = 0.62
dome.data.materials.append(STONE)
bpy.ops.object.shade_smooth()
# the dome is only the ceiling: everything below the cornice is removed
import bmesh  # noqa: E402
bm = bmesh.new(); bm.from_mesh(dome.data)
bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z * 0.62 + 8 < H - 0.6], context="VERTS")
bm.to_mesh(dome.data); bm.free()

# gold ribs climb the dome from every column, with rings where they would be tied
for b in range(N * 2):
    a = math.pi / N * b
    pts = []
    for k in range(28):
        e = 0.37 + k / 27 * 1.16
        rr = 21.7 * math.cos(e)
        pts.append((rr * math.cos(a), rr * math.sin(a), 8 + 21.7 * 0.62 * math.sin(e)))
    c = bpy.data.curves.new("Rib", "CURVE")
    c.dimensions, c.bevel_depth, c.bevel_resolution = "3D", 0.075 if b % 2 else 0.035, 2
    s = c.splines.new("POLY")
    s.points.add(len(pts) - 1)
    for p, q in zip(s.points, pts):
        p.co = (*q, 1)
    link(bpy.data.objects.new("Rib", c), GOLD)
for e in (0.62, 0.86, 1.1):
    bpy.ops.mesh.primitive_torus_add(major_radius=21.7 * math.cos(e), minor_radius=0.05, major_segments=160, minor_segments=8, location=(0, 0, 8 + 21.7 * 0.62 * math.sin(e)))
    bpy.context.object.data.materials.append(GOLD)

# ---------------------------------------------------------------- lamps
cage = lathe("Lantern", [(0.02, 0.62, 0), (0.10, 0.50, 0), (0.30, 0.34, 0), (0.33, 0.28, 0)], 32, BRASS)
foot = lathe("LanternFoot", [(0.31, -0.24, 0), (0.28, -0.32, 0), (0.08, -0.46, 0), (0.02, -0.62, 0)], 32, BRASS)
globe = lathe("Globe", [(0.02, 0.27, 0), (0.24, 0.18, 0), (0.29, 0, 0), (0.24, -0.18, 0), (0.02, -0.25, 0)], 32, LAMP)
chain = lathe("Chain", [(0.018, 0.6, 0), (0.018, 9, 0)], 8, BRASS)


def lantern(x, y, z, s):
    for o in (cage, foot, globe, chain):
        copy_to(o, (x, y, z), scale=s)
    light = bpy.data.lights.new("LampLight", "POINT")
    light.energy, light.color, light.shadow_soft_size = 330 * s, (1.0, 0.56, 0.22), 0.3 * s
    lo = bpy.data.objects.new("LampLight", light)
    lo.location = (x, y, z - 0.8 * s)
    scene.collection.objects.link(lo)


for b in range(N):
    a = 2 * math.pi * b / N
    lantern((R - 1.2) * math.cos(a), (R - 1.2) * math.sin(a), 7.7 + 0.5 * (b % 2), 1.25)
    if b % 2 == 0:
        a2 = a + math.pi / N * 0.9
        lantern(10.2 * math.cos(a2), 10.2 * math.sin(a2), 9.6 + (b % 4) * 0.5, 0.85)
for o in (cage, foot, globe, chain):
    bpy.data.objects.remove(o, do_unlink=True)

# diyas: small oil lamps in a ring along the inlay
bowl = lathe("Diya", [(0.02, 0.0, 0), (0.12, 0.02, 0), (0.17, 0.10, 0)], 20, BRASS)
flame = lathe("Flame", [(0.004, 0.36, 0), (0.035, 0.24, 0), (0.05, 0.16, 0), (0.01, 0.09, 0)], 14, FLAME)
for i in range(84):
    a = 2 * math.pi * i / 84 + random.uniform(-0.012, 0.012)
    for o in (bowl, flame):
        copy_to(o, (12.1 * math.cos(a), 12.1 * math.sin(a), 0.0), scale=random.uniform(0.9, 1.15))
for o in (bowl, flame):
    bpy.data.objects.remove(o, do_unlink=True)

# cool moonlight falling in through the dome, so the stone has a second colour
sun = bpy.data.lights.new("Moon", "AREA")
sun.energy, sun.color, sun.size = 900, (0.24, 0.52, 1.0), 9
moon = bpy.data.objects.new("Moon", sun)
moon.location = (0, 0, 17)
scene.collection.objects.link(moon)

world = bpy.data.worlds.new("Night")
scene.world = world
if hasattr(world, "use_nodes"):
    world.use_nodes = True
world.node_tree.nodes["Background"].inputs["Color"].default_value = (0.004, 0.018, 0.03, 1)

# ---------------------------------------------------------------- camera and render
cam = bpy.data.cameras.new("Pano")
cam.type = "PANO"
for holder in (cam, getattr(cam, "cycles", None)):
    if holder is not None and hasattr(holder, "panorama_type"):
        holder.panorama_type = "EQUIRECTANGULAR"
# a lens focused where the bird stands: the hall falls into soft discs of light
cam.dof.use_dof, cam.dof.focus_distance, cam.dof.aperture_fstop = True, 7.5, 0.34
co = bpy.data.objects.new("Pano", cam)
co.location, co.rotation_euler = (0, 0, 4.6), (math.pi / 2, 0, 0)
scene.collection.objects.link(co)
scene.camera = co

scene.render.engine = "CYCLES"
prefs = bpy.context.preferences.addons["cycles"].preferences
for kind in ("OPTIX", "CUDA", "HIP", "NONE"):
    try:
        prefs.compute_device_type = kind
        prefs.get_devices()
        if kind != "NONE" and any(d.type == kind for d in prefs.devices):
            for d in prefs.devices:
                d.use = d.type == kind
            scene.cycles.device = "GPU"
            break
    except TypeError:
        continue
print("rendering on", prefs.compute_device_type)
scene.cycles.use_adaptive_sampling = True
scene.cycles.adaptive_threshold = 0.03
scene.cycles.use_denoising = True
scene.cycles.max_bounces = 6
scene.cycles.sample_clamp_indirect = 6
scene.render.resolution_percentage = 100
scene.view_settings.view_transform = "AgX"
scene.view_settings.look = "AgX - Medium High Contrast"


def shoot(name, kind, width, samples):
    scene.render.resolution_x, scene.render.resolution_y = width, width // 2
    scene.cycles.samples = samples
    settings = scene.render.image_settings
    settings.file_format = kind
    settings.color_mode = "RGB"
    if kind == "HDR":
        settings.color_depth = "32"
    scene.render.filepath = os.path.join(SOURCE, name)
    bpy.ops.render.render(write_still=True)
    print("DONE", name)


# the light of the room: no lens blur, linear values, so lamps stay hundreds of times brighter than stone
cam.dof.use_dof = False
shoot("palace-light.hdr", "HDR", 512, 400)
cam.dof.use_dof = True
r = scene.render
r.use_border = r.use_crop_to_border = True
r.border_min_x, r.border_max_x, r.border_min_y, r.border_max_y = 0, 1, *BAND
shoot("palace-band.png", "PNG", WIDTH, SAMPLES)
