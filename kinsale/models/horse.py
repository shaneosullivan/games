"""
Build the horses, and everything they do, into one file.

    npm --prefix kinsale run models

which runs this and kart.py. For this alone it is
`blender -b --factory-startup -P kinsale/models/horse.py`. Needs Blender 5 or
later; nothing else. The .glb it writes is checked in, so only somebody changing
a horse ever has to run it. With `-- picture` after it there are pictures too:
picture_horse.png, picture_horse_walk.png and so on.

There are two, a riding horse and a Shetland pony. Each is one skin from its
nose to its hooves: horse_shape.py says what shape, and here it is drawn out,
thinned to what a tablet can draw, and hung on a skeleton. Its eyes, mane and
tail are the only pieces not part of it. How they move is in horse_gaits.py.

In the file, besides what any .glb has, are these for each corner, 0 to 1:

  _ABOUT   what it is (0 skin, 0.5 hair, 1 an eye); how dark and bare the skin
           is there; how much light gets to it; and hoof, if over a half
  _WHERE   how high up a horse, of 2 m; how far down the leg it is; how far down
           the face; and how much it is the front of the face. For hair, the
           first is how light that lock is.

The movements are in no animation that anything else could play, but as turns
about +x for each joint, all in one lump: `extras.breeds` says where.
"""

import json
import math
import pathlib
import struct
import sys

import bmesh
import bpy
import numpy as np
import openvdb
from mathutils import Vector

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
sys.dont_write_bytecode = True

import horse_gaits  # noqa: E402
import horse_shape as shape  # noqa: E402

OUT = HERE.parent / "src" / "assets" / "horse.glb"
FACES = 19000
BREEDS = {
    "horse": dict(
        build=shape.HORSE, mane=76, long=0.27, wide=0.022, both=1.0, tail=(60, 0.34, 0.085), forelock=(13, 0.2), feather=0, bushy=0,
    ),
    "shetland": dict(
        build=shape.SHETLAND, mane=120, long=0.3, wide=0.022, both=0.55, tail=(72, 0.03, 0.1), forelock=(30, 0.23), feather=8, bushy=1,
    ),
}

bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
random = np.random.default_rng(7)


def to_blender(p):
    p = np.asarray(p, float)
    return np.stack([p[..., 0], -p[..., 2], p[..., 1]], -1)


def to_game(p):
    p = np.asarray(p, float)
    return np.stack([p[..., 0], p[..., 2], -p[..., 1]], -1)


def skin(name, build, both, first):
    """The skin, as few faces as will do."""
    grid = openvdb.FloatGrid(0.2)
    grid.copyFromArray(both)
    at, quads = grid.convertToQuads(0.0)
    me = bpy.data.meshes.new(name)
    me.from_pydata(to_blender(at * shape.STEP + first).tolist(), [], quads.tolist())
    # Only half of it is thinned, and the other is that again, or it tears down
    # the middle.
    half = bmesh.new()
    half.from_mesh(me)
    bmesh.ops.bisect_plane(
        half, geom=half.verts[:] + half.edges[:] + half.faces[:], dist=1e-5,
        plane_co=(0, 0, 0), plane_no=(1, 0, 0), clear_inner=True,
    )
    half.to_mesh(me)
    half.free()
    o = bpy.data.objects.new(name, me)
    scene.collection.objects.link(o)
    bpy.context.view_layer.objects.active = o
    # The head and the feet are what is looked at, and have more to them.
    y = to_game(np.array([v.co for v in me.vertices]))
    thin = o.modifiers.new("thin", "DECIMATE")
    fine = o.vertex_groups.new(name="fine")
    big = y[:, 1].max()
    line = np.array(build.place(build.poll))
    keep = np.clip((y[:, 2] - line[2] + 0.02) / 0.06, 0, 1) * (y[:, 1] > 0.55 * line[1])
    # The nostrils and the mouth more than any of it.
    keep = keep * np.where(y[:, 2] > line[2] + 0.27 * build.head, 1, 0.8)
    keep = np.maximum(keep, 0.45 * (y[:, 1] < 0.32 * big))
    for k in range(11):
        fine.add(np.nonzero(np.round(keep * 10) == k)[0].tolist(), 1 - 0.8 * k / 10, "REPLACE")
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
    # Every one of them the right way out.
    n = np.cross(p[tris[:, 1]] - p[tris[:, 0]], p[tris[:, 2]] - p[tris[:, 0]])
    out = shape.slope(both, first, p[tris].mean(1))
    wrong = (n * out).sum(1) < 0
    if wrong.mean() > 0.5:
        me.flip_normals()
        tris = tris[:, ::-1]
    return o, p, tris


