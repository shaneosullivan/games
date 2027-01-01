"""The hand that eats what has been cooked, which has hold of it by the edge: the
fingers under it and the thumb on top. It is a right one.

  blender -b --factory-startup --python-exit-code 1 -P models/eater.py [-- picture.png]

It is made out of the bones in hand.py, about the place on the fingers that is
under the thumb. What is held lies on y = 0 from there, and goes off to -z, over
the fingers. The thumb is made for something of a middling thickness, and there
are shapes for thin and for thick. It is the colour of the hands in barman.glb, and
is given their skin by the game, so there is none in here.
"""

import math
import pathlib
import sys

import bpy
import numpy as np
from mathutils import Matrix, Vector

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import driver as d  # noqa: E402
import hand as h  # noqa: E402
from carkit import join, material  # noqa: E402

OUT = HERE.parent / "src" / "assets" / "eater.glb"

# How thick what is held is, metres, in each of the three.
THIN, MIDDLE, THICK = 0.006, 0.024, 0.046
# How far each joint of the fingers is bent, and how far what lies on them is
# tipped from straight out of the palm, degrees.
BENT = {"index": (17, 11, 7), "middle": (15, 12, 7), "ring": (18, 15, 9), "little": (24, 18, 11)}
TIP = 24
# Where the thumb comes down, in hand.py: on the skin of the fingers, x is found.
UNDER = np.array((-0.0215, 0.012, -0.074))


class Slab:
    """What is held, lying on the fingers: from its near edge to far away."""

    def __init__(self, thick):
        a = math.radians(TIP)
        self.ahead = np.array((-math.sin(a), 0, -math.cos(a)))
        self.up = np.array((-math.cos(a), 0, math.sin(a)))
        self.thick = thick

    def __call__(self, p):
        q = p - UNDER
        s, u = q @ self.ahead, q @ self.up
        near, half = -0.012 - s, self.thick / 2
        out = np.abs(u - half) - half
        return np.minimum(np.maximum(out, near), 0) + np.hypot(np.maximum(out, 0), np.maximum(near, 0))


def made(thick):
    slab = Slab(thick)
    at = np.array((-9.0, 21.0, 7.0)) * h.MM
    # To right over that place, and a little on, from wherever it has to start.
    end = UNDER + slab.up * (thick + 0.0078) + slab.ahead * 0.004
    first = h.unit(h.unit(end - at) + slab.up * 0.3 + np.array((0, 0.38, 0)))
    knuckle = at + first * h.BONES["thumb"][0] * h.MM
    a, b = h.BONES["thumb"][1] * h.MM, h.BONES["thumb"][2] * h.MM
    way = end - knuckle
    far = min(np.linalg.norm(way), (a + b) * 0.995)
    way = h.unit(way)
    along = (a * a - b * b + far * far) / (2 * far)
    out = slab.up - way * (slab.up @ way)
    joint = knuckle + way * along + h.unit(out) * math.sqrt(max(0, a * a - along * along))
    tip = knuckle + way * far
    back = slab.up
    thumb = [(first, back), (h.unit(joint - knuckle), back), (h.unit(tip - joint), back)]
    return h.Hand(slab, {"index": 1, "middle": 0, "ring": -1, "little": -3}, thumb, BENT), slab


def eat_hand(skin, nail):
    one, slab = made(MIDDLE)
    o = h.build("eat_hand", one, skin, 0.07)
    p = h.places(o)
    off = one(p)[:, None]
    edges = np.array([e.vertices[:] for e in o.data.edges])
    loose, ends = one.loose(p), {}
    for name, thick in (("thin", THIN), ("thick", THICK)):
        to, _ = made(thick)
        q = p + h.eased(one.carried(to, p) - p, edges, loose, 80)
        for _ in range(5):
            n, _ = to.slope(q)
            q = q + h.eased(to.settle(q, 1, 0.002) - q + n * off * 0.5, edges, loose, 10)
        ends[name] = (q, [h.places(k) for k, _ in h.nails(to, nail)])
    # As dark as it is with the thumb up, or it is black under there when it is.
    n, _ = to.slope(q)
    o.data.color_attributes["Color"].data.foreach_set("color", np.column_stack((np.clip(h.tint(to, q, n), 0, 1), np.ones(len(q)))).ravel())
    for k in [k for k in bpy.context.scene.objects if k.name.startswith("nail")]:
        bpy.data.objects.remove(k)
    o = join("eat_hand", [o, *(k for k, _ in h.nails(one, nail))])
    # So that what is held lies flat.
    turn = np.stack((np.cross(slab.up, -slab.ahead), slab.up, -slab.ahead))

    def flat(v):
        return (np.asarray(v) - UNDER) @ turn.T

    o.data.vertices.foreach_set("co", h.up(flat(h.places(o))).ravel())
    o.shape_key_add(name="Basis")
    for name, (q, rest) in ends.items():
        o.shape_key_add(name=name).data.foreach_set("co", h.up(flat(np.concatenate([q, *rest]))).ravel())
    o.data.update()
    print("bent", {k: [round(v) for v in a] for k, a in one.angles.items()})
    print("WRIST eat", [round(float(v), 4) for v in flat((-0.0035, -0.001, 0.034))])
    d.wrap(o, 0.03)
    return o


def pictures(where, o):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.samples, scene.cycles.use_denoising = 12, False
    scene.world = bpy.data.worlds.new("w")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes["Background"].inputs[1].default_value = 0.7
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy = 3
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    for k in (sun, cam):
        scene.collection.objects.link(k)
    scene.camera = cam
    cam.data.clip_start, cam.data.lens = 0.01, 60
    scene.view_settings.view_transform = "Standard"
    scene.render.resolution_x = scene.render.resolution_y = 420
    for shape in ("thin", "", "thick"):
        for key in o.data.shape_keys.key_blocks[1:]:
            key.value = 1.0 if key.name == shape else 0.0
        for i, eye in enumerate(((-0.3, 0.3, 0.1), (0.3, 0.25, -0.15), (-0.1, 0.06, -0.42))):
            cam.location = d.g(*eye)
            cam.rotation_euler = (d.g(0.0, 0, 0.01) - cam.location).to_track_quat("-Z", "Y").to_euler()
            sun.rotation_euler = cam.rotation_euler
            sun.rotation_euler.rotate_axis("X", -0.6)
            scene.render.filepath = where.replace(".png", f"-{shape or 'middle'}{i}.png")
            bpy.ops.render.render(write_still=True)
    for k in (sun, cam):
        bpy.data.objects.remove(k)


if __name__ == "__main__":
    bpy.ops.wm.read_factory_settings(use_empty=True)
    skin, nail = material("hand", 0xE8B48E, 0.6), material("nail", 0xF0C8B0, 0.28)
    o = eat_hand(skin, nail)
    shots = next((a for a in sys.argv if a.endswith(".png")), None)
    if shots:
        pictures(shots, o)
    bpy.ops.export_scene.gltf(filepath=str(OUT), export_format="GLB", export_yup=True, export_apply=False, export_animations=False, export_vertex_color="ACTIVE")
    n = sum(len(p.vertices) - 2 for p in o.data.polygons)
    print(f"eater: {n} triangles, {OUT.stat().st_size // 1024} KB")
