"""
Build Biscuit, the ginger and white cat at the stables, into one file.

    npm --prefix kinsale run models

which runs this and the others. For this alone it is
`blender -b --factory-startup -P kinsale/models/biscuit.py`. Needs Blender 5 or
later; nothing else. The .glb it writes is checked in. With `-- picture` after
it there are pictures too, picture_sit.png and so on, and any names after that
are the only ones it takes.

He is one skin, from biscuit_shape.py, with real fur on it: every lock is a
strip of four faces with a tuft of fine hairs drawn on it, that takes its colour
from where it grows and lies the way it does on a cat. They are in no order, so that a slower
machine can draw only the first so many of them.

How he sits, lies and curls up is here too, as turns for each joint.
"""

import json
import math
import pathlib
import struct
import sys
import zlib

import bmesh
import bpy
import numpy as np
import openvdb
from mathutils import Matrix, Vector

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.dont_write_bytecode = True

import biscuit_shape as cat  # noqa: E402
from biscuit_shape import BIG, soft  # noqa: E402
from horse_shape import STEP, look_up, slope  # noqa: E402

OUT = HERE.parent / "src" / "assets" / "biscuit.glb"
FACES = 21000
# As many corners as can be counted in two bytes.
MOST = 65500
HAIRS = 12000

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
random = np.random.default_rng(5)

JOINTS = cat.joints()
NAMES = [n for n, _, _ in JOINTS]
ON = {n: on for n, on, _ in JOINTS}
AT = {n: p for n, _, p in JOINTS}
K = {n: k for k, n in enumerate(NAMES)}


def to_blender(p):
    p = np.asarray(p, float)
    return np.stack([p[..., 0], -p[..., 2], p[..., 1]], -1)


def to_game(p):
    p = np.asarray(p, float)
    return np.stack([p[..., 0], p[..., 2], -p[..., 1]], -1)


def unit(v):
    return v / (np.linalg.norm(v, axis=-1, keepdims=True) + 1e-9)


# ---- the skin -----------------------------------------------------------------


def skin(both, first):
    grid = openvdb.FloatGrid(0.2)
    grid.copyFromArray(both)
    at, quads = grid.convertToQuads(0.0)
    me = bpy.data.meshes.new("skin")
    me.from_pydata(to_blender(at * STEP + first).tolist(), [], quads.tolist())
    # Half of it is thinned and the other half is that again.
    half = bmesh.new()
    half.from_mesh(me)
    bmesh.ops.bisect_plane(
        half, geom=half.verts[:] + half.edges[:] + half.faces[:], dist=1e-5,
        plane_co=(0, 0, 0), plane_no=(1, 0, 0), clear_inner=True,
    )
    half.to_mesh(me)
    half.free()
    o = bpy.data.objects.new("skin", me)
    scene.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o
    p = to_game(np.array([v.co for v in me.vertices]))
    # His face is what is looked at, and under his feet. The rest is all fur.
    eye = np.linalg.norm(np.abs(p) - cat.EYE, axis=1)
    keep = np.maximum.reduce([
        0.75 * soft(p[:, 2], 0.8, 0.95) * (p[:, 1] > 1.05),
        1.0 * soft(-eye, -0.075, -0.05),
        1.0 * soft(p[:, 2], 1.0, 1.04),
        0.7 * soft(p[:, 1], 1.31, 1.35),
        0.45 * soft(-p[:, 1], -0.12, -0.07),
        # Small enough everywhere to bend without going through the fur.
        np.full(len(p), 0.38), 0.55 * (p[:, 2] < -0.7),
    ])
    fine = o.vertex_groups.new(name="fine")
    for k in range(11):
        fine.add(np.nonzero(np.round(keep * 10) == k)[0].tolist(), 1 - 0.93 * k / 10, "REPLACE")
    thin = o.modifiers.new("thin", "DECIMATE")
    thin.vertex_group = "fine"
    thin.vertex_group_factor = 1.0
    thin.ratio = FACES / (2 * len(quads))
    bpy.ops.object.modifier_apply(modifier="thin")
    o.vertex_groups.clear()
    edge = bmesh.new()
    edge.from_mesh(me)
    for v in edge.verts:
        if v.is_boundary:
            v.co.x = 0
    edge.to_mesh(me)
    edge.free()
    whole = o.modifiers.new("whole", "MIRROR")
    whole.merge_threshold = 1e-4
    bpy.ops.object.modifier_apply(modifier="whole")
    me = o.data
    me.calc_loop_triangles()
    p = to_game(np.array([v.co for v in me.vertices]))
    tris = np.array([t.vertices[:] for t in me.loop_triangles])
    n = np.cross(p[tris[:, 1]] - p[tris[:, 0]], p[tris[:, 2]] - p[tris[:, 0]])
    if ((n * slope(both, first, p[tris].mean(1))).sum(1) < 0).mean() > 0.5:
        me.flip_normals()
        tris = tris[:, ::-1]
    return o, p, tris


def weigh(o, p, tris):
    """How much of each corner goes with each joint: see horse.py."""
    arm = bpy.data.objects.new("bones", bpy.data.armatures.new("bones"))
    scene.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="EDIT")
    ends = {n + side: np.array(t) * (s, 1, 1) for n, t in cat.TIPS.items() for s, side in ((1, "L"), (-1, "R"))}
    ends |= {"head": (0, 1.2, 1.05), "root": (0, 0.8, 0.06), "rump": (0, 0.84, -0.62), "tail6": (0, 0.88, -1.8)}
    after = {ON[n]: n for n in reversed(NAMES)}
    after |= {"loin": "rump", "breast": "neck", "nape": "head", "rib": "breast"}
    for n in NAMES:
        if n.startswith("lid"):
            continue
        b = arm.data.edit_bones.new(n)
        b.head = Vector(to_blender(AT[n]))
        b.tail = Vector(to_blender(ends[n] if n in ends else AT[after[n]]))
    bpy.ops.object.mode_set(mode="OBJECT")
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    arm.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.parent_set(type="ARMATURE_AUTO")
    w = np.zeros((len(p), len(NAMES)))
    index = {g.index: K[g.name] for g in o.vertex_groups}
    for v in o.data.vertices:
        for g in v.groups:
            w[v.index, index[g.group]] = g.weight
    o.parent = None
    o.modifiers.clear()
    bpy.data.objects.remove(arm)
    cold = w.sum(1) < 1e-6
    if cold.any():
        print(f"  {cold.sum()} corners no bone could reach")
        for k in np.nonzero(cold)[0]:
            w[k] = w[np.argmin(np.where(cold, 9, np.linalg.norm(p - p[k], axis=1)))]
    edges = np.unique(np.sort(np.concatenate([tris[:, [0, 1]], tris[:, [1, 2]], tris[:, [2, 0]]]), 1), axis=0)
    a = np.concatenate([edges[:, 0], edges[:, 1]])
    b = np.concatenate([edges[:, 1], edges[:, 0]])
    many = np.bincount(a, minlength=len(p))[:, None]
    for _ in range(8):
        near = np.zeros_like(w)
        np.add.at(near, a, w[b])
        w += 0.6 * (near / np.maximum(many, 1) - w)
    # A skull does not bend.
    hard = np.zeros(len(NAMES))
    hard[K["head"]] = 1
    share = (soft(p[:, 2], 0.8, 0.9) * (p[:, 1] < 1.33) * (p[:, 1] > 1.0))[:, None]
    w = w * (1 - share) + hard * share
    # No more than the fur on it can go by too.
    w[w < np.sort(w, 1)[:, -3:-2]] = 0
    return w / w.sum(1, keepdims=True)


