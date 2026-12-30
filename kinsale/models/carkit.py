"""
What the rally cars in rally.py are made with: panels, holes in them, lamps,
wheels, and the paint. In metres, as kart.py has it: +X is the driver's right,
+Y is forwards and +Z is up.

A body is a skin through sections across it, half of it and then the other half
the same. Wheel arches, windows and grilles are cut out of that afterwards, by
a function that is less than nothing inside the hole, so that an edge is as
smooth as the function is and not as the skin's own squares.

The paint is one picture, with the car seen from each side, the top, the front
and the back laid out on it. What is drawn on a sheet is in metres too.
"""

import math

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

# ---- numbers ---------------------------------------------------------------


def curve(keys):
    """A smooth line through (at, value), which never overshoots."""
    keys = sorted(keys)
    x = [k[0] for k in keys]
    v = [k[1] for k in keys]
    n = len(x)
    if n == 1:
        return lambda _: v[0]
    h = [x[i + 1] - x[i] for i in range(n - 1)]
    d = [(v[i + 1] - v[i]) / h[i] for i in range(n - 1)]
    m = [d[0]] + [0.0] * (n - 2) + [d[-1]]
    for i in range(1, n - 1):
        if d[i - 1] * d[i] > 0:
            a, b = 2 * h[i] + h[i - 1], h[i] + 2 * h[i - 1]
            m[i] = (a + b) / (a / d[i - 1] + b / d[i])

    def at(t):
        if t <= x[0]:
            return v[0]
        if t >= x[-1]:
            return v[-1]
        i = max(k for k in range(n - 1) if x[k] <= t)
        s = (t - x[i]) / h[i]
        return (
            v[i] * (1 + 2 * s) * (1 - s) ** 2
            + h[i] * m[i] * s * (1 - s) ** 2
            + v[i + 1] * s * s * (3 - 2 * s)
            + h[i] * m[i + 1] * s * s * (s - 1)
        )

    return at


def ease(a, b, t):
    s = min(1, max(0, (t - a) / (b - a)))
    return s * s * (3 - 2 * s)


def rounded(points, radii, arc=5, run=3):
    """A line through some points with its corners rounded: always as many
    points for as many corners, so that sections can be joined up."""
    pts = [Vector(p) for p in points]
    ends = [(pts[0], pts[0])]
    for k in range(1, len(pts) - 1):
        a, p, b = pts[k - 1], pts[k], pts[k + 1]
        r = min(radii[k - 1], (a - p).length * 0.48, (b - p).length * 0.48)
        ends.append(
            (
                p + ((a - p).normalized() * r if r else Vector(p) * 0),
                p + ((b - p).normalized() * r if r else Vector(p) * 0),
            )
        )
    ends.append((pts[-1], pts[-1]))
    out = [pts[0]]
    for k in range(1, len(pts)):
        s, e = ends[k - 1][1], ends[k][0]
        for i in range(1, run + 1):
            out.append(s.lerp(e, i / run))
        if k < len(pts) - 1:
            s, e, p = ends[k][0], ends[k][1], pts[k]
            for i in range(1, arc + 1):
                t = i / arc
                out.append(s * (1 - t) ** 2 + p * 2 * t * (1 - t) + e * t * t)
    return out


def inside(poly, r=0.0):
    """How far a spot is outside a shape with rounded corners; less than
    nothing is in it."""
    n = len(poly)
    cx = sum(p[0] for p in poly) / n
    cy = sum(p[1] for p in poly) / n
    if r:
        # Drawn in by r, and then r is given back all round.
        area = sum(
            poly[i][0] * poly[(i + 1) % n][1] - poly[(i + 1) % n][0] * poly[i][1]
            for i in range(n)
        )
        s = 1 if area > 0 else -1
        lines = []
        for i in range(n):
            (ax, ay), (bx, by) = poly[i], poly[(i + 1) % n]
            dx, dy = bx - ax, by - ay
            q = math.hypot(dx, dy)
            nx, ny = -dy / q * s, dx / q * s
            lines.append((ax + nx * r, ay + ny * r, dx / q, dy / q))
        poly = []
        for i in range(n):
            ax, ay, ux, uy = lines[i - 1]
            bx, by, vx, vy = lines[i]
            c = ux * vy - uy * vx
            t = ((bx - ax) * vy - (by - ay) * vx) / c if abs(c) > 1e-6 else 0
            poly.append((ax + ux * t, ay + uy * t))
    del cx, cy

    def f(x, y):
        best = 1e9
        odd = False
        for i in range(n):
            (ax, ay), (bx, by) = poly[i], poly[(i + 1) % n]
            dx, dy = bx - ax, by - ay
            t = max(0, min(1, ((x - ax) * dx + (y - ay) * dy) / (dx * dx + dy * dy)))
            best = min(best, (x - ax - dx * t) ** 2 + (y - ay - dy * t) ** 2)
            if (ay > y) != (by > y) and x < ax + (y - ay) * dx / dy:
                odd = not odd
        return (-1 if odd else 1) * math.sqrt(best) - r

    return f


