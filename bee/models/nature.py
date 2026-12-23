"""
Everything that grows or was built: the Bee Tree, the hive, the meadow's
trees, bushes, grass and flowers, the honey jar and the royal chamber.

Most of these are drawn by the dozen, so their budgets are far tighter than a
character's - see the table in README.md.
"""

import math

import numpy as np

import kit
from kit import (
    Part, bake, ball, chain, fur, globe, join, lathe, leaves, melt, mix, noise,
    out_of, ramp, reseed, rgb, rot, scatter, sculpt, sheet, swell, tube, unit,
)

BARK, BARK_DARK, BARK_LIGHT = rgb(0x9A6B45), rgb(0x5E3B26), rgb(0xC49468)
LEAF = [rgb(0x3F8A3C), rgb(0x5FAE45), rgb(0x9ED455)]


def bark_colour(p, n, c):
    grain = 0.5 + 0.5 * noise(p * [3.2, 0.55, 3.2], 1.6)
    base = mix(BARK_DARK, BARK, ramp(grain, 0.1, 0.55))
    base = mix(base, BARK_LIGHT, ramp(grain, 0.6, 1.0) * 0.6)
    # Moss on the roots, on one side, where the damp is.
    moss = ramp(p[:, 1], 1.3, 0.1) * ramp(noise(p, 1.4, 4) + n[:, 1] * 0.8, 0.3, 0.8)
    return mix(base, rgb(0x7FA84A), moss * 0.8)


def foliage(lo, hi, colours=LEAF):
    """Dark and cool underneath, warm and bright where the sun lands."""

    def colour(p, n, c):
        t = 0.55 * ramp(n[:, 1], -0.9, 0.9) + 0.35 * ramp(p[:, 1], lo, hi) + 0.14 * noise(p, 0.9)
        return mix(mix(colours[0], colours[1], ramp(t, 0.1, 0.5)), colours[2], ramp(t, 0.5, 0.95) * 0.85)

    return colour


def bee_tree():
    """
    The tree the hive hangs from. The bough passes over (1.8, 5.65, 0).

    Slim at hive height, because the hive's near edge is at x = 0.65, and the
    canopy's underside stays above y = 6.7 over the hive so it never hides it.
    """
    reseed(41)
    roots = []
    for i, (a, r) in enumerate(((0.3, 2.0), (1.35, 1.7), (2.5, 2.1), (3.5, 1.75), (4.5, 2.0), (5.5, 1.8))):
        x, z = math.cos(a), math.sin(a)
        roots.append(chain([(x * 0.25, 1.35, z * 0.25, 0.34), (x * 0.78, 0.38, z * 0.78, 0.32), (x * r * 0.75, 0.06, z * r * 0.75, 0.2), (x * r, -0.12, z * r, 0.1)], 0.15))
    wood = melt(
        [
            chain([(0, -0.2, 0, 0.9), (-0.06, 1.4, 0, 0.7), (-0.16, 3.2, 0.02, 0.56), (-0.14, 5, 0, 0.52), (0.05, 6.8, 0, 0.48), (0, 8.8, 0, 0.36)], 0.5),
            *roots,
            chain([(-0.05, 5.0, 0, 0.36), (0.75, 5.62, 0, 0.28), (1.8, 5.72, 0, 0.21), (2.6, 6.05, 0.1, 0.14), (3.1, 6.5, 0.2, 0.07)], 0.2),
            chain([(-0.1, 5.9, 0, 0.32), (-1.2, 7.1, 0.3, 0.2), (-1.9, 8.2, 0.4, 0.12)], 0.2),
            chain([(0, 6.3, 0, 0.3), (0.5, 7.4, -1.0, 0.18), (0.8, 8.2, -1.7, 0.1)], 0.2),
            chain([(-0.3, 4.0, 0.3, 0.2), (-0.8, 4.4, 0.75, 0.13), (-0.95, 4.75, 0.9, 0.09)], 0.15),
        ],
        0.35,
    )

    def ridges(p):
        a = np.arctan2(p[:, 2], p[:, 0])
        wave = np.sin(a * 8 + 1.4 * np.sin(p[:, 1] * 0.9) + noise(p, 0.8) * 1.5)
        inner = np.hypot(p[:, 0], p[:, 2]) < 1.5
        return 0.045 * wave * inner * ramp(p[:, 1], 7, 5)

    hollow = np.array([0.02, 2.45, 0.62])
    wood = swell(wood, lambda p: ridges(p) - 0.2 * np.exp(-(((p - hollow) / [0.24, 0.32, 0.4]) ** 2).sum(1)))

    def wood_colour(p, n, c):
        base = bark_colour(p, n, c)
        deep = np.exp(-(((p - hollow) / [0.2, 0.28, 0.3]) ** 2).sum(1))
        return mix(base, rgb(0x2E1B12), ramp(deep, 0.25, 0.7))

    trunk = sculpt(wood, ((-2.6, -0.3, -2.6), (3.5, 9, 2.6)), 0.12, 2700, wood_colour, symmetric=False, soft=0.02)

    clumps = [ball((0, 9.9, 0), (3.1, 2.3, 3.1))]
    for ring, y, r, size, squash in ((8, 9.15, 3.0, 1.55, 0.95), (6, 10.7, 2.35, 1.5, 0.95), (4, 12.0, 1.25, 1.35, 0.9)):
        for i in range(ring):
            a = i / ring * math.tau + y
            wobble = kit.RNG.uniform(0.88, 1.14)
            clumps.append(ball((math.cos(a) * r * wobble, y + kit.RNG.uniform(-0.2, 0.25), math.sin(a) * r * wobble), np.array([1, squash, 1]) * size * wobble))
    clumps.append(ball((0, 12.7, 0), (1.3, 1.1, 1.3)))
    crown = melt(clumps, 0.35)
    canopy = sculpt(crown, ((-5.5, 6.5, -5.5), (5.5, 14.5, 5.5)), 0.22, 1700, foliage(7.5, 13.5), symmetric=False, soft=0.05)

    parts = [
        trunk, canopy,
        leaves(canopy, 1150, 0.52, (0x4F9A3E, 0x6DB848, 0x8CCB50, 0xB4DE66)),
        # A sprig off the stub, and one at the end of the bough.
        *[
            leaves(globe(at, r, 0x5FAE45, rings=4, sides=7), 16, 0.3, (0x6DB848, 0x9ED455))
            for at, r in (((-0.95, 4.85, 0.92), 0.16), ((3.15, 6.55, 0.2), 0.3))
        ],
    ]
    # Blossom, so that from across the meadow this is plainly *the* tree.
    pos, nrm, _ = scatter(canopy, 70, lambda p, n: ramp(n[:, 1], -0.6, 0.2) + 0.1)
    for p, n in zip(pos, nrm):
        parts.append(blossom(p + n * 0.16, n))
    # The rope of twine and wax the hive hangs by.
    parts.append(tube([(1.8, 5.75, 0, 0.13), (1.78, 5.3, 0, 0.09), (1.8, 4.85, 0, 0.2)], 7, 6, lambda p, n, c: mix(rgb(0xE0A83C), BARK, ramp(p[:, 1], 5.0, 5.6))))
    return bake(parts, 1.6, 0.8, 0x1C2A3A)