def weigh(o, rig, p, tris):
    """How much of each corner goes with each joint. Blender finds it by letting
    each bone be hot, and seeing how warm the skin gets."""
    arm = bpy.data.objects.new("bones", bpy.data.armatures.new("bones"))
    scene.collection.objects.link(arm)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.mode_set(mode="EDIT")
    child = {}
    for n in rig.names:
        if rig.on[n] is not None:
            child.setdefault(rig.on[n], []).append(n)
    ends = {}
    for s, side in ((1, "L"), (-1, "R")):
        for n, tip in rig.tips.items():
            ends[n + side] = tip * (s, 1, 1)
        ends["ear" + side] = rig.build.place((0.055 * s, 1.95, 0.955), "head")
    ends["head"] = rig.build.place(horse_gaits.MUZZLE, "head")
    ends["root"] = rig.build.place((0, 1.12, 0.38))
    ends["croup"] = rig.build.place((0, 1.17, -0.68))
    for n in rig.names:
        if n.startswith("tail"):
            continue
        b = arm.data.edit_bones.new(n)
        b.head = Vector(to_blender(rig.at[n] if n != "root" else rig.build.place((0, 1.12, -0.12))))
        b.tail = Vector(to_blender(ends[n] if n in ends else rig.at[child[n][0]]))
    bpy.ops.object.mode_set(mode="OBJECT")
    bpy.ops.object.select_all(action="DESELECT")
    o.select_set(True)
    arm.select_set(True)
    bpy.context.view_layer.objects.active = arm
    bpy.ops.object.parent_set(type="ARMATURE_AUTO")
    w = np.zeros((len(p), len(rig.names)))
    index = {g.index: rig.names.index(g.name) for g in o.vertex_groups}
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
    # Softer, so that nothing creases where one takes over from the next.
    edges = np.unique(np.sort(np.concatenate([tris[:, [0, 1]], tris[:, [1, 2]], tris[:, [2, 0]]]), 1), axis=0)
    a = np.concatenate([edges[:, 0], edges[:, 1]])
    b = np.concatenate([edges[:, 1], edges[:, 0]])
    many = np.bincount(a, minlength=len(p))[:, None]
    high = p[:, 1] / rig.at["elbowL"][1]
    # Down the leg everything is close together, and stays as it is.
    soft = np.clip((high - 0.25) / 0.6, 0.15, 1)[:, None]
    for _ in range(7):
        near = np.zeros_like(w)
        np.add.at(near, a, w[b])
        w += 0.6 * soft * (near / np.maximum(many, 1) - w)
    # A hoof is one hard piece.
    for s, side in ((1, "L"), (-1, "R")):
        for n in ("hoof", "toe"):
            top = rig.at[n + side][1] * 1.02
            near = (p[:, 1] < top * 1.12) & (p[:, 0] * s > 0) & ((p[:, 2] > 0) == (n == "hoof"))
            hard = np.zeros(len(rig.names))
            hard[rig.names.index(n + side)] = 1
            share = np.clip((top * 1.12 - p[near, 1]) / (0.12 * top), 0, 1)[:, None]
            w[near] = w[near] * (1 - share) + hard * share
    return w / w.sum(1, keepdims=True)


