"""The arms of whoever is behind the bar, as they see them, in long sleeves. The
left hand is round a pint glass and the right has hold of the handle of a tap,
so they are two different hands; both are made as the right one, and the game
turns the one with the glass over.

  blender -b --factory-startup --python-exit-code 1 -P models/barman.py [-- picture.png]

Each is made about the middle of what it holds, as in driver.py, which has the
bones and the skin of them: x out to the palm, y up what is held, z towards
whoever's hand it is. The two halves of the arm hang down from their joints.
"""

import math
import pathlib
import sys

import bmesh
import bpy
from mathutils import Vector

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import driver as d  # noqa: E402
from carkit import join, keep, material  # noqa: E402

OUT = HERE.parent / "src" / "assets" / "barman.glb"

# How thick the glass is where it is held; metres from the middle to the outside.
GLASS = 0.0365

# The hand on the tap is over the top of the handle, with the end of that under
# the knuckles and the fingers along it, so that the wrist stays straight however
# far it is pulled. The handle turns about the knuckles, and the fingers with it:
# they are made at the middle of that, and there is a shape for each end.
FLEX = 52
KNUCKLES = Vector((0.027, 0.0, 0.017))
THUMB_ROOT = Vector((0.015, 0.0, 0.085))
# How far each end is from the middle, degrees: of the fingers, and of the thumb.
ENDS = {"shut": (28, 12), "open": (-28, -14)}


def tap_bones():
    four = []
    # Across the hand, how long, how far each joint bends past the handle, and
    # how much further in it is at the end.
    for y, long, bends, into in (
        (0.0290, 0.93, (12, 26, 18), -0.0065),
        (0.0100, 1.0, (0, 6, 7), 0.0005),
        (-0.0098, 0.95, (2, 8, 8), 0.0),
        (-0.0284, 0.8, (15, 28, 20), 0.0065),
    ):
        at = Vector((KNUCKLES.x - 0.12 * abs(y), y, KNUCKLES.z + (0.004 if y < -0.02 else 0.0)))
        joints, turned = [at], FLEX
        for one, bend in zip(d.LONG, bends):
            turned += bend
            a = math.radians(turned)
            at = at + Vector((-math.sin(a), into / 3 / (one * long), -math.cos(a))) * one * long
            joints.append(at)
        four.append(d.Digit(joints, 1.0 if y > -0.02 else 0.88, root=Vector((0.0268, y * 0.86, 0.05))))
    thumb = [Vector(p) for p in ((0.0195, 0.0, 0.098), (0.0065, 0.0195, 0.0620), (-0.0120, 0.0258, 0.0340), (-0.0275, 0.0228, 0.0145))]
    return four, d.Digit(thumb, 1.0, Vector((-0.42, 0.87, 0.27)), True), Vector((0.0255, 0.021, 0.062))


def round_glass(y, long, spread):
    """The joints of a finger lying round the glass: each bone only just clear
    of it, and the fingers a little apart."""
    clear = (GLASS + 0.0088, GLASS + 0.0080, GLASS + 0.0074)
    at = Vector((GLASS + 0.0145, 0.017 - (1 - long) * 0.02))
    out = [at]
    for one, c in zip(d.LONG, clear):
        away = at.length
        a = math.asin(min(1.0, c / away))
        cos, sin = math.cos(a), math.sin(a)
        u = -at / away
        at = at + Vector((u.x * cos - u.y * sin, u.x * sin + u.y * cos)) * one * long
        out.append(at)
    return [Vector((q.x, y + spread * k, q.y)) for k, q in enumerate(out)]