def blossom(at, up):
    up = unit(up)
    side = unit(np.cross(up, [0.2, 0.3, 0.9]))
    other = np.cross(up, side)
    tris, cols = [], []
    pink, heart = rgb(0xFFD3E2), rgb(0xFF8FB8)
    for i in range(5):
        a = i / 5 * math.tau
        d = lambda t, r, h=0.0: at + (math.cos(t) * side + math.sin(t) * other) * r + up * h
        tris += [(at, d(a - 0.5, 0.17, 0.03), d(a, 0.24, 0.06)), (at, d(a, 0.24, 0.06), d(a + 0.5, 0.17, 0.03))]
        cols += [(heart, pink, rgb(0xFFF2F7)), (heart, rgb(0xFFF2F7), pink)]
    tris = np.array(tris)
    fn = np.cross(tris[:, 1] - tris[:, 0], tris[:, 2] - tris[:, 0])
    if (fn @ up).sum() < 0:
        tris, cols = tris[:, ::-1], [c[::-1] for c in cols]
    return Part(tris, np.broadcast_to(up, tris.shape).copy(), np.array(cols), solid=False, ao=0.2)


# ---- the hive --------------------------------------------------------------

HIVE = [(0.66, 0.2), (0.56, 0.52), (0.25, 0.9), (-0.15, 1.11), (-0.6, 1.14), (-1.0, 1.02), (-1.4, 0.79), (-1.75, 0.5), (-1.95, 0.24)]


def hive_radius(y):
    ys, rs = zip(*HIVE[::-1])
    return np.interp(y, ys, rs)


def hive():
    """
    A skep of coiled wax in four storeys, which is how it gets built.

    Each storey is its own mesh about its own middle so it can swell into
    place, and each is closed top and bottom, because until the next one
    arrives you can see its floor.
    """
    reseed(43)
    out = {}
    edge = [0.66, 0.02, -0.63, -1.28, -1.95]
    shades = [(0xE79A22, 0xFFD056), (0xEFA62B, 0xFFD962), (0xF3B238, 0xFFE070), (0xF6BE48, 0xFFE888)]
    whole = []
    sides = 36
    for i in range(4):
        top, base = edge[i], edge[i + 1]
        coils = 3 if i in (1, 2) else 3
        deep, light = rgb(shades[i][0]), rgb(shades[i][1])
        prof = [(0.0, top)]
        for k in range(coils):
            for t in (0.06, 0.28, 0.5, 0.72, 0.94):
                y = top + (base - top) * (k + t) / coils
                prof.append((hive_radius(y) + 0.075 * math.sin(t * math.pi) - 0.035, y))
        prof.append((0.0, base))

        def colour(p, n, c, top=top, base=base, deep=deep, light=light, coils=coils):
            k = ((p[:, 1] - top) / (base - top) * coils) % 1.0
            bulge = np.sin(np.clip(k, 0, 1) * math.pi)
            a = np.arctan2(p[:, 0], p[:, 2])
            # The twist of the rope each coil is made from.
            twist = 0.5 + 0.5 * np.sin(a * 18 + k * 4)
            flat = np.abs(n[:, 1]) > 0.97
            shade = mix(deep, light, ramp(bulge, 0.1, 0.9) * (0.65 + 0.35 * twist))
            return np.where(flat[:, None], deep * 0.8, shade)

        body = lathe(prof, sides, colour, outward=out_of((0, (top + base) / 2, 0)))
        extra = []
        if i in (0, 1):
            # Honey running over the coils.
            for a, length, w in ([(0.75, 0.7, 0.1), (2.2, 0.5, 0.085), (3.6, 0.8, 0.1), (5.3, 0.6, 0.09)] if i == 0 else [(1.5, 0.5, 0.075), (4.4, 0.55, 0.08)]):
                start = 0.42 if i == 0 else top - 0.02
                line = []
                for t, thick in ((0, 0.4), (0.3, 0.75), (0.6, 0.62), (0.88, 1.05), (1, 0.75)):
                    y = start - length * t
                    r = hive_radius(y) + 0.015
                    line.append((math.sin(a) * r, y, math.cos(a) * r, w * thick))
                extra.append(tube(line, 6, 8, lambda p, n, c: mix(rgb(0xE8820C), rgb(0xFFC83A), ramp(n[:, 1] + 0.3 * n[:, 2], -0.2, 0.8)), drop=True, ao=0.4))
        if i == 3:
            for a in (0.5, 1.9, 3.1, 4.4, 5.6):
                y = -1.62
                r = hive_radius(y)
                extra.append(tube([(math.sin(a) * r, y, math.cos(a) * r, 0.07), (math.sin(a) * r * 0.98, y - 0.3, math.cos(a) * r * 0.98, 0.05), (math.sin(a) * r * 0.97, y - 0.4, math.cos(a) * r * 0.97, 0.06)], 5, 5, 0xF5A81E, drop=True, ao=0.4))
        whole.append((i, body, extra))
    for i, body, extra in whole:
        near = [b for j, b, _ in whole if j != i]
        part = bake([body, extra], 0.4, 0.75, 0x6A2A00, blockers=near)
        # About its own middle: hive.position.y - 0.55 * i in world.ts.
        out[f"hive{i}"] = part.moved(offset=(0, 0.55 * i, 0))

    # The doorway: a rolled rim, a dark hall behind it and a step to land on.
    at = np.array([0, -0.7, 1.19])
    a = np.arange(24) / 24 * math.tau
    ring = lambda r, z: np.stack([np.cos(a) * r, np.sin(a) * r * 1.06, np.full(24, z)], 1) + at
    hall = sheet([ring(0, -0.0), ring(0.18, 0.01), ring(0.34, 0.035)], lambda p, n, c: mix(rgb(0x1E0E05), rgb(0x6B3A10), ramp(np.linalg.norm(p - at, axis=1), 0.12, 0.36)), True, outward=lambda p: np.broadcast_to([0, 0, 1.0], p.shape), ao=0, solid=False)
    loop = np.stack([np.cos(a) * 0.38, np.sin(a) * 0.4, np.full(24, 0.03)], 1) + at
    tb = np.arange(8) / 8 * math.tau
    d = unit(loop - at - [0, 0, 0.03])
    rim_pts = np.stack([loop + d * math.cos(t) * 0.085 + np.array([0, 0, math.sin(t) * 0.085]) for t in np.append(tb, 0)])
    rim_n = np.stack([d * math.cos(t) + np.array([0, 0, math.sin(t)]) for t in np.append(tb, 0)])
    rim = sheet(rim_pts, lambda p, n, c: mix(rgb(0xE8921C), rgb(0xFFE07A), ramp(n[:, 1] * 0.6 + n[:, 2] * 0.6, -0.2, 1)), True, rim_n, outward=lambda p: p - at - unit((p - at) * [1, 1, 0]) * 0.39)
    step = sculpt(ball((0, -1.2, 1.2), (0.44, 0.09, 0.32)), ((-0.6, -1.4, 0.7), (0.6, -1, 1.7)), 0.05, 150, lambda p, n, c: mix(rgb(0xD9821A), rgb(0xFFD768), ramp(n[:, 1], -0.3, 0.8)))
    out["hiveDoor"] = bake([hall, rim, step], 0.35, 0.7, 0x6A2A00)
    return out