# ---- the fur ------------------------------------------------------------------


def lie(p):
    """Which way the fur grows, how far it stands up off him, how long it is and
    how wide a lock."""
    x, y, z = p.T
    s = np.sign(x)
    n = len(p)
    way = np.tile([0.0, -0.4, -1.0], (n, 1))
    lift = np.full(n, 0.2)
    long = np.interp(y, [0.5, 0.62, 0.8, 0.95], [0.16, 0.15, 0.13, 0.1])
    # Below his ribs it hangs.
    low = y < 0.68
    way[low] = [0, -0.55, -0.9]

    def put(where, w, up, much):
        way[where] = np.asarray(w, float) if np.ndim(w) == 1 else np.asarray(w)[where]
        lift[where] = up
        long[where] = much[where] if np.ndim(much) else much

    # The ruff, and the front of his chest.
    ruff = (z > 0.3) & (y > 0.62)
    put(ruff, np.stack([0.25 * s, np.full(n, -1.0), np.where(z > 0.5, -0.05, -0.65)], 1), 0.3, np.where(y > 1.05, 0.11, 0.165))
    # Down each leg, long at the back of the thigh and short at the bottom.
    legs = (y < 0.6) & (z > -0.72) & (np.abs(x) > 0.05)
    behind = np.where(z < -0.5, 1.0, 0.3)
    put(legs, [0, -1, -0.3], 0.16, np.interp(y, [0.05, 0.12, 0.25, 0.42, 0.6], [0.024, 0.032, 0.05, 0.075, 0.13]) * (1 + 0.4 * behind * soft(y, 0.3, 0.45)))
    put((z > -0.72) & (z < -0.42) & (y > 0.5), [0, -0.75, -0.7], 0.18, np.interp(y, [0.75, 0.95], [0.16, 0.1]))
    paws = (y < 0.13)
    put(paws, [0, -0.3, 1.0], 0.1, 0.024)
    # The tail is a brush.
    tail = z < -0.72
    t = (-z - 0.72) / 1.08
    put(tail, [0, 0, -1], 0.33, 0.13 + 0.09 * np.sin(np.pi * np.clip(0.15 + t * 0.75, 0, 1)))
    # On his face it all grows away from his nose, and hardly has any length.
    head = cat.in_head(p)
    away = unit(p - np.array([0, 1.2, 1.13]))
    back = np.clip((1.02 - z) / 0.2, 0, 1)
    put(head, away, 0.14, 0.02 + 0.045 * back**1.5)
    cheek = head & (np.abs(x) > 0.1) & (y < 1.27) & (z < 0.93)
    put(cheek, away + np.array([0, -0.45, -0.3]), 0.3, 0.1)
    put(head & (z < 0.83) & (y < 1.33), away + np.array([0, -0.4, -0.4]), 0.24, 0.1)
    ear = head & (y > 1.35)
    put(ear, unit(p - np.array([0, 1.25, 0.85]) * (1, 1, 1)) * (0.4, 1, 0.2), 0.1, 0.026)
    wide = np.clip(0.006 + 0.13 * long, 0.009, 0.026)
    return unit(way), lift, long, wide