def glass_bones():
    # Up the glass, how long, and how much further apart at each joint.
    rows = ((0.0300, 0.93, 0.0016), (0.0100, 1.0, 0.0006), (-0.0098, 0.95, -0.0004), (-0.0286, 0.8, -0.0012))
    four = [
        d.Digit(round_glass(*one), 1.0 if one[0] > -0.02 else 0.88, root=Vector((GLASS + 0.0135, one[0] * 0.86, 0.045)))
        for one in rows
    ]
    r = GLASS
    joints = [Vector(p) for p in ((r + 0.0075, -0.013, 0.094), (r - 0.0005, 0.0145, 0.0625), (r - 0.0195, 0.0345, 0.0500), (r - 0.0400, 0.0500, 0.0462))]
    return four, d.Digit(joints, 1.0, Vector((0.12, 0.1, 1.0)), True), Vector((r + 0.012, 0.021, 0.055))


def palm(round_it):
    """What is not fingers: the hand, the ball of the thumb and the web."""
    any_ = material("any", 0x808080, 0.5)
    k = GLASS - 0.0135 if round_it else 0.0
    rows = [
        (0.0295, 0.0005, 0.0205, 0.0085, 4.0),
        (0.0275, 0.0, 0.034, 0.0135, 2.85),
        (0.0255, -0.003, 0.056, 0.0165, 2.2),
        (0.0245, -0.012, 0.08, 0.0172, 1.75),
        (0.0255, -0.0215, 0.102, 0.0175, 1.42),
        (0.0275, -0.0315, 0.119, 0.0182, 1.33),
        (0.0290, -0.0430, 0.1290, 0.0182, 1.3),
        (0.0305, -0.0545, 0.1385, 0.0190, 1.28),
        (0.0335, -0.0725, 0.1500, 0.0205, 1.25),
    ]
    if not round_it:
        # Straight on from the arm, and not leaning as it does round a glass.
        rows = [(x, y * 0.32, *rest) for x, y, *rest in rows]
    parts = [d.limb(d.bent([(x + k, *rest) for x, *rest in rows]), any_, 28)]
    ball = [(0.021, -0.006, 0.102, 0.009), (0.0155, 0.0005, 0.0885, 0.0135), (0.0115, 0.0075, 0.075, 0.0130), (0.009, 0.0150, 0.064, 0.009)]
    if round_it:
        ball = [(GLASS + 0.008, -0.019, 0.100, 0.010), (GLASS + 0.004, -0.010, 0.085, 0.0135), (GLASS + 0.001, 0.0005, 0.072, 0.0125), (GLASS - 0.001, 0.0100, 0.0640, 0.0095)]
    parts.append(d.limb(d.bent(ball), any_, 18))
    lo = Vector((0.009, 0.0155, 0.0645)) if not round_it else Vector((GLASS + 0.0005, 0.0150, 0.0620))
    hi = Vector((0.027, 0.0225, 0.040)) if not round_it else Vector((GLASS + 0.0125, 0.0235, 0.034))
    for t in (0.0, 0.33, 0.66, 1.0):
        c = lo.lerp(hi, t) + Vector((0.0015, -0.0045 * math.sin(math.pi * t), 0.0))
        parts.append(
            d.limb(
                [(c.x + 0.004, c.y - 0.014, c.z + 0.012, 0.0085), (c.x + 0.001, c.y - 0.005, c.z + 0.003, 0.0078), (c.x, c.y, c.z - 0.001, 0.0066), (c.x, c.y + 0.004, c.z - 0.003, 0.0035)],
                any_, 14,
            )
        )
    return parts