# ---- the meadow ------------------------------------------------------------


def tree(kind):
    """Drawn by the dozen, mostly from far off: ~700 triangles, trunk and all."""
    reseed(50 + kind)
    trunk = tube([(0.1, -0.3, 0, 0.85), (0.05, 0.5, 0, 0.55), (-0.08, 2.2, 0.05, 0.4), (0.05, 4.6, 0, 0.3)], 8, 6, bark_colour)
    limbs = [tube([(-0.05, 2.7, 0.02, 0.2), (s * 0.8, 3.7, 0.3 * s, 0.12), (s * 1.2, 4.4, 0.4 * s, 0.07)], 5, 3, bark_colour) for s in (1, -1)]
    if kind == 0:
        blobs = [((0, 5.3, 0), 1.9), ((1.7, 4.6, 0.6), 1.2), ((-1.6, 4.7, 0.9), 1.25), ((0.3, 4.5, -1.75), 1.2), ((0.2, 4.4, 1.85), 1.15), ((-1.3, 5.6, -1.0), 1.1), ((1.2, 6.2, -0.7), 1.15), ((0.6, 6.4, 1.0), 1.15), ((-0.8, 6.7, 0.5), 1.1), ((0.1, 7.5, -0.1), 1.05)]
        pal, lo, hi = LEAF, 3.6, 8
    else:
        blobs = [((0, 4.4, 0), 1.5), ((1.1, 3.9, 0.6), 1.0), ((-1.1, 4.0, 0.5), 1.0), ((0.1, 3.9, -1.2), 1.0), ((0.8, 5.4, -0.4), 1.0), ((-0.6, 5.5, 0.6), 1.05), ((-0.4, 5.6, -0.8), 0.9), ((0.4, 6.7, 0.3), 0.95), ((-0.4, 7.0, -0.2), 0.85), ((0.1, 8.0, 0), 0.72)]
        pal, lo, hi = [rgb(0x2F7F52), rgb(0x4DA35A), rgb(0x92CF6A)], 3, 8.8
    field = melt([ball(c, (r, r * 0.88, r)) for c, r in blobs], 0.1)
    canopy = sculpt(field, ((-3.5, 2, -3.5), (3.5, 9.5, 3.5)), 0.14, 460, foliage(lo, hi, pal), symmetric=False, soft=0.06)
    tones = (0x5FAE45, 0x7DC04B, 0xA5D85E) if kind == 0 else (0x4DA35A, 0x6BB860, 0x92CF6A)
    return bake([trunk, limbs, canopy, leaves(canopy, 170, 0.6, tones, lift=0.3)], 1.6, 0.75, 0x1C2A3A)


def bush():
    """A unit or so across, about its own middle. The hedge is 120 of them."""
    reseed(61)
    field = melt([ball((0, -0.05, 0), (0.75, 0.7, 0.75))] + [ball((math.cos(a) * 0.62, 0.05 + 0.2 * math.sin(a * 3), math.sin(a) * 0.62), 0.46) for a in np.arange(5) / 5 * math.tau] + [ball((0.12, 0.5, 0.1), 0.45)], 0.05)
    body = sculpt(field, ((-1.3, -1, -1.3), (1.3, 1.3, 1.3)), 0.09, 150, foliage(-0.6, 0.9), symmetric=False, soft=0.04)
    return bake([body, leaves(body, 50, 0.3, (0x5FAE45, 0x7DC04B, 0xA5D85E), lift=0.3, where=lambda p, n: ramp(p[:, 1], -0.5, 0))], 0.8, 0.8, 0x1C2A3A)


def hedge():
    """
    One length of the Windy Woods' wall, 590 of them to a maze.

    Nothing may reach further out than 1.6 or higher than about 6: that is
    MAZE.bushRadius and bushHeight, and the corridor the bee is allowed to fly
    was measured against them.
    """
    reseed(63)
    lumps = [ball((0, y, 0), (r, r * 0.86, r)) for y, r in ((1.2, 1.42), (2.7, 1.36), (4.1, 1.16), (5.15, 0.8))]
    for y, r, n, turn in ((1.1, 0.95, 5, 0.0), (2.5, 0.92, 5, 0.6), (3.8, 0.78, 4, 0.2)):
        lumps += [ball((math.cos(turn + i / n * math.tau) * r, y, math.sin(turn + i / n * math.tau) * r), 0.62) for i in range(n)]
    field = melt(lumps, 0.12)
    pal = [rgb(0x3C7030), rgb(0x65A046), rgb(0xA2CC5C)]
    body = sculpt(field, ((-2, -0.4, -2), (2, 6.4, 2)), 0.14, 128, foliage(0.5, 5.8, pal), symmetric=False, soft=0.06)
    return bake([body, leaves(body, 26, 0.46, (0x65A046, 0x7FB650, 0xB2D666), lift=0.2)], 1.3, 0.8, 0x1C2A3A)