def fur(both, first, p, tris, w, room):
    """Where each hair starts, and the six corners of it."""
    a, b, c = (p[tris[:, k]] for k in range(3))
    area = np.linalg.norm(np.cross(b - a, c - a), axis=1) / 2
    middle = (a + b + c) / 3
    _, _, long, wide = lie(middle)
    # As thick everywhere: more of them where they are smaller, though not by
    # all that much or they would every one be on his feet.
    want = area / (long * wide) ** 0.62
    # Nobody sees the bottom of his belly as much as his face.
    want *= 1 + 0.5 * cat.in_head(middle)
    many = int(HAIRS * 1.12)
    which = random.choice(len(tris), many, p=want / want.sum())
    u, v = random.random(many), random.random(many)
    over = u + v > 1
    u[over], v[over] = 1 - u[over], 1 - v[over]
    share = np.stack([1 - u - v, u, v], 1)
    root = (p[tris[which]] * share[..., None]).sum(1)
    n = slope(both, first, root)
    bald, _ = cat.bare(root, n)
    eye = (np.abs(root) * (1, 0, 0) + root * (0, 1, 1) - cat.EYE) @ cat.eye_axes().T
    shut = (np.abs(eye[:, 0]) / 0.041) ** 2 + (np.abs(eye[:, 1]) / 0.027) ** 2 < 1
    fine = (bald < 0.3) & ~(shut & (eye[:, 2] > -0.02))
    keep = np.nonzero(fine)[0][:HAIRS]
    root, n, which, share = root[keep], n[keep], which[keep], share[keep]
    many = len(root)
    way, lift, long, wide = lie(root)
    long = long * random.uniform(0.65, 1.2, many)
    # It parts into locks: neighbours lean the same way as each other.
    lean = np.stack([cat.noise(root, 17, k) for k in (11, 12, 13)], 1)
    way = way + 0.3 * lean + 0.13 * random.normal(size=(many, 3))
    way = unit(way - n * (way * n).sum(1, keepdims=True))
    start = root - n * 0.004
    mid = start + (way * 0.52 + n * (0.1 + lift * 0.7)[:, None]) * long[:, None]
    tip = start + (way * 0.97 + n * (0.05 + lift * 0.75)[:, None]) * long[:, None]
    for q, off in ((mid, 0.016), (tip, 0.02)):
        for _ in range(3):
            d = look_up(both, first, q)
            in_ = d < off
            q[in_] += slope(both, first, q[in_]) * (off - d[in_])[:, None]
    # Each a little over to one side or the other, or from edge on there is
    # nothing of any of them.
    roll = random.normal(size=many) * 0.35
    # None of them across his eyes.
    clear = np.ones(many, bool)
    for q in (mid, tip):
        e = (np.abs(q) * (1, 0, 0) + q * (0, 1, 1) - cat.EYE) @ cat.eye_axes().T
        clear &= ((e[:, 0] / 0.041) ** 2 + (e[:, 1] / 0.027) ** 2 > 1) | (e[:, 2] < 0)
        clear &= cat.to_mouth(np.abs(q) * (1, 0, 0) + q * (0, 1, 1)) > 0.006
    clear &= np.cumsum(clear) <= room // 6
    many = clear.sum()
    root, n, which, share, way, wide, start, mid, tip = (a[clear] for a in (root, n, which, share, way, wide, start, mid, tip))
    roll = roll[:many]
    side = unit(np.cross(way, n)) * np.cos(roll)[:, None] + n * np.sin(roll)[:, None]
    side *= wide[:, None]
    at = np.stack([start - side, start + side, mid - side * 1.1, mid + side * 1.1, tip - side * 0.8, tip + side * 0.8], 1)
    # Lit mostly as the skin is there, so that it is soft and not all glitter.
    m = unit(0.85 * n + 0.2 * way + 0.05 * random.normal(size=(many, 3)))
    normals = np.repeat(m[:, None], 6, 1)
    base = 6 * np.arange(many)[:, None, None]
    faces = np.array([(0, 1, 2), (1, 3, 2), (2, 3, 4), (3, 5, 4)])
    out = np.cross(at[:, 1] - at[:, 0], at[:, 2] - at[:, 0])
    back = (out * n).sum(1) < 0
    t = np.repeat(faces[None], many, 0)
    t[back] = t[back][:, :, ::-1]
    # Which of the tufts in the picture it is, and which way round.
    which_ = random.integers(0, TUFTS, many)
    left, right = which_ * TUFT / SIZE, ((which_ + 1) * TUFT - 1) / SIZE
    over = random.random(many) < 0.5
    left[over], right[over] = right[over], left[over]
    uv = np.stack([np.stack([u, np.full(many, v)], 1) for v in (1.0, 0.48, 0.0) for u in (left, right)], 1)
    # Each is one colour, but for being darker down in among the rest.
    tint = random.uniform(0.93, 1.07, (many, 1)) * (1 + 0.05 * cat.noise(root, 30, 21))[:, None]
    jog = root + random.normal(size=(many, 3)) * np.where(cat.in_head(root), 0.0015, 0.004)[:, None]
    c = np.stack([cat.colour(jog, n, np.full(many, d)) for d in (1, 1, 0.35, 0.35, 0.0, 0.0)], 1)
    c = np.clip(c * tint[:, None], 0, 1)
    # The end of it goes mostly by whatever it is lying on.
    weights = (w[tris[which]] * share[..., None]).sum(1)
    under = lambda q: w[np.concatenate([np.argmin(((part[:, None] - p[None]) ** 2).sum(2), 1) for part in np.array_split(q, 24)])]
    weights = np.stack([weights, 0.45 * weights + 0.55 * under(mid), 0.3 * weights + 0.7 * under(tip)], 1)
    flat = lambda a: a.reshape(-1, a.shape[-1])
    return flat(at), flat(normals), flat(t + base), np.repeat(flat(weights), 2, 0), flat(c), flat(uv)


# The picture that is on each lock: so many tufts side by side, and then a strip
# with nothing cut out of it for everything that is not fur.
SIZE, TUFTS, TUFT = 256, 4, 60
PLAIN = np.array((248 / SIZE, 0.5))


def picture():
    """Fine hairs, from the root at the bottom to where each of them ends."""
    fine = 4
    big = SIZE * fine
    v, u = np.mgrid[0:big, 0:big] / fine
    grey, there = np.full((big, big), 0.9), np.zeros((big, big), bool)
    for k in range(TUFTS):
        for _ in range(34):
            root = random.uniform(5, TUFT - 6)
            end = root + (root - TUFT / 2) * random.uniform(-0.45, 0.1) + random.normal() * 4
            top = SIZE * (0.02 + 0.5 * random.random() ** 1.7)
            t = (SIZE - v) / (SIZE - top)
            middle = k * TUFT + np.clip(root + (end - root) * t**1.6, 2, TUFT - 3)
            thick = random.uniform(1.5, 2.6) * np.clip(1 - t, 0, 1) ** 0.55
            on = (np.abs(u - middle) < thick) & (t < 1)
            there |= on
            # Rounded, and each a little different.
            shade = random.uniform(0.82, 1.0) - 0.1 * np.abs(u - middle) / np.maximum(thick, 0.1)
            grey[on] = shade[on]
    there[:, TUFTS * TUFT * fine :] = True
    grey[:, TUFTS * TUFT * fine :] = 1
    small = lambda a: a.reshape(SIZE, fine, SIZE, fine).mean((1, 3))
    grey, there = small(grey), small(there.astype(float))
    return np.round(np.stack([grey, grey, grey, there], -1) * 255).astype(np.uint8)


def png(a):
    chunk = lambda kind, d: struct.pack(">I", len(d)) + kind + d + struct.pack(">I", zlib.crc32(kind + d))
    h, w_ = a.shape[:2]
    rows = b"".join(b"\0" + r.tobytes() for r in a)
    return b"\x89PNG\r\n\x1a\n" + chunk(b"IHDR", struct.pack(">IIBBBBB", w_, h, 8, 6, 0, 0, 0)) + chunk(b"IDAT", zlib.compress(rows, 9)) + chunk(b"IEND", b"")


def strand(points, wide, flat):
    """A long thin tapering one, for whiskers and the tufts in his ears."""
    n = len(points)
    at = []
    for k, q in enumerate(points):
        way = points[min(n - 1, k + 1)] - points[max(0, k - 1)]
        side = unit(np.cross(way, flat)) * wide * (1 - 0.85 * k / (n - 1))
        at += [q - side, q + side]
    tris = []
    for k in range(n - 1):
        a = 2 * k
        tris += [(a, a + 1, a + 2), (a + 1, a + 3, a + 2)]
    return np.array(at), np.array(tris)


