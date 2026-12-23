"""
Everyone with a face: the bee, the queen, the babies, the wasp, the bear and
the ants.

The sizes and the places things attach - where the wings hinge, how far the
hips are off the ground - match bee/src/render/geometry, which animates them.
"""

import math

import numpy as np

from kit import (
    Part, ball, chain, curve, eye, fur, globe, gradient, join, lathe, limb, melt,
    mirror, mix, noise, ramp, reseed, rgb, sculpt, sheet, snap, swell, tube,
    unit, bake,
)

GOLD, HONEY, CREAM = rgb(0xFFC72E), rgb(0xF29A16), rgb(0xFFEDB8)
COCOA, COCOA_SOFT = rgb(0x4A2B1A), rgb(0x6B4128)


def patch(field, centre, look, radius, colour, edge=None, proud=0.006, sides=12):
    """A soft disc laid on a surface: a blush, a paw pad. Fades to `edge`."""
    look = unit(look)
    side = unit(np.cross([0, 1, 0], look))
    up = np.cross(look, side)
    rx, ry = np.broadcast_to(np.asarray(radius, float), (2,))
    a = np.arange(sides) / sides * math.tau
    rings = [
        np.asarray(centre) + (np.cos(a)[:, None] * side * rx + np.sin(a)[:, None] * up * ry) * k
        for k in (0.0, 0.55, 1.0)
    ]
    pts = snap(field, np.concatenate(rings), 6)
    nrm = unit(gradient(field, pts, 0.01))
    pts = pts + nrm * proud
    pts[sides * 2 :] -= nrm[sides * 2 :] * proud * 1.6
    part = sheet(
        pts.reshape(3, sides, 3), colour, True, nrm, outward=lambda p: np.broadcast_to(look, p.shape), ao=0.5, solid=False
    )
    if edge is not None:
        away = np.linalg.norm(part.pos - pts[0], axis=-1) / max(rx, ry)
        part.col[..., :3] = mix(part.col[..., :3], rgb(edge), ramp(away, 0.45, 0.95))
    return part


def line_on(field, points, radius, colour, n=9, sides=4):
    """A drawn line - a smile, a brow - following the surface."""
    pts = np.asarray(points, float)
    line = snap(field, curve(pts, n), 6)
    r = radius * np.sin(np.linspace(0.35, math.pi - 0.35, n)) ** 0.5
    return tube(np.concatenate([line, r[:, None]], 1), sides, n, colour, ao=0.2, solid=False)


# ---- wings -----------------------------------------------------------------


def wing(outline, veins, membrane, rim, alpha):
    """
    One flat wing: a see-through membrane with veins and a rim you can see.

    `outline` is control points round the edge starting and ending at the
    hinge. Alpha lives in the vertices, so veins and membrane are one mesh.
    """
    edge = curve([(x, 0, z) for x, z in outline], 26)
    mid = edge.mean(0)
    mid[0] *= 0.9
    up = np.array([0, 1.0, 0])

    def flat(tris, colour, a):
        tris = np.asarray(tris, float)
        col = np.concatenate(
            [np.broadcast_to(rgb(colour), tris.shape), np.full((*tris.shape[:2], 1), a)], -1
        )
        return Part(tris, np.broadcast_to(up, tris.shape).copy(), col, ao=0, solid=False)

    def ribbon(line, w0, w1, lift):
        t = unit(np.gradient(line, axis=0))
        side = np.cross(t, up) * np.linspace(w0, w1, len(line))[:, None]
        a, b = line - side, line + side
        a, b = a + up * lift, b + up * lift
        tris = []
        for i in range(len(line) - 1):
            tris += [(a[i], b[i], b[i + 1]), (a[i], b[i + 1], a[i + 1])]
        return tris

    # A shallow dish, so it catches the light as it beats.
    dish = mid + up * 0.035
    fan = flat([(dish, edge[i], edge[i + 1]) for i in range(len(edge) - 1)], membrane, alpha)
    fan.col[:, 0, 3] *= 0.55
    parts = [fan, flat(ribbon(edge, 0.016, 0.016, 0.002), rim, 0.85)]
    for v in veins:
        line = curve([(x, 0, z) for x, z in v], 6)
        parts.append(flat(ribbon(line, 0.013, 0.005, 0.02), rim, 0.7))
    return parts


def bee_wing():
    fore = wing(
        [(0, 0.03), (0.3, 0.2), (0.75, 0.27), (1.04, 0.12), (0.98, -0.1), (0.62, -0.17), (0.25, -0.09), (0, -0.02)],
        [[(0.04, 0.02), (0.5, 0.12), (0.93, 0.13)], [(0.04, 0), (0.5, 0), (0.93, -0.04)], [(0.45, 0.1), (0.55, -0.02), (0.56, -0.13)]],
        0xDDF3FF, 0x8FB7D6, 0.5,
    )
    hind = wing(
        [(0.02, -0.04), (0.3, -0.12), (0.62, -0.24), (0.66, -0.42), (0.44, -0.47), (0.2, -0.3), (0.02, -0.08)],
        [[(0.05, -0.07), (0.32, -0.23), (0.55, -0.37)]],
        0xDDF3FF, 0x8FB7D6, 0.5,
    )
    return join([fore, hind])


def baby_wing():
    return join(
        wing(
            [(0, 0.03), (0.16, 0.13), (0.36, 0.13), (0.46, 0), (0.34, -0.12), (0.14, -0.1), (0, -0.02)],
            [[(0.03, 0), (0.2, 0.03), (0.38, 0.03)]],
            0xEAF7FF, 0x9CC3DD, 0.55,
        )
    )


def wasp_wing():
    fore = wing(
        [(0, 0.03), (0.35, 0.12), (0.95, 0.02), (1.36, -0.26), (1.26, -0.42), (0.8, -0.3), (0.3, -0.12), (0, -0.03)],
        [[(0.04, 0), (0.6, 0.0), (1.2, -0.28)], [(0.04, -0.02), (0.6, -0.12), (1.1, -0.34)], [(0.62, 0.05), (0.66, -0.12), (0.72, -0.25)]],
        0xE8B468, 0x4A2A12, 0.42,
    )
    hind = wing(
        [(0.02, -0.05), (0.35, -0.2), (0.78, -0.48), (0.74, -0.62), (0.46, -0.52), (0.16, -0.26), (0.02, -0.09)],
        [[(0.05, -0.08), (0.36, -0.31), (0.66, -0.52)]],
        0xE8B468, 0x4A2A12, 0.42,
    )
    return join([fore, hind])


