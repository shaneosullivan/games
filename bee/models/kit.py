"""
The sculpting kit: what characters.py and nature.py are built out of.

Every organic shape is a signed distance field - a handful of ellipsoids and
tapered capsules melted together - turned into a mesh, thinned to a triangle
budget by Blender's decimator, and then pushed back onto the exact surface.
That is what makes a bear one skin instead of a pile of balls, and it means
normals come from the field rather than from the triangles, so a low budget
still shades smoothly.

Detail that would normally be a texture is in the vertices instead: colour,
markings (the mesh is *cut* along a stripe's edge so it stays crisp) and baked
ambient occlusion. The game draws the lot with one material and no textures.

Coordinates are the game's own, not Blender's: +Y up, +Z forward.
"""

import json
import math
import struct

import bmesh
import bpy
import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

RNG = np.random.default_rng(7)


def reseed(seed):
    """Each model reseeds, so editing one never reshuffles the fur on another."""
    global RNG
    RNG = np.random.default_rng(seed)


# ---- colour ---------------------------------------------------------------


def rgb(hexcode):
    """A 0xRRGGBB colour as sRGB floats. Converted to linear only on export."""
    return np.array(
        [(hexcode >> 16) & 255, (hexcode >> 8) & 255, hexcode & 255], float
    ) / 255