def extras(both, first):
    """Whiskers, eyebrows, and the pale tufts across the front of his ears:
    (corners, faces, the way it faces, colour, joint)."""
    out = []

    def both_ways(q, wide, flat, c, joint):
        at, t = strand(q, wide, flat)
        out.append((at, np.concatenate([t, t[:, ::-1]]), np.asarray(flat, float), c, joint))

    # His mouth, drawn over the fur: a line down from his nose, and a curve away
    # to each side that turns up at the end.
    def on_him(q):
        q = np.array(q, float)
        for _ in range(4):
            q = q + slope(both, first, q) * (0.017 - look_up(both, first, q))[:, None]
        return q

    ink = cat.LIP * 0.8
    both_ways(on_him([(0, y, 1.1) for y in np.linspace(1.182, 1.15, 5)]), 0.0032, (0, 0, 1), ink, "head")
    for s in (1, -1):
        curve = [(0, 1.151, 1.1), (0.012, 1.144, 1.095), (0.026, 1.144, 1.09), (0.041, 1.152, 1.075), (0.053, 1.165, 1.055)]
        both_ways(on_him(np.array(curve) * (s, 1, 1)), 0.0032, (0.3 * s, 0, 1), ink, "head")
    for s, side in ((1, "L"), (-1, "R")):
        for row in range(3):
            for k in range(4):
                start = np.array([0.046 + 0.011 * k, 1.18 - 0.014 * row, 1.052 - 0.017 * k])
                go = unit(np.array([1.0, 0.16 - 0.24 * row + random.uniform(-0.05, 0.05), 0.42 - 0.24 * k]))
                long = random.uniform(0.27, 0.38)
                q = [start + go * long * t + np.array([0, -0.07, -0.06]) * t * t for t in np.linspace(0, 1, 6)]
                both_ways(np.array(q) * (s, 1, 1), 0.0021, (0, 0.55, 0.85), cat.WHITE, "head")
        for k in range(3):
            start = np.array([0.062 + 0.012 * k, 1.302, 0.968])
            go = unit(np.array([0.25 + 0.2 * k, 1.0, 0.35]))
            q = [start + go * 0.12 * t + np.array([0.02, 0, -0.04]) * t * t for t in np.linspace(0, 1, 5)]
            both_ways(np.array(q) * (s, 1, 1), 0.0015, (0, 0.3, 0.95), cat.WHITE, "head")
        # From the inside edge of each ear, up and across it.
        for k in range(26):
            u = random.random()
            start = np.array([0.055 + 0.03 * u + random.uniform(-0.01, 0.012), 1.325 + 0.085 * u, 0.862 - 0.012 * u])
            go = unit(np.array([0.75 + random.uniform(-0.3, 0.3), 1.0, 0.35 + random.uniform(-0.1, 0.2)]))
            q = [start + go * random.uniform(0.95, 1.05) * (0.1 + 0.05 * u) * t + np.array([0.012, 0, -0.012]) * t * t for t in np.linspace(0, 1, 4)]
            both_ways(np.array(q) * (s, 1, 1), 0.0026, (0, 0.6, 0.8), cat.mix(cat.CREAM[None], cat.WHITE[None], [random.random()])[0], "ear" + side)
    return out


# ---- his eyes -------------------------------------------------------------------

EYE_WHITE = cat.linear(214, 196, 176)
IRIS_OUT = cat.linear(120, 134, 96)
IRIS = cat.linear(168, 178, 128)
IRIS_IN = cat.linear(190, 176, 112)
BLACK = cat.linear(14, 12, 12)
GLINT = cat.linear(255, 255, 255)


def eyes():
    """The two eyeballs, out of rings round the way each of them looks."""
    AROUND = 28
    # How far out from the middle, across and up, and what colour it is there.
    rings = [
        (0.0, 0.0, BLACK), (0.2, 0.56, BLACK), (0.235, 0.6, IRIS_IN), (0.5, 0.7, IRIS),
        (0.8, 0.84, IRIS_OUT), (0.93, 0.95, BLACK * 1.6), (1.02, 1.02, EYE_WHITE * 0.5), (1.6, 1.6, EYE_WHITE * 0.4),
    ]
    out = []
    for s, side in ((1, "L"), (-1, "R")):
        ax = cat.eye_axes() * np.array([s, 1, 1])
        # The slit stands upright, however the lids slant.
        gaze = ax[2]
        across = unit(np.cross((0, 1, 0), gaze))
        up = np.cross(gaze, across)
        n, c = [], []
        for a, b, colour in rings:
            for i in range(AROUND):
                t = 2 * math.pi * i / AROUND
                far = math.hypot(a * math.cos(t), b * math.sin(t))
                dx, dy = (a * math.cos(t) / far, b * math.sin(t) / far) if far else (0, 0)
                n.append(gaze * math.cos(far) + (across * dx + up * dy) * math.sin(far))
                c.append(colour)
        t = []
        for k in range(len(rings) - 1):
            for i in range(AROUND):
                q, r = k * AROUND + i, k * AROUND + (i + 1) % AROUND
                t += [(q, q + AROUND, r), (r, q + AROUND, r + AROUND)]
        n, c, t = np.array(n), np.array(c), np.array(t)
        at = cat.EYE * (s, 1, 1) + n * cat.EYE_R
        out.append((at, n, facing(at, n, t), c, "head"))
        # A speck of light, that is always there: nothing looks alive without.
        q = gaze + across * -0.3 + up * 0.36
        spot, flat = [], unit(q)
        for i in range(9):
            t = 2 * math.pi * i / 8
            d = 0 if i == 8 else 0.085
            spot.append(unit(flat + (across * math.cos(t) + up * math.sin(t)) * d))
        spot = np.array(spot)
        t = np.array([(8, i, (i + 1) % 8) for i in range(8)])
        at = cat.EYE * (s, 1, 1) + spot * cat.EYE_R * 1.012
        out.append((at, spot, facing(at, spot, t), np.tile(GLINT, (9, 1)), "head"))
    return out


# How much his lids are tipped the other way from his eyes, radians. Along the
# slope of them, he looks cross whenever they are half down.
LEVEL = 0.34


def lid_axes():
    a, b, c = cat.eye_axes()
    return np.array([a * math.cos(LEVEL) - b * math.sin(LEVEL), b * math.cos(LEVEL) + a * math.sin(LEVEL), c])