# ---- materials -------------------------------------------------------------


def linear(colour):
    return [
        c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4
        for c in ((colour >> s & 255) / 255 for s in (16, 8, 0))
    ]


def material(name, colour, rough, metal=0.0, alpha=1.0, glow=0.0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    b = m.node_tree.nodes["Principled BSDF"]
    b.inputs["Base Color"].default_value = (*linear(colour), 1)
    b.inputs["Roughness"].default_value = rough
    b.inputs["Metallic"].default_value = metal
    if glow:
        b.inputs["Emission Color"].default_value = (*linear(colour), 1)
        b.inputs["Emission Strength"].default_value = glow
    if alpha < 1:
        b.inputs["Alpha"].default_value = alpha
        m.surface_render_method = "BLENDED"
    m.use_backface_culling = False
    return m


# ---- shapes ----------------------------------------------------------------


def link(name, me):
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    return o


def keep(bm, mats, name="part", smooth=40, tidy=True):
    me = bpy.data.meshes.new(name)
    if tidy:
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    for m in mats if isinstance(mats, (list, tuple)) else [mats]:
        me.materials.append(m)
    me.shade_smooth()
    if smooth:
        me.set_sharp_from_angle(angle=math.radians(smooth))
    return link(name, me)


def solid(o, bevel=0.0, segments=2, thick=0.0, offset=0.0):
    if thick:
        m = o.modifiers.new("thick", "SOLIDIFY")
        m.thickness = thick
        m.offset = offset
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


def box(at, size, mat, bevel=0.006, turn=None, segments=2):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1)
    bmesh.ops.scale(bm, vec=size, verts=bm.verts)
    if turn:
        bmesh.ops.rotate(bm, matrix=turn, verts=bm.verts)
    bmesh.ops.translate(bm, vec=at, verts=bm.verts)
    o = keep(bm, mat, smooth=35)
    return solid(o, bevel, segments) if bevel else o


def between(a, b):
    return (Vector(b) - Vector(a)).to_track_quat("Z", "Y").to_matrix()


def rod(a, b, r, mat, sides=12, end=None, bevel=0.0):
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


