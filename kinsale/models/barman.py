"""The arms of whoever is behind the bar, as they see them, in long sleeves. The
left hand is round a pint glass and the right has hold of the handle of a tap,
so they are two different hands; both are made as the right one, and the game
turns the one with the glass over.

  blender -b --factory-startup --python-exit-code 1 -P models/barman.py [-- picture.png]

Each is made about the middle of what it holds, out of the bones in hand.py: x
out to the palm, y up what is held, z towards
whoever's hand it is. The two halves of the arm hang down from their joints.
"""

import math
import pathlib
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import driver as d  # noqa: E402
import hand as h  # noqa: E402
from carkit import join, keep, material  # noqa: E402

OUT = HERE.parent / "src" / "assets" / "barman.glb"

# How thick the glass is where it is held; metres from the middle to the outside.
GLASS = 0.0365

# The hand on the tap is over the top of the handle, with the end of that under
# the knuckles and the fingers along it, so that the wrist stays straight however
# far it is pulled. The knuckles bend to go with it. It is made with the tap open,
# when the skin by the thumb is spread out, and there is a shape for half way and
# for shut, where that is in a fold: how far they are bent, degrees.
FLEX, SHUT, OPEN = 52, 80, 24
# Where the knuckles are in the model, and in hand.py. The middle of the handle is
# so far under them, and the end of it so far past them.
KNUCKLES = np.array((0.027, 0.0, 0.017))
MIDDLE = np.array((0.0, -0.004, -0.0655))
UNDER, PAST, HANDLE = 0.0235, 0.011, 0.0155
# How far the hand with the glass leans, coming up to it from below.
LEAN = 20


def turned(v, a):
    """Bent forward by so many degrees, as the fingers are."""
    a = math.radians(a)
    x, y, z = v
    return np.array((x * math.cos(a) + z * math.sin(a), y, -x * math.sin(a) + z * math.cos(a)))


def on_tap(flex):
    along = turned((0, 0, -1), flex)
    top = MIDDLE + turned((-UNDER, 0, 0), flex) + along * PAST
    more = flex - FLEX
    thumb = [
        (turned((-0.56, 0.12, -0.82), more * 0.4), (0.30, 0.93, 0.1)),
        (turned((-0.76, 0.02, -0.65), more), turned((0.12, 0.98, 0.12), more)),
        (turned((-0.80, 0.02, -0.60), more), turned((0.12, 0.98, 0.12), more)),
    ]
    return h.Hand(
        h.Rod(top, top + along * 0.13, HANDLE),
        {"index": -2, "middle": -1, "ring": 2, "little": 5},
        thumb,
        {
            "index": (min(88, flex - 1), 20, 12),
            "middle": (min(88, flex - 2), 60, 40),
            "ring": (min(88, flex - 2), 60, 40),
            "little": (min(88, flex + 3), 26, 16),
        },
    )


def on_glass():
    a = math.radians(LEAN)
    up = np.array((0, math.cos(a), -math.sin(a)))
    middle = MIDDLE + np.array((-GLASS - 0.0150, 0, -0.004))
    # Round the near side, with the thumb going up it a little.
    thumb = [
        ((-0.66, 0.42, -0.62), (0.35, 0.45, 0.8)),
        ((-0.90, 0.38, -0.20), (0.1, 0.3, 0.95)),
        ((-0.92, 0.36, -0.12), (0.0, 0.3, 0.95)),
    ]
    made = h.Hand(h.Rod(middle - up * 0.09, middle + up * 0.09, GLASS), {"index": 4, "middle": 1, "ring": -2, "little": -6}, thumb)
    made.middle = middle
    return made


def moved(o, turn, by):
    o.data.transform(turn.to_4x4())
    o.data.transform(Matrix.Translation(d.g(*by)))
    if o.data.shape_keys:
        raise ValueError("move it before it is given shapes")