def follow(both, first, p, way, long, steps, off, droop):
    """A lock of hair, let fall from somewhere on the skin and lying on it."""
    out = [p]
    for k in range(steps):
        way = way + np.array(droop)
        n = shape.slope(both, first, p[None])[0]
        way = way - n * min(0, way @ n) * 0.9
        way /= np.linalg.norm(way)
        p = p + way * long / steps
        for _ in range(3):
            d = shape.look_up(both, first, p[None])[0]
            if d < off:
                p = p + shape.slope(both, first, p[None])[0] * (off - d)
        out.append(p)
    return np.array(out)


def lock(path, wide, thick, flat):
    """A tapering ribbon with a middle to it. `flat` is which way its width
    goes."""
    AROUND = 4
    n = len(path)
    at, tris = [], []
    for k, p in enumerate(path):
        way = path[min(n - 1, k + 1)] - path[max(0, k - 1)]
        way /= np.linalg.norm(way) + 1e-9
        side = flat - way * (flat @ way)
        side /= np.linalg.norm(side) + 1e-9
        up = np.cross(way, side)
        t = k / (n - 1)
        big = min(1.0, 0.55 + 2.2 * t) * (1 - t**2.6) + 0.03
        for i in range(AROUND):
            a = 2 * math.pi * i / AROUND
            at.append(p + side * math.cos(a) * wide * big + up * math.sin(a) * thick * big)
    for k in range(n - 1):
        for i in range(AROUND):
            a, b = k * AROUND + i, k * AROUND + (i + 1) % AROUND
            tris += [(a, b, a + AROUND), (b, b + AROUND, a + AROUND)]
    for i in range(1, AROUND - 1):
        tris.append((0, i + 1, i))
        e = (n - 1) * AROUND
        tris.append((e, e + i, e + i + 1))
    at = np.array(at)
    return at, outward(at, np.array(tris))


def outward(at, tris):
    """The same faces, the right way out: nothing draws the backs of them."""
    a, b, c = (at[tris[:, k]] - at.mean(0) for k in range(3))
    return tris if (a * np.cross(b, c)).sum() > 0 else tris[:, ::-1]


def normals(at, tris):
    n = np.zeros_like(at)
    f = np.cross(at[tris[:, 1]] - at[tris[:, 0]], at[tris[:, 2]] - at[tris[:, 0]])
    for i in range(3):
        np.add.at(n, tris[:, i], f)
    return n / (np.linalg.norm(n, axis=1, keepdims=True) + 1e-12)