def crown():
    """Gold band, five points, five jewels: worn by the bee and the queen."""
    n = 40
    a = np.arange(n) / n * math.tau
    peak = (0.5 + 0.5 * np.cos(a * 5)) ** 1.6
    ring = lambda r, y: np.stack([np.sin(a) * r, np.broadcast_to(y, a.shape), np.cos(a) * r], 1)
    top = 0.03 + peak * 0.16
    flare = 0.205 + peak * 0.03
    gold = lambda p, _n, _c: mix(rgb(0xE8951A), rgb(0xFFE169), ramp(p[:, 1], -0.05, 0.16))
    wall = sheet(
        [ring(0.2, -0.05), ring(0.222, -0.045), ring(0.222, -0.005), ring(0.206, 0.005), ring(flare, top), ring(flare - 0.022, top - 0.004), ring(0.18, -0.05)],
        gold, True, ao=0.6,
    )
    fn = np.cross(wall.pos[:, 1] - wall.pos[:, 0], wall.pos[:, 2] - wall.pos[:, 0])
    if (fn[:80] * wall.pos[:80].mean(1) * [1, 0, 1]).sum() < 0:
        wall = Part(wall.pos[:, ::-1], -wall.nrm[:, ::-1], wall.col[:, ::-1], ao=0.6)
    parts = [wall]
    for i in range(5):
        t = i / 5 * math.tau
        d = np.array([math.sin(t), 0, math.cos(t)])
        parts.append(globe(d * 0.232 + [0, 0.2, 0], 0.036, 0xFF4F86, rings=4, sides=8, ao=0))
        u = t + math.pi / 5
        e = np.array([math.sin(u), 0, math.cos(u)])
        parts.append(globe(e * 0.222 + [0, -0.024, 0], 0.024, 0x58C9FF, e, 3, 6, ao=0))
    return bake(parts, 0.2, 0.5, 0x7A3A00)


# ---- the bee and the queen -------------------------------------------------


def bee(queen=False):
    """Body runs -1.25..0.8 along z. Crown sits at (0, 0.3, 0.46)."""
    reseed(3 if queen else 1)
    gold = rgb(0xFFB52B) if queen else GOLD
    deep = rgb(0xE07C12) if queen else HONEY
    dark = rgb(0x5A2438) if queen else COCOA
    ruff = 0xFFF6E0 if queen else 0xFFE79A

    tail = -1.42 if queen else -1.16
    long = 1.25 if queen else 1.0
    edges = [-0.27, -0.41, -0.55, -0.69, -0.83, -0.96]
    edges = [-0.27 + (z + 0.27) * long for z in edges]

    abdomen = melt(
        [
            ball((0, -0.03, -0.27 - 0.24 * long), (0.385, 0.37, 0.4 * long)),
            ball((0, -0.06, -0.27 - 0.5 * long), (0.28, 0.27, 0.36 * long)),
            ball((0, -0.09, -0.27 - 0.74 * long), (0.13, 0.125, 0.17)),
        ],
        0.16,
    )
    # Plump segments: the surface pinches in where one stripe meets the next.
    abdomen = swell(
        abdomen,
        lambda p: 0.022 * np.abs(np.sin((p[:, 2] + 0.27) / (0.14 * long) * math.pi)) ** 0.7
        * ramp(p[:, 2], -0.1, -0.3) - 0.008,
    )

    def abdomen_colour(p, n, c):
        band = np.zeros(len(p), bool)
        for i in range(0, len(edges), 2):
            band |= (c[:, 2] < edges[i]) & (c[:, 2] > edges[i + 1])
        tip = c[:, 2] < edges[-1] - 0.09
        fur_ = mix(gold, deep, ramp(p[:, 2], -0.2, tail) * 0.8)
        fur_ = mix(fur_, CREAM, ramp(n[:, 1], -0.2, -0.95) * 0.6)
        stripe = mix(dark, dark * 1.45, ramp(n[:, 1], 0.2, 1))
        return np.where((band | tip)[:, None], stripe, fur_)

    cuts = [((0, 0, z), (0, 0, 1)) for z in [*edges, edges[-1] - 0.09]]
    box = ((-0.5, -0.55, tail - 0.1), (0.5, 0.5, 0.1))
    belly = sculpt(abdomen, box, 0.035, 900, abdomen_colour, cuts)

    thorax_f = melt([ball((0, 0.02, 0.05), (0.335, 0.32, 0.31)), ball((0, 0.02, 0.24), (0.27, 0.26, 0.2))], 0.1)
    thorax = sculpt(
        thorax_f, ((-0.5, -0.5, -0.4), (0.5, 0.5, 0.6)), 0.04, 260,
        lambda p, n, c: mix(mix(gold, rgb(0xFFDD70), ramp(p[:, 2], -0.1, 0.3)), CREAM, ramp(n[:, 1], 0, -0.9)),
    )

    head_f = melt(
        [
            ball((0, 0.06, 0.5), (0.3, 0.275, 0.26)),
            mirror(ball((0.14, -0.02, 0.6), (0.14, 0.12, 0.13))),
        ],
        0.1,
    )

    def head_colour(p, n, c):
        face = ramp(p[:, 2] - 0.35 * np.abs(p[:, 0]) - 0.45 * (p[:, 1] - 0.05), 0.5, 0.62)
        return mix(mix(deep, gold, ramp(p[:, 1], -0.2, 0.15)), rgb(0xFFF0C4), face)

    head = sculpt(head_f, ((-0.45, -0.35, 0.1), (0.45, 0.45, 0.9)), 0.035, 520, head_colour)

    parts = [belly, thorax, head]
    # The coat: a deep ruff round the neck, shorter down the back.
    parts += [
        fur(thorax, 200, 0.17 if queen else 0.14, 0.05, tint=ruff, tip=0.45, stand=0.7 if queen else 0.55,
            where=lambda p, n: ramp(p[:, 2], 0.0, 0.12)),
        fur(thorax, 110, 0.13, 0.05, where=lambda p, n: ramp(p[:, 2], 0.12, 0.0) * ramp(p[:, 2], -0.3, -0.2)),
        fur(belly, 210, 0.1, 0.036, tip=0.12, stand=0.3,
            where=lambda p, n: ramp(p[:, 2], -0.2, -0.3) * ramp(p[:, 2], tail, tail + 0.3)),
        fur(head, 60, 0.09, 0.034, (0, 0.2, -0.6), where=lambda p, n: ramp(p[:, 2], 0.62, 0.5) * ramp(p[:, 1], 0, 0.15)),
    ]

    # Sting.
    parts.append(tube([(0, -0.1, tail + 0.12, 0.05), (0, -0.12, tail, 0.03), (0, -0.13, tail - 0.1, 0.003)], 6, 4, lambda p, n, c: np.broadcast_to(dark, p.shape).copy()))

    # Face.
    iris = 0x7A3FA0 if queen else 0x8A4B1C
    parts += [
        p for s in (1, -1)
        for p in eye((s * 0.128, 0.1, 0.665), (0.108, 0.135, 0.085), (s * 0.12, 0.06, 1), iris, iris_at=1.0, pupil_at=0.68)
    ]
    parts.append(line_on(head_f, [(-0.085, -0.055, 0.76), (0, -0.098, 0.78), (0.085, -0.055, 0.76)], 0.011, 0x5A2A1A))
    for s in (1, -1):
        parts.append(patch(head_f, (s * 0.215, -0.02, 0.68), (s * 0.7, 0, 1), 0.052, 0xFF9C8A, 0xFFDDB0))
        if queen:
            for k in (0, 1, 2):
                a = 0.5 + k * 0.38
                base = np.array([s * (0.128 + 0.1 * math.sin(a)), 0.1 + 0.125 * math.cos(a), 0.72])
                tip = base + np.array([s * 0.055 * math.sin(a), 0.055 * math.cos(a), 0.035])
                parts.append(tube([(*base, 0.009), (*tip, 0.003)], 4, 2, 0x3A1626, ao=0, solid=False))

    dark_c = lambda p, n, c: np.broadcast_to(dark, p.shape).copy()
    for s in (1, -1):
        parts.append(tube(
            [(s * 0.09, 0.28, 0.56, 0.02), (s * 0.13, 0.42, 0.62, 0.016), (s * 0.2, 0.5, 0.74, 0.015)], 5, 6, dark_c))
        parts.append(globe((s * 0.207, 0.505, 0.755), 0.042, lambda p, n, c: dark * 1.25 + 0 * p, rings=5, sides=8))
        # Six legs, tucked. The back pair carry full pollen baskets.
        for z, reach, back in ((0.2, 0.2, 0.1), (0.05, 0.27, -0.02), (-0.1, 0.25, -0.16)):
            x = s * 0.2
            parts.append(tube(
                [(x, -0.2, z, 0.042), (s * (0.12 + reach), -0.31, z + back * 0.5, 0.034), (s * (0.08 + reach), -0.46, z + back, 0.026), (s * (0.1 + reach), -0.49, z + back + 0.06, 0.03)],
                5, 7, dark_c))
        parts.append(globe((s * 0.36, -0.4, -0.2), (0.07, 0.085, 0.075), 0xFF9A1F, rings=5, sides=8))
    return bake(parts, 0.45, 0.75, 0x6A2A10)


