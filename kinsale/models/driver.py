"""The arms of whoever is driving, as they see them: driving gloves of
brown leather with no ends to the fingers, holes over the knuckles, an opening
on the back and a strap across the wrist; and the sleeves of a racing suit, creased where they bend. Each is
the right one, which is turned over for the left.

  blender -b --factory-startup --python-exit-code 1 -P models/driver.py [-- picture.png]

The glove is made about the middle of the rim that it holds, with x out from
the middle of the wheel, y up round the rim and z towards the driver. Each half
of the arm hangs down from the joint at the top of it, with z in front and -x
to the outside. That is how the game has them as well, so `g` is only for
Blender, which has z up.
"""

import math
import pathlib
import sys

import bmesh
import bpy
import numpy as np
from mathutils import Vector, noise

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from carkit import join, keep, material, rod, tube  # noqa: E402

OUT = HERE.parent / "src" / "assets" / "driver.glb"


def g(x, y, z):
    return Vector((x, -z, y))


def bumps(name, high, strong):
    """How the light falls on something as `high` as this, as a picture that
    goes on for ever."""
    n = high.shape[0]
    dx = (np.roll(high, -1, 1) - np.roll(high, 1, 1)) * strong
    dy = (np.roll(high, -1, 0) - np.roll(high, 1, 0)) * strong
    long = np.sqrt(dx * dx + dy * dy + 1)
    px = np.stack([0.5 - dx / long / 2, 0.5 - dy / long / 2, 0.5 + 0.5 / long, np.ones_like(high)], -1)
    im = bpy.data.images.new(name, n, n)
    im.colorspace_settings.name = "Non-Color"
    im.pixels.foreach_set(px.astype(np.float32).ravel())
    im.pack()
    return im


def grain(n=256, cells=420):
    """Leather: little pebbles with creases between."""
    rng = np.random.default_rng(4)
    at = rng.random((cells, 2)) * n
    y, x = np.mgrid[0:n, 0:n]
    first = np.full((n, n), 1e9)
    second = first.copy()
    for px, py in at:
        dx = np.abs(x - px)
        dy = np.abs(y - py)
        d = np.hypot(np.minimum(dx, n - dx), np.minimum(dy, n - dy))
        second = np.where(d < first, first, np.minimum(second, d))
        first = np.minimum(first, d)
    return np.clip((second - first) / 5, 0, 1) ** 0.6


def weave(n=128, threads=16):
    """A twill: over two threads and under two, one along on each row."""
    y, x = np.mgrid[0:n, 0:n] * threads / n
    over = (np.floor(x) + np.floor(y)) % 4 < 2
    a, b = np.abs(np.sin(np.pi * x)), np.abs(np.sin(np.pi * y))
    return np.where(over, 0.45 + 0.55 * a, 0.75 * b)


def textured(mat, image, strength):
    """Lays the picture on it."""
    t = mat.node_tree
    pic = t.nodes.new("ShaderNodeTexImage")
    pic.image = image
    bend = t.nodes.new("ShaderNodeNormalMap")
    bend.inputs["Strength"].default_value = strength
    t.links.new(pic.outputs["Color"], bend.inputs["Color"])
    t.links.new(bend.outputs["Normal"], t.nodes["Principled BSDF"].inputs["Normal"])
    return mat


def wrap(o, size):
    """Where on the picture each corner is, from whichever way it faces."""
    uv = o.data.uv_layers.new(name="UVMap").data
    for p in o.data.polygons:
        n = [abs(v) for v in p.normal]
        k = n.index(max(n))
        for i in p.loop_indices:
            c = o.data.vertices[o.data.loops[i].vertex_index].co
            uv[i].uv = [c[j] / size for j in range(3) if j != k]


def dent(t, wide):
    return math.exp(-((t / wide) ** 2))


def limb(points, mat, sides=14):
    """Round, through each point and as thick as it says there: x, y, z, r, and
    how much flatter it is along y."""
    bm = bmesh.new()
    at = [Vector(p[:3]) for p in points]
    rings = []
    for i, p in enumerate(points):
        way = (at[min(i + 1, len(at) - 1)] - at[max(i - 1, 0)]).normalized()
        up = Vector((0, 1, 0)) if abs(way.y) < 0.8 else Vector((1, 0, 0))
        side = way.cross(up).normalized()
        up = side.cross(way).normalized()
        flat = p[4] if len(p) > 4 else 1.0
        rings.append(
            [
                bm.verts.new(g(*(at[i] + (side * math.cos(a) + up * math.sin(a) * flat) * p[3])))
                for a in (2 * math.pi * k / sides for k in range(sides))
            ]
        )
    for a, b in zip(rings, rings[1:]):
        for k in range(sides):
            bm.faces.new((a[k], a[(k + 1) % sides], b[(k + 1) % sides], b[k]))
    bm.faces.new(rings[0])
    bm.faces.new(rings[-1])
    return keep(bm, mat)