def maze_tree():
    """An autumn tree, bare to y = 8 so the chase camera can see beneath it."""
    reseed(64)
    trunk = tube([(0, -0.3, 0, 0.85), (0.05, 0.8, 0, 0.58), (-0.06, 4, 0.05, 0.46), (0, 8.6, 0, 0.38)], 6, 4, bark_colour)
    blobs = [((0, 8.3, 0), 1.9)] + [((math.cos(a) * 1.3, 8.0 + 0.3 * math.sin(a * 2), math.sin(a) * 1.3), 1.0) for a in np.arange(5) / 5 * math.tau]
    blobs += [((math.cos(a) * 0.8, 9.6, math.sin(a) * 0.8), 1.05) for a in np.arange(3) / 3 * math.tau + 0.5] + [((0, 10.6, 0), 0.95)]
    pal = [rgb(0x9C4826), rgb(0xD9752E), rgb(0xF6B34A)]
    field = melt([ball(c, (r, r * 0.82, r)) for c, r in blobs], 0.12)
    canopy = sculpt(field, ((-4, 5.5, -4), (4, 13, 4)), 0.2, 130, foliage(7, 11.5, pal), symmetric=False, soft=0.06)
    return bake([trunk, canopy, leaves(canopy, 26, 0.6, (0xD9752E, 0xEE9A3A, 0xF8C860), lift=0.25)], 1.6, 0.7, 0x3A1C2A)


def grass():
    """Four blades, both sides, lit as if they were the ground they stand on."""
    reseed(62)
    tris, cols = [], []
    dark, light = rgb(0x5FA548), rgb(0xB5E070)
    for a, h, lean, w in ((0.3, 0.55, 0.16, 0.05), (2.2, 0.42, 0.22, 0.045), (3.9, 0.48, 0.2, 0.05), (5.2, 0.34, 0.24, 0.04)):
        out = np.array([math.cos(a), 0, math.sin(a)])
        side = np.array([-out[2], 0, out[0]]) * w
        foot, knee, tip = out * 0.03, out * (0.03 + lean * 0.35) + [0, h * 0.55, 0], out * (0.03 + lean) + [0, h, 0]
        half = mix(dark, light, np.array(0.5))
        for t, c in (((foot - side, foot + side, knee + side * 0.7), (dark, dark, half)), ((foot - side, knee + side * 0.7, knee - side * 0.7), (dark, half, half)), ((knee - side * 0.7, knee + side * 0.7, tip), (half, half, light))):
            tris += [t, t[::-1]]
            cols += [c, c[::-1]]
    tris = np.array(tris)
    return Part(tris, np.broadcast_to([0, 1.0, 0], tris.shape).copy(), np.array(cols))


# ---- flowers ---------------------------------------------------------------


def petal(length, width, cup, curl, colour, rows=4, point=0.0, cols=3):
    """
    A petal standing up from the origin, its face towards +z.

    `cup` folds its sides forward, `curl` tips its end back. One sheet thick:
    the game draws flowers double-sided.
    """
    t = np.linspace(0, 1, rows)
    wide = width * np.sin(np.clip(t * (0.86 - point * 0.1) + 0.12, 0, 1) * math.pi) ** (0.7 + point)
    pts = []
    for ti, wi in zip(t, wide):
        bend = curl * ti * ti
        for u in np.linspace(-1, 1, cols):
            pts.append((u * wi, length * ti * math.cos(bend * 0.8), cup * wi * u * u - length * bend * ti * 0.7))
    return sheet(np.array(pts).reshape(rows, cols, 3), colour, ao=0.7)


def ring_of(part, n, radius, tilt, y=0.0, turn=0.0, scale=1.0, open_up=0.0):
    """
    `n` copies in a circle, each leaning out by `tilt`.

    `open_up` bends the normals skyward, so an open flower catches the light
    as one bright disc. Left to themselves the petals nearest the camera face
    away from it and a yellow flower comes out brown.
    """
    if part.nrm[..., 2].sum() > 0:
        part = Part(part.pos[:, ::-1], -part.nrm[:, ::-1], part.col[:, ::-1], ao=part.ao)
    out = []
    for i in range(n):
        a = i / n * math.tau + turn
        m = rot((0, 1, 0), a) @ rot((1, 0, 0), tilt)
        s = scale * kit.RNG.uniform(0.94, 1.06)
        one = part.moved(m, np.array([math.sin(a) * radius, y, math.cos(a) * radius]), s)
        one.nrm = unit(one.nrm + np.array([0, open_up, 0]))
        out.append(one)
    return out


def fade(lo, hi, length):
    return lambda p, n, c: mix(rgb(lo), rgb(hi), ramp(p[:, 1] / length, 0.05, 0.75))


def stem(height, seed):
    reseed(seed)
    green = lambda p, n, c: mix(rgb(0x3F8A3C), rgb(0x86C455), ramp(p[:, 1], 0, height))
    parts = [tube([(0, -0.05, 0, 0.05), (0.03, height * 0.5, 0.01, 0.036), (0, height, 0, 0.034)], 5, 4, green)]
    for a, h in ((0.6, 0.18), (2.8, 0.34), (4.9, 0.5)):
        leaf = petal(0.46, 0.1, 0.5, 0.7, fade(0x3F8A3C, 0x8FCB58, 0.46), 4, 0.5)
        m = rot((0, 1, 0), a) @ rot((1, 0, 0), 0.85)
        parts.append(leaf.moved(m, (0, height * h, 0)))
    return bake(parts, 0.3, 0.5, 0x1C2A3A)


def rose():
    reseed(71)
    leafy = lambda size, wide, cup, curl, deep: petal(size, wide, cup, curl, fade(deep, 0xFFFDFB, size), 5, -0.25, 5)
    parts = [
        ring_of(leafy(0.36, 0.2, 0.45, 0.55, 0xFFF1F5), 6, 0.05, 1.12, 0.0, open_up=1),
        ring_of(leafy(0.33, 0.19, 0.6, 0.3, 0xFFE9F0), 5, 0.05, 0.72, 0.03, 0.5, open_up=0.8),
        ring_of(leafy(0.3, 0.16, 0.8, 0.1, 0xFFDFE9), 4, 0.05, 0.38, 0.05, 0.2, open_up=0.6),
        ring_of(petal(0.27, 0.12, 1.0, -0.1, fade(0xFFBBD0, 0xFFF0F4, 0.27), 4, -0.2), 3, 0.045, 0.1, 0.07, open_up=0.6),
        globe((0, 0.02, 0), (0.08, 0.06, 0.08), 0x5FAE45, rings=3, sides=6),
    ]
    return bake(parts, 0.3, 0.25, 0xE8A8C0)