def baby(grown):
    """Fat, pale and mostly head. Grown, it has earned its stripes and a coat."""
    reseed(11)
    pale, warm = rgb(0xFFEFC2), rgb(0xF6CE7C)
    if grown:
        pale, warm = rgb(0xFFDC66), rgb(0xF5AE2A)
    body_f = melt(
        [
            ball((0, -0.03, 0.12), (0.3, 0.28, 0.26)),
            ball((0, -0.02, -0.15), (0.325, 0.305, 0.27)),
            ball((0, -0.02, -0.4), (0.25, 0.24, 0.23)),
            ball((0, 0.0, -0.58), (0.13, 0.13, 0.12)),
        ],
        0.07,
    )
    edges = [0.07, -0.06, -0.19, -0.32, -0.44, -0.55]

    def body_colour(p, n, c):
        base = mix(warm, pale, ramp(n[:, 1], 0.9, -0.5))
        if not grown:
            # Rings of a grub: a little deeper in each crease.
            return mix(base, rgb(0xE8B45E), ramp(np.cos((p[:, 2] + 0.02) * math.tau / 0.27), 0.5, 1) * 0.55)
        band = np.zeros(len(p), bool)
        for i in range(0, 6, 2):
            band |= (c[:, 2] < edges[i]) & (c[:, 2] > edges[i + 1])
        return np.where(band[:, None], mix(COCOA, COCOA_SOFT, ramp(n[:, 1], 0.2, 1)), base)

    body = sculpt(
        body_f, ((-0.45, -0.45, -0.8), (0.45, 0.45, 0.5)), 0.04, 420, body_colour,
        [((0, 0, z), (0, 0, 1)) for z in edges] if grown else (),
    )
    head_f = ball((0, 0.07, 0.42), (0.315, 0.29, 0.275))
    head = sculpt(
        head_f, ((-0.45, -0.35, 0), (0.45, 0.45, 0.85)), 0.05, 300,
        lambda p, n, c: mix(mix(warm, pale, ramp(p[:, 1], 0.4, -0.05)), rgb(0xFFF6DC), ramp(p[:, 2] - p[:, 1] * 0.4, 0.45, 0.62)),
    )
    parts = [body, head]
    for s in (1, -1):
        parts += eye((s * 0.135, 0.1, 0.6), (0.112, 0.135, 0.09), (s * 0.1, 0.12, 1), 0x6B3A1A, iris_at=1.08, pupil_at=0.78, sides=12)
        parts.append(patch(head_f, (s * 0.225, -0.03, 0.59), (s * 0.7, 0, 1), 0.055, 0xFF9C8A, 0xFFE6BE, sides=8))
        parts.append(tube([(s * 0.09, 0.32, 0.46, 0.018), (s * 0.13, 0.43, 0.52, 0.014)], 4, 3, 0x6B4128))
        parts.append(globe((s * 0.135, 0.445, 0.53), 0.036, 0x6B4128, rings=4, sides=6))
        for z in (0.1, -0.08, -0.26):
            parts.append(tube([(s * 0.16, -0.22, z, 0.045), (s * 0.21, -0.33, z + 0.03, 0.03)], 5, 3, 0x6B4128 if grown else 0xE0A850))
    # An open mouth, because it is always hungry.
    parts.append(patch(head_f, (0, -0.075, 0.68), (0, -0.15, 1), (0.06, 0.042), 0xD9484F, 0x7A2520, sides=10))
    if grown:
        parts += [
            fur(body, 60, 0.075, 0.04, stand=0.3, where=lambda p, n: ramp(p[:, 2], 0.06, 0.14)),
            fur(head, 22, 0.08, 0.034, (0, 0.2, -1), stand=0.3, where=lambda p, n: ramp(p[:, 1], 0.22, 0.32)),
        ]
    else:
        # One curl, straight up.
        parts.append(tube([(0, 0.34, 0.4, 0.02), (0.01, 0.44, 0.4, 0.015), (0.05, 0.47, 0.44, 0.004)], 4, 4, 0xF2B94A))
    return bake(parts, 0.4, 0.7, 0x7A3A10)


# ---- the wasp --------------------------------------------------------------