def bent(points, n=5):
    """The same with its corners taken off."""
    out = []
    for i in range(len(points) - 1):
        p = [points[max(0, min(len(points) - 1, i + d))] for d in (-1, 0, 1, 2)]
        for k in range(n):
            t = k / n
            out.append(
                tuple(
                    0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3)
                    for a, b, c, d in zip(*p)
                )
            )
    return out + [points[-1]]


# Up the rim, and how long each finger is against the longest.
FINGERS = ((0.0292, 0.93), (0.0098, 1.0), (-0.0096, 0.95), (-0.0282, 0.8))
# How much of the middle finger each bone is, from the knuckle, and how far from
# the middle of the rim they lie.
LONG, CLEAR = (0.0425, 0.0265, 0.0235), (0.0258, 0.0238, 0.0228)
# The thumb. It is on the same edge of the hand as the first finger, starts by
# the wrist, and lies all but straight up the near side of the rim: 43 mm to the first joint that
# shows, 34 to the next and 27 to the end.
ROOT, KNUCKLE, JOINT, TIP = (Vector(p) for p in ((0.0205, -0.0120, 0.099), (0.0085, 0.0165, 0.0615), (0.0045, 0.0428, 0.0405), (0.0024, 0.0628, 0.0223)))


def bones(y, long):
    """The knuckle, the two joints and the tip of a finger that is holding on:
    each bone is straight, and only just clear of the rim."""
    at = Vector((0.0312, 0.026 - (1 - long) * 0.02))
    out = [at]
    for one, clear in zip(LONG, CLEAR):
        away = at.length
        a = math.asin(min(1.0, clear / away))
        c, n = math.cos(a), math.sin(a)
        u = -at / away
        at = at + Vector((u.x * c - u.y * n, u.x * n + u.y * c)) * one * long
        out.append(at)
    if out[1].y > 0:
        raise ValueError("round the wrong way")
    return [Vector((q.x, y, q.y)) for q in out]


def ease(t):
    return t * t * (3 - 2 * t)