def sunflower():
    reseed(72)
    heart = lambda p, n, c: mix(rgb(0x5A3012), rgb(0xB5701E), ramp(np.hypot(p[:, 0], p[:, 2]), 0.17, 0.06))
    parts = [
        ring_of(petal(0.4, 0.105, 0.3, 0.35, fade(0xFFB81F, 0xFFE03A, 0.4), 4, 0.4), 11, 0.13, 1.3, 0.0, open_up=1.2),
        ring_of(petal(0.33, 0.095, 0.3, 0.2, fade(0xFFC021, 0xFFEE62, 0.33), 3, 0.4), 9, 0.12, 1.0, 0.03, 0.28, open_up=1.2),
        globe((0, 0.04, 0), (0.175, 0.09, 0.175), heart, rings=6, sides=12),
    ]
    a = np.arange(11) * 2.4
    for i, t in enumerate(a):
        r = 0.04 * math.sqrt(i + 0.5)
        parts.append(globe((math.cos(t) * r, 0.04 + 0.09 * math.sqrt(max(0, 1 - (r / 0.175) ** 2)), math.sin(t) * r), 0.016, 0xFFC23A, rings=2, sides=4, ao=0, solid=False))
    parts.append(globe((0, -0.01, 0), (0.13, 0.05, 0.13), 0x5FAE45, rings=3, sides=6))
    return bake(parts, 0.3, 0.35, 0xB86A08)


def tulip():
    reseed(73)
    parts = [
        ring_of(petal(0.52, 0.2, 0.75, -0.25, fade(0xFFB02E, 0xF2402A, 0.36), 5, 0.2, 5), 3, 0.05, 0.34, 0.0, open_up=0.4),
        ring_of(petal(0.55, 0.2, 0.75, -0.2, fade(0xFFC23A, 0xFF5E36, 0.38), 5, 0.2, 5), 3, 0.05, 0.24, 0.0, math.pi / 3, open_up=0.4),
        globe((0, 0.02, 0), (0.08, 0.06, 0.08), 0x5FAE45, rings=3, sides=6),
    ]
    for i in range(5):
        t = i / 5 * math.tau
        parts.append(globe((math.cos(t) * 0.05, 0.33, math.sin(t) * 0.05), (0.02, 0.045, 0.02), 0xFFE36A, rings=3, sides=4, ao=0))
    return bake(parts, 0.3, 0.45, 0x8A1A20)


# ---- the mountain ----------------------------------------------------------
#
# The ball rolls these up, so like the rabbit and the goat they are built about
# their middles at radius 1, standing at y = -0.92.


def pine_shape(foot, top, wide, tiers, points, sides, sag, needles=(0x1F5E40, 0x3D8F4C, 0x9AD06A)):
    """
    A pine: skirts of drooping boughs, one over the next.

    Each skirt is a cone with a sawtooth hem, every other point pulled in and
    up, which is what makes it needles rather than a lampshade. `sag` is how
    far out along a bough it gets an extra ring to droop with.
    """
    tall = top - foot
    dark, mid, light = map(rgb, needles)
    parts = [tube([(0, foot - 0.03 * tall, 0, wide * 0.24), (0, foot + 0.1 * tall, 0, wide * 0.17), (0, foot + 0.4 * tall, 0, wide * 0.12)], sides, 3, bark_colour)]
    n = points * 2
    for i in range(tiers):
        k = i / tiers
        peak = foot + tall * (0.5 + 0.5 * (i + 1) / tiers)
        hem = foot + tall * (0.17 + 0.62 * k)
        r = wide * (1 - 0.74 * k)
        a = (np.arange(n) + i * 0.7) / n * math.tau
        out = np.arange(n) % 2 == 0
        jig = kit.RNG.uniform(0.92, 1.08, n)
        rim = np.where(out, 1.0, 0.76) * r * jig
        low = hem + np.where(out, -0.035, 0.045) * tall
        ring = lambda rr, y: np.stack([np.cos(a) * rr, np.broadcast_to(y, a.shape), np.sin(a) * rr], 1)
        # The slope sags on its way out, as a loaded bough does.
        rings = [ring(0.0, peak)]
        for t in sag:
            rings.append(ring(rim * t, peak + (hem - peak) * (t ** 0.8)))
        rings.append(ring(rim, low))
        tone = lambda p, n_, c, r=r: mix(mix(dark, mid, ramp(np.hypot(p[:, 0], p[:, 2]) / r, 0.1, 0.7)), light, ramp(np.hypot(p[:, 0], p[:, 2]) / r, 0.72, 1.0) * 0.75)
        middle = np.array([0, hem - 0.2 * tall, 0])
        parts.append(sheet(rings, tone, True, outward=out_of(middle)))
        parts.append(sheet([ring(rim, low), ring(0.0, hem + 0.06 * tall)], 0x1D4F3A, True, outward=lambda p: np.broadcast_to([0, -1.0, 0], p.shape)))
    return parts


def pines():
    """
    One to roll over; and for the distance, where there are a hundred of them,
    a light one and the same under snow. Those two stand on 0 and are 1 tall.
    """
    reseed(91)
    near = pine_shape(-0.92, 1.45, 0.86, 5, 9, 7, (0.42, 0.75))
    reseed(92)
    far = pine_shape(0.0, 1.0, 0.3, 3, 5, 4, ())
    reseed(92)
    # The snow lies on the ends of the boughs and slides off the peak.
    snow = pine_shape(0.0, 1.0, 0.3, 3, 5, 4, (0.45,), (0x4F9A78, 0xE4F1F6, 0xFFFFFF))
    return {
        "pineSnow": bake(snow, 0.25, 0.5, 0x4A6A8A),
        "pine": bake(near, 0.6, 0.6, 0x1C2A3A),
        "pineFar": bake(far, 0.25, 0.6, 0x1C2A3A),
    }


