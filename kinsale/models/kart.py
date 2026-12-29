"""
Build the go-kart, and the helmet to wear in it, into one file.

    npm --prefix kinsale run models

which is `blender -b --factory-startup -P kinsale/models/kart.py`. Needs
Blender 4 or later; nothing else. The .glb it writes is checked in, so only
somebody changing the kart ever has to run this. With `-- picture.png` after it
there is a picture as well, to look at.

In metres, on the ground, as Blender has it: +X is the driver's right, +Y is
forwards and +Z is up. In the game that is -z forwards and +y up.

What moves is an object of its own, with its middle where it turns:

  steer_L, steer_R   the front hubs, about their own upright
  wheel_FL, wheel_FR the front wheels, on those, about their axle
  axle               the back axle with both its wheels, disc and sprocket
  steering           the steering wheel, about the column
  helmet, visor      round the middle of a head

Where things are is also in KART in src/config.ts, which the driving goes by.
"""

import math
import pathlib
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

HERE = pathlib.Path(__file__).resolve().parent
OUT = HERE.parent / "src" / "assets" / "kart.glb"

# Half the wheelbase; and from the middle to the middle of each tyre.
HALF = 0.525
FRONT = {"x": 0.52, "r": 0.13, "wide": 0.125}
REAR = {"x": 0.545, "r": 0.14, "wide": 0.185}
WHEEL_AT = Vector((0, 0.13, 0.5))
COLUMN_FOOT = Vector((0, 0.47, 0.13))

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene


def material(name, colour, rough, metal=0.0, alpha=1.0, coat=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    linear = [
        c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
        for c in ((colour >> s & 255) / 255 for s in (16, 8, 0))
    ]
    b.inputs["Base Color"].default_value = (*linear, 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    b.inputs["Alpha"].default_value = alpha
    if alpha < 1:
        m.surface_render_method = "BLENDED"
    m.use_backface_culling = False
    return m


RED = material("paint", 0xD8231F, 0.28)
WHITE = material("white", 0xF3F3EF, 0.35)
BLACK = material("plastic", 0x1B1C20, 0.5)
RUBBER = material("rubber", 0x202022, 0.86)
FRAME = material("frame", 0x3A3D44, 0.42, 0.6)
STEEL = material("steel", 0xB9BEC6, 0.3, 0.85)
GOLD = material("gold", 0xC99A3C, 0.34, 0.75)
ALLOY = material("alloy", 0x8D9299, 0.5, 0.5)
SHELL = material("shell", 0xFFFFFF, 0.22)
TINT = material("tint", 0x10151C, 0.08, 0.0, 0.62)


# ---- making shapes ---------------------------------------------------------


def keep(bm, mat, name="part", smooth=40):
    me = bpy.data.meshes.new(name)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(mat)
    o = bpy.data.objects.new(name, me)
    scene.collection.objects.link(o)
    me.shade_smooth()
    if smooth:
        me.set_sharp_from_angle(angle=math.radians(smooth))
    return o


def solid(o, bevel=0.0, segments=2, thick=0.0, sub=0):
    """Rounds the edges, or gives a sheet some thickness, for good."""
    if sub:
        m = o.modifiers.new("sub", "SUBSURF")
        m.levels = m.render_levels = sub
    if thick:
        m = o.modifiers.new("thick", "SOLIDIFY")
        m.thickness = thick
        m.offset = 0
    if bevel:
        m = o.modifiers.new("bevel", "BEVEL")
        m.width = bevel
        m.segments = segments
        m.limit_method = "ANGLE"
        m.angle_limit = math.radians(35)
        m.harden_normals = True
    deps = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(deps))
    o.modifiers.clear()
    o.data = me
    return o


def box(at, size, mat, bevel=0.008, turn=None, segments=2):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    if turn:
        bmesh.ops.rotate(bm, matrix=turn, verts=bm.verts)
    bmesh.ops.translate(bm, vec=at, verts=bm.verts)
    o = keep(bm, mat, smooth=35)
    return solid(o, bevel, segments) if bevel else o


def between(a, b):
    """Turns +Z to lie along a line."""
    return (Vector(b) - Vector(a)).to_track_quat("Z", "Y").to_matrix()


def rod(a, b, r, mat, sides=14, end=None, bevel=0.0):
    a, b = Vector(a), Vector(b)
    bm = bmesh.new()
    bmesh.ops.create_cone(
        bm,
        cap_ends=True,
        segments=sides,
        radius1=r,
        radius2=r if end is None else end,
        depth=(b - a).length,
    )
    bmesh.ops.rotate(bm, matrix=between(a, b), verts=bm.verts)
    bmesh.ops.translate(bm, vec=(a + b) / 2, verts=bm.verts)
    o = keep(bm, mat)
    return solid(o, bevel, 2) if bevel else o


def bend(points, r, mat, sides=10, closed=False, steps=6, round_by=0.07):
    """A tube through some points, with its corners bent and not cut."""
    pts = [Vector(p) for p in points]
    path = []
    n = len(pts)
    for k, p in enumerate(pts):
        if not closed and k in (0, n - 1):
            path.append(p)
            continue
        a, b = pts[k - 1], pts[(k + 1) % n]
        by = min(round_by, (a - p).length * 0.48, (b - p).length * 0.48)
        s, e = p + (a - p).normalized() * by, p + (b - p).normalized() * by
        for i in range(steps + 1):
            t = i / steps
            path.append(s * (1 - t) ** 2 + p * 2 * t * (1 - t) + e * t * t)
    bm = bmesh.new()
    rings = []
    m = len(path)
    side = None
    for k, p in enumerate(path):
        if closed:
            way = (path[(k + 1) % m] - path[k - 1]).normalized()
        else:
            way = (path[min(k + 1, m - 1)] - path[max(k - 1, 0)]).normalized()
        if side is None:
            side = way.cross(Vector((0.13, 0.21, 0.97))).normalized()
        side = (side - way * side.dot(way)).normalized()
        other = way.cross(side)
        rings.append(
            [
                bm.verts.new(
                    p
                    + side * math.cos(a) * r
                    + other * math.sin(a) * r
                )
                for a in (2 * math.pi * i / sides for i in range(sides))
            ]
        )
    for k in range(m if closed else m - 1):
        p, q = rings[k], rings[(k + 1) % m]
        for i in range(sides):
            j = (i + 1) % sides
            bm.faces.new((p[i], p[j], q[j], q[i]))
    if not closed:
        bm.faces.new(rings[0])
        bm.faces.new(rings[-1])
    return keep(bm, mat, smooth=60)


def lathe(profile, mat, sides=40, closed=True, smooth=32):
    """Turned about X: (x, radius) round an outline."""
    bm = bmesh.new()
    rings = []
    for x, r in profile:
        rings.append(
            [
                bm.verts.new((x, r * math.cos(a), r * math.sin(a)))
                for a in (2 * math.pi * i / sides for i in range(sides))
            ]
        )
    m = len(rings)
    for k in range(m if closed else m - 1):
        p, q = rings[k], rings[(k + 1) % m]
        for i in range(sides):
            j = (i + 1) % sides
            bm.faces.new((p[i], p[j], q[j], q[i]))
    return keep(bm, mat, smooth=smooth)


def loft(rows, mat, thick=0.0, sub=1, closed=False, bevel=0.0):
    """A sheet through rows of points, smoothed; or a skin right round, with
    its ends shut."""
    bm = bmesh.new()
    vs = [[bm.verts.new(p) for p in row] for row in rows]
    n = len(vs[0])
    for a, b in zip(vs, vs[1:]):
        for i in range(n if closed else n - 1):
            j = (i + 1) % n
            bm.faces.new((a[i], a[j], b[j], b[i]))
    if closed:
        bm.faces.new(vs[0])
        bm.faces.new(vs[-1])
    o = keep(bm, mat, smooth=50)
    return solid(o, bevel, 2, thick, sub)


def move(objects, matrix):
    for o in objects:
        o.data.transform(matrix)
    return objects


def flip(objects):
    """The same again on the other side."""
    out = []
    for o in objects:
        me = o.data.copy()
        me.transform(Matrix.Scale(-1, 4, (1, 0, 0)))
        me.flip_normals()
        p = bpy.data.objects.new(o.name, me)
        scene.collection.objects.link(p)
        out.append(p)
    return out


def join(name, objects, at=(0, 0, 0), parent=None, turn=None):
    """One object out of many, turning about `at`."""
    bpy.ops.object.select_all(action="DESELECT")
    for o in objects:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objects[0]
    bpy.ops.object.join()
    o = bpy.context.view_layer.objects.active
    o.name = o.data.name = name
    world = Matrix.Translation(at) @ (turn.to_4x4() if turn else Matrix())
    o.data.transform(world.inverted())
    o.matrix_world = world
    if parent:
        o.parent = parent
        o.matrix_parent_inverse = Matrix()
        o.matrix_basis = parent.matrix_world.inverted() @ world
    return o


def lay(on, points, along, proud):
    """Moves points along a line on to a shape, and just clear of it."""
    along = Vector(along).normalized()
    out = []
    for p in points:
        hit, at, normal, _ = on.ray_cast(Vector(p) - along, along)
        assert hit, p
        out.append(at - along * proud)
    return out


def text(body, size, at, turn, mat, deep=0.002):
    c = bpy.data.curves.new("text", "FONT")
    c.body = body
    c.size = size
    c.align_x = "CENTER"
    c.align_y = "CENTER"
    c.extrude = deep
    c.offset = size * 0.035
    c.resolution_u = 3
    o = bpy.data.objects.new("text", c)
    scene.collection.objects.link(o)
    deps = bpy.context.evaluated_depsgraph_get()
    me = bpy.data.meshes.new_from_object(o.evaluated_get(deps))
    bpy.data.objects.remove(o)
    me.materials.clear()
    me.materials.append(mat)
    me.transform(Matrix.Translation(at) @ turn.to_4x4())
    p = bpy.data.objects.new("text", me)
    scene.collection.objects.link(p)
    return p


# ---- wheels ----------------------------------------------------------------


def tyre(r, wide, out):
    """A slick on its rim, about the origin. `out` is the side to be seen."""
    w = wide / 2
    rim = r * 0.52
    parts = [
        lathe(
            [
                (-w * 0.78, rim),
                (-w * 0.96, rim + 0.012),
                (-w, r * 0.76),
                (-w * 0.95, r * 0.9),
                (-w * 0.82, r * 0.975),
                (-w * 0.6, r),
                (w * 0.6, r),
                (w * 0.82, r * 0.975),
                (w * 0.95, r * 0.9),
                (w, r * 0.76),
                (w * 0.96, rim + 0.012),
                (w * 0.78, rim),
            ],
            RUBBER,
            44,
            smooth=50,
        ),
        # The rim: a lip each side, and a deep dish between.
        lathe(
            [
                (-w * 0.86, rim + 0.006),
                (-w * 0.86, rim - 0.004),
                (-w * 0.5, rim - 0.014),
                (w * 0.5, rim - 0.014),
                (w * 0.86, rim - 0.004),
                (w * 0.86, rim + 0.006),
                (w * 0.7, rim + 0.002),
                (-w * 0.7, rim + 0.002),
            ],
            GOLD,
            36,
        ),
    ]
    face = out * w * 0.3
    # Five spokes, a hub and its nuts.
    for k in range(5):
        a = k * 2 * math.pi / 5
        turn = Matrix.Rotation(a, 3, "X")
        parts.append(
            box(
                turn @ Vector((face, 0, rim * 0.62)),
                (0.014, 0.026, rim * 0.78),
                GOLD,
                0.004,
                turn,
            )
        )
        b = a + math.pi / 5
        at = Vector((face, math.sin(b) * 0.021, math.cos(b) * 0.021))
        parts.append(rod(at, at + Vector((out * 0.016, 0, 0)), 0.005, STEEL, 6))
    parts.append(
        rod((face - 0.02, 0, 0), (face + 0.02 * out, 0, 0), 0.031, ALLOY, 20, bevel=0.003)
    )
    parts.append(
        rod((face, 0, 0), (face + out * 0.034, 0, 0), 0.012, STEEL, 6)
    )
    # A white ring on the side of the tyre, so that it is seen to turn.
    for s in (-1, 1):
        for k in range(3):
            a0 = k * 2 * math.pi / 3
            bm = bmesh.new()
            rows = []
            for i in range(7):
                a = a0 + (i / 6) * 0.72
                rows.append(
                    [
                        bm.verts.new(
                            (s * (w * (0.985 if q < 0.8 else 0.965) + 0.0015), math.sin(a) * r * q, math.cos(a) * r * q)
                        )
                        for q in (0.72, 0.81)
                    ]
                )
            for p, q in zip(rows, rows[1:]):
                bm.faces.new((p[0], p[1], q[1], q[0]))
            parts.append(keep(bm, WHITE))
    return parts


# ---- the frame -------------------------------------------------------------

body = []
z = 0.075
# The main rails, and what goes across.
rail = [
    (0.3, -0.72, z),
    (0.3, -0.2, z),
    (0.335, 0.05, z),
    (0.2, 0.42, z),
    (0.2, 0.74, z),
]
rails = [bend(rail, 0.016, FRAME)]
body += rails + flip(rails)
for y, x in ((-0.7, 0.3), (-0.36, 0.3), (0.06, 0.33), (0.5, 0.2), (0.72, 0.2)):
    body.append(rod((-x, y, z), (x, y, z), 0.014, FRAME))
# The floor tray.
bm = bmesh.new()
tray = [(0.2, 0.74), (0.2, 0.42), (0.33, 0.06), (-0.33, 0.06), (-0.2, 0.42), (-0.2, 0.74)]
bm.faces.new([bm.verts.new((x, y, z - 0.014)) for x, y in tray])
body.append(solid(keep(bm, ALLOY), thick=0.004))
# Front stub yokes, holding the hubs.
yoke = [
    rod((0.2, HALF, z), (0.37, HALF, 0.1), 0.016, FRAME),
    box((0.385, HALF, 0.13), (0.03, 0.05, 0.115), FRAME, 0.006),
]
body += yoke + flip(yoke)
# Bearings for the back axle.
bearing = [
    box((0.3, -HALF, 0.115), (0.034, 0.1, 0.12), ALLOY, 0.01),
    rod((0.275, -HALF, 0.14), (0.325, -HALF, 0.14), 0.04, STEEL, 20, bevel=0.004),
]
body += bearing + flip(bearing)

# ---- the seat ---------------------------------------------------------------

rows = []
for y, zz, w, wing in (
    (0.07, 0.165, 0.15, 0.035),
    (-0.03, 0.115, 0.17, 0.09),
    (-0.16, 0.1, 0.18, 0.15),
    (-0.28, 0.125, 0.183, 0.19),
    (-0.365, 0.22, 0.185, 0.2),
    (-0.41, 0.36, 0.18, 0.17),
    (-0.44, 0.5, 0.165, 0.09),
    (-0.455, 0.58, 0.13, 0.03),
):
    # Up the sides, square to the way the seat runs there.
    lean = min(1, max(0, (-0.2 - y) / 0.2))
    up = Vector((0, lean, 1 - lean)).normalized()
    p = Vector((0, y, zz))
    rows.append(
        [
            p + Vector((x * w, 0, 0)) + up * wing * h
            for x, h in (
                (-1.12, 1.0),
                (-1.09, 0.55),
                (-0.92, 0.12),
                (-0.5, 0.0),
                (0, -0.02),
                (0.5, 0.0),
                (0.92, 0.12),
                (1.09, 0.55),
                (1.12, 1.0),
            )
        ]
    )
body.append(loft(rows, BLACK, thick=0.012, sub=2))
# A pad down the back of it, in the colour of the kart.
pad = []
for y, zz in ((-0.345, 0.23), (-0.388, 0.36), (-0.416, 0.48), (-0.43, 0.55)):
    pad.append([Vector((x * 0.1, y + 0.013 + 0.006 * (1 - x * x), zz)) for x in (-1, -0.5, 0, 0.5, 1)])
body.append(loft(pad, RED, thick=0.016, sub=1))
stay = [
    rod((0.3, -0.36, z), (0.165, -0.37, 0.27), 0.009, STEEL, 8),
    rod((0.3, -HALF + 0.04, 0.17), (0.12, -0.447, 0.44), 0.009, STEEL, 8),
]
body += stay + flip(stay)

# ---- the bodywork -----------------------------------------------------------


def pod(rows, mat):
    """Rows of (y, inner x, outer x, bottom, top), rounded all over."""
    out = []
    for y, a, b, lo, hi in rows:
        m, h = (a + b) / 2, (b - a) / 2
        v, t = (lo + hi) / 2, (hi - lo) / 2
        ring = []
        for k in range(16):
            c = 2 * math.pi * k / 16
            cx, cz = math.cos(c), math.sin(c)
            # Squarer than an egg.
            ring.append(
                (
                    m + h * math.copysign(abs(cx) ** 0.55, cx),
                    y,
                    v + t * math.copysign(abs(cz) ** 0.55, cz),
                )
            )
        out.append(ring)
    return loft(out, mat, sub=1, closed=True)


pods = pod(
        [
            (0.31, 0.39, 0.52, 0.07, 0.17),
            (0.29, 0.375, 0.6, 0.055, 0.21),
            (0.2, 0.365, 0.645, 0.05, 0.245),
            (0.0, 0.365, 0.655, 0.05, 0.26),
            (-0.2, 0.365, 0.655, 0.05, 0.27),
            (-0.3, 0.375, 0.635, 0.055, 0.25),
            (-0.33, 0.39, 0.57, 0.07, 0.2),
        ],
        RED,
    )
side = [
    pods,
    # A white flash, standing just proud of the side.
    loft(
        [
            lay(
                pods,
                [(0.6, 0.19 - 0.4 * k / 12 - 0.035 * n / 3, 0.115 + 0.02 * k / 12 + 0.05 * n / 3) for n in range(4)],
                (-1, 0, 0),
                0.002,
            )
            for k in range(13)
        ],
        WHITE,
        sub=0,
    ),
    rod((0.33, 0.14, z), (0.42, 0.14, 0.12), 0.011, FRAME, 8),
    rod((0.3, -0.18, z), (0.42, -0.18, 0.12), 0.011, FRAME, 8),
]
body += side + flip(side)

# The nose: a wide bumper, higher in the middle, bent back at its ends.
nose = []
for x, y, fat, lo, hi in (
    (-0.6, 0.665, 0.045, 0.085, 0.18),
    (-0.58, 0.72, 0.075, 0.065, 0.215),
    (-0.42, 0.79, 0.1, 0.05, 0.235),
    (-0.2, 0.83, 0.115, 0.045, 0.25),
    (0, 0.845, 0.12, 0.045, 0.262),
    (0.2, 0.83, 0.115, 0.045, 0.25),
    (0.42, 0.79, 0.1, 0.05, 0.235),
    (0.58, 0.72, 0.075, 0.065, 0.215),
    (0.6, 0.665, 0.045, 0.085, 0.18),
):
    ring = []
    for k in range(16):
        c = 2 * math.pi * k / 16
        cy, cz = math.cos(c), math.sin(c)
        zz = (lo + hi) / 2 + (hi - lo) / 2 * math.copysign(abs(cz) ** 0.6, cz)
        # The top slopes back.
        ring.append(
            (x, y + fat * math.copysign(abs(cy) ** 0.6, cy) - (zz - lo) * 0.35, zz)
        )
    nose.append(ring)
front = loft(nose, RED, sub=1, closed=True)
body.append(front)
# A dark slot along the front of it.
band = [
    lay(front, [(x, 0.85, 0.118 + 0.013 * k) for k in range(4)], (0, -1, 0), 0.002)
    for x in (-0.44 + 0.88 * k / 24 for k in range(25))
]
body.append(loft(band, BLACK, sub=0))
body.append(rod((-0.2, 0.72, z), (-0.2, 0.8, 0.12), 0.012, FRAME, 8))
body.append(rod((0.2, 0.72, z), (0.2, 0.8, 0.12), 0.012, FRAME, 8))

# The panel in front of the steering wheel, and the number on it.
panel = []
for t, w, zz, y in (
    (0, 0.105, 0.24, 0.655),
    (0.35, 0.125, 0.34, 0.55),
    (0.7, 0.13, 0.44, 0.435),
    (1, 0.105, 0.52, 0.335),
):
    panel.append(
        [Vector((x * w, y - 0.05 * x * x, zz - 0.012 * x * x)) for x in (-1, -0.6, 0, 0.6, 1)]
    )
shield = loft(panel, RED, thick=0.012, sub=2)
body.append(shield)
tilt = Matrix.Rotation(math.pi, 3, "Z") @ Matrix.Rotation(
    math.atan2(0.2, 0.225), 3, "X"
)
out = tilt @ Vector((0, 0, 1))
[plate] = lay(shield, [(0, 0.49, 0.392)], -out, 0.0)
rows = []
for q in (0.012, 0.03, 0.05, 0.07):
    ring = [
        plate + tilt @ Vector((math.cos(a) * q, math.sin(a) * q, 0))
        for a in (2 * math.pi * k / 32 for k in range(33))
    ]
    rows.append(lay(shield, ring, -out, 0.003))
body.append(loft(rows, WHITE, sub=0))
body.append(text("7", 0.115, plate + out * 0.0035, tilt, BLACK, 0.001))
body.append(rod((0, 0.36, 0.36), (0, 0.42, 0.42), 0.008, FRAME, 8))

# The back bumper: two hoops and a plastic guard round the wheels.
body.append(
    bend([(-0.3, -0.68, z), (-0.3, -0.79, 0.12), (0.3, -0.79, 0.12), (0.3, -0.68, z)], 0.013, FRAME)
)
guard = []
for x, y in (
    (-0.655, -0.705),
    (-0.62, -0.76),
    (-0.45, -0.79),
    (0, -0.8),
    (0.45, -0.79),
    (0.62, -0.76),
    (0.655, -0.705),
):
    ring = []
    for k in range(12):
        c = 2 * math.pi * k / 12
        ring.append((x, y + 0.03 * math.cos(c), 0.155 + 0.062 * math.sin(c)))
    guard.append(ring)
body.append(loft(guard, BLACK, sub=1, closed=True))
for s in (-1, 1):
    body.append(box((s * 0.36, -0.826, 0.155), (0.13, 0.008, 0.045), RED, 0.003))

# ---- the works --------------------------------------------------------------

# The engine, beside the seat on the right: a case, a finned barrel leaning
# back, its head and plug, the airbox, and an exhaust along behind.
body.append(box((0.325, -0.27, 0.165), (0.15, 0.2, 0.13), ALLOY, 0.022, segments=3))
body.append(rod((0.4, -0.27, 0.17), (0.425, -0.27, 0.17), 0.058, FRAME, 24, bevel=0.006))
for k in range(7):
    zz = 0.245 + k * 0.0165
    body.append(box((0.325, -0.27, zz), (0.128 - 0.003 * k, 0.135 - 0.003 * k, 0.0075), ALLOY, 0.002, segments=1))
body.append(rod((0.325, -0.27, 0.23), (0.325, -0.27, 0.36), 0.044, FRAME, 18))
body.append(box((0.325, -0.27, 0.372), (0.09, 0.095, 0.022), RED, 0.007))
body.append(rod((0.325, -0.27, 0.38), (0.325, -0.27, 0.415), 0.011, WHITE, 10))
body.append(bend([(0.325, -0.27, 0.412), (0.325, -0.24, 0.43), (0.32, -0.17, 0.36), (0.32, -0.16, 0.22)], 0.005, BLACK, 6))
# Carburettor and airbox, in front of it.
body.append(rod((0.325, -0.19, 0.25), (0.325, -0.12, 0.255), 0.024, STEEL, 14))
body.append(box((0.335, -0.055, 0.29), (0.1, 0.13, 0.1), BLACK, 0.022, segments=3))
for s in (-1, 1):
    body.append(rod((0.335 + s * 0.024, 0.0, 0.3), (0.335 + s * 0.024, 0.045, 0.31), 0.016, BLACK, 12, 0.019))
# The exhaust: out of the back of the barrel and down across to a silencer.
body.append(bend([(0.325, -0.32, 0.27), (0.325, -0.4, 0.27), (0.27, -0.6, 0.25), (0.14, -0.665, 0.25)], 0.019, STEEL, 12))
body.append(rod((0.15, -0.665, 0.25), (-0.16, -0.665, 0.25), 0.047, STEEL, 24, bevel=0.012))
body.append(bend([(-0.15, -0.665, 0.25), (-0.23, -0.665, 0.25), (-0.26, -0.74, 0.235)], 0.013, STEEL, 10, round_by=0.04))
body.append(rod((0.0, -0.665, 0.2), (0.0, -0.7, 0.08), 0.009, FRAME, 8))
# The chain, and the guard over it.
body.append(box((0.245, -0.4, 0.2), (0.022, 0.31, 0.012), BLACK, 0.004, Matrix.Rotation(0.12, 3, "X")))
for zz in (0.178, 0.112):
    body.append(rod((0.235, -0.3, 0.168 + (zz - 0.145) * 0.4), (0.235, -HALF, zz), 0.0045, STEEL, 6))
# The brake: its caliper, and the line to the pedal.
body.append(box((-0.235, -0.44, 0.165), (0.045, 0.055, 0.075), RED, 0.009))
body.append(bend([(-0.235, -0.41, 0.17), (-0.29, -0.3, 0.1), (-0.31, 0.02, 0.095), (-0.18, 0.42, 0.1)], 0.004, BLACK, 6))
# The tank, between their knees.
body.append(box((0, 0.235, 0.155), (0.15, 0.19, 0.14), WHITE, 0.03, segments=4))
body.append(rod((0.02, 0.215, 0.22), (0.02, 0.215, 0.245), 0.024, RED, 16, bevel=0.004))
# Pedals.
for s, mat in ((-1, RED), (1, STEEL)):
    foot = Vector((s * 0.145, 0.545, 0.085))
    top = Vector((s * 0.145, 0.5, 0.24))
    body.append(bend([foot, top, top + Vector((-s * 0.06, 0, 0))], 0.0075, mat, 8, round_by=0.02))
    body.append(rod(foot - Vector((0.03, 0, 0)), foot + Vector((0.03, 0, 0)), 0.009, FRAME, 10))
    body.append(box(foot + Vector((-s * 0.01, -0.12, -0.012)), (0.075, 0.03, 0.02), BLACK, 0.004))
# The column and its stay.
lie = between(COLUMN_FOOT, WHEEL_AT)
body.append(rod(COLUMN_FOOT, WHEEL_AT - (WHEEL_AT - COLUMN_FOOT) * 0.06, 0.0095, STEEL, 12))
mid = COLUMN_FOOT.lerp(WHEEL_AT, 0.55)
for s in (-1, 1):
    body.append(rod((s * 0.19, 0.42, z), mid, 0.0095, FRAME, 10))
# Track rods, out to the hubs.
for s in (-1, 1):
    body.append(rod((s * 0.02, 0.455, 0.12), (s * 0.4, 0.452, 0.125), 0.007, STEEL, 8))
    body.append(rod((s * 0.35, 0.452, 0.125), (s * 0.41, 0.452, 0.125), 0.011, ALLOY, 8))

kart = join("kart", body)

# ---- what turns -------------------------------------------------------------

for s, name in ((-1, "L"), (1, "R")):
    pivot = Vector((s * 0.4, HALF, FRONT["r"]))
    hub = join(
        f"steer_{name}",
        [
            box(pivot + Vector((s * 0.018, 0, 0)), (0.03, 0.042, 0.075), ALLOY, 0.006),
            rod(pivot + Vector((s * 0.02, 0, 0)), (s * FRONT["x"], HALF, FRONT["r"]), 0.012, STEEL, 12),
            rod(pivot + Vector((s * 0.01, 0, -0.01)), pivot + Vector((s * 0.0, -0.075, -0.008)), 0.009, ALLOY, 8),
            rod(pivot + Vector((0, 0, -0.07)), pivot + Vector((0, 0, 0.07)), 0.0075, STEEL, 10),
        ],
        pivot,
        kart,
    )
    at = Vector((s * FRONT["x"], HALF, FRONT["r"]))
    parts = move(tyre(FRONT["r"], FRONT["wide"], s), Matrix.Translation(at))
    join(f"wheel_F{name}", parts, at, hub)

at = Vector((0, -HALF, REAR["r"]))
parts = [rod((-REAR["x"], 0, 0), (REAR["x"], 0, 0), 0.016, STEEL, 16)]
for s in (-1, 1):
    parts += move(
        tyre(REAR["r"], REAR["wide"], s),
        Matrix.Translation((s * REAR["x"], 0, 0)),
    )
    parts.append(rod((s * 0.4, 0, 0), (s * 0.5, 0, 0), 0.028, ALLOY, 18, bevel=0.003))
# The brake disc, with holes in it, and the sprocket.
ring = lathe([(-0.003, 0.034), (-0.003, 0.088), (0.003, 0.088), (0.003, 0.034)], STEEL, 40)
parts += move([ring], Matrix.Translation((-0.235, 0, 0)))
for k in range(8):
    a = k * math.pi / 4
    p = Vector((-0.235, math.sin(a) * 0.066, math.cos(a) * 0.066))
    parts.append(rod(p - Vector((0.0036, 0, 0)), p + Vector((0.0036, 0, 0)), 0.008, BLACK, 10))
parts.append(rod((-0.25, 0, 0), (-0.22, 0, 0), 0.036, ALLOY, 18, bevel=0.003))
teeth = []
for k in range(64):
    teeth.append(0.074 if k % 4 in (0, 1) else 0.068)
bm = bmesh.new()
for x in (-0.003, 0.003):
    bm.faces.new(
        [
            bm.verts.new((x, math.sin(2 * math.pi * k / 64) * t, math.cos(2 * math.pi * k / 64) * t))
            for k, t in enumerate(teeth)
        ]
    )
bmesh.ops.bridge_loops(bm, edges=bm.edges)
parts += move([keep(bm, STEEL, smooth=25)], Matrix.Translation((0.235, 0, 0)))
parts.append(rod((0.22, 0, 0), (0.25, 0, 0), 0.034, ALLOY, 18, bevel=0.003))
move(parts, Matrix.Translation(at))
join("axle", parts, at, kart)

# The steering wheel, flat-topped, made lying down and then stood on the
# column. The top of it is away from the driver.
flat = []
for k in range(28):
    a = 2 * math.pi * k / 28
    x, y = 0.15 * math.cos(a), 0.135 * math.sin(a)
    flat.append((x, min(y, 0.112), 0))
rim = [bend(flat, 0.0135, BLACK, 12, closed=True, steps=1, round_by=0.01)]
for a0, a1 in ((-0.75, 0.6), (math.pi - 0.6, math.pi + 0.75)):
    grip = [
        (0.15 * math.cos(a), min(0.135 * math.sin(a), 0.112), 0)
        for a in (a0 + (a1 - a0) * k / 9 for k in range(10))
    ]
    rim.append(bend(grip, 0.0168, RED, 12, steps=1, round_by=0.01))
for a in (0.02, math.pi - 0.02, -math.pi / 2):
    rim.append(
        box(
            (0.075 * math.cos(a), 0.068 * math.sin(a), -0.008),
            (0.15, 0.026, 0.006),
            ALLOY,
            0.002,
            Matrix.Rotation(a, 3, "Z"),
        )
    )
rim.append(rod((0, 0, -0.03), (0, 0, 0.004), 0.034, ALLOY, 24, bevel=0.004))
rim.append(box((0, 0.045, 0.004), (0.085, 0.05, 0.022), BLACK, 0.006))
rim.append(box((0, 0.045, 0.0155), (0.066, 0.032, 0.002), STEEL, 0.0))
# +Z up the column to the driver, and +Y up the wheel as they see it.
zed = (WHEEL_AT - COLUMN_FOOT).normalized()
ex = Vector((1, 0, 0))
why = zed.cross(ex)
stand = Matrix((ex, why, zed)).transposed()
move(rim, Matrix.Translation(WHEEL_AT) @ stand.to_4x4())
join("steering", rim, WHEEL_AT, kart, stand)

# ---- the helmet -------------------------------------------------------------

# Round the middle of a head that is 0.158, 0.165 and 0.186 half across, deep
# and tall: see src/person/head.ts. They look along +Y here. White, for the
# game to colour; with a band and trim that stay as they are.
R = Vector((0.2, 0.218, 0.226))


def egg(way, by=0.0):
    x, y, zz = way
    low = max(0, -zz)
    k = 1 / math.sqrt((x / R.x) ** 2 + (y / R.y) ** 2 + (zz / R.z) ** 2)
    p = Vector(way) * (k + by)
    # Straighter down the sides, and a chin that comes forward.
    p.x *= 1 - 0.08 * low
    p.y += 0.035 * low * max(0, y)
    return p


def way(a, h):
    return (math.sin(a) * math.cos(h), math.cos(a) * math.cos(h), math.sin(h))


PORT = {"wide": 1.12, "low": -0.32, "high": 0.5}


def inside(a, h):
    """Whether it is where they look out: an opening with round ends."""
    m = (PORT["low"] + PORT["high"]) / 2
    t = (PORT["high"] - PORT["low"]) / 2
    return (abs(a) / PORT["wide"]) ** 4 + (abs(h - m) / t) ** 4 < 1


across, up = 60, 34
bm = bmesh.new()
grid = {}
LOWEST = -0.98


def ring_to(h):
    return LOWEST + (math.pi / 2 - LOWEST) * h / up


m = (PORT["low"] + PORT["high"]) / 2
t = (PORT["high"] - PORT["low"]) / 2
for j in range(up):
    for i in range(across):
        a = -math.pi + 2 * math.pi * i / across
        h = ring_to(j)
        # Corners by the edge of the opening are moved on to it.
        q = ((abs(a) / PORT["wide"]) ** 4 + (abs(h - m) / t) ** 4) ** 0.25
        if 0.87 < q < 1.13:
            a, h = a / q, m + (h - m) / q
        grid[i, j] = (bm.verts.new(egg(way(a, h))), q)
top = bm.verts.new(egg((0, 0, 1)))
for j in range(up):
    for i in range(across):
        k = (i + 1) % across
        if j == up - 1:
            bm.faces.new((grid[i, j][0], grid[k, j][0], top))
            continue
        four = [grid[i, j], grid[k, j], grid[k, j + 1], grid[i, j + 1]]
        if all(q < 1.13 for _, q in four) and any(q <= 0.87 for _, q in four):
            continue
        if all(0.87 < q < 1.13 for _, q in four):
            continue
        bm.faces.new([v for v, _ in four])
bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
hat = keep(bm, SHELL, smooth=60)


def strip(points, r, mat):
    return bend(points, r, mat, 8, closed=True, steps=1, round_by=0.01)


edge = []
for k in range(56):
    c = 2 * math.pi * k / 56
    a = PORT["wide"] * math.copysign(abs(math.cos(c)) ** 0.5, math.cos(c))
    h = m + t * math.copysign(abs(math.sin(c)) ** 0.5, math.sin(c))
    edge.append(egg(way(a, h), 0.002))
hem = [egg(way(2 * math.pi * k / 48, LOWEST)) for k in range(48)]
helmet = [hat, strip(edge, 0.0085, BLACK), strip(hem, 0.011, BLACK)]
# A band over the top from front to back, standing just proud.
for off, wide, mat in ((0, 0.05, WHITE), (0, 0.022, BLACK)):
    rows = []
    lift = 0.0105 if mat is WHITE else 0.012
    for k in range(25):
        h = 0.62 + (math.pi - 0.62 + 0.55) * k / 24
        p = egg((0, math.cos(h), math.sin(h)), lift)
        rows.append([p + Vector((x * wide / 2, 0, -abs(x) * wide * 0.055)) for x in (-1, 0, 1)])
    helmet.append(loft(rows, mat, sub=0))
# Vents in the chin, and the screws that the visor turns on.
for s in (-1, 0, 1):
    helmet.append(
        box(
            egg(way(s * 0.27, -0.62), 0.006),
            (0.036, 0.008, 0.013),
            BLACK,
            0.003,
            Matrix.Rotation(-s * 0.27, 3, "Z"),
        )
    )
for s in (-1, 1):
    p = egg(way(s * 1.38, 0.1))
    helmet.append(rod(p - Vector((s * 0.004, 0, 0)), p + Vector((s * 0.013, 0, 0)), 0.024, BLACK, 20, bevel=0.003))
join("helmet", helmet)

rows = []
for j in range(9):
    h = PORT["low"] - 0.03 + (PORT["high"] - PORT["low"] + 0.08) * j / 8
    rows.append([egg(way(-1.3 + 2.6 * i / 24, h * (1 - 0.35 * abs(-1 + i / 12) ** 3) + 0.03 * abs(-1 + i / 12) ** 3), 0.0125) for i in range(25)])
visor = loft(rows, TINT, sub=0)
join("visor", [visor])

# ---- out ----------------------------------------------------------------------

faces = 0
for o in scene.objects:
    n = sum(len(p.vertices) - 2 for p in o.data.polygons)
    faces += n
    print(f"  {o.name:10} {n:6} triangles, {len(o.data.materials)} materials")
print(f"  {faces} triangles")
OUT.parent.mkdir(parents=True, exist_ok=True)
bpy.ops.export_scene.gltf(
    filepath=str(OUT),
    export_format="GLB",
    export_yup=True,
    export_apply=True,
    export_texcoords=False,
    export_animations=False,
    export_cameras=False,
    export_lights=False,
)
print(f"  {OUT.stat().st_size // 1024} KB -> {OUT}")

if "--" in sys.argv:
    picture = sys.argv[sys.argv.index("--") + 1]
    for name in ("helmet", "visor"):
        o = bpy.data.objects[name]
        o.location = (0.95, -0.1, 0.24)
        o.rotation_euler.z = -0.6
    for name in ("steer_L", "steer_R"):
        bpy.data.objects[name].rotation_euler.z = 0.35
    bpy.data.objects["steering"].rotation_euler.rotate_axis("Z", 0.6)
    scene.render.engine = "BLENDER_EEVEE"
    world = bpy.data.worlds.new("sky")
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (0.55, 0.68, 0.85, 1)
    world.node_tree.nodes["Background"].inputs[1].default_value = 0.8
    scene.world = world
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy = 3.5
    sun.data.angle = 0.05
    sun.rotation_euler = (0.7, 0.35, 0.4)
    scene.collection.objects.link(sun)
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, size=6)
    keep(bm, material("ground", 0x77797C, 0.9), "ground")
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    scene.collection.objects.link(cam)
    scene.camera = cam
    cam.data.lens = 45
    scene.render.resolution_x, scene.render.resolution_y = 1000, 720
    scene.view_settings.view_transform = "Standard"
    for k, eye in enumerate(((-1.9, 2.1, 1.25), (1.9, -2.2, 1.45), (0.35, -1.7, 1.75), (0.0, 2.3, 1.3), (2.6, 0.2, 0.6))):
        cam.location = eye
        cam.rotation_euler = (Vector((0.1, 0, 0.2)) - cam.location).to_track_quat("-Z", "Y").to_euler()
        scene.render.filepath = picture.replace(".png", f"{k}.png")
        bpy.ops.render.render(write_still=True)