class Digit:
    """A finger or a thumb: straight bones, with a bend at each joint."""

    def __init__(self, joints, wide, back=None, thumb=False, root=None):
        self.joints = joints
        self.wide = wide
        self.ways = [(b - a).normalized() for a, b in zip(joints, joints[1:])]
        self.longs = [(b - a).length for a, b in zip(joints, joints[1:])]
        self.back = back
        self.thumb = thumb
        soft = 0.0062 * wide
        pts = [joints[0], joints[0] + self.ways[0] * self.longs[0] * 0.5]
        if root:
            # Along the bone in the hand that it is on the end of.
            pts = [root, root.lerp(joints[0], 0.6), *pts]
        for j, a, b in zip(joints[1:-1], self.ways, self.ways[1:]):
            pts += [j - a * soft, j + (b - a) * soft * 0.27, j + b * soft]
        pts += [joints[-1] - self.ways[-1] * self.longs[-1] * k for k in (0.4, 0.15, 0.0)]
        self.line = [Vector(q) for q in bent([tuple(q) for q in pts], 6)]

    def up(self, at, way):
        """Which way the nail faces there."""
        u = self.back.copy() if self.back else Vector((at.x, 0, at.z))
        return (u - way * u.dot(way)).normalized()

    def where(self, p):
        """How far off the middle it is, along which bone and how far down it,
        and which side of it: 1 is the back."""
        best = None
        for i, (a, way, long) in enumerate(zip(self.joints, self.ways, self.longs)):
            t = (p - a).dot(way)
            q = p - a - way * min(long, max(0.0, t))
            if best is None or q.length < best[0]:
                best = (q.length, i, t, q)
        off, i, t, q = best
        up = self.up(self.joints[i].lerp(self.joints[i + 1], 0.5), self.ways[i])
        return off, i, t, (q.dot(up) / off if off > 1e-6 else 0.0)

    def thick(self, i, t):
        """At a place on a bone: to each side, to the back and to the front. A
        joint is bony on the back and pinched in front; between them it is thin
        behind and soft before."""
        rows = (
            [(0.0, 9.4, 9.6, 8.6), (0.5, 7.9, 7.1, 8.7), (0.86, 8.8, 8.2, 7.6), (1.0, 9.0, 8.5, 7.0)],
            [(0.0, 9.0, 8.5, 7.0), (0.16, 8.7, 7.9, 7.4), (0.5, 7.5, 6.5, 8.0), (0.85, 7.8, 6.9, 6.8), (1.0, 7.9, 7.0, 6.4)],
            [(0.0, 7.9, 7.0, 6.4), (0.2, 7.7, 6.5, 7.0), (0.5, 7.5, 5.7, 7.6), (0.75, 6.7, 4.8, 6.6), (0.9, 5.0, 3.6, 4.9), (0.97, 3.0, 2.3, 3.0), (1.0, 0.8, 0.8, 0.8)],
        )
        if self.thumb:
            rows = (
                [(0.0, 11.5, 9.5, 11.5), (0.45, 12.5, 9.5, 13.0), (1.0, 11.2, 10.6, 10.5)],
                [(0.0, 11.2, 10.6, 10.5), (0.5, 9.3, 8.4, 9.6), (0.85, 10.4, 9.0, 8.8), (1.0, 10.6, 9.2, 8.2)],
                [(0.0, 10.6, 9.2, 8.2), (0.2, 10.5, 8.2, 8.9), (0.5, 10.4, 7.0, 9.6), (0.75, 9.3, 5.8, 8.3), (0.9, 6.9, 4.4, 6.0), (0.97, 4.1, 2.8, 3.6), (1.0, 1.0, 1.0, 1.0)],
            )
        t = min(1.0, max(0.0, t))
        for a, b in zip(rows[i], rows[i][1:]):
            if a[0] <= t <= b[0]:
                k = (t - a[0]) / (b[0] - a[0])
                k = k if b[0] > 0.89 and i == 2 else ease(k)
                return [(x + (y - x) * k) * 0.001 * self.wide for x, y in zip(a[1:], b[1:])]
        return [v * 0.001 * self.wide for v in rows[i][-1][1:]]

    def flesh(self, mat, sides=24):
        bm = bmesh.new()
        rings = []
        line = self.line
        for k, at in enumerate(line):
            way = (line[min(k + 1, len(line) - 1)] - line[max(k - 1, 0)]).normalized()
            _, i, t, _ = self.where(at)
            side, back, front = self.thick(i, t / self.longs[i])
            if i == 0 and t < 0:
                back *= max(0.35, 1 + t / 0.034)
            up = self.up(at, way)
            over = way.cross(up)
            ring = []
            for q in range(sides):
                a = 2 * math.pi * q / sides
                c, n = math.cos(a), math.sin(a)
                # A little square, as fingers are, and not round.
                m = (abs(c) ** 2.4 + abs(n) ** 2.4) ** (-1 / 2.4)
                ring.append(bm.verts.new(g(*(at + over * c * m * side + up * n * m * (back if n > 0 else front)))))
            rings.append(ring)
        for a, b in zip(rings, rings[1:]):
            for q in range(sides):
                bm.faces.new((a[q], a[(q + 1) % sides], b[(q + 1) % sides], b[q]))
        bm.faces.new(rings[0])
        bm.faces.new(rings[-1])
        return keep(bm, mat)

    def nail(self):
        """The middle of it, which way it goes and faces, and half its size."""
        way = self.ways[-1]
        up = self.up(self.joints[-2].lerp(self.joints[-1], 0.6), way)
        wide = (0.0078 if self.thumb else 0.0056) * self.wide
        return self.joints[-1] - way * wide * 1.12, way, up, wide, wide * 1.18

    def creases(self, p, n):
        """How deep the skin is folded: three lines or so over the back of each
        joint, and one or two in front of it."""
        off, i, t, side = self.where(p)
        d = 0.0
        for j, at in ((i, t), (i + 1, t - self.longs[i])):
            if j in (1, 2):
                wave = 0.0005 * math.sin((p.y if not self.thumb else p.x) * 900)
                if side > 0.1:
                    for q, deep in ((-0.0034, 0.6), (-0.0013, 1.0), (0.0009, 1.0), (0.003, 0.6)):
                        d -= 0.00034 * deep * min(1.0, side * 1.6) * dent(at - q + wave, 0.00062)
                elif side < -0.1:
                    for q in (-0.0008, 0.0012) if j == 1 else (0.0,):
                        d -= 0.0005 * dent(at - q + wave, 0.0007)
        # The skin stands up a little round the nail.
        c, way, up, wide, long = self.nail()
        q = p - c
        if n.dot(up) > 0.15:
            e = math.hypot(q.dot(way.cross(up)) / wide, q.dot(way) / long)
            d += 0.00032 * dent(e - 1.12, 0.1) * (1 if q.dot(way) < long * 0.5 else 0.2) - (0.0003 if e < 1 else 0)
        return d


FOUR = [Digit(bones(*one), 1.0 if one[0] > -0.02 else 0.88, root=Vector((0.0268, one[0] * 0.86, 0.05))) for one in FINGERS]
THUMB = Digit([ROOT, KNUCKLE, JOINT, TIP], 1.0, Vector((-0.25, 0.1, 1.0)), True)
# Down the hand to the first knuckle, which the thumb lies beside.
BESIDE = Vector((0.0255, 0.021, 0.062))


def by_thumb(p):
    """How far from the middle of the thumb, and how far along it from its
    first joint. Nothing, when it is nearer to the first finger."""
    off, i, t, _ = THUMB.where(p)
    a, b = BESIDE, FOUR[0].joints[0]
    u = b - a
    k = min(1.0, max(0.0, (p - a).dot(u) / u.length_squared))
    if off > 0.0165 or i == 0 or min((p - a - u * k).length, FOUR[0].where(p)[0]) < off:
        return None
    return t + (THUMB.longs[1] if i == 2 else 0.0)


def upright(v):
    """From Blender's way round to the hand's."""
    return Vector((v.x, v.z, -v.y))