def wasp():
    """Everything the bee isn't: pinched, pointed, glossy and cross."""
    reseed(5)
    ink, ink_hi, acid, amber = rgb(0x2B2226), rgb(0x54474F), rgb(0xFFE22E), rgb(0xF2A012)

    abdomen = melt(
        [
            ball((0, 0.0, -0.72), (0.3, 0.285, 0.3)),
            limb((0, -0.02, -0.75), (0, -0.2, -1.36), 0.265, 0.035),
        ],
        0.12,
    )
    edges = [-0.56, -0.67, -0.79, -0.89, -1.0, -1.08, -1.17]
    # Slanted cuts either side make each stripe a chevron, not a hoop.
    def band_of(c):
        z = c[:, 2] + 0.35 * np.maximum(0, 0.14 - np.abs(c[:, 0])) * (c[:, 1] > 0)
        out = np.zeros(len(c), bool)
        for i in range(0, 6, 2):
            out |= (z < edges[i]) & (z > edges[i + 1])
        return out | (z < edges[6])

    cuts = [((0, 0, z), (0, 0, 1)) for z in edges]
    cuts += [((0.14 * s, 0, z), (0.35 * s, 0, -1)) for z in edges for s in (1, -1)]
    cuts += [((0.14 * s, 0, 0), (1, 0, 0)) for s in (1, -1)] + [((0, 0, 0), (1, 0, 0))]

    def abdomen_colour(p, n, c):
        lit = mix(amber, acid, ramp(n[:, 1], -0.7, 0.3))
        black = mix(ink, ink_hi, ramp(n[:, 1], 0.4, 1))
        return np.where(band_of(c)[:, None], black, lit)

    belly = sculpt(abdomen, ((-0.45, -0.45, -1.55), (0.45, 0.45, -0.35)), 0.03, 620, abdomen_colour, cuts)

    front = melt(
        [
            ball((0, 0.02, 0.05), (0.3, 0.27, 0.33)),
            chain([(0, 0.0, -0.15, 0.13), (0, 0.03, -0.32, 0.055), (0, 0.02, -0.5, 0.07)], 0.05),
        ],
        0.1,
    )

    def front_colour(p, n, c):
        black = mix(ink, ink_hi, ramp(n[:, 1], 0.4, 1))
        # Two war-paint slashes over the shoulders.
        slash = (c[:, 2] > 0.02) & (c[:, 2] < 0.14) & (c[:, 1] > 0.05)
        return np.where(slash[:, None], acid, black)

    chest = sculpt(
        front, ((-0.45, -0.4, -0.65), (0.45, 0.45, 0.5)), 0.035, 420, front_colour,
        [((0, 0, 0.02), (0, 0, 1)), ((0, 0, 0.14), (0, 0, 1)), ((0, 0.05, 0), (0, 1, 0))],
    )

    head_f = melt(
        [
            ball((0, 0.05, 0.46), (0.3, 0.23, 0.2)),
            ball((0, -0.08, 0.53), (0.15, 0.15, 0.14)),
            # A brow that comes down to the middle. All of the temper is in it.
            mirror(limb((0.04, 0.1, 0.66), (0.24, 0.21, 0.56), 0.05, 0.03)),
        ],
        0.06,
    )

    def head_colour(p, n, c):
        black = mix(ink, ink_hi, ramp(n[:, 1], 0.3, 1))
        plate = ramp(p[:, 2] - 1.2 * np.abs(p[:, 0]) - 0.5 * np.maximum(p[:, 1], 0), 0.52, 0.56)
        return mix(black, acid, plate)

    head = sculpt(head_f, ((-0.45, -0.35, 0.15), (0.45, 0.45, 0.85)), 0.03, 640, head_colour)

    parts = [belly, chest, head]
    for s in (1, -1):
        parts += eye((s * 0.17, 0.05, 0.58), (0.115, 0.1, 0.09), (s * 0.22, 0, 1), 0xE0281C, white=0xFFF3C9, pupil=0x1C0606, iris_at=0.95, pupil_at=0.5)
        # Mandibles, closing.
        parts.append(tube([(s * 0.1, -0.15, 0.6, 0.045), (s * 0.13, -0.2, 0.7, 0.036), (s * 0.04, -0.22, 0.79, 0.006)], 5, 6, 0xE08A14))
        parts.append(tube([(s * 0.08, 0.24, 0.52, 0.02), (s * 0.18, 0.42, 0.56, 0.018), (s * 0.34, 0.44, 0.44, 0.013), (s * 0.46, 0.38, 0.3, 0.008)], 5, 8, 0x2B2226))
        # Long legs, trailing.
        for z, out, back in ((0.2, 0.3, 0.05), (0.03, 0.4, -0.2), (-0.12, 0.36, -0.5)):
            parts.append(tube(
                [(s * 0.16, -0.16, z, 0.036), (s * out, -0.2, z + back * 0.3, 0.032), (s * (out + 0.06), -0.46, z + back * 0.7, 0.02), (s * (out - 0.02), -0.62, z + back, 0.012)],
                5, 8, lambda p, n, c: np.where((c[:, 1] < -0.4)[:, None], amber, ink)))
    parts.append(tube([(0, -0.19, -1.32, 0.04), (0, -0.25, -1.48, 0.022), (0, -0.33, -1.62, 0.002)], 6, 5, 0x2B2226))
    # A mean frown.
    parts.append(line_on(head_f, [(-0.075, -0.15, 0.66), (0, -0.115, 0.68), (0.075, -0.15, 0.66)], 0.011, 0x2B1010, 7))
    parts.append(fur(chest, 80, 0.09, 0.03, (0, 0.2, -0.6), where=lambda p, n: ramp(p[:, 1], 0.05, 0.15) * ramp(p[:, 2], -0.15, -0.05)))
    return bake(parts, 0.4, 0.7, 0x4A1810)


def foe_wasp():
    """
    The mountain's wasp: the same animal at a sixth of the triangles.

    Up to nine come down the slope in a line, thirty units off, and burst when
    hit. Wings and all are one mesh, because each one is thrown away by the
    group and a second draw call apiece is what a train cannot afford. Faces +z,
    down the hill, at her.
    """
    reseed(6)
    ink, acid = rgb(0x2B2226), rgb(0xFFD92E)
    edges = [-0.22, -0.4, -0.6, -0.78]
    body = melt(
        [
            limb((0, 0, -0.3), (0, -0.12, -0.95), 0.44, 0.06),
            ball((0, 0.02, 0.38), (0.36, 0.33, 0.36)),
        ],
        0.1,
    )

    def body_colour(p, n, c):
        z = c[:, 2]
        black = (z > 0.1) | ((z < edges[0]) & (z > edges[1])) | ((z < edges[2]) & (z > edges[3]))
        return np.where(black[:, None], ink, acid)

    cuts = [((0, 0, z), (0, 0, 1)) for z in [0.1, *edges]]
    parts = [sculpt(body, ((-0.6, -0.6, -1.2), (0.6, 0.6, 0.9)), 0.06, 260, body_colour, cuts)]
    face = ball((0, 0.05, 0.82), (0.36, 0.29, 0.26))
    parts.append(sculpt(
        face, ((-0.5, -0.4, 0.4), (0.5, 0.5, 1.2)), 0.05, 130,
        lambda p, n, c: np.where((c[:, 1] < 0.0)[:, None], acid, ink), [((0, 0, 0), (0, 1, 0))],
    ))
    for s in (1, -1):
        parts += eye((s * 0.19, 0.12, 0.96), (0.15, 0.14, 0.12), (s * 0.2, 0, 1), 0xE0281C, white=0xFFF3C9, pupil=0x1C0606, iris_at=0.95, pupil_at=0.5, sides=8)
        parts.append(tube([(s * 0.1, 0.3, 0.86, 0.035), (s * 0.24, 0.56, 1.0, 0.012)], 4, 3, 0x2B2226))
        # Thick enough to be seen edge on, and opaque: glass needs a second pass.
        for z, reach, sweep in ((0.3, 1.3, -0.2), (0.12, 0.9, -0.5)):
            parts.append(sculpt(
                limb((s * 0.2, 0.34, z), (s * reach, 0.5, z + sweep), 0.09, 0.2),
                ((-1.7, 0.0, -1.0), (1.7, 0.9, 0.8)), 0.05, 60,
                lambda p, n, c: np.broadcast_to(rgb(0xEAF7FF), p.shape), symmetric=False, ao=0.2,
            ))
    return bake(parts, 0.4, 0.5, 0x4A1810)