def bucket():
    """Staves, two hoops and a rope handle, heaped with glowing moss."""
    reseed(93)
    staves, per = 12, 3
    n = staves * per
    a = np.arange(n) / n * math.tau
    # A groove where one stave meets the next.
    dip = np.where(np.arange(n) % per == 0, 0.955, 1.0)
    ring = lambda r, y: np.stack([np.cos(a) * r, np.full(n, y), np.sin(a) * r], 1)
    tint = kit.RNG.uniform(0, 1, staves)
    pale, brown = rgb(0xD9A066), rgb(0xA2683A)

    def wood(p, nn, c):
        turn = np.arctan2(c[:, 2], c[:, 0]) % math.tau
        stave = np.minimum((turn / math.tau * staves).astype(int), staves - 1)
        grain = 0.5 + 0.5 * np.sin(p[:, 1] * 9 + stave * 2.1 + 3 * noise(p, 2))
        return mix(brown, pale, 0.25 + 0.5 * tint[stave] + 0.25 * grain)

    parts = [
        sheet([ring(0.0, -0.92), ring(0.5, -0.92), ring(0.53 * dip, -0.88), ring(0.62 * dip, -0.3), ring(0.71 * dip, 0.26), ring(0.68, 0.3), ring(0.61, 0.28), ring(0.58, 0.0)], wood, True, outward="closed"),
    ]
    iron = lambda p, nn, c: mix(rgb(0x56626E), rgb(0xB9C6D0), ramp(nn[:, 1], 0.0, 0.9))
    for y, r in ((-0.68, 0.575), (0.08, 0.695)):
        parts.append(lathe([(r - 0.03, y - 0.07), (r + 0.015, y - 0.06), (r + 0.03, y + 0.06), (r - 0.015, y + 0.075)], 24, iron, outward=out_of((0, y, 0))))
    # Moss spilling over the lip, not level with it: see rollItems.ts.
    lumps = melt(
        [ball((0, 0.36, 0), (0.56, 0.36, 0.56)), ball((0.36, 0.42, 0.16), (0.32, 0.28, 0.32)), ball((-0.32, 0.44, -0.2), (0.32, 0.3, 0.32)), ball((-0.1, 0.6, 0.18), 0.27), ball((0.58, 0.27, 0.3), (0.2, 0.17, 0.2)), ball((-0.42, 0.28, 0.5), (0.2, 0.18, 0.2))],
        0.1,
    )
    glow = lambda p, nn, c: mix(mix(rgb(0x5DB53A), rgb(0x9BE85A), ramp(nn[:, 1] + 0.3 * noise(p, 4), -0.5, 0.5)), rgb(0xE2FF9A), ramp(nn[:, 1] + 0.4 * noise(p, 5, 3), 0.6, 1.2))
    moss = sculpt(lumps, ((-1, -0.1, -1), (1, 1, 1)), 0.06, 300, glow, symmetric=False)
    parts += [moss, fur(moss, 90, 0.11, 0.04, (0, 1, 0), stand=0.8, tip=0.45, wild=0.5, where=lambda p, nn: ramp(nn[:, 1], -0.2, 0.3))]
    rope = lambda p, nn, c: mix(rgb(0xB98A4A), rgb(0xF0D49A), 0.5 + 0.5 * np.sin((p[:, 0] + p[:, 1]) * 40))
    parts.append(tube([(-0.7, 0.16, 0, 0.045), (-0.68, 0.62, -0.06, 0.045), (-0.36, 1.02, -0.12, 0.045), (0.0, 1.14, -0.14, 0.045), (0.36, 1.02, -0.12, 0.045), (0.68, 0.62, -0.06, 0.045), (0.7, 0.16, 0, 0.045)], 6, 17, rope))
    parts += [globe((s * 0.72, 0.17, 0), 0.085, iron, rings=4, sides=7) for s in (1, -1)]
    return bake(parts, 0.4, 0.65, 0x3A1C14)


def both_sides(part):
    """
    The part and its back, lit as the front.

    Petals are one sheet thick. In the meadow a double-sided material shows the
    back of them; here they share a mesh, and so a material, with things that
    have no back to show.
    """
    back = Part(part.pos[:, ::-1], part.nrm[:, ::-1], part.col[:, ::-1], part.root[:, ::-1], part.up[:, ::-1], solid=False, ao=part.ao)
    return [part, back]


def mountain_flower():
    """Big and pink with a gold heart: foot at 0, 2.2 tall, 1.4 out to a petal."""
    reseed(94)
    green = lambda p, n, c: mix(rgb(0x3F8A3C), rgb(0x8FCB58), ramp(p[:, 1], 0, 1.6))
    parts = [tube([(0, -0.1, 0, 0.17), (0.07, 0.7, 0.02, 0.11), (0, 1.6, 0, 0.12)], 7, 5, green)]
    for a, h, size in ((0.5, 0.1, 1.05), (2.7, 0.2, 0.95), (4.6, 0.32, 0.85)):
        leaf = petal(size, 0.24, 0.5, 0.7, fade(0x3F8A3C, 0xA2D964, size), 4, 0.4)
        leaf = leaf.moved(rot((0, 1, 0), a) @ rot((1, 0, 0), 0.95), (0, h, 0))
        leaf.nrm = unit(leaf.pos * [0.5, 0, 0.5] + np.array([0, 1.0, 0]))
        parts += both_sides(leaf)
    rows = [
        (petal(1.2, 0.42, 0.35, 0.3, fade(0xF2508E, 0xFFA6CA, 1.2), 5, 0.0), 8, 0.2, 1.3, 1.58, 0.0),
        (petal(0.95, 0.35, 0.45, 0.1, fade(0xFF6CA4, 0xFFCDE1, 0.95), 4, 0.0), 7, 0.18, 0.95, 1.66, 0.4),
        (petal(0.62, 0.23, 0.6, -0.1, fade(0xFF8AB6, 0xFFE8F1, 0.62), 4, 0.0), 6, 0.16, 0.6, 1.72, 0.1),
    ]
    for one, n, r, tilt, y, turn in rows:
        for p in ring_of(one, n, r, tilt, y, turn, open_up=3):
            parts += both_sides(p)
    gold = lambda p, n, c: mix(rgb(0xF09A1A), rgb(0xFFE75A), ramp(n[:, 1], -0.2, 0.9))
    parts.append(globe((0, 1.78, 0), (0.33, 0.2, 0.33), gold, rings=5, sides=12))
    for i in range(16):
        t, r = i * 2.4, 0.075 * math.sqrt(i + 0.4)
        y = 1.78 + 0.2 * math.sqrt(max(0, 1 - (r / 0.33) ** 2))
        parts.append(globe((math.cos(t) * r, y, math.sin(t) * r), 0.045, 0xFFF3A0, rings=3, sides=5, ao=0.3, solid=False))
    parts.append(globe((0, 1.55, 0), (0.26, 0.16, 0.26), 0x5FAE45, rings=4, sides=8))
    return bake(parts, 0.5, 0.2, 0xC83A7A)