# The opening on the back, and the strap across the end of it.
STRAP = 0.0985, 0.1195


def middle(z):
    """Halfway across the back of the hand."""
    return -0.004 - 0.37 * max(0.0, z - 0.05)


def leather_at(p, n):
    """How far inside the edge of the glove a place on the hand is: it stops
    short of the ends of the fingers, and has holes in it."""
    x, y, z = p.x, p.z, -p.y
    d = z + 0.0065 if x > 0.012 else z - 0.008
    if z > 0.008 and x < 0.028:
        on = by_thumb(Vector((x, y, z)))
        if on is not None and on > 0:
            d = min(z + 0.0065, 0.0165 - on)
    d = min(d, STRAP[1] - z)
    if n.x > 0.0:
        for (at, _), one in zip(FINGERS, FOUR):
            d = min(d, math.hypot(y - at * 0.95, (z - one.joints[0].z - 0.0005) * 0.92) - 0.0051 * one.wide)
        if z < 0.11:
            # Round towards the knuckles, and straight along the strap.
            a, b = (y - middle(z)) / 0.0245, (z - 0.0845) / 0.0245
            d = min(d, max((math.hypot(a, b) - 1) * 0.0245, z - STRAP[0]))
    return d


def tongue_at(p, n):
    """The end of the strap, lying on the rest of it."""
    y, z = p.z, -p.y
    if n.x < -0.2:
        return -1.0
    half, end = 0.0078, middle(z) + 0.006
    a = z - (STRAP[0] + STRAP[1]) / 2
    return half - math.hypot(a, max(0.0, y - (end - half)))


def contour(bm, value, level):
    """The lines along which it is just so much, each as a row of places."""
    at, links = {}, {}
    for f in bm.faces:
        ends = []
        for e in f.edges:
            a, b = value[e.verts[0]] - level, value[e.verts[1]] - level
            if (a > 0) != (b > 0) and abs(a - b) < 0.006:
                at[e] = e.verts[0].co.lerp(e.verts[1].co, a / (a - b))
                ends.append(e)
        if len(ends) == 2:
            for a, b in (ends, ends[::-1]):
                links.setdefault(a, []).append(b)
    out = []
    left = set(links)
    while left:
        e = next(iter(left))
        row = [e]
        left.discard(e)
        # One way from there, and then the other if it did not come round.
        for _ in range(2):
            while True:
                on = next((o for o in links[row[-1]] if o in left), None)
                if on is None:
                    break
                left.discard(on)
                row.append(on)
            row.reverse()
        shut = len(row) > 2 and row[0] in links[row[-1]]
        pts = [at[o] for o in row]
        if len(pts) > 12:
            # The steps of the net taken off it.
            for _ in range(4):
                pts = [
                    (pts[i - 1] + pts[i] * 2 + pts[(i + 1) % len(pts)]) / 4 if shut or 0 < i < len(pts) - 1 else pts[i]
                    for i in range(len(pts))
                ]
            out.append((pts, shut))
    return out


def even(pts, shut, step):
    """The same row, with a place at every `step` along it."""
    pts = pts + pts[:1] if shut else pts
    out, over = [], 0.0
    for a, b in zip(pts, pts[1:]):
        long = (b - a).length
        while over < long:
            out.append(a.lerp(b, over / long))
            over += step
        over -= long
    return out


def shape():
    """The hand itself, as fine as can be: what is seen of it is cut from this,
    and the glove."""
    parts = []
    any_ = material("any", 0x808080, 0.5)
    for one in (*FOUR, THUMB):
        parts.append(one.flesh(any_))
    parts.append(
        limb(
            bent(
                [
                    (0.0295, 0.0005, 0.0205, 0.0085, 4.0),
                    (0.0275, 0.0, 0.034, 0.0135, 2.85),
                    (0.0255, -0.003, 0.056, 0.0165, 2.2),
                    (0.0245, -0.012, 0.08, 0.0172, 1.75),
                    (0.0255, -0.0215, 0.102, 0.0175, 1.42),
                    (0.0275, -0.0315, 0.119, 0.0182, 1.33),
                    (0.0290, -0.0430, 0.1290, 0.0172, 1.3),
                    (0.0305, -0.0545, 0.1385, 0.0165, 1.3),
                ]
            ),
            any_, 28,
        )
    )
    # The ball of the thumb, in the palm, and the web between it and the first finger.
    parts.append(limb(bent([(0.021, -0.019, 0.102, 0.009), (0.0155, -0.010, 0.0885, 0.0135), (0.0115, 0.0005, 0.075, 0.0132), (0.009, 0.0110, 0.064, 0.009)]), any_, 18))
    for t in (0.0, 0.33, 0.66, 1.0):
        a, b = Vector((0.009, 0.0155, 0.0645)), Vector((0.027, 0.0225, 0.040))
        c = a.lerp(b, t) + Vector((0.0015, 0.0045 * math.sin(math.pi * t) * -1, 0.0))
        parts.append(limb([(c.x + 0.004, c.y - 0.014, c.z + 0.012, 0.0085), (c.x + 0.001, c.y - 0.005, c.z + 0.003, 0.0078), (c.x, c.y, c.z - 0.001, 0.0066), (c.x, c.y + 0.004, c.z - 0.003, 0.0035)], any_, 14))
    hand = join("shape", parts)
    m = hand.modifiers.new("one", "REMESH")
    m.mode = "VOXEL"
    m.voxel_size = 0.0008
    s = hand.modifiers.new("soft", "SMOOTH")
    s.factor, s.iterations = 0.5, 7
    bpy.context.view_layer.objects.active = hand
    for one in ("one", "soft"):
        bpy.ops.object.modifier_apply(modifier=one)
    return hand