def tap_hand(skin, nail):
    made = on_tap(OPEN)
    one = h.build("tap_hand", made, skin)
    p = h.places(one)
    n, _ = made.slope(p)
    off = made(p)[:, None]
    edges = np.array([e.vertices[:] for e in one.data.edges])
    loose, ends = made.loose(p), {}
    was, at = made, p
    for name, flex in (("half", FLEX), ("shut", SHUT)):
        to = on_tap(flex)
        # About the knuckles, each place goes much as far as what is round it does,
        # and so it does when it is then put right, or the skin is in a tangle.
        q = at + h.eased(was.carried(to, at) - at, edges, loose, 80)
        for _ in range(5):
            n, _ = to.slope(q)
            go = to.settle(q, 1, 0.002) - q + n * off * 0.5
            q = q + h.eased(go, edges, loose, 10)
        was, at = to, q
        ends[name] = (q, [h.places(o) for o, _ in h.nails(to, nail)])
    for o in [o for o in bpy.context.scene.objects if o.name.startswith("nail")]:
        bpy.data.objects.remove(o)
    plates = [o for o, _ in h.nails(made, nail)]
    keys = {name: np.concatenate([q, *rest]) for name, (q, rest) in ends.items()}
    one = join("tap_hand", [one, *plates])
    by = KNUCKLES - MIDDLE
    moved(one, Matrix(), by)
    one.shape_key_add(name="Basis")
    for name, q in keys.items():
        one.shape_key_add(name=name).data.foreach_set("co", h.up(q + by).ravel())
    print("tap", {k: [round(v) for v in a] for k, a in made.angles.items()})
    print("WRIST tap", [round(float(v), 4) for v in np.array((-0.0035, -0.001, 0.034)) + by])
    d.wrap(one, 0.03)
    return one


def glass_hand(skin, nail):
    made = on_glass()
    one = h.build("glass_hand", made, skin)
    one = join("glass_hand", [one, *(o for o, _ in h.nails(made, nail))])
    # Stand the glass up straight, about the middle of it.
    a = math.radians(LEAN)

    def straight(v):
        x, y, z = np.asarray(v) - made.middle
        return np.array((x, y * math.cos(a) - z * math.sin(a), y * math.sin(a) + z * math.cos(a)))

    q = h.places(one) - made.middle
    q = np.column_stack((q[:, 0], q[:, 1] * math.cos(a) - q[:, 2] * math.sin(a), q[:, 1] * math.sin(a) + q[:, 2] * math.cos(a)))
    one.data.vertices.foreach_set("co", h.up(q).ravel())
    one.data.update()
    print("glass", {k: [round(v) for v in x] for k, x in made.angles.items()})
    print("WRIST glass", [round(float(v), 4) for v in straight((-0.0035, -0.001, 0.034))])
    d.wrap(one, 0.03)
    return one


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
        a = math.radians(OPEN)
        along = Vector((-math.sin(a), 0, -math.cos(a)))
        rod.location = d.g(*(Vector(KNUCKLES) + Vector((-math.cos(a), 0, math.sin(a))) * UNDER + along * (PAST + 0.08)))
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
    scene.render.resolution_x = scene.render.resolution_y = 560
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
    for one in (skin, nail):
        tree = one.node_tree
        mix, seen = tree.nodes.new("ShaderNodeMix"), tree.nodes.new("ShaderNodeVertexColor")
        mix.data_type, mix.blend_type, seen.layer_name = "RGBA", "MULTIPLY", "Color"
        mix.inputs["Factor"].default_value = 1
        to = tree.nodes["Principled BSDF"].inputs["Base Color"]
        mix.inputs["A"].default_value = to.default_value
        tree.links.new(seen.outputs["Color"], mix.inputs["B"])
        tree.links.new(mix.outputs["Result"], to)
    cloth = d.textured(material("shirt", 0x1C1D21, 0.85), d.bumps("weave", d.weave(), 0.9), 0.4)
    shots = next((a for a in sys.argv if a.endswith(".png")), None)
    made = []
    for one, thick in ((tap_hand, HANDLE), (glass_hand, GLASS)):
        o = one(skin, nail)
        if shots:
            for other in made:
                other.hide_render = True
            picture(shots, o.name, thick)
            for other in made:
                other.hide_render = False
        made.append(o)
    forearm(cloth)
    upperarm(cloth)
    n = sum(len(p.vertices) - 2 for o in bpy.context.scene.objects for p in o.data.polygons)
    bpy.ops.export_scene.gltf(filepath=str(OUT), export_format="GLB", export_yup=True, export_apply=False, export_animations=False, export_vertex_color="MATERIAL")
    print(f"barman: {n} triangles, {OUT.stat().st_size // 1024} KB")