# ---- the bear --------------------------------------------------------------

BROWN, UMBER, TAN = rgb(0xB9733A), rgb(0x8A4E26), rgb(0xEBC08C)


def paw_claws(centre, r, z_out, n=4, spread=0.2):
    out = []
    for i in range(n):
        x = (i - (n - 1) / 2) * spread
        at = np.asarray(centre) + [x, 0, z_out - abs(x) * 0.25]
        out.append(tube([(*(at + [0, 0.04, -0.06]), r), (*(at + [0, 0.02, 0.1]), r * 0.8), (*(at + [0, -0.1, 0.2]), 0.006)], 5, 4, 0xF5E6CC, ao=0.6))
    return out


def bear_colour(belly_y, saddle=1.0):
    def colour(p, n, c):
        base = mix(BROWN, UMBER, ramp(p[:, 1] + 0.25 * noise(p, 2.2), 0.35, 1.0) * 0.75 * saddle)
        base = base * (1 + 0.07 * noise(p, 3.1, 2)[:, None])
        return mix(base, TAN, ramp(p[:, 1] + 0.12 * noise(p, 2.7, 5), belly_y + 0.25, belly_y - 0.3) * 0.9)

    return colour


def bear():
    """
    In pieces, because it rears: torso, head, haunches, one arm, one foot.

    Each is baked against a stand-in for its neighbour, so there is a shadow
    where the head meets the shoulders without the two being one mesh.
    """
    reseed(21)
    torso_f = melt(
        [
            ball((0, -0.02, 0.35), (1.14, 1.05, 1.35)),
            ball((0, -0.08, -0.55), (1.08, 1.0, 1.05)),
            ball((0, 0.48, 1.0), (0.82, 0.6, 0.72)),  # the hump over its shoulders
            limb((0, 0.15, 1.1), (0, 0.32, 1.7), 0.86, 0.6),
            mirror(ball((0.72, 0.05, 1.1), (0.5, 0.62, 0.55))),
            ball((0, 0.28, -1.62), 0.24),
        ],
        0.4,
    )
    torso = sculpt(torso_f, ((-1.6, -1.6, -2.2), (1.6, 1.6, 2.6)), 0.11, 1300, bear_colour(-0.55), soft=0.03)

    skull = melt(
        [
            ball((0, 0.04, 0), (0.75, 0.69, 0.72)),
            mirror(ball((0.42, -0.2, 0.18), (0.36, 0.33, 0.38))),
            limb((0, -0.12, 0.4), (0, -0.2, 0.78), 0.4, 0.3),
            mirror(limb((0.14, 0.33, 0.56), (0.42, 0.36, 0.42), 0.12, 0.1)),
        ],
        0.2,
    )
    ears = mirror(
        swell(ball((0.52, 0.62, -0.05), (0.27, 0.28, 0.15)), lambda p: -0.1 * np.exp(-(((p - [0.53, 0.63, 0.14]) / [0.16, 0.17, 0.12]) ** 2).sum(1)))
    )
    head_f = melt([skull, ears], 0.1)

    def head_colour(p, n, c):
        base = bear_colour(-9)(p, n, c)
        snout = np.linalg.norm((p - [0, -0.2, 0.75]) / [0.42, 0.33, 0.45], axis=1)
        base = mix(base, TAN, ramp(snout, 1.15, 0.8))
        cheek = np.linalg.norm((np.abs(p) * [1, 0, 0] + p * [0, 1, 1] - [0.3, -0.42, 0.3]) / [0.4, 0.25, 0.5], axis=1)
        base = mix(base, TAN, ramp(cheek, 1.2, 0.5) * 0.7)
        inner = np.linalg.norm((np.abs(p) * [1, 0, 0] + p * [0, 1, 1] - [0.53, 0.64, 0.08]) / [0.17, 0.18, 0.14], axis=1)
        return mix(base, rgb(0xD98A72), ramp(inner, 1.1, 0.7))

    head = sculpt(head_f, ((-1.1, -0.9, -1), (1.1, 1.2, 1.4)), 0.06, 1500, head_colour, soft=0.015)

    nose = ball((0, -0.03, 1.06), (0.19, 0.135, 0.12))
    face = [
        sculpt(nose, ((-0.3, -0.3, 0.8), (0.3, 0.3, 1.3)), 0.04, 130, lambda p, n, c: mix(rgb(0x3A2320), rgb(0x8A6A66), ramp(n[:, 1] + n[:, 2] * 0.3, 0.7, 1.15)), ao=0.4),
        line_on(head_f, [(0, -0.14, 1.12), (0, -0.24, 1.08)], 0.022, 0x4A2820, 4),
        line_on(head_f, [(-0.25, -0.31, 0.9), (-0.12, -0.36, 1.0), (0, -0.25, 1.08), (0.12, -0.36, 1.0), (0.25, -0.31, 0.9)], 0.024, 0x4A2820, 13),
    ]
    for s in (1, -1):
        # Looking up as well as out: the chase camera is above and behind, and
        # eyes set level with the snout hide under the brow from up there.
        face += eye((s * 0.29, 0.235, 0.6), (0.155, 0.17, 0.12), (s * 0.28, 0.25, 1), 0x7A4520, iris_at=1.0, pupil_at=0.66)
        for k, (x, y) in enumerate(((0.16, -0.15), (0.22, -0.2), (0.15, -0.23))):
            face.append(globe(snap(head_f, np.array([[s * x, y, 1.0]]))[0], 0.016, 0x6B3F28, rings=3, sides=5, ao=0, solid=False))

    haunch_f = mirror(
        melt([ball((0.7, -0.62, -0.32), (0.52, 0.72, 0.68)), limb((0.72, -0.8, -0.42), (0.72, -1.15, -0.5), 0.45, 0.36)], 0.2)
    )
    haunch = sculpt(haunch_f, ((-1.5, -1.7, -1.4), (1.5, 0.4, 0.7)), 0.09, 520, bear_colour(-9, 0.4), soft=0.03)

    arm_f = melt(
        [
            limb((0, 0.05, 0), (0, -0.7, 0.02), 0.45, 0.33),
            limb((0, -0.6, 0.02), (0, -1.15, 0.06), 0.33, 0.33),
            ball((0, -1.25, 0.16), (0.41, 0.27, 0.46)),
            *[ball((x, -1.3, 0.5 - abs(x) * 0.25), (0.13, 0.15, 0.15)) for x in (-0.28, -0.1, 0.1, 0.28)],
        ],
        0.12,
    )
    dip = lambda y0, y1: lambda p, n, c: mix(bear_colour(-9, 0)(p, n, c), UMBER, ramp(p[:, 1], y0, y1) * 0.8)
    arm = sculpt(arm_f, ((-0.7, -1.7, -0.7), (0.7, 0.6, 0.9)), 0.055, 620, dip(-0.5, -1.2), soft=0.02)
    pads = [patch(arm_f, (0, -1.5, 0.12), (0, -1, 0.01), (0.22, 0.17), 0x5A3328, 0x6B3F28, 0.012, 10)]
    pads += [patch(arm_f, (x, -1.45, 0.48 - abs(x) * 0.25), (0, -1, 0.3), 0.075, 0x5A3328, 0x6B3F28, 0.01, 7) for x in (-0.28, -0.1, 0.1, 0.28)]

    foot_f = melt(
        [ball((0, 0, 0), (0.43, 0.31, 0.6)), *[ball((x, -0.08, 0.5 - abs(x) * 0.3), (0.13, 0.15, 0.16)) for x in (-0.29, -0.1, 0.1, 0.29)]],
        0.12,
    )
    foot = sculpt(foot_f, ((-0.7, -0.6, -0.8), (0.7, 0.6, 1)), 0.055, 320, dip(0.2, -0.2), soft=0.02)

    # Where the head and arm sit on the torso - see createBear in bear.ts.
    head_at, arm_at = np.array([0, 0.35, 1.85]), np.array([0.85, 0.15, 1.15])
    shag = dict(tip=0.12, wild=0.3)
    return {
        "bearTorso": bake(
            [torso, fur(torso, 560, 0.3, 0.1, (0, -0.35, -0.9), **shag), fur(torso, 60, 0.42, 0.1, (0, 0.5, -0.5), where=lambda p, n: ramp(p[:, 1], 0.7, 0.95) * ramp(p[:, 2], 0.3, 0.7), **shag)],
            1.0, 0.6, 0x4A1A10, blockers=[head.moved(offset=head_at), haunch],
        ),
        "bearHead": bake(
            [head, face,
             fur(head, 120, 0.22, 0.07, (0, -0.3, -0.8), where=lambda p, n: ramp(p[:, 2], 0.45, 0.1) * ramp(p[:, 1], 0.5, 0.35), **shag),
             fur(head, 90, 0.26, 0.075, (0, -0.8, -0.3), where=lambda p, n: ramp(np.abs(p[:, 0]), 0.42, 0.6) * ramp(p[:, 1], 0.1, -0.1) * ramp(p[:, 2], 0.6, 0.4), **shag),
             fur(head, 14, 0.25, 0.06, (0, 1, 0.2), where=lambda p, n: ramp(np.abs(p[:, 0]), 0.16, 0.05) * ramp(p[:, 1], 0.6, 0.7), **shag)],
            0.7, 0.7, 0x4A1A10, blockers=[torso.moved(offset=-head_at)],
        ),
        "bearHaunches": bake(
            [haunch, fur(haunch, 190, 0.26, 0.09, (0, -0.9, -0.3), **shag)], 1.0, 0.6, 0x4A1A10, blockers=[torso],
        ),
        "bearArm": bake(
            [arm, pads, paw_claws((0, -1.33, 0), 0.05, 0.6, spread=0.19),
             fur(arm, 130, 0.22, 0.075, (0, -1, -0.2), where=lambda p, n: ramp(p[:, 1], -1.05, -0.8), **shag)],
            0.6, 0.6, 0x4A1A10, blockers=[torso.moved(offset=-arm_at)],
        ),
        "bearFoot": bake(
            [foot, paw_claws((0, -0.12, 0), 0.05, 0.58, spread=0.19), fur(foot, 40, 0.16, 0.06, (0, 0, 0.4), where=lambda p, n: ramp(p[:, 2], 0.2, -0.1), **shag)],
            0.6, 0.6, 0x4A1A10,
        ),
    }