def fewer(o, ratio):
    d = o.modifiers.new("less", "DECIMATE")
    d.ratio = ratio
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.modifier_apply(modifier="less")
    return o


def skin_dent(x, y, z, n, co):
    """The creases in the skin, and the cords on the back of the hand."""
    d = 0.00018 * noise.noise(co * 130)
    if n.x > 0.3 and z > 0.03:
        for at, _ in FINGERS:
            d += 0.0009 * dent(y - at * (1 - 6 * (z - 0.03)) - middle(z), 0.0028) * dent(z - 0.066, 0.028)
        d += 0.0005 * noise.noise(co * 60)
    if z < 0.02 or by_thumb(upright(co)) is not None:
        one = min((*FOUR, THUMB), key=lambda o: o.where(upright(co))[0])
        d += one.creases(upright(co), upright(n))
    return d


def leather_dent(x, y, z, n, co):
    """And in the leather: across the backs of the fingers, from the thumb, and
    round the wrist, and pulled a little about each hole."""
    d = 0.0006 * noise.noise(co * 42) + 0.0003 * noise.noise(co * 110)
    if z < 0.013 and x > 0.015:
        # Each finger in its own way.
        which = round(y / 0.0195)
        for at, deep in ((0.0075 + 0.0012 * which, 0.0005), (0.001 - 0.001 * which, 0.0003)):
            d -= deep * dent(z - at - 0.25 * (y - which * 0.0195) + 0.002 * noise.noise(co * 120), 0.0012)
    if x < 0.024:
        for i in range(7):
            at = 0.030 + 0.0085 * i
            d -= 0.0008 * dent(z + 0.35 * x - 0.3 * y - at + 0.004 * noise.noise(co * 55), 0.0013)
    if n.x > 0 and 0.026 < z < 0.06:
        for i in range(3):
            d -= 0.0006 * dent(z - 0.032 - 0.0055 * i - 0.004 * noise.noise(co * 45 + Vector((i, 0, 0))), 0.0013)
    if z > 0.088:
        for at in (0.0905, 0.0965, 0.104, 0.111):
            d -= 0.0008 * (1 if n.x < 0.2 else 0.3) * dent(z - 0.25 * y - at + 0.003 * noise.noise(co * 60), 0.0014)
    return d