def hand(name, bones, round_it, skin, nail):
    # The skin and the nails of driver.py go by whatever bones are there.
    d.FOUR, d.THUMB, d.BESIDE = bones
    any_ = material("any", 0x808080, 0.5)
    whole = join("shape", [*(one.flesh(any_) for one in (*d.FOUR, d.THUMB)), *palm(round_it)])
    m = whole.modifiers.new("one", "REMESH")
    m.mode, m.voxel_size = "VOXEL", 0.0008
    s = whole.modifiers.new("soft", "SMOOTH")
    s.factor, s.iterations = 0.5, 9
    bpy.context.view_layer.objects.active = whole
    for one in ("one", "soft"):
        bpy.ops.object.modifier_apply(modifier=one)

    def dented(co, n):
        x = co.x - (GLASS - 0.0135 if round_it else 0.0)
        return d.skin_dent(x, co.z, -co.y, n, co)

    bm = bmesh.new()
    bm.from_mesh(whole.data)
    bm.normal_update()
    move = {v: v.co + v.normal * dented(v.co, v.normal) for v in bm.verts}
    for v, to in move.items():
        v.co = to
    bare = d.fewer(keep(bm, skin, name, smooth=0), 0.085)
    d.wrap(bare, 0.03)

    def nail_at(p, n):
        q, face = d.upright(p), d.upright(n)
        for c, way, up, wide, long in (o.nail() for o in (*d.FOUR, d.THUMB)):
            if (q - c).length < 0.013 and face.dot(up) > 0.2:
                a, b = (q - c).dot(way.cross(up)) / wide, (q - c).dot(way) / long
                e = math.hypot(a, b) if b < 0 else (abs(a) ** 3.2 + abs(b) ** 3.2) ** (1 / 3.2)
                return (1 - e) * 0.005
        return -1.0

    bm = bmesh.new()
    bm.from_mesh(whole.data)
    bm.normal_update()
    value = {v: nail_at(v.co, v.normal) for v in bm.verts}
    for v in bm.verts:
        v.co = v.co + v.normal * 0.00035
    bmesh.ops.delete(bm, geom=[f for f in bm.faces if all(value[v] <= 0 for v in f.verts)], context="FACES")
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
    nails = d.fewer(keep(bm, nail, "nails", smooth=0), 0.5)
    bpy.data.objects.remove(whole)
    return join(name, [bare, nails])


def bend(o):
    """The two ends of what the hand on the tap does."""

    def ease(t):
        t = min(1.0, max(0.0, t))
        return t * t * (3 - 2 * t)

    o.shape_key_add(name="Basis")
    at = []
    for v in o.data.vertices:
        p = d.upright(v.co)
        off, i, t, _ = d.THUMB.where(p)
        near = min(one.where(p)[0] for one in d.FOUR)
        thumb = off < near and p.z < 0.09
        along = t + (d.THUMB.longs[0] if i else 0)
        at.append((p, thumb, ease((along - 0.006) / 0.036) if thumb else ease((0.031 - p.z) / 0.026)))
    for name, (fingers, by) in ENDS.items():
        key = o.shape_key_add(name=name)
        for k, (p, thumb, much) in enumerate(at):
            a = math.radians((by if thumb else fingers) * much)
            c = THUMB_ROOT if thumb else KNUCKLES
            x, z = p.x - c.x, p.z - c.z
            key.data[k].co = d.g(c.x + x * math.cos(a) + z * math.sin(a), p.y, c.z - x * math.sin(a) + z * math.cos(a))


def forearm(cloth):
    """From the elbow down to the wrist, in its sleeve, and a ribbed cuff."""
    folds = d.creases(8, -0.035, -0.205)
    shape = (
        (0.044, 0.012, 0.012), (0.038, 0.028, 0.029), (0.022, 0.043, 0.045), (0.0, 0.0495, 0.052), (-0.04, 0.050, 0.052),
        (-0.1, 0.0465, 0.047), (-0.17, 0.0395, 0.0385), (-0.215, 0.0365, 0.0345), (-0.228, 0.034, 0.032),
    )
    arm = d.sleeve("forearm", shape, folds, (cloth, cloth, cloth, None))
    # The cuff goes over the end of the hand, and is turned in.
    bm = bmesh.new()
    rows = []
    many = 192
    for y, r in ((-0.216, 0.0325), (-0.221, 0.0352), (-0.228, 0.0357), (-0.25, 0.0335), (-0.268, 0.0322), (-0.2725, 0.0312), (-0.2715, 0.0290), (-0.262, 0.0265), (-0.24, 0.022)):
        rows.append([])
        for k in range(many):
            a = 2 * math.pi * k / many
            rib = r + (0.0007 * math.cos(a * 48) if y < -0.219 and r > 0.03 else 0)
            rows[-1].append(bm.verts.new(d.g(rib * math.cos(a), y, rib * 0.93 * math.sin(a))))
    for a, b in zip(rows, rows[1:]):
        for k in range(many):
            bm.faces.new((a[k], a[(k + 1) % many], b[(k + 1) % many], b[k]))
    return join("forearm", [arm, keep(bm, cloth, smooth=0)])