# ---- honey, and the royal chamber ------------------------------------------


def pollen():
    """
    What she carries to the babies: a cup of comb, heaped with pollen.

    `pollenCup` is wax. `pollenHeap` is painted in greys, because the game
    tints it whichever of the three colours it is.
    """
    reseed(95)
    # A hexagon with its corners taken off, 24 round.
    a = np.arange(24) / 24 * math.tau
    t = a % (math.pi / 3) - math.pi / 6
    six = np.minimum(1.0 / np.cos(t), 1.1)
    ring = lambda r, y: np.stack([np.sin(a) * r * six, np.full(24, y), np.cos(a) * r * six], 1)
    wax = lambda p, n, c: mix(mix(rgb(0xC9781A), rgb(0xF6B53A), ramp(p[:, 1], -0.3, 0.05)), rgb(0xFFE79A), ramp(n[:, 1], 0.4, 0.95))
    cup = [
        sheet([ring(0.0, -0.3), ring(0.3, -0.29), ring(0.42, -0.2), ring(0.52, 0.0), ring(0.56, 0.08), ring(0.54, 0.125), ring(0.49, 0.12)], wax, True, outward="closed"),
        sheet([ring(0.49, 0.12), ring(0.45, 0.0), ring(0.0, -0.02)], 0xB56E1C, True, outward=lambda p: [0, 0.5, 0] - p),
    ]
    # Honey caught on its way down two of the sides.
    for turn, long in ((0.9, 0.22), (3.4, 0.3), (5.3, 0.18)):
        x, z = math.sin(turn), math.cos(turn)
        cup.append(tube([(x * 0.55, 0.1, z * 0.55, 0.05), (x * 0.55, 0.0, z * 0.55, 0.045), (x * (0.5 - long * 0.2), 0.05 - long, z * (0.5 - long * 0.2), 0.055)], 6, 5, 0xFFB52B, drop=True, ao=0.3))
    grey = lambda k: (int(255 * k) << 16) | (int(255 * k) << 8) | int(255 * k)
    mound = ball((0, 0.06, 0), (0.47, 0.27, 0.47))
    base = sculpt(mound, ((-0.6, -0.1, -0.6), (0.6, 0.5, 0.6)), 0.06, 120, grey(0.72), symmetric=False)
    pos, nrm, _ = scatter(base, 44, lambda p, n: ramp(n[:, 1], -0.1, 0.25))
    heap = [base]
    for p, n in zip(pos, nrm):
        size = kit.RNG.uniform(0.075, 0.115)
        shade = kit.RNG.uniform(0.86, 1.0)
        heap.append(globe(p + n * size * 0.35, size, lambda q, m, c, shade=shade: mix(rgb(0xD0D0D0), rgb(0xFFFFFF), ramp(m[:, 1], -0.6, 0.5)) * shade, n, 4, 7))
    return {
        "pollenCup": bake(cup, 0.3, 0.6, 0x6A2A00, blockers=heap),
        "pollenHeap": bake(heap, 0.16, 0.35, 0xA0A0A0),
    }


def jar():
    """
    One unit tall as honeyJar.ts measures it: body from -0.47, cork to 0.7.
    """
    glow = lambda p, n, c: mix(mix(rgb(0xE07F0A), rgb(0xFFBE35), ramp(p[:, 1], -0.45, 0.3)), rgb(0xFFE9A0), ramp(-n[:, 0] * 0.8 + n[:, 2] * 0.5, 0.82, 0.94) * 0.8)
    body = lathe([(0, -0.47), (0.3, -0.47), (0.385, -0.42), (0.42, -0.28), (0.425, 0.1), (0.4, 0.25), (0.31, 0.36), (0.29, 0.38)], 24, glow, outward=out_of((0, 0, 0)))
    neck = lathe([(0.29, 0.37), (0.325, 0.385), (0.325, 0.43), (0.29, 0.445)], 24, 0xFFF0C0, outward=out_of((0, 0.4, 0)))
    # A gingham cloth over the top, tied round and crimped at the hem.
    n = 32
    a = np.arange(n) / n * math.tau
    crimp = np.cos(a * 8)
    ring = lambda r, y: np.stack([np.sin(a) * r, np.broadcast_to(y, a.shape), np.cos(a) * r], 1)
    check = lambda p, n_, c: np.where((((np.floor(p[:, 0] / 0.09) + np.floor(p[:, 2] / 0.09)) % 2) == 0)[:, None], rgb(0xE84B4B), rgb(0xFFF6EC))
    cloth = sheet([ring(0, 0.66), ring(0.18, 0.655), ring(0.29, 0.61), ring(0.325, 0.52), ring(0.31, 0.47), ring(0.4 + crimp * 0.035, 0.37 - crimp * 0.015)], check, True, outward=out_of((0, 0.3, 0)))
    string = lathe([(0.315, 0.455), (0.345, 0.475), (0.335, 0.505), (0.315, 0.51)], 16, 0xFFD23F, outward=out_of((0, 0.48, 0)))
    # The label wraps the front half only.
    b = np.linspace(-0.95, 0.95, 11)
    strip = lambda r, y: np.stack([np.sin(b) * r, np.full(11, y), np.cos(b) * r], 1)
    label = sheet([strip(0.434, -0.27), strip(0.436, -0.05), strip(0.437, 0.13)], 0xFFF8EA, outward=out_of((0, -0.05, 0)))
    parts = [body, neck, cloth, string, label]
    hexes = [(0, 0), (0.105, 0.06), (-0.105, 0.06), (0, 0.12), (0.105, -0.06), (-0.105, -0.06), (0, -0.12)]
    for i, (x, y) in enumerate(hexes):
        h = np.arange(6) / 6 * math.tau
        rim = np.stack([(x + np.cos(h) * 0.056) / 0.445, y - 0.07 + np.sin(h) * 0.056], 1)
        pts = np.stack([np.sin(rim[:, 0]) * 0.443, rim[:, 1], np.cos(rim[:, 0]) * 0.443], 1)
        mid = np.array([math.sin(x / 0.445) * 0.446, y - 0.07, math.cos(x / 0.445) * 0.446])
        parts.append(sheet([np.repeat(mid[None], 6, 0), pts], 0xF29A16 if i else 0xFFC72E, True, outward=out_of((0, -0.05, 0)), ao=0))
    return bake(parts, 0.4, 0.55, 0x7A2A00)