# ---- the ants --------------------------------------------------------------


def ant():
    """2.4 long, facing +z, feet on the ground. There are dozens, so ~1k tris."""
    reseed(31)
    red, dark, shine = rgb(0xA8482A), rgb(0x5C2417), rgb(0xE89A6A)

    def shell(p, n, c):
        base = mix(dark, red, ramp(n[:, 1], -0.8, 0.2))
        # A painted highlight: it is what says "hard and shiny".
        return mix(base, shine, ramp(n[:, 1] + 0.25 * n[:, 2] - 0.3 * np.abs(n[:, 0]), 0.86, 1.0) * 0.8)

    body = melt(
        [
            ball((0, 0.58, -0.8), (0.44, 0.4, 0.56)),
            chain([(0, 0.5, -0.35, 0.1), (0, 0.5, -0.18, 0.13)], 0.05),
            ball((0, 0.54, 0.1), (0.26, 0.25, 0.36)),
            ball((0, 0.62, 0.74), (0.36, 0.33, 0.33)),
        ],
        0.08,
    )
    parts = [sculpt(body, ((-0.6, 0, -1.6), (0.6, 1.2, 1.3)), 0.05, 480, shell)]
    for s in (1, -1):
        parts += [
            p for p in eye((s * 0.18, 0.72, 0.96), (0.115, 0.14, 0.09), (s * 0.25, 0.25, 1), 0x2A130C, iris_at=0.8, pupil_at=0.5, sides=8)
        ]
        parts.append(tube([(s * 0.12, 0.9, 0.86, 0.035), (s * 0.26, 1.2, 0.95, 0.03), (s * 0.36, 1.18, 1.25, 0.022)], 4, 5, 0x5C2417))
        parts.append(tube([(s * 0.1, 0.42, 1.0, 0.05), (s * 0.12, 0.38, 1.14, 0.035), (s * 0.03, 0.37, 1.2, 0.006)], 4, 4, 0x5C2417))
        for z, out in ((0.3, 0.42), (0.08, 0.02), (-0.12, -0.42)):
            parts.append(tube(
                [(s * 0.18, 0.46, z, 0.055), (s * 0.5, 0.66, z + out * 0.55, 0.05), (s * 0.74, 0.22, z + out, 0.04), (s * 0.86, 0.02, z + out * 1.2, 0.03)],
                4, 6, 0x5C2417))
    return bake(parts, 0.5, 0.65, 0x3A1008)