def hair(breed, rig, both, first, p, w):
    """The mane, the forelock and the tail, lock by lock."""
    build = breed["build"]
    small = build.along
    parts = []

    def add(path, wide, thick, flat, weights=None):
        at, tris = lock(path, wide, thick, np.asarray(flat, float))
        if weights is None:
            # It goes wherever the skin under it goes.
            # Mostly with where it grows from, or it kinks.
            near = np.array([np.argmin(((p - q) ** 2).sum(1)) for q in path])
            weights = 0.55 * w[near[0]] + 0.45 * w[near]
        parts.append((at, tris, np.repeat(weights, 4, 0), random.uniform(0.2, 1.0)))

    neck = shape.rings(build.tube(shape.NECK, "body"), 12)
    crest = []
    for a, b in zip(neck[:-1], neck[1:]):
        way = b[:3] - a[:3]
        up = np.array([0, way[2], -way[1]]) / np.linalg.norm(way)
        d = np.linspace(0.02, 0.5, 200)[:, None]
        far = shape.look_up(both, first, a[:3] + up * d)
        k = np.nonzero(far > 0)[0]
        if len(k):
            crest.append(a[:3] + up * d[k[0]])
    crest = np.array(crest)
    crest = crest[(crest[:, 2] > build.place((0, 1.3, 0.4))[2])]
    count = breed["mane"]
    along = crest[-1] - crest[0]
    along /= np.linalg.norm(along)
    for k in range(count):
        t = k / (count - 1)
        u = t * (len(crest) - 1.001)
        root = crest[int(u)] + (crest[int(u) + 1] - crest[int(u)]) * (u % 1)
        side = 1 if random.random() < breed["both"] else -1
        long = breed["long"] * (0.72 + 0.4 * math.sin(math.pi * min(1, t * 1.05 + 0.12))) * random.uniform(0.82, 1.15)
        start = root + np.array([side * 0.004, -0.008, 0])
        path = follow(
            both, first, start, np.array([side * 0.9, 0.55 + 0.9 * breed["bushy"], random.uniform(-0.1, 0.12)]),
            long, 7, 0.009 + (0.008 + 0.024 * breed["bushy"]) * random.random(), (0, -0.55, 0.05),
        )
        add(path, breed["wide"] * random.uniform(0.8, 1.25), 0.007, along)
    top = build.place((0, 1.835, 0.945), "head")
    many, long = breed["forelock"]
    for k in range(many):
        x = (k / (many - 1) - 0.5) * 0.085 * small
        path = follow(
            both, first, top + np.array([x, -0.006, 0.0]), np.array([x * 6, 0.1 + 0.7 * breed["bushy"], 1.0]),
            long * random.uniform(0.8, 1.1), 6, 0.008 + (0.006 + 0.018 * breed["bushy"]) * random.random(), (x * 1.5, -1.6, -0.1),
        )
        add(path, 0.012, 0.006, (1, 0, 0))

    # The long hair a pony has at its heels.
    for name in ("fetlockL", "fetlockR", "pasternL", "pasternR") if breed["feather"] else ():
        q = rig.at[name]
        near = np.nonzero(
            (np.abs(p[:, 0] - q[0]) < 0.1) & (np.abs(p[:, 2] - q[2]) < 0.12)
            & (p[:, 1] > q[1] * 0.75) & (p[:, 1] < q[1] * 1.7) & (p[:, 2] < q[2] + 0.02)
        )[0]
        for k in random.choice(near, breed["feather"], replace=False):
            out = shape.slope(both, first, p[k][None])[0]
            path = follow(both, first, p[k], out * 0.5 - np.array([0, 0.5, 0.2]), min(0.06, p[k][1] - 0.012), 5, 0.006, (0, -0.4, -0.1))
            add(path, 0.011, 0.006, np.cross(out, (0, 1, 0)) + 1e-3)

    count, ends, spread = breed["tail"]
    names = ["croup", "tail1", "tail2", "tail3", "tail4"]
    heights = [rig.at[n][1] for n in names[1:]]
    dock = rig.at["tail1"]
    for k in range(count):
        a = k * 2.4
        r = math.sqrt((k + 0.5) / count)
        x, z = r * math.cos(a), r * math.sin(a)
        low = ends + random.uniform(0, 0.16) * (dock[1] - ends) + 0.1 * r * r
        path, weights = [], []
        for t in np.linspace(0, 1, 11):
            y = dock[1] + 0.03 * small * math.sin(math.pi * min(1, t * 6)) - (dock[1] - low) * t**1.12
            back = 0.125 * small * (1 - math.exp(-7 * t)) + 0.03 * t
            full = spread * (0.35 + 0.9 * math.sin(math.pi * min(1, 0.12 + 0.8 * t)))
            path.append([dock[0] + x * full * 0.8, y, dock[2] + 0.03 * small - back + z * full * 0.7])
            row = np.zeros(len(rig.names))
            u = np.interp(-y, [-h for h in heights], [1, 2, 3, 4]) if t > 0.05 else 0.4 + 12 * t
            lo = int(min(3, u))
            row[rig.names.index(names[lo])] = 1 - (u - lo)
            row[rig.names.index(names[lo + 1])] += u - lo
            weights.append(row)
        add(np.array(path), 0.019 * (0.6 + 0.4 * small), 0.009, (math.sin(a), 0, math.cos(a)), np.array(weights))
    return parts