def lids():
    """What comes down over each: part of a ball a little bigger, kept up out of
    sight in his head until its joint turns."""
    out = []
    for s, side in ((1, "L"), (-1, "R")):
        ax = lid_axes() * np.array([s, 1, 1])
        n, t, c = [], [], []
        U, V = 14, 12
        for j in range(V + 1):
            # Shut, from just above the gap to just below it; and it is 1.75
            # further round than that when it is open.
            v = -0.95 + 2.05 * j / V + LID
            for i in range(U + 1):
                u = -1.35 + 2.7 * i / U
                q = ax[0] * math.sin(u) + (ax[1] * math.sin(v) + ax[2] * math.cos(v)) * math.cos(u)
                n.append(q)
                low = soft(np.array([-(j / V)]), -0.24, -0.14)[0]
                c.append(cat.GINGER * 0.55 * (1 - low) + cat.RIM * 0.4 * low)
        for j in range(V):
            for i in range(U):
                a = j * (U + 1) + i
                t += [(a, a + 1, a + U + 1), (a + 1, a + U + 2, a + U + 1)]
        n = np.array(n)
        at = cat.EYE * (s, 1, 1) + n * cat.EYE_R * 1.035
        out.append((at, n, facing(at, n, np.array(t)), np.array(c), "lid" + side))
    return out


def lid_fur():
    """What grows on them, short and flat, down to the dark edge."""
    out = []
    for s, side in ((1, "L"), (-1, "R")):
        ax = lid_axes() * np.array([s, 1, 1])
        on = lambda u, v: ax[0] * math.sin(u) + (ax[1] * math.sin(v) + ax[2] * math.cos(v)) * math.cos(u)
        for _ in range(90):
            u, v = random.uniform(-0.95, 0.95), random.uniform(-0.22, 1.05) + LID
            wide, long = random.uniform(0.15, 0.22), random.uniform(0.2, 0.3)
            a = u * 1.12
            q = np.array([on(b + x * wide, v + 0.1 - long * k) for k, b in ((0, u), (0.5, u), (1, a)) for x in (-1, 1)])
            t = np.array([(0, 1, 2), (1, 3, 2), (2, 3, 4), (3, 5, 4)])
            at = cat.EYE * (s, 1, 1) + q * cat.EYE_R * np.array([1.036, 1.036, 1.05, 1.05, 1.06, 1.06])[:, None]
            c = cat.mix(cat.GINGER[None], cat.PALE[None], [random.uniform(0.1, 0.45)])[0] * random.uniform(0.8, 1)
            k = random.integers(0, TUFTS)
            uv = np.array([(x / SIZE, y) for y in (1, 0.48, 0) for x in (k * TUFT, (k + 1) * TUFT - 1)])
            out.append((at, q, facing(at, q, t), np.tile(c, (6, 1)), "lid" + side, uv))
    return out


# How far round the lid's joint turns to shut, and about which way.
LID = 1.75


def facing(at, n, t):
    a, b, c = (at[t[:, k]] for k in range(3))
    wrong = (np.cross(b - a, c - a) * n[t[:, 0]]).sum(1) < 0
    t = t.copy()
    t[wrong] = t[wrong][:, ::-1]
    return t


# ---- how he lies about -----------------------------------------------------------


def legs(spine, thigh, shank, foot):
    """A hind leg, from how far each piece of it is turned from how it stands,
    whatever his back is doing."""
    return dict(hip=thigh - spine, knee=shank - thigh, hock=foot - shank)


def arms(spine, upper, fore, paw):
    return dict(shoulder=upper - spine, elbow=fore - upper, wrist=paw - fore)


def pair(both=None, left=None, right=None):
    out = {}
    for side, own in (("L", left), ("R", right)):
        for n, a in {**(both or {}), **(own or {})}.items():
            out[n + side] = a
    return out


# Degrees about +x, so that more than nothing is nose down, or a leg going back;
# or about x, y and z. `sink` is how far he settles into what he is on.
POSES = {
    "stand": {"tail1": -28, "tail2": -12, "tail3": 4, "tail4": 10, "tail5": 12, "tail6": 12, "head": -4, "neck": -4},
    "walk": {"tail1": -42, "tail2": -16, "tail3": -6, "tail4": 6, "tail5": 14, "tail6": 16, "neck": 8, "head": -6},
    # Leaning on somebody's legs, with his tail straight up.
    "rub": {
        "root": (0, 0, 9), "neck": (4, 0, 0), "nape": (0, -8, 0), "head": (2, -14, 8),
        "tail1": 52, "tail2": 22, "tail3": 4, "tail4": -6, "tail5": (10, 0, 12), "tail6": (20, 0, 16),
    },
    "sit": {
        "root": -39, "loin": 2, "rump": -6, "rib": 2, "breast": 4, "neck": 6, "nape": 12, "head": 18,
        **pair(arms(-33, 0, -2, -1)), **pair(legs(-43, -84, 0, -50)),
        "hipL": (-41, 0, 14), "hipR": (-41, 0, -14),
        "tail1": (31, -14, 0), "tail2": (14, -36, 0), "tail3": (-2, -42, 0), "tail4": (0, -44, 0), "tail5": (0, -34, 0), "tail6": (0, -20, 0),
    },
    # Down on his elbows with his feet out in front, as in his bed.
    "lie": {
        "root": -3, "loin": 2, "rump": -8, "rib": -2, "breast": -4, "neck": -4, "nape": 2, "head": 9,
        **pair(arms(-9, 38, -82, -12), {"shoulder": (47, 0, 2)}, {"shoulder": (47, 0, -2)}),
        **pair(legs(-9, -50, 34, -60), {"hip": (-41, 0, 14)}, {"hip": (-41, 0, -14)}),
        "tail1": (-10, -24, 0), "tail2": (4, -34, 0), "tail3": (10, -40, 0), "tail4": (0, -40, 0), "tail5": (0, -34, 0), "tail6": (0, -25, 0),
    },
    # On somebody's lap, with all his feet tucked in under him.
    "lap": {
        "root": -3, "loin": 6, "rump": 6, "rib": -2, "breast": -2, "neck": 2, "nape": (6, 8, 0), "head": (8, 12, 0), "sink": 0.05,
        **pair(arms(-7, 38, -82, -12), {"shoulder": (45, 0, 2)}, {"shoulder": (45, 0, -2)}),
        **pair(legs(9, -50, 34, -60), {"hip": (-59, 0, 14)}, {"hip": (-59, 0, -14)}),
        "tail1": (-20, -34, 0), "tail2": (2, -42, 0), "tail3": (8, -46, 0), "tail4": (0, -40, 0), "tail5": (0, -30, 0), "tail6": (0, -20, 0),
    },
    # Flat out on his side in the sun, all his feet the same way.
    "sleep": {
        "root": (0, 0, 90), "loin": -8, "rump": -10, "rib": 4, "breast": 2, "neck": (-10, 0, -14), "nape": (-6, 0, -8), "head": (2, 0, -4),
        "shoulderL": (-24, 0, -20), "elbowL": -26, "wristL": 46, "shoulderR": (-46, 0, -4), "elbowR": -16, "wristR": 40,
        "hipL": (-16, 0, -16), "kneeL": 26, "hockL": 14, "hipR": (-34, 0, 0), "kneeR": 36, "hockR": 10,
        "tail1": (22, -14, 0), "tail2": 16, "tail3": 12, "tail4": 8, "tail5": 6, "tail6": -8, "sink": 0.02,
    },
    # Round in a ball with his nose in his tail.
    "curl": {
        "root": (0, 0, 80), "loin": -36, "rump": -40, "rib": 32, "breast": 32, "neck": (30, 0, -8), "nape": (24, 0, -6), "head": (24, 0, -10),
        "shoulderL": (-10, 0, -10), "elbowL": -72, "wristL": 80, "shoulderR": (-18, 0, 0), "elbowR": -66, "wristR": 76,
        "hipL": (-8, 0, -8), "kneeL": 74, "hockL": -62, "hipR": (-14, 0, 0), "kneeR": 74, "hockR": -58,
        "tail1": (-22, 0, 0), "tail2": -30, "tail3": -30, "tail4": -28, "tail5": -26, "tail6": -22, "sink": 0.02,
    },
}
ASLEEP = ("sleep", "curl", "lap")
# He never does open them all the way.
DROWSY = 0.27