# ---- the mountain ----------------------------------------------------------
#
# The rabbit and the goat are rolled up by the ball, so they are built about
# their middles at radius 1: feet at y = -0.92, which is where addItem in
# level10Descent.ts puts the ground. About ten are on the hill at once.


def near(p, centre, r):
    """Distance from `centre` in units of `r`, the same on both sides."""
    q = p.copy()
    q[:, 0] = np.abs(q[:, 0])
    return np.linalg.norm((q - centre) / r, axis=1)


def rabbit():
    """Crouched to spring: big haunches, ears up, a tail you can chase."""
    reseed(41)
    fawn, brown, cream, pink = rgb(0xD9AE7C), rgb(0xA87848), rgb(0xFFF3DF), rgb(0xF0A09A)
    body = melt(
        [
            ball((0, -0.3, -0.25), (0.47, 0.46, 0.56)),
            ball((0, -0.28, 0.2), (0.36, 0.38, 0.36)),
            mirror(ball((0.33, -0.5, -0.3), (0.2, 0.33, 0.37))),
            mirror(limb((0.36, -0.82, -0.32), (0.38, -0.84, 0.12), 0.1, 0.09)),
            mirror(limb((0.17, -0.4, 0.38), (0.18, -0.84, 0.5), 0.12, 0.085)),
        ],
        0.12,
    )
    skull = melt(
        [
            ball((0, 0.2, 0.46), (0.36, 0.33, 0.35)),
            mirror(ball((0.13, 0.09, 0.7), (0.15, 0.13, 0.14))),
        ],
        0.1,
    )
    # Hollowed at the front, so an ear is a spoon and not a sausage.
    ears = mirror(swell(
        chain([(0.13, 0.42, 0.36, 0.1), (0.21, 0.8, 0.26, 0.135), (0.27, 1.18, 0.16, 0.05)], 0.06),
        lambda p: -0.085 * np.exp(-(((p - [0.21, 0.82, 0.4]) / [0.075, 0.27, 0.1]) ** 2).sum(1)),
    ))
    head_f = melt([skull, ears], 0.05)

    def coat(p, n, c):
        base = mix(fawn, brown, ramp(p[:, 1] + 0.2 * noise(p, 3), -0.1, 0.35) * 0.55 * ramp(p[:, 2], 0.5, -0.2))
        base = mix(base, cream, ramp(n[:, 1], -0.25, -0.8) * ramp(p[:, 1], -0.2, -0.5))
        return mix(base, cream, np.maximum(ramp(near(p, [0, -0.3, 0.56], [0.27, 0.34, 0.2]), 1.15, 0.7), ramp(p[:, 1], -0.76, -0.86) * 0.8))

    def face_colour(p, n, c):
        base = mix(fawn, brown, ramp(p[:, 1], 0.7, 1.15) * 0.8)
        base = mix(base, cream, ramp(near(p, [0.09, 0.07, 0.76], [0.23, 0.17, 0.24]), 1.1, 0.8))
        base = mix(base, cream, ramp(near(p, [0.23, 0.27, 0.68], [0.17, 0.19, 0.14]), 1.15, 0.85) * 0.8)
        inner = near(p, [0.21, 0.82, 0.38], [0.085, 0.3, 0.14])
        return mix(base, pink, ramp(inner, 1.1, 0.75) * ramp(n[:, 2], 0.1, 0.5))

    trunk = sculpt(body, ((-0.8, -1.1, -1.05), (0.8, 0.4, 0.85)), 0.05, 700, coat)
    head = sculpt(head_f, ((-0.6, -0.3, -0.1), (0.6, 1.4, 1.1)), 0.035, 850, face_colour)
    puff = sculpt(ball((0, -0.28, -0.84), 0.17), ((-0.3, -0.6, -1.15), (0.3, 0.05, -0.5)), 0.07, 70, 0xFFFFFF)
    soft = dict(tip=0.2, wild=0.3)
    parts = [
        trunk, head, puff,
        fur(puff, 46, 0.13, 0.05, (0, 0.2, -1), stand=0.9, **soft),
        fur(trunk, 170, 0.13, 0.042, (0, -0.4, -0.9), where=lambda p, n: ramp(p[:, 1], -0.72, -0.6), **soft),
        fur(trunk, 45, 0.17, 0.045, (0, -1, 0.3), tint=0xFFF3DF, where=lambda p, n: ramp(near(p, [0, -0.2, 0.55], [0.25, 0.26, 0.2]), 1.1, 0.8), **soft),
        fur(head, 50, 0.12, 0.036, (0, -0.4, -0.8), where=lambda p, n: ramp(np.abs(p[:, 0]), 0.2, 0.3) * ramp(p[:, 1], 0.3, 0.15) * ramp(p[:, 2], 0.65, 0.5), **soft),
        sculpt(ball((0, 0.17, 0.84), (0.06, 0.042, 0.035)), ((-0.12, 0.08, 0.75), (0.12, 0.26, 0.92)), 0.018, 50, 0xE8788A, ao=0.3),
        line_on(head_f, [(-0.17, 0.1, 0.78), (-0.09, 0.02, 0.83), (0, 0.09, 0.86), (0.09, 0.02, 0.83), (0.17, 0.1, 0.78)], 0.013, 0x7A4030, 11),
        sculpt(mirror(ball((0.032, -0.01, 0.81), (0.03, 0.055, 0.02))), ((-0.09, -0.09, 0.76), (0.09, 0.07, 0.86)), 0.014, 40, 0xFFFFFF, ao=0),
    ]
    for s in (1, -1):
        parts += eye((s * 0.235, 0.29, 0.66), (0.1, 0.125, 0.09), (s * 0.55, 0.12, 1), 0x5A3018, iris_at=1.15, pupil_at=0.8, sides=10)
    return bake(parts, 0.45, 0.65, 0x5A2A18)