def glove():
    brown = textured(material("leather", 0x4B2A20, 0.36), bumps("grain", grain(), 1.1), 0.5)
    edge = material("edge", 0x2E1812, 0.5)
    thread = material("thread", 0x7A5140, 0.7)
    skin = textured(material("hand", 0xE8B48E, 0.62), bumps("pores", grain(256, 900), 0.8), 0.25)
    nail = material("nail", 0xF0C8B0, 0.28)
    whole = shape()
    me = whole.data

    def layer(name, inside, lift, mat, crease, less, rim=None, stitch=None):
        """What there is of something laid on the hand, so high above it."""
        bm = bmesh.new()
        bm.from_mesh(me)
        bm.normal_update()
        value = {v: inside(v.co, v.normal) for v in bm.verts}
        up = {v: v.normal.copy() for v in bm.verts}
        flat = {v: v.co.copy() for v in bm.verts}
        for v in bm.verts:
            co = v.co.copy()
            # It comes down to the hand at its edge.
            by = min(1.0, max(0.0, value[v] / 0.0022)) ** 0.5
            v.co = co + up[v] * (lift * (0.55 + 0.45 * by) + crease(co.x, co.z, -co.y, up[v], co))
        bits = []
        if rim:
            for row, shut in contour(bm, value, 0.0):
                bits.append(tube(even(row, shut, 0.0012), rim, edge, 6, 0.0001, closed=shut))
        if stitch:
            for row, shut in contour(bm, value, stitch):
                dots = even(row, shut, 0.0011)
                for i in range(0, len(dots) - 2, 3):
                    bits.append(rod(dots[i], dots[i + 1].lerp(dots[i + 2], 0.7), 0.0004, thread, 3))
        # Split just along the edge of it, and the rest thrown away.
        for e in [e for e in bm.edges if (value[e.verts[0]] > 0) != (value[e.verts[1]] > 0)]:
            a, b = e.verts
            t = value[a] / (value[a] - value[b])
            far, near = (b, a) if value[a] > 0 else (a, b)
            if value[near] > 0 and abs(value[near] - value[far]) < 0.006:
                far.tag = True
                far.co = far.co.lerp(e.verts[0].co.lerp(e.verts[1].co, t), 0.7) if far.is_valid else far.co
        bmesh.ops.delete(bm, geom=[f for f in bm.faces if all(value[v] <= 0 for v in f.verts)], context="FACES")
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
        o = fewer(keep(bm, mat, name, smooth=0), less)
        return o, bits

    # As much of the hand as is seen, and a little under the leather and the cuff.
    end, on = WRIST[0], (WRIST[1] - WRIST[0]).normalized()

    def seen(p, n):
        return min(0.004 - leather_at(p, n), 0.006 - (upright(p) - end).dot(on))

    bare, _ = layer("hand", seen, 0.0, skin, skin_dent, 0.1)
    hide, bits = layer("glove", leather_at, 0.0015, brown, leather_dent, 0.1, rim=0.00075, stitch=0.0024)
    flap, more = layer("flap", tongue_at, 0.0031, brown, lambda *_: 0.0, 0.5, rim=0.0008, stitch=0.0019)
    bits += more

    def nail_at(p, n):
        q, face = upright(p), upright(n)
        for c, way, up, wide, long in (o.nail() for o in (*FOUR, THUMB)):
            if (q - c).length < 0.013 and face.dot(up) > 0.2:
                # Round at the root, and nearly straight across the end.
                a, b = (q - c).dot(way.cross(up)) / wide, (q - c).dot(way) / long
                e = math.hypot(a, b) if b < 0 else (abs(a) ** 3.2 + abs(b) ** 3.2) ** (1 / 3.2)
                return (1 - e) * 0.005
        return -1.0

    nails, _ = layer("nails", nail_at, 0.00035, nail, lambda *_: 0.0, 0.6)
    # The stud, covered in the same leather.
    z = (STRAP[0] + STRAP[1]) / 2
    hit, at, n, _ = whole.ray_cast(g(0.15, middle(z) - 0.0025, z), Vector((-1, 0, 0)))
    at += n * 0.0033
    bits.append(rod(at, at + n * 0.0012, 0.0052, edge, 28, bevel=0.0004))
    bits.append(rod(at + n * 0.0008, at + n * 0.0026, 0.0046, brown, 28, bevel=0.0012))
    bpy.data.objects.remove(whole)
    for o in (bare, hide, flap):
        wrap(o, 0.03)
    hand = join("glove", [hide, flap, bare, nails, *bits])
    hand.shape_key_add(name="grip")
    key = hand.shape_key_add(name="open")
    paths = [unbent(one.line) for one in FOUR]
    for v, k in zip(hand.data.vertices, key.data):
        k.co = opened(v.co, paths)
    return hand


# How much of the bend is left in the fingers when they let go.
LOOSE = 0.4


def unbent(path):
    """Along the middle of a finger as it is, and as it is let go: where, and how
    much further round it has turned."""
    at = [Vector((p.x, p.z)) for p in path]
    head = [math.atan2(-(b - a).x, -(b - a).y) for a, b in zip(at, at[1:])]
    # The tip has come more than half way round, and is not to go on from -pi.
    for i in range(1, len(head)):
        head[i] += 2 * math.pi * round((head[i - 1] - head[i]) / (2 * math.pi))
    head.append(head[-1])
    start = next(i for i, p in enumerate(at) if p.y < 0.012)
    out = []
    now = at[0].copy()
    for i, p in enumerate(at):
        turn = 0.0
        if i > start:
            turn = (head[i] - head[start]) * (LOOSE - 1)
        out.append((p.copy(), now.copy(), turn))
        if i + 1 < len(at):
            a = head[i] + turn
            long = (at[i + 1] - p).length
            now = now + Vector((-math.sin(a), -math.cos(a))) * long
    return out


def opened(co, paths):
    """Where a place on the hand goes when it lets go of the rim."""
    x, y, z = co.x, co.z, -co.y
    p = Vector((x, y, z))
    on = by_thumb(p)
    if on is not None and y > 0.004:
        # The thumb comes down in line with the bone behind it, and out in front
        # of the palm.
        t = min(1.0, max(0.0, (on + 0.006) / 0.022))
        a = -0.2 * t * t * (3 - 2 * t)
        q = p - KNUCKLE
        c, n = math.cos(a), math.sin(a)
        return g(p.x - 0.014 * t * max(0.0, on) / 0.06, KNUCKLE.y + q.y * c - q.z * n, KNUCKLE.z + q.y * n + q.z * c)
    if z > 0.0125:
        return co.copy()
    which = min(range(len(FINGERS)), key=lambda i: abs(y - FINGERS[i][0]))
    path = paths[which]
    flat = Vector((x, z))
    # Between two places along the middle of it, or it would go in steps.
    i = min(range(len(path)), key=lambda i: (path[i][0] - flat).length_squared)
    best = None
    for a, b in ((i - 1, i), (i, i + 1)):
        if a < 0 or b >= len(path):
            continue
        u = path[b][0] - path[a][0]
        t = min(1.0, max(0.0, (flat - path[a][0]).dot(u) / max(u.length_squared, 1e-12)))
        near = path[a][0].lerp(path[b][0], t)
        far = (flat - near).length
        if best is None or far < best[0]:
            best = (far, near, path[a][1].lerp(path[b][1], t), path[a][2] + (path[b][2] - path[a][2]) * t)
    _, near, to, turn = best
    q = flat - near
    c, n = math.cos(turn), math.sin(turn)
    # And they spread a little.
    long = max(0.0, 0.0125 - (to.y))
    return g(to.x + q.x * c + q.y * n, y + FINGERS[which][0] * 0.12 * long / 0.06, to.y - q.x * n + q.y * c)