def to_linear(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def mix(a, b, t):
    t = np.clip(np.asarray(t, float), 0, 1)
    return a + (b - a) * t[..., None]


def ramp(x, lo, hi):
    """Smoothstep: 0 below `lo`, 1 above `hi`. Give them reversed to flip it."""
    t = np.clip((x - lo) / (hi - lo), 0, 1)
    return t * t * (3 - 2 * t)


def noise(p, scale=1.0, seed=0.0):
    """Cheap smooth noise in about -1..1: a few crossed sines."""
    x, y, z = (p * scale + seed * 1.7).T
    return (
        np.sin(x * 1.9 + 1.3 * np.sin(y * 1.3 + z * 0.7))
        + np.sin(y * 2.3 + 1.1 * np.sin(z * 1.7 + x * 0.6))
        + np.sin(z * 2.1 + 1.2 * np.sin(x * 1.1 + y * 0.9))
    ) / 3


# ---- distance fields -------------------------------------------------------


def unit(v):
    v = np.asarray(v, float)
    return v / np.maximum(np.linalg.norm(v, axis=-1, keepdims=True), 1e-9)


def rot(axis, angle):
    x, y, z = unit(axis)
    c, s, k = math.cos(angle), math.sin(angle), 1 - math.cos(angle)
    return np.array(
        [
            [c + x * x * k, x * y * k - z * s, x * z * k + y * s],
            [y * x * k + z * s, c + y * y * k, y * z * k - x * s],
            [z * x * k - y * s, z * y * k + x * s, c + z * z * k],
        ]
    )


def ball(c, r, turn=None):
    """An ellipsoid (or sphere, if `r` is one number)."""
    c = np.asarray(c, float)
    r = np.broadcast_to(np.asarray(r, float), (3,))

    def f(p):
        q = p - c
        if turn is not None:
            q = q @ turn
        k0 = np.linalg.norm(q / r, axis=1)
        k1 = np.linalg.norm(q / (r * r), axis=1)
        return np.where(k1 < 1e-9, -r.min(), k0 * (k0 - 1) / np.maximum(k1, 1e-9))

    return f


def limb(a, b, ra, rb):
    """A capsule from a to b that tapers from ra to rb."""
    a, b = np.asarray(a, float), np.asarray(b, float)
    ab = b - a

    def f(p):
        t = np.clip((p - a) @ ab / (ab @ ab), 0, 1)
        return np.linalg.norm(p - a - t[:, None] * ab, axis=1) - (ra + (rb - ra) * t)

    return f


def chain(points, k=0.05):
    """Limbs end to end through [(x, y, z, radius), ...]."""
    return melt(
        [limb(p[:3], q[:3], p[3], q[3]) for p, q in zip(points, points[1:])], k
    )


def melt(fields, k):
    """Union, with the seams smoothed over a distance of `k`."""

    def f(p):
        d = fields[0](p)
        for g in fields[1:]:
            e = g(p)
            h = np.maximum(k - np.abs(d - e), 0) / k
            d = np.minimum(d, e) - h * h * k * 0.25
        return d

    return f


def mirror(field):
    """The field and its reflection in x: model one arm, get two."""

    def f(p):
        q = p.copy()
        q[:, 0] = np.abs(q[:, 0])
        return field(q)

    return f


def swell(field, by):
    """Push the surface out by `by(p)`: ridges, grooves, segments."""
    return lambda p: field(p) - by(p)


def gradient(f, p, eps=2e-3):
    g = np.empty_like(p)
    for i in range(3):
        e = np.zeros(3)
        e[i] = eps
        g[:, i] = (f(p + e) - f(p - e)) / (2 * eps)
    return g


def snap(f, p, steps=4):
    """Slide points onto the surface."""
    for _ in range(steps):
        g = gradient(f, p)
        d = f(p)
        move = d / np.maximum((g * g).sum(1), 0.05)
        p = p - g * np.clip(move, -0.2, 0.2)[:, None]
    return p


def surface_nets(f, lo, hi, step):
    """Mesh the zero level of a field: (vertices, quads)."""
    lo, hi = np.asarray(lo, float), np.asarray(hi, float)
    n = np.ceil((hi - lo) / step).astype(int) + 1
    axes = [lo[i] + np.arange(n[i]) * step for i in range(3)]
    grid = np.stack(np.meshgrid(*axes, indexing="ij"), -1).reshape(-1, 3)
    v = np.concatenate([f(c) for c in np.array_split(grid, len(grid) // 200000 + 1)])
    v = v.reshape(n)

    total = np.zeros((*(n - 1), 3))
    count = np.zeros(n - 1)
    corners = [(i, j, k) for i in (0, 1) for j in (0, 1) for k in (0, 1)]

    def at(c):
        return v[tuple(slice(o, n[a] - 1 + o) for a, o in enumerate(c))]

    for a in corners:
        for axis in range(3):
            if a[axis]:
                continue
            b = tuple(1 if i == axis else a[i] for i in range(3))
            va, vb = at(a), at(b)
            hit = (va < 0) != (vb < 0)
            t = np.where(hit, va / np.where(hit, va - vb, 1), 0)
            for i in range(3):
                total[..., i] += hit * (a[i] + (t if i == axis else 0))
            count += hit

    live = count > 0
    index = -np.ones(n - 1, int)
    index[live] = np.arange(live.sum())
    cells = np.argwhere(live)
    verts = lo + (cells + total[live] / count[live][:, None]) * step

    quads = []
    inside = v < 0
    for axis in range(3):
        u, w = (axis + 1) % 3, (axis + 2) % 3
        a = np.take(inside, range(n[axis] - 1), axis)
        b = np.take(inside, range(1, n[axis]), axis)
        e = np.argwhere(a != b)
        e = e[(e[:, u] > 0) & (e[:, w] > 0) & (e[:, u] < n[u] - 1) & (e[:, w] < n[w] - 1)]
        q = []
        for du, dw in ((1, 1), (0, 1), (0, 0), (1, 0)):
            c = e.copy()
            c[:, u] -= du
            c[:, w] -= dw
            q.append(index[c[:, 0], c[:, 1], c[:, 2]])
        quads.append(np.stack(q, 1))
    return verts, np.concatenate(quads)


# ---- parts -----------------------------------------------------------------


class Part:
    """
    Loose triangles: every array is (faces, 3 corners, ...).

    `root`/`up` are where a corner's ambient occlusion is measured. Usually
    itself; a tuft of fur borrows the skin it grows from, so a coat doesn't
    shade itself into noise. `solid` is False for anything that shouldn't cast
    occlusion on its neighbours.
    """

    def __init__(self, pos, nrm, col, root=None, up=None, solid=True, ao=1.0):
        self.pos, self.nrm = pos, nrm
        if col.shape[-1] == 3:
            col = np.concatenate([col, np.ones((*col.shape[:-1], 1))], -1)
        self.col = col
        self.root = pos if root is None else root
        self.up = nrm if up is None else up
        self.solid, self.ao = solid, ao

    @property
    def tris(self):
        return len(self.pos)

    def moved(self, matrix=None, offset=(0, 0, 0), scale=1.0):
        m = np.eye(3) if matrix is None else matrix
        s = np.broadcast_to(np.asarray(scale, float), (3,))
        o = np.asarray(offset, float)
        flip = s.prod() < 0

        def place(p):
            return (p * s) @ m.T + o

        def aim(d):
            return unit((d / s) @ m.T)

        out = [place(self.pos), aim(self.nrm), self.col, place(self.root), aim(self.up)]
        if flip:
            out = [a[:, ::-1] for a in out]
        return Part(*out, solid=self.solid, ao=self.ao)


def both(part):
    """A part and its mirror image."""
    return [part, part.moved(scale=(-1, 1, 1))]


def paint(colour, p, n, centre):
    """
    Resolve a colour: a hex, or a function of (point, normal, face centre).

    Use the point for anything that should blend and the face centre for
    anything that should have an edge - every corner of a face agrees on it.
    """
    if callable(colour):
        out = colour(p.reshape(-1, 3), n.reshape(-1, 3), centre.reshape(-1, 3))
        return out.reshape(*p.shape[:-1], -1)
    return np.broadcast_to(rgb(colour), p.shape).copy()


def from_mesh(verts, faces, normals, colour, **kw):
    pos, nrm = verts[faces], normals[faces]
    centre = np.repeat(pos.mean(1, keepdims=True), 3, 1)
    return Part(pos, nrm, paint(colour, pos, nrm, centre), **kw)


def sculpt(field, box, step, tris, colour, cuts=(), symmetric=True, soft=0.01, **kw):
    """
    Turn a field into a part of about `tris` triangles.

    @param cuts [(point, normal), ...] planes to slice along, so that a colour
      which changes there changes along a clean edge
    @param soft how far apart the field is sampled for normals: bigger rounds
      small creases off
    """
    verts, quads = surface_nets(field, box[0], box[1], step)
    verts = snap(field, verts, 2)

    mesh = bpy.data.meshes.new("sculpt")
    mesh.from_pydata(verts.tolist(), [], quads.tolist())
    obj = bpy.data.objects.new("sculpt", mesh)
    bpy.context.collection.objects.link(obj)
    thin = obj.modifiers.new("thin", "DECIMATE")
    thin.ratio = min(1, tris / (len(quads) * 2))
    thin.use_symmetry = symmetric
    thin.use_collapse_triangulate = True
    done = obj.evaluated_get(bpy.context.evaluated_depsgraph_get())

    bm = bmesh.new()
    bm.from_mesh(done.to_mesh())
    bpy.data.objects.remove(obj)
    for co, no in cuts:
        bmesh.ops.bisect_plane(
            bm,
            geom=[*bm.verts, *bm.edges, *bm.faces],
            dist=1e-4,
            plane_co=co,
            plane_no=no,
        )
    bmesh.ops.triangulate(bm, faces=bm.faces)
    bm.verts.index_update()
    out = np.array([v.co[:] for v in bm.verts])
    faces = np.array([[v.index for v in f.verts] for f in bm.faces])
    bm.free()

    out = snap(field, out)
    normals = unit(gradient(field, out, soft))
    # Slivers left by the cuts, and any face the decimator turned inside out.
    a, b, c = (out[faces[:, i]] for i in range(3))
    flat = np.cross(b - a, c - a)
    keep = np.linalg.norm(flat, axis=1) > 1e-8
    faces, flat = faces[keep], flat[keep]
    back = (flat * normals[faces].sum(1)).sum(1) < 0
    faces[back] = faces[back][:, ::-1]
    return from_mesh(out, faces, normals, colour, **kw)


def grid_faces(rows, cols, wrap):
    """Triangles for a rows x cols sheet of vertices, optionally a tube."""
    faces = []
    for i in range(rows - 1):
        for j in range(cols if wrap else cols - 1):
            a, b = i * cols + j, i * cols + (j + 1) % cols
            faces += [(a, b, b + cols), (a, b + cols, a + cols)]
    return np.array(faces)


def sheet(pts, colour, wrap=False, normals=None, outward=None, **kw):
    """
    A part from a (rows, cols, 3) grid of points.

    Normals are measured from the grid unless given. `outward` is a function
    of a point saying which way is out, for shapes where winding is a guess.
    """
    pts = np.asarray(pts, float)
    rows, cols, _ = pts.shape
    faces = grid_faces(rows, cols, wrap)
    flat = pts.reshape(-1, 3)
    if normals is None:
        fn = np.cross(
            flat[faces[:, 1]] - flat[faces[:, 0]], flat[faces[:, 2]] - flat[faces[:, 0]]
        )
        normals = np.zeros_like(flat)
        for i in range(3):
            np.add.at(normals, faces[:, i], fn)
        # Points sharing a place - a pole, a tip - share a normal too.
        _, same = np.unique(np.round(flat, 5), axis=0, return_inverse=True)
        same = same.reshape(-1)
        summed = np.zeros((same.max() + 1, 3))
        np.add.at(summed, same, normals)
        normals = unit(summed[same])
    else:
        normals = np.asarray(normals, float).reshape(-1, 3)
    area = np.linalg.norm(
        np.cross(
            flat[faces[:, 1]] - flat[faces[:, 0]], flat[faces[:, 2]] - flat[faces[:, 0]]
        ),
        axis=1,
    )
    faces = faces[area > 1e-9]
    if outward == "closed":
        # All the way round something: whichever way makes the volume positive.
        a, b, c = (flat[faces[:, i]] for i in range(3))
        if (np.cross(b - a, c - a) * a).sum() < 0:
            faces, normals = faces[:, ::-1], -normals
    elif outward is not None:
        centre = flat[faces].mean(1)
        face_n = np.cross(
            flat[faces[:, 1]] - flat[faces[:, 0]], flat[faces[:, 2]] - flat[faces[:, 0]]
        )
        back = (face_n * outward(centre)).sum(1) < 0
        faces[back] = faces[back][:, ::-1]
        wrong = (normals * outward(flat)).sum(1) < 0
        normals[wrong] *= -1
    return from_mesh(flat, faces, normals, colour, **kw)


def curve(points, n):
    """A smooth line through control points of any width: (n, width)."""
    p = np.asarray(points, float)
    if len(p) == 2:
        return p[0] + (p[1] - p[0]) * np.linspace(0, 1, n)[:, None]
    p = np.concatenate([[2 * p[0] - p[1]], p, [2 * p[-1] - p[-2]]])
    t = np.linspace(0, len(p) - 3 - 1e-6, n)
    i = t.astype(int)
    t = (t - i)[:, None]
    a, b, c, d = p[i], p[i + 1], p[i + 2], p[i + 3]
    return 0.5 * (
        2 * b
        + (c - a) * t
        + (2 * a - 5 * b + 4 * c - d) * t * t
        + (3 * b - a - 3 * c + d) * t**3
    )


def tube(points, sides, n, colour, drop=False, **kw):
    """
    A round tube along [(x, y, z, radius), ...], closed at both ends.
    `drop` rounds the far end off, for a drip.
    """
    line = curve(points, n)
    if drop:
        end, r = line[-1, :3], line[-1, 3]
        way = unit(end - line[-2, :3])
        line = np.concatenate([line, [[*(end + way * r * 0.7), r * 0.75], [*(end + way * r), 0.001]]])
        n += 2
    p, r = line[:, :3], np.maximum(line[:, 3], 1e-4)
    along = unit(np.gradient(p, axis=0))
    side = unit(np.cross(along[0], [0.31, 0.2, 0.93]))
    rings, norms = [], []
    a = np.arange(sides) / sides * math.tau
    for i in range(n):
        side = unit(side - along[i] * (side @ along[i]))
        up = np.cross(along[i], side)
        ring = np.cos(a)[:, None] * side + np.sin(a)[:, None] * up
        rings.append(p[i] + ring * r[i])
        norms.append(ring)
    rings = [np.repeat(p[:1], sides, 0), *rings, np.repeat(p[-1:], sides, 0)]
    norms = [np.repeat(-along[:1], sides, 0), *norms, np.repeat(along[-1:], sides, 0)]
    kw.setdefault("ao", 1.0)
    part = sheet(rings, colour, wrap=True, normals=norms, **kw)
    # Wound to agree with the normals, whichever way the frame came out.
    fn = np.cross(part.pos[:, 1] - part.pos[:, 0], part.pos[:, 2] - part.pos[:, 0])
    back = (fn * part.nrm.sum(1)).sum(1) < 0
    for arr in (part.pos, part.nrm, part.col):
        arr[back] = arr[back][:, ::-1]
    return part


def globe(c, r, colour, aim=(0, 1, 0), rings=6, sides=10, angles=None, **kw):
    """
    A ball whose pole points along `aim`.

    `angles` places its rings by hand (radians from the pole), which is how an
    eye gets a pupil with a crisp edge: `colour` is then a function of
    (point, normal, centre) and can ask how far round from the pole it is.
    """
    aim = unit(aim)
    side = unit(np.cross(aim, [0.13, 0.98, 0.21] if abs(aim[1]) < 0.9 else [1, 0, 0]))
    up = np.cross(aim, side)
    th = np.linspace(0, math.pi, rings + 1) if angles is None else np.asarray(angles)
    ph = np.arange(sides) / sides * math.tau
    d = (
        np.cos(th)[:, None, None] * aim
        + (np.sin(th)[:, None] * np.cos(ph))[..., None] * side
        + (np.sin(th)[:, None] * np.sin(ph))[..., None] * up
    )
    r = np.broadcast_to(np.asarray(r, float), (3,))
    c = np.asarray(c, float)
    return sheet(
        c + d * r, colour, True, unit(d / r), outward=lambda p: p - c, **kw
    )


def eye(c, r, look, iris, white=0xFFFFFF, pupil=0x1A0F0A, iris_at=0.85, pupil_at=0.55, sides=14):
    """
    A cartoon eye: white, iris, pupil and a pair of catchlights.

    The catchlights are what make it look alive, so they are geometry, and they
    sit up and to the outside whichever eye it is.
    """
    look = unit(look)
    c = np.asarray(c, float)
    r3 = np.broadcast_to(np.asarray(r, float), (3,))
    w, i, p = rgb(white), rgb(iris), rgb(pupil)

    def colour(_p, _n, centre):
        out = unit((centre - c) / r3) @ look
        a = np.arccos(np.clip(out, -1, 1))
        shade = np.where((a < iris_at)[:, None], i, w)
        return np.where((a < pupil_at)[:, None], p, shade)

    angles = [0, pupil_at, iris_at, iris_at + 0.28, 1.7, 2.3]
    parts = [globe(c, r, colour, look, sides=sides, angles=angles, ao=0.35)]
    side = np.sign(c[0]) or 1
    for dx, dy, size in ((0.3 * side, 0.42, 0.24), (-0.28 * side, -0.3, 0.11)):
        d = unit(look + np.array([dx, dy, 0]))
        parts.append(
            globe(c + d * r3 * 0.97, r3.mean() * size, 0xFFFFFF, d, 3, 6, ao=0)
        )
    return parts


def lathe(profile, sides, colour, arc=None, **kw):
    """Spin [(radius, y), ...] round the Y axis."""
    a = np.arange(sides) / sides * math.tau
    prof = np.asarray(profile, float)
    pts = np.stack(
        [
            prof[:, None, 0] * np.sin(a),
            np.repeat(prof[:, 1:2], sides, 1),
            prof[:, None, 0] * np.cos(a),
        ],
        -1,
    )
    part = sheet(pts, colour, wrap=True, **kw)
    return part


def out_of(centre):
    centre = np.asarray(centre, float)
    return lambda p: p - centre


# ---- fur and leaves --------------------------------------------------------


def scatter(part, n, where=None):
    """
    `n` points spread evenly over a part: (position, normal, colour).

    Evenly, not randomly: many more are thrown down than wanted and any that
    land too close to one already kept are dropped. Random fur has bald spots.
    """
    fn = np.cross(part.pos[:, 1] - part.pos[:, 0], part.pos[:, 2] - part.pos[:, 0])
    area = np.linalg.norm(fn, axis=1)
    if where is not None:
        area = area * np.clip(where(part.pos.mean(1), unit(fn)), 0, None)
    pick = RNG.choice(len(area), n * 8, p=area / area.sum())
    u, v = RNG.random((2, n * 8))
    over = u + v > 1
    u[over], v[over] = 1 - u[over], 1 - v[over]
    w = np.stack([1 - u - v, u, v], 1)[..., None]
    pos = (part.pos[pick] * w).sum(1)
    nrm = unit((part.nrm[pick] * w).sum(1))
    col = (part.col[pick] * w).sum(1)[:, :3]

    gap = math.sqrt(area.sum() / 2 / n) * 0.95
    kept = []
    while len(kept) < n and gap > 1e-4:
        kept = []
        taken = np.empty((0, 3))
        for i in range(len(pos)):
            if len(taken) and (((taken - pos[i]) ** 2).sum(1) < gap * gap).any():
                continue
            kept.append(i)
            taken = pos[kept]
            if len(kept) == n:
                break
        gap *= 0.85
    return pos[kept], nrm[kept], col[kept]


def fur(part, n, length, width, lean=(0, 0, -1), where=None, tip=0.25, tint=None, wild=0.25, stand=0.42):
    """
    Tufts: three-sided spikes combed along `lean`, lifted off the skin by
    `stand` (0 is flat, 1 is on end). Low is what makes it fur: anything much
    over a half reads as thorns.

    Every corner keeps the *skin's* normal. That is the whole trick - the
    tufts light exactly like the surface they stand on, so they vanish into it
    face-on and only show where they break the silhouette, which is where fluff
    is visible on anything.
    """
    pos, nrm, col = scatter(part, n, where)
    k = len(pos)
    comb = unit(np.asarray(lean, float) + RNG.normal(0, wild, (k, 3)))
    comb = comb - nrm * (comb * nrm).sum(1)[:, None]
    way = unit(comb + nrm * stand)
    long = length * RNG.uniform(0.65, 1.25, k)[:, None]
    # One flat side down, so a tuft lies on the coat like a shingle.
    side = unit(np.cross(nrm, way))
    other = np.cross(nrm, side)
    ring = [
        pos + (math.cos(a) * side + math.sin(a) * other) * width - nrm * width * 0.3
        for a in (0, math.tau / 3, 2 * math.tau / 3)
    ]
    peak = pos + way * long
    tris = np.stack(
        [np.stack([ring[i], ring[(i + 1) % 3], peak], 1) for i in range(3)], 1
    ).reshape(-1, 3, 3)
    n3 = np.repeat(np.repeat(nrm[:, None], 3, 1), 3, 0)
    root = np.repeat(np.repeat(pos[:, None], 3, 1), 3, 0)
    base = col if tint is None else np.broadcast_to(rgb(tint), col.shape)
    # Tufts differ a little from each other, or a coat looks moulded.
    base = np.clip(base * RNG.uniform(0.93, 1.07, k)[:, None], 0, 1)
    light = base + (1 - base) * tip
    c3 = np.repeat(np.stack([base, base, light], 1), 3, 0)
    return Part(tris, n3, c3, root, n3, solid=False)


def leaves(part, n, size, colours, where=None, lift=0.45, narrow=0.55):
    """Two-triangle leaves, laid like shingles and lit like what they lie on."""
    pos, nrm, _ = scatter(part, n, where)
    k = len(pos)
    down = unit(np.array([0, -0.6, 0]) + RNG.normal(0, 0.8, (k, 3)))
    along = unit(down - nrm * (down * nrm).sum(1)[:, None] + nrm * lift)
    side = unit(np.cross(nrm, along))
    s = size * RNG.uniform(0.7, 1.3, k)[:, None]
    a = pos - nrm * 0.02 - along * s * 0.3
    b = pos + along * s * 0.35 + side * s * narrow * 0.5
    c = pos + along * s
    d = pos + along * s * 0.35 - side * s * narrow * 0.5
    tris = np.stack([np.stack([a, b, c], 1), np.stack([a, c, d], 1)], 1).reshape(-1, 3, 3)
    fn = np.cross(tris[:, 1] - tris[:, 0], tris[:, 2] - tris[:, 0])
    n3 = np.repeat(np.repeat(nrm[:, None], 3, 1), 2, 0)
    back = (fn * n3[:, 0]).sum(1) < 0
    pal = np.stack([rgb(c) for c in colours])
    col = pal[RNG.integers(0, len(pal), k)]
    col = np.clip(col * (0.9 + 0.12 * nrm[:, 1:2]), 0, 1)
    c3 = np.repeat(np.repeat(col[:, None], 3, 1), 2, 0)
    c3[:, 0] *= 0.85
    tris[back], c3[back] = tris[back][:, ::-1], c3[back][:, ::-1]
    root = np.repeat(np.repeat(pos[:, None], 3, 1), 2, 0)
    return Part(tris, n3, c3, root, n3, solid=False)


# ---- finishing -------------------------------------------------------------


def flatten(parts):
    out = []
    for p in parts:
        out.extend(flatten(p) if isinstance(p, (list, tuple)) else [p])
    return out


def bake(parts, reach, strength=0.6, tint=0x3A1D2A, rays=48, blockers=()):
    """
    Darken creases, and return the parts as one.

    Baked rather than computed on the device, which is the entire reason a
    character can look grounded on a ten-year-old iPad. `tint` is the colour a
    shadow drifts towards; a warm one keeps a crease from going to soot.
    `blockers` shade the parts without being part of the result.
    """
    parts = flatten(parts)
    solid = [p for p in [*parts, *flatten(blockers)] if p.solid]
    soup = np.concatenate([p.pos for p in solid]).reshape(-1, 3)
    tree = BVHTree.FromPolygons(
        soup.tolist(), np.arange(len(soup)).reshape(-1, 3).tolist(), all_triangles=True
    )
    # A cosine-weighted hemisphere, the same one for every point.
    i = np.arange(rays) + 0.5
    r, a = np.sqrt(i / rays), i * math.pi * (3 - math.sqrt(5))
    hemi = np.stack([r * np.cos(a), r * np.sin(a), np.sqrt(1 - r * r)], 1)
    dark = rgb(tint)
    done = {}
    for part in parts:
        if part.ao == 0:
            continue
        p, n = part.root.reshape(-1, 3), part.up.reshape(-1, 3)
        light = np.empty(len(p))
        for j in range(len(p)):
            key = (*np.round(p[j], 3), *np.round(n[j], 1))
            if key not in done:
                side = unit(np.cross(n[j], [0.3, 0.9, 0.2] if abs(n[j][1]) < 0.9 else [1, 0, 0]))
                basis = np.stack([side, np.cross(n[j], side), n[j]])
                start = Vector(p[j] + n[j] * reach * 0.02)
                shut = 0.0
                for d in hemi @ basis:
                    hit = tree.ray_cast(start, Vector(d), reach)
                    if hit[0] is not None:
                        shut += 1 - hit[3] / reach
                done[key] = 1 - shut / rays
            light[j] = done[key]
        k = ((1 - light) * strength * part.ao).reshape(*part.col.shape[:2])
        part.col[..., :3] = part.col[..., :3] * mix(np.ones(3), dark + 0.12, k)
    return join(parts)


def join(parts):
    parts = flatten(parts)
    return Part(
        *(
            np.concatenate([getattr(p, a) for p in parts])
            for a in ("pos", "nrm", "col", "root", "up")
        )
    )


def write_glb(path, models):
    """
    One file, one mesh per model, no materials.

    Positions are 16-bit, normals 8-bit and colours 16-bit linear, which is
    half the size of floats. Vertices are welded wherever position, normal and
    colour all agree, so a hard colour edge survives and nothing else splits.
    """
    blob = bytearray()
    views, accessors, meshes, nodes = [], [], [], []

    def add(data, target, kind, ctype, count, stride=None, norm=False, bounds=None):
        while len(blob) % 4:
            blob.append(0)
        view = {"buffer": 0, "byteOffset": len(blob), "byteLength": len(data), "target": target}
        if stride:
            view["byteStride"] = stride
        blob.extend(data)
        views.append(view)
        acc = {"bufferView": len(views) - 1, "componentType": ctype, "count": count, "type": kind}
        if norm:
            acc["normalized"] = True
        if bounds:
            acc["min"], acc["max"] = bounds
        accessors.append(acc)
        return len(accessors) - 1

    for name, part in models.items():
        p = part.pos.reshape(-1, 3)
        lo, hi = p.min(0), p.max(0)
        mid, half = (lo + hi) / 2, max((hi - lo).max() / 2, 1e-6)
        q = np.round((p - mid) / half * 32767).astype(np.int16)
        n = np.round(part.nrm.reshape(-1, 3) * 127).astype(np.int8)
        c = part.col.reshape(-1, 4)
        c = np.concatenate([to_linear(c[:, :3]), np.clip(c[:, 3:], 0, 1)], 1)
        # Coarse enough to weld corners that only differ in the last bits.
        c = (np.round(c * 2047) * 32).astype(np.uint16)
        rows = np.concatenate([q, n, c], 1).astype(np.int64)
        verts, index = np.unique(rows, axis=0, return_inverse=True)
        index = index.reshape(-1, 3)
        live = (
            (index[:, 0] != index[:, 1])
            & (index[:, 1] != index[:, 2])
            & (index[:, 0] != index[:, 2])
        )
        index = index[live]
        k = len(verts)
        assert k < 65536, f"{name} is too big for 16-bit indices"
        pad = np.zeros((k, 1))
        pos = np.concatenate([verts[:, :3], pad], 1).astype(np.int16)
        nor = np.concatenate([verts[:, 3:6], pad], 1).astype(np.int8)
        col = verts[:, 6:].astype(np.uint16)
        meshes.append(
            {
                "name": name,
                "primitives": [
                    {
                        "attributes": {
                            "POSITION": add(
                                pos.tobytes(), 34962, "VEC3", 5122, k, 8, True,
                                (pos[:, :3].min(0).tolist(), pos[:, :3].max(0).tolist()),
                            ),
                            "NORMAL": add(nor.tobytes(), 34962, "VEC3", 5120, k, 4, True),
                            "COLOR_0": add(col.tobytes(), 34962, "VEC4", 5123, k, 8, True),
                        },
                        "indices": add(
                            index.astype(np.uint16).tobytes(), 34963, "SCALAR", 5123, index.size
                        ),
                    }
                ],
            }
        )
        nodes.append(
            {
                "name": name,
                "mesh": len(meshes) - 1,
                "translation": mid.tolist(),
                "scale": [float(half)] * 3,
            }
        )
        print(f"  {name:14} {len(index):6} tris {k:6} verts")

    doc = {
        "asset": {"version": "2.0", "generator": "bee/models/build.py"},
        "extensionsUsed": ["KHR_mesh_quantization"],
        "extensionsRequired": ["KHR_mesh_quantization"],
        "scene": 0,
        "scenes": [{"nodes": list(range(len(nodes)))}],
        "nodes": nodes,
        "meshes": meshes,
        "accessors": accessors,
        "bufferViews": views,
        "buffers": [{"byteLength": len(blob)}],
    }
    text = json.dumps(doc, separators=(",", ":")).encode()
    text += b" " * (-len(text) % 4)
    while len(blob) % 4:
        blob.append(0)
    size = 12 + 8 + len(text) + 8 + len(blob)
    with open(path, "wb") as f:
        f.write(struct.pack("<4sII", b"glTF", 2, size))
        f.write(struct.pack("<I4s", len(text), b"JSON") + text)
        f.write(struct.pack("<I4s", len(blob), b"BIN\0") + blob)
    print(f"  {size / 1024:.0f} kB")