def goat():
    """
    A mountain goat: all beard and skirts, with an opinion of you.

    Two pieces. `goatLegs` is one diagonal pair, front left and back right; the
    game mirrors it for the other two and swings the pairs against each other.
    """
    reseed(43)
    wool, warm, shade, horn = rgb(0xFFFAF0), rgb(0xF1DEBF), rgb(0xC9AE8C), rgb(0x4B3A34)
    body = melt(
        [
            ball((0, 0.1, 0.24), (0.37, 0.43, 0.43)),
            ball((0, 0.06, -0.34), (0.35, 0.38, 0.43)),
            ball((0, 0.42, 0.24), (0.2, 0.22, 0.3)),
            limb((0, 0.22, 0.42), (0, 0.6, 0.66), 0.27, 0.19),
            limb((0, 0.24, -0.72), (0, 0.36, -0.86), 0.09, 0.05),
        ],
        0.16,
    )
    skull = melt(
        [
            ball((0, 0.76, 0.76), (0.2, 0.2, 0.24)),
            limb((0, 0.7, 0.88), (0, 0.58, 1.1), 0.15, 0.115),
            mirror(limb((0.17, 0.82, 0.68), (0.4, 0.74, 0.62), 0.065, 0.035)),
        ],
        0.09,
    )

    def fleece(p, n, c):
        t = 0.6 * ramp(n[:, 1], -0.8, 0.5) + 0.4 * ramp(p[:, 1], -0.35, 0.4) + 0.12 * noise(p, 2.6)
        return mix(mix(shade, warm, ramp(t, 0.0, 0.4)), wool, ramp(t, 0.35, 0.8))

    def face_colour(p, n, c):
        base = mix(warm, wool, ramp(p[:, 1], 0.55, 0.8))
        base = mix(base, rgb(0xD9B08C), ramp(near(p, [0, 0.56, 1.14], [0.15, 0.14, 0.16]), 1.2, 0.7))
        return mix(base, rgb(0xEDA898), ramp(near(p, [0.3, 0.75, 0.7], [0.12, 0.05, 0.06]), 1.2, 0.7))

    trunk = sculpt(body, ((-0.6, -0.5, -1.05), (0.6, 0.95, 1.05)), 0.055, 620, fleece, soft=0.02)
    head = sculpt(skull, ((-0.6, 0.35, 0.4), (0.6, 1.1, 1.35)), 0.035, 560, face_colour)
    skirt = lambda p, n: ramp(p[:, 1], 0.1, -0.15) * ramp(n[:, 1], -0.95, -0.5)
    shag = dict(tip=0.3, wild=0.22)
    parts = [
        trunk, head,
        fur(trunk, 260, 0.2, 0.06, (0, -0.8, -0.5), **shag),
        fur(trunk, 110, 0.32, 0.065, (0, -1, -0.15), where=skirt, stand=0.25, **shag),
        fur(trunk, 40, 0.24, 0.055, (0, 0.6, -0.8), where=lambda p, n: ramp(p[:, 1], 0.42, 0.55) * ramp(np.abs(p[:, 0]), 0.16, 0.08) * ramp(p[:, 2], 0.6, 0.4), **shag),
        fur(head, 24, 0.17, 0.04, (0, 0.3, 0.9), where=lambda p, n: ramp(p[:, 1], 0.87, 0.92) * ramp(np.abs(p[:, 0]), 0.14, 0.08), **shag),
        # The beard, in locks.
        *[tube([(x, 0.5, 0.99 + z, 0.05), (x * 1.3, 0.34, 1.02 + z, 0.05), (x * 0.7, 0.14 + abs(x), 0.97 + z, 0.004)], 5, 5, lambda p, n, c: mix(warm, wool, ramp(p[:, 1], 0.2, 0.5)), ao=0.5) for x, z in ((0, 0.03), (0.055, -0.02), (-0.055, -0.02))],
        line_on(skull, [(-0.1, 0.56, 1.12), (-0.04, 0.5, 1.18), (0.04, 0.5, 1.18), (0.1, 0.56, 1.12)], 0.011, 0x6B4030, 7),
    ]
    for s in (1, -1):
        # Ridged horns, back and out: each ring is a step in the radius.
        spine = curve([(s * 0.08, 0.9, 0.72, 0.075), (s * 0.13, 1.14, 0.62, 0.064), (s * 0.2, 1.24, 0.4, 0.046), (s * 0.27, 1.18, 0.2, 0.012)], 11)
        spine[1:-1, 3] *= np.where(np.arange(9) % 2, 0.86, 1.1)
        parts.append(tube(spine, 7, 11, lambda p, n, c: mix(horn, rgb(0x9A8272), ramp(n[:, 1], 0.2, 1))))
        # Level slots for pupils are truer to a goat, and much less friendly.
        parts += eye((s * 0.165, 0.8, 0.89), (0.07, 0.078, 0.06), (s * 0.75, 0.1, 1), 0xC98A2A, iris_at=1.1, pupil_at=0.62, sides=10)
        parts.append(globe((s * 0.05, 0.6, 1.2), 0.018, 0x7A4A3A, rings=3, sides=5, ao=0, solid=False))

    legs = []
    for x, z in ((0.2, 0.34), (-0.2, -0.48)):
        hock = 0.0 if z > 0 else -0.07
        leg = chain([(x, -0.12, z, 0.15), (x, -0.45, z + hock * 0.3, 0.09), (x, -0.62, z + hock, 0.066), (x, -0.84, z, 0.062)], 0.05)
        part = sculpt(leg, ((x - 0.25, -1.0, z - 0.3), (x + 0.25, 0.15, z + 0.3)), 0.035, 170, lambda p, n, c: mix(warm, wool, ramp(p[:, 1], -0.75, -0.35)), symmetric=False)
        legs += [
            part,
            fur(part, 34, 0.17, 0.045, (0, -1, -0.1), where=lambda p, n: ramp(p[:, 1], -0.5, -0.4), stand=0.3, **shag),
            lathe([(0, -0.92), (0.092, -0.92), (0.07, -0.79), (0, -0.78)], 8, 0x3B2E2A).moved(offset=(x, 0, z + 0.012)),
        ]
    return {
        "goat": bake(parts, 0.5, 0.6, 0x6A4030),
        "goatLegs": bake(legs, 0.4, 0.6, 0x6A4030, blockers=[trunk]),
    }


def frog_pupils():
    """
    Bright eyes for the painted frog, mrfrog.glb.

    His own were painted on and came out ragged when the paint was baked down
    to vertices. These are measured to sit just proud of them, on the frog at
    the size level 9 loads him (ASCENT.frog.model); his own file is untouched.
    """
    parts = []
    for s in (1, -1):
        parts += eye((s * 0.8, 3.1, 0.9), (0.22, 0.25, 0.14), (0, 0, 1), 0xF2A81E, white=0xF2A81E, iris_at=1.2, pupil_at=0.85)
    return join(parts)


def build():
    return {
        "bee": bee(),
        "queen": bee(queen=True),
        "beeWing": bee_wing(),
        "crown": crown(),
        "babyGrub": baby(False),
        "babyBee": baby(True),
        "babyWing": baby_wing(),
        "wasp": wasp(),
        "waspWing": wasp_wing(),
        "foeWasp": foe_wasp(),
        **bear(),
        "ant": ant(),
        "rabbit": rabbit(),
        **goat(),
        "frogPupils": frog_pupils(),
    }