def make(name, breed):
    build = breed["build"]
    rig = horse_gaits.Rig(build)
    both, first = shape.field(build)
    o, p, tris = skin(name, build, both, first)
    w = weigh(o, rig, p, tris)
    n = shape.slope(both, first, p)
    tris = outward(p, tris)

    # How much light gets to it: how soon there is something else in the way.
    light = 0
    for d in (0.03, 0.07, 0.13):
        light = light + np.clip(shape.look_up(both, first, p + n * d) / d, 0, 1) / 3
    poll = build.place(build.poll)
    in_head = np.clip(w[:, [rig.names.index(k) for k in ("head", "earL", "earR")]].sum(1) * 2 - 0.6, 0, 1)
    h = build.poll + (p - poll) / build.head
    # Down the face from the poll to the lips, along the line of it.
    nose = np.array(horse_gaits.MUZZLE) - build.poll
    down = np.clip(((h - build.poll) @ nose) / (nose @ nose), 0, 1) * in_head
    front = np.clip((n @ np.array([0, 0.72, 0.69])) * 1.6 - 0.35, 0, 1) * in_head
    a, b = build.high
    high = np.interp(p[:, 1], b, a)
    leg = np.clip((0.75 - high) / 0.35, 0, 1) * (np.abs(p[:, 0]) > 0.02)
    # As how far it is from the top of the hoof, so that whatever colours it can
    # do so to a clean line across the middle of a face.
    top = np.where(p[:, 2] > 0, rig.at["hoofL"][1], rig.at["toeL"][1])
    hoof = np.clip(0.5 + (top - p[:, 1]) / (6 * top), 0, 1)
    dark = np.clip((down - 0.78) / 0.16, 0, 1) * 0.85
    away = lambda x, y, z: np.linalg.norm((np.abs(h) * (1, 0, 0) + h * (0, 1, 1)) - np.array([x, y, z]), axis=1)
    dark = np.maximum(dark, np.clip(1.5 - away(0.056, 1.443, 1.325) / 0.016, 0, 1))
    dark = np.maximum(dark, 0.9 * np.clip(2.2 - away(*shape.EYE[:3]) / 0.019, 0, 1)) * (in_head > 0.3)
    dark = np.maximum(dark, 0.6 * np.clip(1.6 - away(0.061, 1.9, 0.965) / 0.02, 0, 1) * (in_head > 0.3))
    about = [np.stack([np.zeros(len(p)), dark, light, hoof], -1)]
    where = [np.stack([high / 2, leg, down, front], -1)]
    at, all_n, all_w, all_t = [p], [n], [w], [tris]
    count = len(p)

    def more(q, m, t, weights, about_row, where_row):
        nonlocal count
        at.append(q)
        all_n.append(m)
        all_w.append(weights)
        all_t.append(t + count)
        about.append(np.tile(about_row, (len(q), 1)) if np.ndim(about_row) == 1 else about_row)
        where.append(np.tile(where_row, (len(q), 1)))
        count += len(q)

    head = np.zeros(len(rig.names))
    head[rig.names.index("head")] = 1
    for s in (1, -1):
        eye = build.place(np.array(shape.EYE[:3]), "head") * (s, 1, 1)
        ball, t = [], []
        R, C = 8, 12
        for j in range(R + 1):
            for i in range(C):
                u, v = math.pi * j / R, 2 * math.pi * i / C
                ball.append((math.sin(u) * math.cos(v), math.cos(u), math.sin(u) * math.sin(v)))
        for j in range(R):
            for i in range(C):
                a_, b_ = j * C + i, j * C + (i + 1) % C
                t += [(a_, b_, a_ + C), (b_, b_ + C, a_ + C)]
        ball = np.array(ball)
        more(eye + ball * shape.EYE[3] * build.head * build.broad**0.5, ball, outward(ball, np.array(t)), np.tile(head, (len(ball), 1)), (1, 0, 1, 0), (0, 0, 0, 0))
    skin_faces = count and sum(len(t) for t in all_t)
    for q, t, weights, shade in hair(breed, rig, both, first, p, w):
        # Darker down in among the rest of it.
        d = np.clip(shape.look_up(both, first, q) / 0.02, 0, 1)
        row = np.stack([np.full(len(q), 0.5), np.zeros(len(q)), 0.65 + 0.35 * d, np.zeros(len(q))], -1)
        more(q, normals(q, t), t, weights, row, (shade, 0, 0, 0))
    # The top of its back, where somebody would sit.
    z = build.place((0, 1.3, 0.12))[2]
    down_to = np.linspace(rig.at["root"][1], rig.at["root"][1] + 0.5, 400)
    line = np.stack([np.zeros(400), down_to, np.full(400, z)], -1)
    seat = [float(down_to[np.argmax(shape.look_up(both, first, line) > 0)]), float(z)]
    at, all_n, all_w, all_t = np.concatenate(at), np.concatenate(all_n), np.concatenate(all_w), np.concatenate(all_t)
    # Any four, and no more, for a graphics card.
    order = np.argsort(-all_w, 1)[:, :4]
    top = np.take_along_axis(all_w, order, 1)
    top /= top.sum(1, keepdims=True)
    order[top < 0.004] = 0
    print(f"  {name:9} {len(at)} corners, {skin_faces} faces of skin and eyes, {len(all_t) - skin_faces} of hair")
    bpy.data.objects.remove(o)
    return dict(
        rig=rig, at=at, n=all_n, tris=all_t, joints=order, weights=top,
        about=np.concatenate(about), where=np.concatenate(where), clips=rig.clips(),
        seat=seat,
    )