def upperarm(cloth):
    """Down to a round elbow, that turns inside the top of the other half."""
    folds = d.creases(5, -0.17, -0.03)
    return d.sleeve("upperarm", ((0.05, 0.03, 0.036), (0.03, 0.054, 0.058), (-0.02, 0.060, 0.063), (-0.12, 0.056, 0.058), (-0.19, 0.0505, 0.053), (-0.225, 0.048, 0.0505), (-0.247, 0.039, 0.041), (-0.262, 0.02, 0.021), (-0.265, 0.008, 0.008)), folds, (cloth, cloth, cloth, None))


def picture(where, name, thick):
    held = material("held", 0x90A0A8, 0.2)
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=48, radius1=thick * 0.9, radius2=thick * 1.1, depth=0.16)
    rod = keep(bm, held, "held")
    if name == "tap_hand":
        a = math.radians(FLEX)
        along = Vector((-math.sin(a), 0, -math.cos(a)))
        rod.location = d.g(*(KNUCKLES + Vector((-math.cos(a), 0, math.sin(a))) * 0.021 + along * 0.075))
        rod.rotation_euler = d.g(*along).to_track_quat("-Z", "Y").to_euler()
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.world = bpy.data.worlds.new("w")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes["Background"].inputs[1].default_value = 0.8
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy = 3
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    for o in (sun, cam):
        scene.collection.objects.link(o)
    scene.camera = cam
    cam.data.clip_start, cam.data.lens = 0.01, 60
    scene.view_settings.view_transform = "Standard"
    scene.render.resolution_x = scene.render.resolution_y = 420
    for i, eye in enumerate(((-0.12, 0.2, 0.4), (0.4, 0.1, 0.12), (-0.42, 0.06, 0.05), (0.05, 0.1, -0.42))):
        cam.location = d.g(*eye)
        cam.rotation_euler = (d.g(0.015, 0, 0.03) - cam.location).to_track_quat("-Z", "Y").to_euler()
        sun.rotation_euler = cam.rotation_euler
        sun.rotation_euler.rotate_axis("X", -0.6)
        sun.rotation_euler.rotate_axis("Y", 0.5)
        scene.render.filepath = where.replace(".png", f"-{name}{i}.png")
        bpy.ops.render.render(write_still=True)
    for o in (sun, cam, bpy.data.objects["held"]):
        bpy.data.objects.remove(o)


if __name__ == "__main__":
    bpy.ops.wm.read_factory_settings(use_empty=True)
    skin = d.textured(material("hand", 0xE8B48E, 0.6), d.bumps("pores", d.grain(256, 900), 0.8), 0.25)
    nail = material("nail", 0xF0C8B0, 0.28)
    cloth = d.textured(material("shirt", 0x1C1D21, 0.85), d.bumps("weave", d.weave(), 0.9), 0.4)
    shots = next((a for a in sys.argv if a.endswith(".png")), None)
    made = []
    for name, bones, big in (("tap_hand", tap_bones(), False), ("glass_hand", glass_bones(), True)):
        one = hand(name, bones, big, skin, nail)
        if shots:
            for o in made:
                o.hide_render = True
            picture(shots, name, GLASS if big else 0.015)
            for o in made:
                o.hide_render = False
        if not big:
            bend(one)
        made.append(one)
    forearm(cloth)
    upperarm(cloth)
    n = sum(len(p.vertices) - 2 for o in bpy.context.scene.objects for p in o.data.polygons)
    bpy.ops.export_scene.gltf(filepath=str(OUT), export_format="GLB", export_yup=True, export_apply=False, export_animations=False)
    print(f"barman: {n} triangles, {OUT.stat().st_size // 1024} KB")