def comb_cell():
    """
    One cell of the dome's honeycomb, opening towards +z, in white.

    White because the game tints each instance: honey, empty wax or the pollen
    in it. Only light and shade is painted here, in greys.
    """
    a = np.arange(6) / 6 * math.tau + math.pi / 6
    ring = lambda r, z: np.stack([np.cos(a) * r, np.sin(a) * r, np.full(6, z)], 1)
    w = lambda k: (int(255 * k) << 16) | (int(255 * k) << 8) | int(255 * k)
    fwd = lambda p: p - [0, 0, -1.0]
    # No outside: every one is sunk in the wall with its neighbours round it.
    parts = [
        sheet([ring(1.06, 0.2), ring(0.86, 0.25)], w(1.0), True, outward=fwd),
        sheet([ring(0.86, 0.25), ring(0.76, 0.0)], w(0.5), True, outward=lambda p: -p * [1, 1, 0] + [0, 0, 0.3]),
    ]
    # Honey, domed a little in the cup.
    parts.append(sheet([ring(0, 0.08), ring(0.76, 0.0)], lambda p, n, c: mix(rgb(0xFFFFFF), rgb(0xB8B8B8), ramp(np.hypot(p[:, 0], p[:, 1]), 0.0, 0.76)), True, outward=fwd))
    return join(parts)


def chamber():
    """The queen's dais and a baby's perch, in wax."""
    reseed(81)
    wax, deep, pale = rgb(0xF0B245), rgb(0xB56E1C), rgb(0xFFDF8A)
    tone = lambda p, n, c: mix(mix(deep, wax, ramp(n[:, 1], -0.4, 0.5)), pale, ramp(n[:, 1], 0.7, 1) * 0.75)
    parts = []
    hexa = lambda r, y: np.stack([np.sin(np.arange(24) / 24 * math.tau) * r * R6, np.full(24, y), np.cos(np.arange(24) / 24 * math.tau) * r * R6], 1)
    # A hexagon with its corners taken off.
    t = (np.arange(24) / 24 * math.tau) % (math.pi / 3) - math.pi / 6
    R6 = np.minimum(1.0 / np.cos(t), 1.09)
    for r, y0, y1 in ((3.35, 0.0, 0.42), (2.65, 0.4, 0.82), (1.95, 0.8, 1.32)):
        parts.append(sheet([hexa(r + 0.14, y0), hexa(r + 0.1, y1 - 0.14), hexa(r + 0.02, y1 - 0.03), hexa(r - 0.1, y1), hexa(0, y1)], tone, True, outward=out_of((0, (y0 + y1) / 2 - 0.3, 0))))
        for i in range(12):
            a = (i + 0.5) / 12 * math.tau
            t1 = a % (math.pi / 3) - math.pi / 6
            k = (r + 0.06) * min(1.0 / math.cos(t1), 1.09)
            drop = 0.18 + 0.14 * ((i * 7) % 5) / 5
            x, z = math.sin(a) * k, math.cos(a) * k
            parts.append(tube([(x * 0.98, y1 - 0.02, z * 0.98, 0.09), (x * 1.02, y1 - 0.1, z * 1.02, 0.08), (x * 1.03, y1 - drop, z * 1.03, 0.09)], 5, 5, 0xFFB52B, drop=True, ao=0.4))
    velvet = lambda p, n, c: mix(rgb(0x9A1F4F), rgb(0xF2608F), ramp(n[:, 1] + 0.1 * noise(p, 3), 0, 1))
    pad = swell(ball((0, 1.46, 0), (1.28, 0.42, 1.28)), lambda p: 0.05 * np.cos(np.arctan2(p[:, 2], p[:, 0]) * 8) * ramp(np.hypot(p[:, 0], p[:, 2]), 0.3, 1.1))
    parts.append(sculpt(pad, ((-1.6, 0.9, -1.6), (1.6, 2.1, 1.6)), 0.1, 420, velvet, symmetric=False))
    for i in range(8):
        a = (i + 0.5) / 8 * math.tau
        parts.append(globe((math.cos(a) * 1.3, 1.44, math.sin(a) * 1.3), 0.1, 0xFFD85A, rings=4, sides=7))
    dais = bake(parts, 0.9, 0.7, 0x5A1E08)

    # Origin at the top of the perch; the column runs down from it.
    top = [(0, 0.0), (0.62, 0.0), (0.82, 0.05), (0.93, 0.0), (0.93, -0.12), (0.7, -0.36), (0.36, -0.62), (0.26, -1.0), (0.27, -1.4), (0.42, -1.75), (0.66, -1.95), (0.7, -2.05)]
    drip = [tube([(math.sin(a) * 0.9, -0.02, math.cos(a) * 0.9, 0.07), (math.sin(a) * 0.93, -0.16, math.cos(a) * 0.93, 0.06), (math.sin(a) * 0.93, -0.16 - d, math.cos(a) * 0.93, 0.07)], 5, 5, 0xFFB52B, drop=True, ao=0.4) for a, d in ((0.4, 0.2), (1.7, 0.12), (2.9, 0.24), (4.3, 0.15), (5.4, 0.2))]
    perch = bake([lathe(top, 16, tone, outward="closed"), drip], 0.7, 0.7, 0x5A1E08)
    return {"dais": dais, "perch": perch}


def build():
    return {
        "beeTree": bee_tree(),
        **hive(),
        "treeRound": tree(0),
        "treeTall": tree(1),
        "bush": bush(),
        "hedge": hedge(),
        "mazeTree": maze_tree(),
        "grass": grass(),
        "stemWhite": stem(1.05, 91),
        "stemYellow": stem(0.82, 92),
        "stemOrange": stem(0.95, 93),
        "headWhite": rose(),
        "headYellow": sunflower(),
        "headOrange": tulip(),
        "jar": jar(),
        "combCell": comb_cell(),
        **chamber(),
        **pollen(),
        **pines(),
        "bucket": bucket(),
        "mountainFlower": mountain_flower(),
    }