def turn(a):
    """Three turns, in the order that three.js does them."""
    x, y, z = np.radians(np.broadcast_to(a, 3) * ((1, 0, 0) if np.ndim(a) == 0 else 1))
    cx, sx, cy, sy, cz, sz = math.cos(x), math.sin(x), math.cos(y), math.sin(y), math.cos(z), math.sin(z)
    rx = np.array([(1, 0, 0), (0, cx, -sx), (0, sx, cx)])
    ry = np.array([(cy, 0, sy), (0, 1, 0), (-sy, 0, cy)])
    rz = np.array([(cz, -sz, 0), (sz, cz, 0), (0, 0, 1)])
    return rx @ ry @ rz


def lid_turn(side, shut):
    s = 1 if side == "L" else -1
    axis = lid_axes()[0] * (s, 1, 1)
    return np.array(Matrix.Rotation((shut or 0) * LID * s, 3, Vector(axis)))


def bend(m, pose, shut):
    """Where every corner goes, and the height that puts him on the ground."""
    moved, out = {}, np.zeros_like(m["at"])
    n = np.zeros_like(m["at"])
    for k, name in enumerate(NAMES):
        r = lid_turn(name[-1], shut) if name.startswith("lid") else turn(pose.get(name, 0))
        on = ON[name]
        if on:
            pr, pt = moved[on]
            moved[name] = (pr @ r, pt + pr @ (AT[name] - AT[on]))
        else:
            moved[name] = (r, AT[name])
        r, t = moved[name]
        w = (m["weights"] * (m["joints"] == k)).sum(1)
        on = w > 0
        out[on] += w[on, None] * ((m["at"][on] - AT[name]) @ r.T + t)
        n[on] += w[on, None] * (m["n"][on] @ r.T)
    low = np.percentile(out[: m["skin"], 1], 0.4) + pose.get("sink", 0)
    if shut is None:
        w = (m["weights"][:, :, None] * (m["joints"][:, :, None] == [K["wristL"], K["hockL"], K["rump"]])).sum(1)
        print("   ", *(round(float(out[: m["skin"], 1][w[: m["skin"], k] > 0.6].min() - low), 3) for k in range(3)), "fore, hind, rump")
    return out - (0, low, 0), unit(n), AT["root"][1] - low


# ---- all of it together ------------------------------------------------------------


def make():
    both, first = cat.field()
    o, p, tris = skin(both, first)
    w = weigh(o, p, tris)
    n = slope(both, first, p)
    light = 0
    for d in (0.03, 0.07, 0.13):
        light = light + np.clip(look_up(both, first, p + n * d) / d, 0, 1) / 3
    bald, tone = cat.bare(p, n)
    # Under fur it is in shadow; where there is none it is not.
    c = cat.mix(cat.colour(p, n, np.where(p[:, 2] > 0.98, 0.15, 0.6)), tone, bald)
    c = c * (0.62 + 0.38 * light)[:, None]
    parts = [(p, n, tris, w, c)]
    rigid = lambda joint, many: np.tile(np.eye(len(NAMES))[K[joint]], (many, 1))
    for at, m, t, col, joint in lids():
        parts.append((at, m, t, rigid(joint, len(at)), col))
    for at, t, flat, col, joint in extras(both, first):
        parts.append((at, np.tile(unit(flat), (len(at), 1)), t, rigid(joint, len(at)), np.tile(col, (len(at), 1))))
    for at, m, t, col, joint, uv in lid_fur():
        parts.append((at, m, t, rigid(joint, len(at)), col, uv))
    solid = sum(len(q[2]) for q in parts)
    parts.append(fur(both, first, p, tris, w, MOST - sum(len(q[0]) for q in parts)))
    body = join(parts)
    body["solid"], body["skin"] = solid, len(p)
    ball = join([(at, m, t, rigid(joint, len(at)), col) for at, m, t, col, joint in eyes()])
    ball["solid"], ball["skin"] = len(ball["tris"]), len(ball["at"])
    print(f"  {len(body['at'])} corners, {len(tris)} faces of skin, {len(body['tris']) - solid} of fur")
    bpy.data.objects.remove(o)
    # And so do the joints.
    for name in NAMES:
        on = np.array([1.0 if name[:3] in ("hea", "ear", "lid") else 0.0])
        AT[name] = cat.put_on(AT[name][None], on, np.array([1.0 if name == "nape" else 0.0]))[0]
    return body, ball