def tube(points, r, mat, sides=8, round_by=0.06, closed=False):
    """A tube bent through some points."""
    pts = [Vector(p) for p in points]
    path = (
        pts
        if closed
        else rounded(pts, [round_by] * (len(pts) - 2), 4, 1)
        if len(pts) > 2
        else pts
    )
    bm = bmesh.new()
    rings = []
    m = len(path)
    side = None
    for k, p in enumerate(path):
        a = path[k - 1] if closed or k else p
        b = path[(k + 1) % m] if closed or k < m - 1 else p
        way = (b - a).normalized()
        if side is None:
            side = way.cross(Vector((0.13, 0.21, 0.97))).normalized()
        side = (side - way * side.dot(way)).normalized()
        other = way.cross(side)
        rings.append(
            [
                bm.verts.new(p + side * math.cos(q) * r + other * math.sin(q) * r)
                for q in (2 * math.pi * i / sides for i in range(sides))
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


def lathe(profile, mat, sides=36, closed=True, smooth=32):
    """Turned about X: (x, radius) round an outline."""
    bm = bmesh.new()
    rings = [
        [
            bm.verts.new((x, r * math.cos(a), r * math.sin(a)))
            for a in (2 * math.pi * i / sides for i in range(sides))
        ]
        for x, r in profile
    ]
    m = len(rings)
    for k in range(m if closed else m - 1):
        p, q = rings[k], rings[(k + 1) % m]
        for i in range(sides):
            j = (i + 1) % sides
            bm.faces.new((p[i], p[j], q[j], q[i]))
    return keep(bm, mat, smooth=smooth)


def sheet(rows, mat, thick=0.0, bevel=0.0, smooth=50, offset=0.0):
    """A skin through rows of points."""
    bm = bmesh.new()
    vs = [[bm.verts.new(p) for p in row] for row in rows]
    for a, b in zip(vs, vs[1:]):
        for i in range(len(a) - 1):
            bm.faces.new((a[i], a[i + 1], b[i + 1], b[i]))
    o = keep(bm, mat, smooth=smooth)
    return solid(o, bevel, 2, thick, offset) if thick or bevel else o


def plate(points, mat, thick, bevel=0.0):
    """A flat piece, by its corners."""
    bm = bmesh.new()
    bm.faces.new([bm.verts.new(p) for p in points])
    return solid(keep(bm, mat), bevel, 2, thick)


def move(objects, matrix):
    for o in objects:
        o.data.transform(matrix)
    return objects


def flip(objects):
    out = []
    for o in objects:
        me = o.data.copy()
        me.transform(Matrix.Scale(-1, 4, (1, 0, 0)))
        me.flip_normals()
        out.append(link(o.name, me))
    return out


def both(objects):
    return list(objects) + flip(objects)


def join(name, objects, at=(0, 0, 0), parent=None, turn=None):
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


# ---- cutting ---------------------------------------------------------------


def cut(bm, f, faces=None):
    """Splits a skin along where f is nothing. Gives back the faces inside.
    `faces` says which it is to look at, by their middle and the way they
    face."""
    pool = [
        x
        for x in bm.faces
        if faces is None or faces(x.calc_center_median(), x.normal)
    ]
    known = {}

    def at(v):
        if v not in known:
            d = f(v.co)
            known[v] = 0.0 if abs(d) < 4e-4 else d
        return known[v]

    edges = {e for x in pool for e in x.edges}
    for e in list(edges):
        a, b = e.verts
        p, q = at(a), at(b)
        if p * q < 0:
            # Straight to it along the edge, and then a step nearer.
            lo, hi = 0.0, 1.0
            s = p / (p - q)
            for _ in range(5):
                d = f(a.co.lerp(b.co, s))
                if d * p > 0:
                    lo, p = s, d
                else:
                    hi, q = s, d
                s = lo + (hi - lo) * (p / (p - q) if p != q else 0.5)
            _, v = bmesh.utils.edge_split(e, a, s)
            known[v] = 0.0
    within = []
    for x in pool:
        parts = [x]
        on = [v for v in x.verts if at(v) == 0]
        if len(on) >= 2 and any(at(v) < 0 for v in x.verts) and any(
            at(v) > 0 for v in x.verts
        ):
            for i, a in enumerate(on):
                for b in on[i + 1 :]:
                    if not any(a in e.verts and b in e.verts for e in x.edges):
                        try:
                            made, _ = bmesh.utils.face_split(x, a, b)
                            parts.append(made)
                        except ValueError:
                            pass
                        break
                if len(parts) > 1:
                    break
        for part in parts:
            sizes = [at(v) for v in part.verts]
            if min(sizes) < 0 and max(sizes) <= -min(sizes) and sum(sizes) < 0:
                within.append(part)
    bm.normal_update()
    return within


def finer(bm, f, faces, size=0.022):
    """More squares near an edge that is to be cut, where it has corners that
    are smaller than the squares are."""
    for _ in range(4):
        long = {
            e
            for x in bm.faces
            if faces is None or faces(x.calc_center_median(), x.normal)
            for e in x.edges
            if e.calc_length() > size
            and abs(f((e.verts[0].co + e.verts[1].co) / 2)) < e.calc_length() * 0.8
        }
        if not long:
            break
        bmesh.ops.subdivide_edges(bm, edges=list(long), cuts=1, use_grid_fill=True)
        bmesh.ops.triangulate(bm, faces=[x for x in bm.faces if len(x.verts) > 4])
        bm.normal_update()


def hole(bm, f, deep, mat, faces=None, fine=True):
    """Cuts a hole and turns its edge in by `deep`, a vector."""
    if fine:
        finer(bm, f, faces)
    gone = cut(bm, f, faces)
    ring = {
        e
        for x in gone
        for e in x.edges
        if any(o not in gone for o in e.link_faces) or len(e.link_faces) == 1
    }
    bmesh.ops.delete(bm, geom=gone, context="FACES")
    ring = [e for e in ring if e.is_valid and len(e.link_faces) == 1]
    made = bmesh.ops.extrude_edge_only(bm, edges=ring)["geom"]
    bmesh.ops.translate(
        bm, vec=deep, verts=[v for v in made if isinstance(v, bmesh.types.BMVert)]
    )
    for x in made:
        if isinstance(x, bmesh.types.BMFace):
            x.material_index = mat


def pane(bm, f, wide, trim, glass, faces=None, deep=0.0):
    """A window: a strip round it, and the glass in that."""
    for x in cut(bm, f, faces):
        x.material_index = trim
    panes = cut(bm, lambda p: f(p) + wide, faces)
    for x in panes:
        x.material_index = glass
    if deep:
        rim = {v for x in panes for v in x.verts}
        inner = [
            v for v in rim if all(x.material_index == glass for x in v.link_faces)
        ]
        for v in inner:
            v.co -= v.normal * deep
    return panes


# ---- the skin --------------------------------------------------------------


def hull(section, stations, warp, arc=4, run=3):
    """Half a body: `section(y)` is its top, from the middle out, and its side,
    down from there, as points (x, z) with how round each corner is. Shut at
    both ends."""
    rows = []
    for y in stations:
        top, side, corner = section(y)
        tp = rounded([p[:2] for p in top], [p[2] for p in top[1:-1]], arc, run)
        line = [p[:2] for p in top] + [p[:2] for p in side]
        radii = [p[2] for p in top[1:-1]] + [corner] + [p[2] for p in side[:-1]]
        ring = rounded(line, radii, arc, run)
        nt = len(tp) + arc // 2
        x, z = ring[-1]
        under = [Vector((x * (1 - i / (nt - 1)), z)) for i in range(1, nt)]
        rows.append(([Vector((p[0], y, p[1])) for p in ring + under], nt))
    nt = rows[0][1]
    bm = bmesh.new()
    vs = [[bm.verts.new(warp(p)) for p in row] for row, _ in rows]
    for a, b in zip(vs, vs[1:]):
        for i in range(len(a) - 1):
            bm.faces.new((a[i], a[i + 1], b[i + 1], b[i]))
    # The ends: a patch between the top, the side and the bottom of one.
    for ring in (vs[0], vs[-1]):
        top = ring[:nt]
        side = ring[nt - 1 : len(ring) - nt + 1]
        low = ring[len(ring) - nt :][::-1]
        ns = len(side)
        grid = []
        for j in range(ns):
            v = j / (ns - 1)
            row = []
            for i in range(nt):
                u = i / (nt - 1)
                if j == 0:
                    row.append(top[i])
                elif j == ns - 1:
                    row.append(low[i])
                elif i == nt - 1:
                    row.append(side[j])
                else:
                    drop = [
                        (side[k].co.z - side[0].co.z)
                        / (side[-1].co.z - side[0].co.z)
                        for k in (j,)
                    ][0]
                    mid = top[0].co.lerp(low[0].co, drop)
                    p = (
                        top[i].co.lerp(low[i].co, drop)
                        + mid.lerp(side[j].co, u)
                        - (
                            top[0].co.lerp(top[-1].co, u).lerp(
                                low[0].co.lerp(low[-1].co, u), drop
                            )
                        )
                    )
                    row.append(bm.verts.new(p))
            grid.append(row)
            del v
        for a, b in zip(grid, grid[1:]):
            for i in range(nt - 1):
                bm.faces.new((a[i], a[i + 1], b[i + 1], b[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    # The middle is where it is joined to the other half.
    if sum(x.normal.x * x.calc_center_median().x for x in bm.faces) < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
    bm.normal_update()
    return bm


def cabin(belt, roof, radii, crown, bulge=0.012, high=9, arc=4, run=5, eave=0.05):
    """Half of what is over the doors: from a line round the foot of the glass
    to one round the roof, each from the middle of the front round to the
    middle of the back."""
    lo = rounded(belt, radii, arc, run)
    hi = rounded(roof, radii, arc, run)
    bm = bmesh.new()
    rows = []
    n = len(lo)
    for j in range(high + 1):
        v = j / high
        row = []
        for i in range(n):
            a = (lo[min(i + 1, n - 1)] - lo[max(i - 1, 0)]).normalized()
            out = Vector((-a.y, a.x, 0))
            p = lo[i].lerp(hi[i], v)
            if out.dot(Vector((p.x, p.y - (lo[0].y + lo[-1].y) / 2, 0))) < 0:
                out.negate()
            if i in (0, n - 1):
                out.x = 0
            row.append(p + out * bulge * 4 * v * (1 - v))
        rows.append(row)
    front, back = hi[0].y, hi[-1].y
    for s in (0.93, 0.8, 0.6, 0.4, 0.2, 0.0):
        row = []
        for p in hi:
            c = Vector((0, max(back + eave * 4, min(front - eave * 4, p.y)), p.z))
            q = c.lerp(p, s)
            q.z = p.z + crown * (1 - s**2.2)
            row.append(q)
        rows.append(row)
    vs = [[bm.verts.new(p) for p in row] for row in rows]
    for a, b in zip(vs, vs[1:]):
        for i in range(n - 1):
            bm.faces.new((a[i], a[i + 1], b[i + 1], b[i]))
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if sum(x.normal.z for x in bm.faces if x.calc_center_median().x < 0.2) < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
    bm.normal_update()
    return bm


# ---- the paint -------------------------------------------------------------

SIZE = 2048
# Dots to a metre; and of each view, where its corner is on the picture, the
# spot that is there, how big it is, and whether it is on its side.
DOTS = 400
VIEWS = {
    "L": {"at": (0, 0), "from": (-2.05, 0.12), "size": (4.1, 1.22)},
    "R": {"at": (0, 490), "from": (-2.05, 0.12), "size": (4.1, 1.22)},
    "T": {"at": (0, 980), "from": (-2.05, -0.95), "size": (4.1, 1.9)},
    "F": {"at": (1645, 0), "from": (-0.95, 0.12), "size": (1.9, 1.0), "side": True},
    "B": {"at": (1645, 765), "from": (-0.95, 0.12), "size": (1.9, 1.0), "side": True},
}
FINE = 2


def flat(view, p):
    """Where a spot on the car is on a view, metres: across, as it is seen, and
    up."""
    x, y, z = p
    return {
        # Seen from its left the nose is to the left.
        "L": (-y, z),
        "R": (y, z),
        # From over it, with the nose to the right.
        "T": (y, -x),
        "F": (-x, z),
        "B": (x, z),
    }[view]


def facing(n):
    a, b, c = abs(n.x) * 1.08, abs(n.y) * 0.95, n.z * 1.0
    if c > a and c > b:
        return "T"
    if a > b:
        return "R" if n.x > 0 else "L"
    return "F" if n.y > 0 else "B"


def spread(o, only=None, shift=None):
    """Lays the painted faces of a thing out on the picture. `shift` is for what
    is too high for its view: how much higher it is than where it is drawn,
    which is somewhere that has nothing painted of its own."""
    me = o.data
    uv = me.uv_layers.get("paint") or me.uv_layers.new(name="paint")
    me.uv_layers.active = uv
    for p in me.polygons:
        view = only or facing(p.normal)
        if shift and p.center.z > shift[0] and p.material_index == 0:
            away = p.normal.y if shift[1] == "F" else -p.normal.y
            if away > 0.35 and abs(p.normal.x) < 0.5:
                view = shift[1]
        # The far side of something with a name on it has none.
        blank = (only == "B" and p.normal.y > 0.1) or (
            view == "F" and p.center.y < -0.5
        )
        if blank:
            view = "B"
        w = VIEWS[view]
        for i in p.loop_indices:
            a, b = flat(view, me.vertices[me.loops[i].vertex_index].co)
            if shift and p.center.z > shift[0] and view == shift[1]:
                b -= shift[2]
            u = (a - w["from"][0]) * DOTS
            v = (w["size"][1] - (b - w["from"][1])) * DOTS
            if w.get("side"):
                u, v = (w["size"][1] * DOTS - v), u
            if blank:
                u, v = 2, w["size"][0] * DOTS * 0.5
                u += w["size"][1] * DOTS * 0.6
            uv.data[i].uv = (
                (w["at"][0] + u) / SIZE,
                1 - (w["at"][1] + v) / SIZE,
            )


FONTS = {
    "sans": ["/System/Library/Fonts/Supplemental/Arial Bold.ttf"],
    "slant": ["/System/Library/Fonts/Supplemental/Arial Bold Italic.ttf"],
    "black": ["/System/Library/Fonts/Supplemental/Arial Black.ttf"],
    "serif": ["/System/Library/Fonts/Supplemental/Times New Roman Bold.ttf"],
}
_fonts = {}


def font(name):
    if name not in _fonts:
        _fonts[name] = None
        for path in FONTS[name]:
            try:
                _fonts[name] = bpy.data.fonts.load(path)
                break
            except RuntimeError:
                print(f"  no {path}: Blender's own letters will do")
    return _fonts[name]


def lettering(words, face, tall, mat):
    """Words that stand a little off whatever they are put on, flat on the
    ground with the first of them at the left, about the middle."""
    c = bpy.data.curves.new("words", "FONT")
    c.body = words
    f = font(face)
    if f:
        c.font = f
    c.size = tall
    c.extrude = 0.0006
    c.resolution_u = 3
    c.align_x = "CENTER"
    t = bpy.data.objects.new("words", c)
    me = bpy.data.meshes.new_from_object(t)
    bpy.data.objects.remove(t)
    me.materials.clear()
    me.materials.append(mat)
    return link("words", me)


class Livery:
    def __init__(self, base):
        self.base = base
        self.views = {}
        for k, w in VIEWS.items():
            wide = round(w["size"][0] * DOTS * FINE)
            tall = round(w["size"][1] * DOTS * FINE)
            a = np.empty((tall, wide, 3), dtype=np.float32)
            a[:] = self.rgb(base)
            self.views[k] = a

    @staticmethod
    def rgb(c):
        return np.array([(c >> s & 255) / 255 for s in (16, 8, 0)], dtype=np.float32)

    def fill(self, view, edges, colour, clip=None):
        """Everything inside some edges, which may be of more than one ring."""
        w = VIEWS[view]
        a = self.views[view]
        k = DOTS * FINE
        e = np.array(edges, dtype=np.float32).reshape(-1, 4)
        e[:, (0, 2)] = (e[:, (0, 2)] - w["from"][0]) * k
        e[:, (1, 3)] = (w["size"][1] - (e[:, (1, 3)] - w["from"][1])) * k
        x0 = max(0, int(min(e[:, 0].min(), e[:, 2].min())))
        x1 = min(a.shape[1], int(max(e[:, 0].max(), e[:, 2].max())) + 2)
        y0 = max(0, int(min(e[:, 1].min(), e[:, 3].min())))
        y1 = min(a.shape[0], int(max(e[:, 1].max(), e[:, 3].max())) + 2)
        if x0 >= x1 or y0 >= y1:
            return
        px = np.arange(x0, x1) + 0.5
        for y in range(y0, y1):
            q = y + 0.5
            hit = e[(e[:, 1] > q) != (e[:, 3] > q)]
            if len(hit) == 0:
                continue
            at = np.sort(
                hit[:, 0]
                + (q - hit[:, 1]) * (hit[:, 2] - hit[:, 0]) / (hit[:, 3] - hit[:, 1])
            )
            on = np.searchsorted(at, px) % 2 == 1
            a[y, x0:x1][on] = self.rgb(colour)

    def poly(self, view, points, colour):
        p = list(points)
        self.fill(view, [(*p[i - 1], *p[i]) for i in range(len(p))], colour)

    def disc(self, view, at, r, colour, tall=None):
        self.poly(
            view,
            [
                (
                    at[0] + r * math.cos(a),
                    at[1] + (tall or r) * math.sin(a),
                )
                for a in (2 * math.pi * i / 48 for i in range(48))
            ],
            colour,
        )

    def rect(self, view, at, wide, tall, colour, slant=0.0):
        x, y = at
        w, h = wide / 2, tall / 2
        s = slant * h
        self.poly(
            view,
            [(x - w - s, y - h), (x + w - s, y - h), (x + w + s, y + h), (x - w + s, y + h)],
            colour,
        )

    def line(self, view, points, wide, colour, smooth=True, ends=None):
        """A stripe along a line. `ends` is how wide it is at the end, if not
        the same."""
        pts = [Vector(p) for p in points]
        if smooth and len(pts) > 2:
            path = []
            for i in range(len(pts) - 1):
                p0 = pts[max(0, i - 1)]
                p1, p2 = pts[i], pts[i + 1]
                p3 = pts[min(len(pts) - 1, i + 2)]
                for k in range(10):
                    t = k / 10
                    path.append(
                        0.5
                        * (
                            2 * p1
                            + (p2 - p0) * t
                            + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t
                            + (3 * p1 - p0 - 3 * p2 + p3) * t**3
                        )
                    )
            pts = path + [pts[-1]]
        left, right = [], []
        n = len(pts)
        for i, p in enumerate(pts):
            d = (pts[min(n - 1, i + 1)] - pts[max(0, i - 1)]).normalized()
            w = wide if ends is None else wide + (ends - wide) * i / (n - 1)
            side = Vector((-d.y, d.x)) * w / 2
            left.append(p + side)
            right.append(p - side)
        self.poly(view, [tuple(p) for p in left + right[::-1]], colour)

    def text(
        self, view, body, at, tall, colour, face="sans", wide=None, turn=0.0, bold=0.0, slant=0.0
    ):
        """Letters as high as `tall`, squeezed to be as wide as `wide`."""
        c = bpy.data.curves.new("t", "FONT")
        c.body = body
        f = font(face)
        if f:
            c.font = f
        c.align_x, c.align_y = "LEFT", "BOTTOM_BASELINE"
        c.offset = bold
        c.resolution_u = 6
        c.fill_mode = "FRONT"
        o = link("t", c)
        bpy.context.view_layer.update()
        me = bpy.data.meshes.new_from_object(
            o.evaluated_get(bpy.context.evaluated_depsgraph_get())
        )
        bpy.data.objects.remove(o)
        count = {}
        for p in me.polygons:
            for k in p.edge_keys:
                count[k] = count.get(k, 0) + 1
        co = [v.co.copy() for v in me.vertices]
        if not co:
            return
        x0, x1 = min(p.x for p in co), max(p.x for p in co)
        cap = 0.716
        s = tall / cap
        sx = wide / (x1 - x0) if wide else s
        cs, sn = math.cos(turn), math.sin(turn)

        def put(p):
            x = (p.x - (x0 + x1) / 2) * sx + (p.y - cap / 2) * s * slant
            y = (p.y - cap / 2) * s
            return (at[0] + x * cs - y * sn, at[1] + x * sn + y * cs)

        self.fill(
            view,
            [(*put(co[a]), *put(co[b])) for (a, b), n in count.items() if n == 1],
            colour,
        )
        bpy.data.meshes.remove(me)

    def image(self, name):
        big = np.zeros((SIZE, SIZE, 4), dtype=np.float32)
        big[:, :, :3] = self.rgb(self.base)
        big[:, :, 3] = 1
        for k, a in self.views.items():
            h, w = a.shape[0] // FINE * FINE, a.shape[1] // FINE * FINE
            small = (
                a[:h, :w]
                .reshape(h // FINE, FINE, w // FINE, FINE, 3)
                .mean(axis=(1, 3))
            )
            if VIEWS[k].get("side"):
                # On its side: up is to the right, and across is down.
                small = small[::-1].transpose(1, 0, 2)
            x, y = VIEWS[k]["at"]
            big[y : y + small.shape[0], x : x + small.shape[1], :3] = small[
                : SIZE - y, : SIZE - x
            ]
        im = bpy.data.images.new(name, SIZE, SIZE)
        im.pixels.foreach_set(big[::-1].ravel())
        im.update()
        im.pack()
        return im


def painted(name, livery, rough=0.24):
    m = material(name, 0xFFFFFF, rough)
    t = m.node_tree.nodes.new("ShaderNodeTexImage")
    t.image = livery.image(name)
    m.node_tree.links.new(
        t.outputs["Color"], m.node_tree.nodes["Principled BSDF"].inputs["Base Color"]
    )
    return m