# Down the arm from the joint, how thick it is there across and to the front.
LOWER = ((0.04, 0.02, 0.022), (0.03, 0.036, 0.038), (0.01, 0.047, 0.049), (-0.03, 0.0475, 0.049), (-0.1, 0.0425, 0.0445), (-0.15, 0.0375, 0.0405), (-0.168, 0.0345, 0.038), (-0.176, 0.0285, 0.032))
UPPER = ((0.05, 0.02, 0.026), (0.032, 0.048, 0.054), (-0.01, 0.058, 0.061), (-0.1, 0.053, 0.055), (-0.2, 0.0485, 0.05), (-0.235, 0.046, 0.0475), (-0.258, 0.028, 0.03))


def creases(seed, top, end):
    """Where the cloth is gathered: most of it by the elbow and at the cuff.
    Each is how far down, which way round, how far it leans, how much of the way
    round it goes, how thick it is and how high."""
    rng = np.random.default_rng(seed)
    out = []
    for at, spread, many, high in ((top, 0.035, 9, 0.0042), ((top + end) / 2, 0.05, 7, 0.0026), (end, 0.02, 7, 0.0036)):
        for _ in range(many):
            out.append(
                (
                    rng.normal(at, spread), rng.uniform(-math.pi, math.pi), rng.uniform(-0.022, 0.022),
                    rng.uniform(0.7, 1.5), rng.uniform(0.0035, 0.0075), high * rng.uniform(0.55, 1.1),
                )
            )
    return out


def sleeve(name, shape, folds, mats):
    """One half of it, with a corded seam down the outside."""
    suit, piping, thread, knit = mats
    around, along = 72, 105
    pts = bent([(*p, 0.0) for p in shape], 24)

    def size(y):
        for a, b in zip(pts, pts[1:]):
            if a[0] >= y >= b[0]:
                t = (a[0] - y) / (a[0] - b[0] or 1)
                return a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t
        return pts[-1][1:3]

    def place(y, a, lift=0.0):
        rx, rz = size(y)
        d = 0.0012 * noise.noise(Vector((math.cos(a) * 2, math.sin(a) * 2, y * 45)))
        for at, way, lean, wide, thick, high in folds:
            off = math.atan2(math.sin(a - way), math.cos(a - way))
            if abs(off) < wide * 1.6:
                t = (y - at - lean * math.sin(off)) / thick
                # Steeper below than above, as cloth hangs, and a dip after it.
                t *= 0.75 if t > 0 else 1.25
                d += high * (math.exp(-t * t) - 0.45 * math.exp(-((t + 1.7) ** 2))) * math.cos(min(1.0, abs(off) / (wide * 1.6)) * math.pi / 2) ** 1.5
        # Drawn in along each side of the seam.
        s = abs(math.atan2(math.sin(a - math.pi), math.cos(a - math.pi)))
        d -= 0.0011 * dent(s - 0.07, 0.035)
        x, z = (rx + d + lift) * math.cos(a), (rz + d + lift) * math.sin(a)
        return g(x, y, z)

    y0, y1 = shape[0][0], shape[-1][0]
    bm = bmesh.new()
    uv = bm.loops.layers.uv.new("UVMap")
    grid = [[bm.verts.new(place(y0 + (y1 - y0) * i / along, 2 * math.pi * k / around)) for k in range(around)] for i in range(along + 1)]
    for i in range(along):
        for k in range(around):
            q = (k + 1) % around
            f = bm.faces.new((grid[i][k], grid[i][q], grid[i + 1][q], grid[i + 1][k]))
            for loop, (c, d) in zip(f.loops, ((k, i), (k + 1, i), (k + 1, i + 1), (k, i + 1))):
                loop[uv].uv = (c * 24 / around, d / along * (y0 - y1) / 0.0115)
    bm.faces.new(grid[0])
    bm.faces.new(grid[-1])
    parts = [keep(bm, suit, smooth=0)]
    low, high = y1 + 0.012, y0 - 0.022
    way = [low + (high - low) * i / 90 for i in range(91)]
    parts.append(tube([place(y, math.pi, 0.0002) for y in way], 0.0014, piping, 7))
    for a in (math.pi - 0.115, math.pi + 0.115):
        for i in range(0, 90, 2):
            parts.append(rod(place(way[i], a, 0.0003), place(way[i + 1], a, 0.0003), 0.0005, thread, 3))
    if knit:
        # The cuff: ribbed, and over the end of the glove.
        bm = bmesh.new()
        rows = []
        for y, rx, rz in ((-0.168, 0.0285, 0.032), (-0.174, 0.0285, 0.032), (-0.18, 0.028, 0.0318), (-0.19, 0.0268, 0.0314), (-0.204, 0.0264, 0.0312), (-0.2065, 0.0254, 0.0302), (-0.2055, 0.0225, 0.0272), (-0.196, 0.018, 0.024)):
            rows.append(
                [
                    bm.verts.new(g((rx + 0.0007 * math.cos(a * 36)) * math.cos(a), y, (rz + 0.0007 * math.cos(a * 36)) * math.sin(a)))
                    for a in (2 * math.pi * k / 180 for k in range(144))
                ]
            )
        for a, b in zip(rows, rows[1:]):
            for k in range(144):
                bm.faces.new((a[k], a[(k + 1) % 144], b[(k + 1) % 144], b[k]))
        parts.append(keep(bm, knit, smooth=0))
        # And the hem over it, with two lines of stitches.
        for y in (-0.158, -0.1625):
            ring = [place(y, 2 * math.pi * k / 120, 0.0003) for k in range(120)]
            for k in range(0, 120, 2):
                parts.append(rod(ring[k], ring[k + 1], 0.0005, thread, 3))
    return join(name, parts)