def join(parts):
    at, n, tris, w, c, uv, count = [], [], [], [], [], [], 0
    for p, m, t, weights, col, *pictured in parts:
        # His head goes to where it should be, with everything that is on it.
        up = [K[k] for k in NAMES if k[:3] in ("hea", "ear", "lid")]
        ear = [weights[:, K["ear" + side]] for side in "LR"]
        ear, s = soft(ear[0] + ear[1], 0.4, 0.95), np.sign(ear[0] - ear[1])
        n_ = cat.round_ears(m, ear, s)
        p = cat.put_on(cat.round_ears(p, ear), weights[:, up].sum(1), weights[:, K["nape"]])
        at.append(p), n.append(n_), tris.append(t + count), w.append(weights), c.append(col)
        uv.append(pictured[0] if pictured else np.tile(PLAIN, (len(p), 1)))
        count += len(p)
    w = np.concatenate(w)
    order = np.argsort(-w, 1)[:, :4]
    top = np.take_along_axis(w, order, 1)
    top /= top.sum(1, keepdims=True)
    order[top < 0.004] = 0
    return dict(at=np.concatenate(at), n=np.concatenate(n), tris=np.concatenate(tris), joints=order, weights=top, c=np.concatenate(c), uv=np.concatenate(uv))


def write(meshes_):
    """One .glb, by hand, with corners as small as they go: Blender's own way
    out makes it three times the size. In metres, and the size he is."""
    lump = bytearray()
    views, accessors, nodes, meshes = [], [], [], []

    def accessor(a, kind, component, target=None, stride=None, **extra):
        while len(lump) % 4:
            lump.append(0)
        views.append({"buffer": 0, "byteOffset": len(lump), "byteLength": a.nbytes, **({"target": target} if target else {}), **({"byteStride": stride} if stride else {})})
        lump.extend(a.tobytes())
        accessors.append({"bufferView": len(views) - 1, "componentType": component, "count": len(a), "type": kind, **extra})
        return len(accessors) - 1

    for name in NAMES:
        on = ON[name]
        at = (AT[name] - (AT[on] if on else 0)) / BIG
        nodes.append({"name": name, "translation": [round(float(v), 5) for v in at]})
        kids = [K[c] for c in NAMES if ON[c] == name]
        if kids:
            nodes[-1]["children"] = kids
    inverse = np.tile(np.eye(4, dtype=np.float32), (len(NAMES), 1, 1))
    inverse[:, 3, :3] = -np.array([AT[n] for n in NAMES]) / BIG
    skins = [{"joints": list(range(len(NAMES))), "inverseBindMatrices": accessor(inverse, "MAT4", 5126), "skeleton": 0}]
    for name, m in meshes_.items():
        weights = np.round(m["weights"] * 255).astype(int)
        weights[:, 0] += 255 - weights.sum(1)
        at = (m["at"] / BIG).astype(np.float32)
        n8 = np.zeros((len(at), 4), np.int8)
        n8[:, :3] = np.round(m["n"] * 127)
        c8 = np.full((len(at), 4), 255, np.uint8)
        c8[:, :3] = np.round(np.clip(m["c"], 0, 1) * 255)
        attributes = {
            "POSITION": accessor(at, "VEC3", 5126, 34962, min=at.min(0).tolist(), max=at.max(0).tolist()),
            "NORMAL": accessor(n8, "VEC3", 5120, 34962, 4, normalized=True),
            "COLOR_0": accessor(c8, "VEC4", 5121, 34962, normalized=True),
            "JOINTS_0": accessor(m["joints"].astype(np.uint8), "VEC4", 5121, 34962),
            "WEIGHTS_0": accessor(weights.astype(np.uint8), "VEC4", 5121, 34962, normalized=True),
        }
        if name == "biscuit":
            uv = np.round(np.clip(m["uv"], 0, 1) * 65535).astype(np.uint16)
            attributes["TEXCOORD_0"] = accessor(uv, "VEC2", 5123, 34962, normalized=True)
        big = len(at) > 65535
        index = accessor(m["tris"].astype(np.uint32 if big else np.uint16).reshape(-1), "SCALAR", 5125 if big else 5123, 34963)
        meshes.append({"name": name, "primitives": [{"attributes": attributes, "indices": index, "material": len(meshes)}]})
        nodes.append({"name": name, "mesh": len(meshes) - 1, "skin": 0})
    body = meshes_["biscuit"]
    poses = {}
    for name, pose in POSES.items():
        print("  ", name)
        _, _, high = bend(body, pose, None)
        turns = {n: [round(float(v), 4) for v in np.radians(np.broadcast_to(a, 3) * ((1, 0, 0) if np.ndim(a) == 0 else 1))] for n, a in pose.items() if n in K}
        poses[name] = {"high": round(high / BIG, 4), "turns": turns}
    lid = [round(float(v), 4) for v in lid_axes()[0]]
    while len(lump) % 4:
        lump.append(0)
    drawn = png(PICTURE)
    views.append({"buffer": 0, "byteOffset": len(lump), "byteLength": len(drawn)})
    lump.extend(drawn)
    while len(lump) % 4:
        lump.append(0)
    plain = lambda name, rough: {"name": name, "doubleSided": False, "pbrMetallicRoughness": {"metallicFactor": 0, "roughnessFactor": rough}}
    fur_ = plain("fur", 0.9)
    fur_["pbrMetallicRoughness"]["baseColorTexture"] = {"index": 0}
    doc = {
        "asset": {"version": "2.0", "generator": "kinsale/models/biscuit.py"},
        "extensionsUsed": ["KHR_mesh_quantization"], "extensionsRequired": ["KHR_mesh_quantization"],
        "scene": 0,
        "scenes": [{"nodes": [0, *range(len(NAMES), len(nodes))], "extras": {"poses": poses, "solid": int(body["solid"]) * 3, "lid": {"about": lid, "shut": LID, "drowsy": DROWSY}}}],
        "nodes": nodes, "meshes": meshes, "skins": skins, "accessors": accessors, "bufferViews": views,
        "materials": [{**fur_, "alphaMode": "MASK", "alphaCutoff": 0.4}, plain("eyes", 0.12)],
        "images": [{"bufferView": len(views) - 1, "mimeType": "image/png"}], "samplers": [{"magFilter": 9729, "minFilter": 9987, "wrapS": 33071, "wrapT": 33071}],
        "textures": [{"source": 0, "sampler": 0}],
        "buffers": [{"byteLength": len(lump)}],
    }
    text = json.dumps(doc, separators=(",", ":")).encode()
    text += b" " * (-len(text) % 4)
    OUT.write_bytes(
        struct.pack("<III", 0x46546C67, 2, 28 + len(text) + len(lump))
        + struct.pack("<II", len(text), 0x4E4F534A) + text
        + struct.pack("<II", len(lump), 0x004E4942) + bytes(lump)
    )
    print(f"  {OUT.stat().st_size // 1024} KB -> {OUT}")


# ---- pictures -------------------------------------------------------------------------