def write(made):
    """One .glb, by hand: Blender's own way out would not keep the extras."""
    lump = bytearray()
    views, accessors, nodes, meshes, skins, clips = [], [], [], [], [], {}

    def view(a, target=None):
        while len(lump) % 4:
            lump.append(0)
        views.append({"buffer": 0, "byteOffset": len(lump), "byteLength": a.nbytes, **({"target": target} if target else {})})
        lump.extend(a.tobytes())
        return len(views) - 1

    def accessor(a, kind, component, target=None, **extra):
        accessors.append({"bufferView": view(a, target), "componentType": component, "count": len(a), "type": kind, **extra})
        return len(accessors) - 1

    share = lambda a: np.round(np.clip(a, 0, 1) * 255).astype(np.uint8)
    scenes = []
    for name, m in made.items():
        rig = m["rig"]
        base = len(nodes)
        for n in rig.names:
            on = rig.on[n]
            at = rig.at[n] - (rig.at[on] if on else 0)
            nodes.append({"name": f"{name}_{n}", "translation": [round(float(v), 5) for v in at]})
            kids = [base + k for k, c in enumerate(rig.names) if rig.on[c] == n]
            if kids:
                nodes[-1]["children"] = kids
        inverse = np.tile(np.eye(4, dtype=np.float32), (len(rig.names), 1, 1))
        inverse[:, 3, :3] = -np.array([rig.at[n] for n in rig.names])
        skins.append({"joints": [base + k for k in range(len(rig.names))], "inverseBindMatrices": accessor(inverse, "MAT4", 5126), "skeleton": base})
        # They must come to exactly 255, or it shrinks a little.
        weights = np.round(m["weights"] * 255).astype(int)
        weights[:, 0] += 255 - weights.sum(1)
        at = m["at"].astype(np.float32)
        n8 = np.zeros((len(at), 4), np.int8)
        n8[:, :3] = np.round(m["n"] * 127)
        attributes = {
            "POSITION": accessor(at, "VEC3", 5126, 34962, min=at.min(0).tolist(), max=at.max(0).tolist()),
            "JOINTS_0": accessor(m["joints"].astype(np.uint8), "VEC4", 5121, 34962),
            "WEIGHTS_0": accessor(weights.astype(np.uint8), "VEC4", 5121, 34962, normalized=True),
            "_ABOUT": accessor(share(m["about"]), "VEC4", 5121, 34962, normalized=True),
            "_WHERE": accessor(share(m["where"]), "VEC4", 5121, 34962, normalized=True),
        }
        views.append({"buffer": 0, "byteOffset": len(lump), "byteLength": n8.nbytes, "byteStride": 4, "target": 34962})
        lump.extend(n8.tobytes())
        accessors.append({"bufferView": len(views) - 1, "componentType": 5120, "count": len(at), "type": "VEC3", "normalized": True})
        attributes["NORMAL"] = len(accessors) - 1
        index = accessor(m["tris"].astype(np.uint16).reshape(-1), "SCALAR", 5123, 34963)
        meshes.append({"name": name, "primitives": [{"attributes": attributes, "indices": index}]})
        nodes.append({"name": name, "mesh": len(meshes) - 1, "skin": len(skins) - 1})
        scenes += [base, len(nodes) - 1]
        # Each frame is a turn for every joint, and then how far up it is and
        # how far over to one side, in ten thousandths.
        clips[name] = {"size": rig.size, "seat": m["seat"], "moves": {}}
        for move, frames in m["clips"].items():
            table = [
                [math.remainder(f.get(n, 0), 2 * math.pi) for n in rig.names] + [f.get("up", 0), f.get("roll", 0)]
                for f in frames
            ]
            table = np.round(np.array(table) * 1e4).astype(np.int16)
            clips[name]["moves"][move] = {"view": view(table), "frames": len(frames)}
            if move in horse_gaits.GAITS:
                clips[name]["moves"][move]["lands"] = horse_gaits.GAITS[move]["lands"]
                clips[name]["moves"][move]["stride"] = horse_gaits.GAITS[move]["stride"] * rig.goes
    while len(lump) % 4:
        lump.append(0)
    doc = {
        "asset": {"version": "2.0", "generator": "kinsale/models/horse.py"},
        "extensionsUsed": ["KHR_mesh_quantization"], "extensionsRequired": ["KHR_mesh_quantization"],
        "scene": 0, "scenes": [{"nodes": scenes, "extras": {"breeds": clips}}],
        "nodes": nodes, "meshes": meshes, "skins": skins, "accessors": accessors, "bufferViews": views,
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


def bent(m, pose):
    """The skin as it is in some pose."""
    moved = m["rig"].matrices(pose)
    out = np.zeros_like(m["at"])
    for k, n in enumerate(m["rig"].names):
        r, t = moved[n]
        w = (m["weights"] * (m["joints"] == k)).sum(1)
        on = w > 0
        out[on] += w[on, None] * ((m["at"][on] - m["rig"].at[n]) @ r.T + t)
    return out


def pictures(made, to, moves):
    """To see what has been made. Rows of one stride, left to right."""
    scene.render.engine = "BLENDER_EEVEE"
    scene.eevee.taa_render_samples = 8
    scene.view_settings.view_transform = "Standard"
    world = bpy.data.worlds.new("sky")
    scene.world = world
    world.use_nodes = True
    world.node_tree.nodes["Background"].inputs[0].default_value = (0.6, 0.72, 0.9, 1)
    world.node_tree.nodes["Background"].inputs[1].default_value = 0.55
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy = 3.2
    sun.rotation_euler = (0.55, 0.65, 0.3)
    scene.collection.objects.link(sun)
    bpy.ops.mesh.primitive_plane_add(size=60)
    ground = bpy.data.materials.new("ground")
    ground.use_nodes = True
    ground.node_tree.nodes["Principled BSDF"].inputs["Base Color"].default_value = (0.16, 0.26, 0.07, 1)
    bpy.context.object.data.materials.append(ground)
    coat = bpy.data.materials.new("coat")
    coat.use_nodes = True
    nodes = coat.node_tree.nodes
    nodes["Principled BSDF"].inputs["Roughness"].default_value = 0.5
    colour = nodes.new("ShaderNodeVertexColor")
    colour.layer_name = "c"
    coat.node_tree.links.new(colour.outputs[0], nodes["Principled BSDF"].inputs["Base Color"])
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    scene.collection.objects.link(cam)
    scene.camera = cam

    def put(m, name, pose, x, z):
        me = bpy.data.meshes.new("posed")
        at = m["at"] if pose is None else bent(m, pose)
        me.from_pydata(to_blender(at + np.array([x, 0, z])).tolist(), [], m["tris"].tolist())
        body, mane = ((0.32, 0.1, 0.035), (0.55, 0.33, 0.14)) if name == "horse" else ((0.06, 0.026, 0.013), (0.014, 0.009, 0.007))
        c = np.ones((len(at), 4))
        a = m["about"]
        c[:, :3] = np.array(body)
        c[:, :3] *= 1 - 0.8 * a[:, 1:2]
        if name != "horse":
            c[:, :3] *= 1 - 0.75 * np.clip(m["where"][:, 1:2] * 2 - 0.5, 0, 1)
        c[a[:, 3] > 0.5, :3] = (0.05, 0.04, 0.03)
        on = np.abs(a[:, 0] - 0.5) < 0.1
        c[on, :3] = np.array(mane) * (0.6 + 0.6 * m["where"][on, :1])
        c[:, :3] *= 0.5 + 0.5 * a[:, 2:3]
        c[a[:, 0] > 0.9, :3] = 0.005
        layer = me.color_attributes.new("c", "FLOAT_COLOR", "POINT")
        layer.data.foreach_set("color", c.astype(np.float32).ravel())
        me.polygons.foreach_set("use_smooth", [True] * len(me.polygons))
        if pose is None:
            me.normals_split_custom_set_from_vertices(to_blender(m["n"]).tolist())
        me.materials.append(coat)
        o = bpy.data.objects.new("posed", me)
        scene.collection.objects.link(o)
        return o

    def shoot(name, eye, at, lens, w, h):
        cam.location = Vector(to_blender(eye))
        cam.rotation_euler = (Vector(to_blender(at)) - cam.location).to_track_quat("-Z", "Y").to_euler()
        cam.data.lens = lens
        scene.render.resolution_x, scene.render.resolution_y = w, h
        scene.render.filepath = f"{to}_{name}.png"
        bpy.ops.render.render(write_still=True)

    for name, m in made.items():
        k = m["rig"].size
        o = put(m, name, None, 0, 0)
        shoot(name + "_side", (6.5 * k, 1.15 * k, 0.12 * k), (0, 0.97 * k, 0.12 * k), 78, 1000, 800)
        shoot(name + "_front", (3.1 * k, 1.7 * k, 4.4 * k), (0, 0.95 * k, 0.1 * k), 70, 900, 800)
        shoot(name + "_back", (3.4 * k, 1.9 * k, -4.4 * k), (0, 0.95 * k, 0.1 * k), 70, 900, 800)
        shoot(name + "_face", tuple(m["rig"].at["head"] + np.array([1.5, 0.15, 1.6]) * k), tuple(m["rig"].at["head"] + np.array([0, -0.16, 0.12]) * k), 85, 900, 800)
        bpy.data.objects.remove(o)
        for move in moves:
            frames = m["clips"][move]
            n = min(8, len(frames))
            row = [
                put(m, name, frames[i * len(frames) // n], 0, ((i % 4) - 1.5) * -2.75 * k)
                for i in range(n)
            ]
            for r in range((n + 3) // 4):
                for i, o in enumerate(row):
                    o.hide_render = i // 4 != r
                shoot(f"{name}_{move}{r}", (30 * k, 1.6 * k, 0), (0, 0.98 * k, 0), 92, 1800, 440)
            for o in row:
                bpy.data.objects.remove(o)


made = {name: make(name, breed) for name, breed in BREEDS.items()}
write(made)
if "--" in sys.argv:
    rest = sys.argv[sys.argv.index("--") + 1 :]
    pictures(made, rest[0], rest[1:])