def arm():
    suit = textured(material("suit", 0xFFFFFF, 0.82), bumps("weave", weave(), 0.9), 0.55)
    mats = suit, material("piping", 0xFFFFFF, 0.6), material("stitches", 0xB8B8B0, 0.8), material("knit", 0x22242A, 0.92)
    return (
        sleeve("forearm", LOWER, creases(11, -0.03, -0.145), mats),
        sleeve("upperarm", UPPER, creases(5, -0.2, -0.03), (*mats[:3], None)),
    )


# The strap, and which way the arm goes from there.
WRIST = Vector((0.0285, -0.036, 0.1225)), Vector((0.055, -0.121, 0.153))


def picture(where, hand):
    """It in each way that it is held, from all round."""
    grip = material("rim", 0x5A2C12, 0.4)
    ring = [g(0.165 * math.cos(a) - 0.165, 0.165 * math.sin(a), 0) for a in (2 * math.pi * k / 60 for k in range(60))]
    rim = tube(ring, 0.0135, grip, 12, closed=True)
    scene = bpy.context.scene
    scene.render.engine = "BLENDER_EEVEE"
    scene.eevee.taa_render_samples = 16
    scene.world = bpy.data.worlds.new("w")
    scene.world.use_nodes = True
    scene.world.node_tree.nodes["Background"].inputs[1].default_value = 1.2
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy = 3
    scene.collection.objects.link(sun)
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    scene.collection.objects.link(cam)
    scene.camera = cam
    cam.data.clip_start = 0.01
    cam.data.lens = 70
    scene.view_settings.view_transform = "Standard"
    scene.render.resolution_x = scene.render.resolution_y = 500
    for n, loose in enumerate((0.0, 0.35, 1.0)):
        hand.data.shape_keys.key_blocks["open"].value = loose
        rim.hide_render = n > 0
        for i, eye in enumerate(((-0.08, 0.16, 0.4), (0.4, 0.1, 0.12), (0.22, 0.24, 0.28), (-0.38, 0.06, 0.2), (0.02, 0.42, 0.08))):
            cam.location = g(*eye)
            cam.rotation_euler = (g(0.01, -0.002, 0.045) - cam.location).to_track_quat("-Z", "Y").to_euler()
            sun.rotation_euler = cam.rotation_euler
            sun.rotation_euler.rotate_axis("X", -0.6)
            scene.render.filepath = where.replace(".png", f"{n}{i}.png")
            bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    bpy.ops.wm.read_factory_settings(use_empty=True)
    hand = glove()
    lower, upper = arm()
    n = sum(len(p.vertices) - 2 for o in bpy.context.scene.objects for p in o.data.polygons)
    bpy.ops.export_scene.gltf(filepath=str(OUT), export_format="GLB", export_yup=True, export_apply=True, export_animations=False, export_morph=True, export_morph_normal=True)
    print(f"driver: {n} triangles, {OUT.stat().st_size // 1024} KB")
    shots = next((a for a in sys.argv if a.endswith(".png")), None)
    if shots:
        # The arm as it comes to the wrist.
        upper.hide_render = True
        way = (WRIST[1] - WRIST[0]).normalized()
        lower.rotation_mode = "QUATERNION"
        lower.rotation_quaternion = g(0, -1, 0).rotation_difference(g(*-way) * 1.0)
        lower.location = g(*WRIST[0]) - lower.rotation_quaternion @ g(0, -0.2, 0)
        picture(shots, hand)