# Where from, looking at what, and how long a lens.
SHOTS = {
    "side": ("stand", (5.4, 1.2, -0.35), (0, 0.72, -0.35), 62),
    "right": ("stand", (-5.4, 1.2, -0.35), (0, 0.72, -0.35), 62),
    "front": ("stand", (1.7, 1.5, 3.8), (0, 0.72, 0.1), 70),
    "back": ("stand", (1.9, 2.4, -4.4), (0, 0.7, -0.3), 70),
    "top": ("stand", (0.6, 5.0, -0.4), (0, 0.6, -0.3), 70),
    "face": ("stand", (0.42, 1.42, 2.7), (0, 1.09, 0.85), 100),
    "facefront": ("sit", (0.05, 1.35, 3.9), (0, 1.12, 0.5), 88),
    "faceside": ("stand", (2.0, 1.4, 1.5), (0, 1.07, 0.82), 100),
    "sit": ("sit", (2.5, 1.6, 4.0), (0, 0.72, 0.05), 70),
    "sitback": ("sit", (3.8, 1.6, -1.8), (0, 0.66, 0), 70),
    "lie": ("lie", (1.6, 1.5, 3.4), (0, 0.38, 0.1), 75),
    "lieside": ("lie", (3.8, 1.5, 0.6), (0, 0.38, 0), 75),
    "rub": ("rub", (4.2, 1.6, 2.2), (0, 0.8, -0.2), 58),
    "lap": ("lap", (2.6, 1.7, 3.0), (0, 0.3, -0.05), 65),
    "sleep": ("sleep", (-0.8, 5.0, 2.6), (0.0, 0.1, -0.35), 56),
    "sleeptop": ("sleep", (0.05, 6.4, -0.3), (0, 0.1, -0.35), 56),
    "asleep": ("sleep", (0.5, 1.9, 2.3), (-0.05, 0.1, 0.75), 75),
    "curl": ("curl", (0.4, 3.4, -2.2), (0.0, 0.15, -0.1), 70),
    "curltop": ("curl", (0.05, 4.8, -0.2), (0.0, 0.15, -0.2), 70),
    "beans": ("sleep", (0.3, 0.7, -2.6), (0, 0.2, 0), 70),
}


def pictures(meshes_, to, only):
    scene.render.engine = "BLENDER_EEVEE"
    scene.eevee.taa_render_samples = 32
    scene.view_settings.view_transform = "Standard"
    world = bpy.data.worlds.new("sky")
    scene.world = world
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (0.92, 0.95, 1.0, 1)
    world.node_tree.nodes["Background"].inputs[1].default_value = 0.75
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy = 2.6
    sun.data.angle = 0.05
    sun.rotation_euler = (0.75, 0.25, 0.75)
    sun.data.color = (1, 0.95, 0.86)
    scene.collection.objects.link(sun)
    bpy.ops.mesh.primitive_plane_add(size=80)

    def material(name, rough, colour=None):
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        s = m.node_tree.nodes["Principled BSDF"]
        s.inputs["Roughness"].default_value = rough
        if colour:
            s.inputs["Base Color"].default_value = (*colour, 1)
        else:
            c = m.node_tree.nodes.new("ShaderNodeVertexColor")
            c.layer_name = "c"
            m.node_tree.links.new(c.outputs[0], s.inputs["Base Color"])
        if name == "fur":
            image = bpy.data.images.new("tufts", SIZE, SIZE, alpha=True)
            image.colorspace_settings.name = "sRGB"
            image.pixels.foreach_set((PICTURE[::-1] / 255).astype(np.float32).ravel())
            image.pack()
            t = m.node_tree.nodes.new("ShaderNodeTexImage")
            t.image = image
            both = m.node_tree.nodes.new("ShaderNodeVectorMath")
            both.operation = "MULTIPLY"
            sharp = m.node_tree.nodes.new("ShaderNodeMath")
            sharp.operation = "GREATER_THAN"
            sharp.inputs[1].default_value = 0.4
            m.node_tree.links.new(c.outputs[0], both.inputs[0])
            m.node_tree.links.new(t.outputs[0], both.inputs[1])
            m.node_tree.links.new(both.outputs[0], s.inputs["Base Color"])
            m.node_tree.links.new(t.outputs[1], sharp.inputs[0])
            m.node_tree.links.new(sharp.outputs[0], s.inputs["Alpha"])
        return m

    bpy.context.object.data.materials.append(material("ground", 1, (0.2, 0.17, 0.11)))
    coats = {"biscuit": material("fur", 0.85), "eyes": material("eyes", 0.1)}
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    scene.collection.objects.link(cam)
    scene.camera = cam
    scene.render.resolution_x, scene.render.resolution_y = 1000, 800
    was, made = None, []
    for name, (pose, eye, at, lens) in SHOTS.items():
        if only and name not in only:
            continue
        if pose != was:
            for o in made:
                bpy.data.objects.remove(o)
            made, was = [], pose
            low = None
            for kind, m in meshes_.items():
                q, n, high = bend(m, POSES[pose], 1 if pose in ASLEEP else DROWSY)
                if low is None:
                    low = high
                q = q + (0, low - high, 0)
                me = bpy.data.meshes.new(kind)
                me.from_pydata(to_blender(q).tolist(), [], m["tris"].tolist())
                layer = me.color_attributes.new("c", "FLOAT_COLOR", "POINT")
                layer.data.foreach_set("color", np.hstack([m["c"], np.ones((len(q), 1))]).astype(np.float32).ravel())
                uv = me.uv_layers.new(name="uv")
                uv.data.foreach_set("uv", (m["uv"][m["tris"].ravel()] * (1, -1) + (0, 1)).astype(np.float32).ravel())
                me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
                me.normals_split_custom_set_from_vertices(to_blender(n).tolist())
                me.materials.append(coats[kind])
                o = bpy.data.objects.new(kind, me)
                scene.collection.objects.link(o)
                made.append(o)
        cam.location = Vector(to_blender(eye))
        cam.rotation_euler = (Vector(to_blender(at)) - cam.location).to_track_quat("-Z", "Y").to_euler()
        cam.data.lens = lens
        scene.render.filepath = f"{to}_{name}.png"
        bpy.ops.render.render(write_still=True)


PICTURE = picture()
body, ball = make()
write({"biscuit": body, "eyes": ball})
if "--" in sys.argv:
    rest = sys.argv[sys.argv.index("--") + 1 :]
    pictures({"biscuit": body, "eyes": ball}, rest[0], rest[1:])
