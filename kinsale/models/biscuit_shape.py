"""
What Biscuit is shaped like, and what colour he is where: used by biscuit.py.

He is sculpted the way the horses are, as one field with everything melted into
its neighbours, and by the same sums. He is drawn four times as big as he is,
about the size of a pony, so that those need no changing: STEP is then a couple
of millimetres of cat. Stood on y = 0 and facing +z, his own left is +x.

The shape is the same on both sides, and the markings are not: they are his,
from photographs.
"""

import numpy as np

from horse_shape import STEP, melt, tube_far

BIG = 4.0

TRUNK = [
    (0, 0.84, -0.7, 0.06, 0.07),
    (0, 0.81, -0.63, 0.115, 0.12),
    (0, 0.775, -0.5, 0.152, 0.165),
    (0, 0.752, -0.34, 0.165, 0.182),
    (0, 0.735, -0.14, 0.178, 0.198),
    (0, 0.735, 0.08, 0.182, 0.205),
    (0, 0.755, 0.28, 0.165, 0.198),
    (0, 0.79, 0.44, 0.135, 0.168),
    (0, 0.81, 0.55, 0.1, 0.125),
    (0, 0.81, 0.61, 0.05, 0.07),
]
NECK = [
    (0, 0.84, 0.4, 0.115, 0.15),
    (0, 0.93, 0.52, 0.112, 0.14),
    (0, 1.04, 0.64, 0.105, 0.125),
    (0, 1.15, 0.75, 0.098, 0.11),
]
# x is how far out, then how wide and how deep. Each ends in a paw.
FORE = [
    (0.1, 0.84, 0.44, 0.05, 0.1),
    (0.118, 0.7, 0.44, 0.056, 0.092),
    (0.122, 0.58, 0.4, 0.052, 0.072),
    (0.122, 0.46, 0.405, 0.046, 0.055),
    (0.12, 0.33, 0.412, 0.041, 0.046),
    (0.119, 0.21, 0.415, 0.042, 0.047),
    (0.12, 0.12, 0.43, 0.047, 0.05),
    (0.121, 0.075, 0.462, 0.056, 0.05),
    (0.121, 0.058, 0.5, 0.05, 0.042),
]
HIND = [
    (0.085, 0.82, -0.48, 0.07, 0.12),
    (0.115, 0.74, -0.44, 0.075, 0.155),
    (0.132, 0.61, -0.385, 0.066, 0.12),
    (0.132, 0.5, -0.42, 0.053, 0.085),
    (0.128, 0.39, -0.5, 0.043, 0.06),
    (0.125, 0.29, -0.575, 0.036, 0.048),
    (0.124, 0.215, -0.592, 0.036, 0.044),
    (0.124, 0.13, -0.555, 0.04, 0.043),
    (0.125, 0.078, -0.5, 0.05, 0.046),
    (0.126, 0.056, -0.445, 0.05, 0.041),
]
TAIL = [
    (0, 0.86, -0.6, 0.07, 0.075),
    (0, 0.875, -0.72, 0.046, 0.05),
    (0, 0.88, -0.9, 0.038, 0.04),
    (0, 0.88, -1.15, 0.034, 0.035),
    (0, 0.88, -1.4, 0.03, 0.031),
    (0, 0.88, -1.62, 0.024, 0.025),
    (0, 0.88, -1.8, 0.014, 0.014),
]
SKULL = [
    (0, 1.205, 0.7, 0.07, 0.07),
    (0, 1.228, 0.76, 0.125, 0.115),
    (0, 1.245, 0.83, 0.15, 0.134),
    (0, 1.245, 0.9, 0.144, 0.125),
    (0, 1.218, 0.965, 0.106, 0.093),
    (0, 1.193, 1.02, 0.062, 0.054),
    (0, 1.188, 1.06, 0.044, 0.038),
]
# The ear: up it, half how wide it is and half how thick.
EAR = [
    (0.084, 1.31, 0.83, 0.07, 0.036),
    (0.112, 1.365, 0.825, 0.084, 0.028),
    (0.138, 1.42, 0.822, 0.069, 0.02),
    (0.161, 1.47, 0.822, 0.044, 0.014),
    (0.178, 1.51, 0.824, 0.014, 0.008),
]
EAR_IN = [
    (0.094, 1.335, 0.868, 0.05, 0.028),
    (0.117, 1.375, 0.858, 0.069, 0.025),
    (0.14, 1.425, 0.848, 0.055, 0.021),
    (0.16, 1.465, 0.841, 0.031, 0.016),
]


def toes(z, y=0.04):
    return [
        (0.012, [(x, y + 0.006, z - 0.03 + s, 0.018, 0.02), (x, y - 0.004, z + s, 0.017, 0.021)])
        for x, s in ((0.074, -0.014), (0.105, 0.008), (0.138, 0.008), (0.169, -0.014))
    ]


TUBES = [
    (0, TRUNK),
    (0.1, NECK),
    # Shoulder blades, up either side of the spine.
    (0.07, [(0.055, 0.93, 0.36, 0.03, 0.06), (0.1, 0.82, 0.42, 0.045, 0.09), (0.115, 0.7, 0.48, 0.045, 0.07)]),
    (0.06, FORE),
    (0.09, HIND),
    # The round of his behind.
    (0.09, [(0.06, 0.81, -0.6, 0.06, 0.07), (0.095, 0.7, -0.565, 0.055, 0.075), (0.115, 0.56, -0.51, 0.04, 0.05)]),
    (0.06, TAIL),
    (0.07, SKULL),
    # Cheeks, and the pads his whiskers grow in, and his chin.
    (0.06, [(0.09, 1.19, 0.88, 0.05, 0.062), (0.075, 1.165, 0.94, 0.04, 0.05)]),
    (0.022, [(0.014, 1.172, 1.05, 0.032, 0.032), (0.038, 1.166, 1.045, 0.043, 0.038), (0.058, 1.17, 1.012, 0.038, 0.037)]),
    (0.025, [(0, 1.135, 0.97, 0.042, 0.032), (0, 1.123, 1.022, 0.028, 0.024)]),
    # Over the eyes, down the nose, and the nose itself.
    (0.035, [(0.02, 1.318, 0.94, 0.03, 0.028), (0.055, 1.314, 0.948, 0.03, 0.026), (0.094, 1.305, 0.925, 0.028, 0.024)]),
    (0.022, [(0, 1.268, 0.975, 0.03, 0.026), (0, 1.222, 1.025, 0.025, 0.022), (0, 1.209, 1.066, 0.021, 0.018)]),
    (0.01, [(0, 1.206, 1.078, 0.018, 0.012), (0.012, 1.206, 1.077, 0.012, 0.01)]),
    (0.02, EAR),
    *toes(0.545),
    *toes(-0.4),
]
CUTS = [
    (0.012, EAR_IN),
    # Nostrils.
    (0.005, [(0.0125, 1.199, 1.092, 0.0045, 0.0045), (0.02, 1.202, 1.086, 0.0045, 0.004)]),
    # The line down from the nose, and the mouth away to each side.
    (0.007, [(0, 1.186, 1.093, 0.0045, 0.0045), (0, 1.158, 1.091, 0.0045, 0.0045)]),
    (0.008, [(0.0, 1.153, 1.082, 0.005, 0.005), (0.026, 1.137, 1.072, 0.005, 0.005), (0.052, 1.137, 1.045, 0.005, 0.005), (0.076, 1.15, 1.005, 0.004, 0.004)]),
]
# Where each eye is, how big, and how far round it looks outward and up.
EYE = np.array((0.0765, 1.2525, 0.963))
EYE_R = 0.045
LOOKS = (0.4, 0.06)
# The gap in the skin that it is seen through: half its length, and its height,
# and how much the outer end of it is higher.
GAP = (0.0365, 0.0225)
SLANT = 0.3

# What he turns on. x is that of the left side.
MIDDLE = [
    ("root", None, (0, 0.8, -0.06)),
    ("loin", "root", (0, 0.82, -0.2)),
    ("rump", "loin", (0, 0.83, -0.36)),
    ("rib", "root", (0, 0.82, 0.08)),
    ("breast", "rib", (0, 0.84, 0.25)),
    ("neck", "breast", (0, 0.9, 0.46)),
    ("nape", "neck", (0, 1.03, 0.61)),
    ("head", "nape", (0, 1.17, 0.75)),
    ("tail1", "rump", (0, 0.87, -0.66)),
    ("tail2", "tail1", (0, 0.88, -0.84)),
    ("tail3", "tail2", (0, 0.88, -1.02)),
    ("tail4", "tail3", (0, 0.88, -1.2)),
    ("tail5", "tail4", (0, 0.88, -1.38)),
    ("tail6", "tail5", (0, 0.88, -1.57)),
]
SIDES = [
    ("ear", "head", (0.09, 1.33, 0.82)),
    ("lid", "head", tuple(EYE)),
    ("shoulder", "breast", (0.105, 0.8, 0.45)),
    ("elbow", "shoulder", (0.122, 0.575, 0.385)),
    ("wrist", "elbow", (0.12, 0.19, 0.415)),
    ("hip", "rump", (0.095, 0.83, -0.46)),
    ("knee", "hip", (0.134, 0.57, -0.335)),
    ("hock", "knee", (0.125, 0.25, -0.59)),
]
TIPS = {"wrist": (0.12, 0.05, 0.56), "hock": (0.125, 0.05, -0.4), "ear": (0.178, 1.51, 0.824)}


def joints():
    out = [(n, on, np.array(p, float)) for n, on, p in MIDDLE]
    middle = {n for n, _, _ in MIDDLE}
    for s, side in ((1, "L"), (-1, "R")):
        for n, on, p in SIDES:
            out.append((n + side, on if on in middle else on + side, np.array(p) * (s, 1, 1)))
    return out


def eye_axes():
    """Across the left eye, up it, and out of it."""
    a, b = LOOKS
    out = np.array([np.sin(a) * np.cos(b), np.sin(b), np.cos(a) * np.cos(b)])
    side = np.cross((0, 1, 0), out)
    side /= np.linalg.norm(side)
    up = np.cross(out, side)
    c, s = np.cos(SLANT), np.sin(SLANT)
    return np.array([side * c + up * s, up * c - side * s, out])


def field():
    """How far every point of a grid is outside his skin, and where its first
    corner is. Both halves."""
    lo = np.array([0.0, -0.045, -1.9])
    hi = np.array([0.32, 1.62, 1.17])
    n = np.ceil((hi - lo) / STEP).astype(int) + 1
    axes = [lo[i] + np.arange(n[i]) * STEP for i in range(3)]
    grid = np.stack(np.meshgrid(*axes, indexing="ij"), -1).astype(np.float32)
    far = np.full(n, 0.2, np.float32)

    def near(tube, room):
        p = np.array(tube, float)
        reach = p[:, 3:].max() + room
        cut = []
        for i in range(3):
            a = int(max(0, np.floor((p[:, i].min() - reach - lo[i]) / STEP)))
            b = int(min(n[i], np.ceil((p[:, i].max() + reach - lo[i]) / STEP) + 1))
            cut.append(slice(a, b))
        return tuple(cut)

    for k, tube in TUBES:
        box = near(tube, 0.09)
        far[box] = melt(far[box], tube_far(grid[box], tube), k)
    # The lids stand a little proud, all round the gap, and then that is cut.
    axes_ = eye_axes()
    box = near([(*EYE, EYE_R, EYE_R)], 0.06)
    q = (grid[box] - EYE) @ axes_.T
    ball = np.linalg.norm(q, axis=-1) - EYE_R * 1.13
    far[box] = melt(far[box], ball, 0.02)
    a, b = GAP
    # Pointed at both ends, as an eye is.
    u = np.clip(np.abs(q[..., 0]) / a, 0, 1.5)
    gap = np.maximum(np.abs(q[..., 1]) - b * (1 - u**2.2), -q[..., 2])
    far[box] = -melt(-far[box], gap, 0.006)
    for k, tube in CUTS:
        box = near(tube, 0.05)
        far[box] = -melt(-far[box], tube_far(grid[box], tube), k)
    both = np.concatenate([far[:0:-1], far], 0)
    return both, np.array([-(n[0] - 1) * STEP, lo[1], lo[2]])


# ---- his colours ------------------------------------------------------------


def linear(*rgb):
    c = np.array(rgb, float) / 255
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


GINGER = linear(231, 167, 98)
STRIPE = linear(196, 110, 48)
PALE = linear(240, 202, 152)
CREAM = linear(238, 216, 180)
WHITE = linear(247, 244, 239)
PINK = linear(226, 158, 140)
NOSE = linear(205, 120, 100)
RIM = linear(92, 60, 48)
STAIN = linear(122, 82, 60)
LIP = linear(150, 104, 98)


def noise(p, scale, seed=0):
    """Smooth and random, about -1 to 1."""
    q = p * scale + seed * 17.31
    i = np.floor(q).astype(np.int64)
    f = q - i
    f = f * f * (3 - 2 * f)
    out = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                h = (i[:, 0] + a) * 374761393 + (i[:, 1] + b) * 668265263 + (i[:, 2] + c) * 1274126177 + seed * 9176
                h = (h ^ (h >> 13)) * 1103515245 & 0xFFFFFFFF
                h = ((h ^ (h >> 16)) & 0xFFFF) / 65535
                w = np.abs(1 - a - f[:, 0]) * np.abs(1 - b - f[:, 1]) * np.abs(1 - c - f[:, 2])
                out = out + w * h
    return out * 2 - 1


def soft(x, a, b):
    t = np.clip((x - a) / (b - a), 0, 1)
    return t * t * (3 - 2 * t)


def egg(p, at, size):
    """How far inside an egg: over nothing is in it, and 1 is the middle."""
    return 1 - np.linalg.norm((p - np.array(at)) / np.array(size), axis=1)


def mix(a, b, t):
    return a + (b - a) * np.asarray(t)[:, None]


def in_head(p):
    return p[:, 1] - 1.17 + (p[:, 2] - 0.75) * 0.9 > 0


def white(p):
    """Over nothing where he is white, and by about how far, in the same measure
    as he is."""
    x, y, z = p.T
    left = x > 0
    # The saddle, and the line along his side that it comes down to. On his left
    # white goes right up in front of the thigh, and back across the top of it.
    line = np.interp(z, [-0.75, -0.5, -0.3, -0.05, 0.1, 0.3], [0.45, 0.5, 0.6, 0.63, 0.6, 0.62])
    notch = np.interp(z, [-0.5, -0.38, -0.24, -0.14, -0.03, 0.04], [0, 0.13, 0.27, 0.25, 0.09, 0])
    small = np.interp(z, [-0.5, -0.38, -0.3, -0.2], [0, 0.12, 0.13, 0])
    body = line + np.where(left, notch, small) - y
    # In front of it he is white to the ground, but for a strip down the back of
    # his neck that is more on the right of it.
    front = np.where(left, 0.31, 0.36) - 0.12 * (y - 0.75)
    strip = 0.075 - np.abs(x + 0.06)
    strip = np.where((y > 0.9) & (y - 0.9 > (z - 0.46) * 0.93), strip, -0.05)
    body = np.maximum(body, np.minimum(z - front, -strip))
    # Hind legs are ginger down to the foot, and white inside at the top.
    hind = (z < -0.12) & (np.abs(x) > 0.045) & (y < 0.66)
    socks = np.maximum(0.17 - y, np.minimum(0.095 - np.abs(x), y - 0.42))
    high = np.where(left, notch, small) + line - y
    body = np.where(hind & (y < 0.6), np.maximum(socks, np.where(y > 0.5, high, -1)), body)
    # The ginger on his chest, and the cuffs on his forelegs.
    for at, size in (
        ((0.12, 0.83, 0.6), (0.1, 0.11, 0.13)),
        ((0.175, 0.42, 0.43), (0.085, 0.13, 0.085)),
        ((-0.15, 0.29, 0.45), (0.075, 0.085, 0.085)),
        ((0.1, 0.2, 0.46), (0.04, 0.05, 0.05)),
    ):
        body = np.minimum(body, -egg(p, at, size) * 0.09)
    # The blaze: a point up between the eyes, a little to his left, and wide
    # enough at the bottom to take in his whole mouth.
    wide = np.interp(y, [1.13, 1.165, 1.19, 1.215, 1.25, 1.3, 1.36], [0.17, 0.115, 0.076, 0.052, 0.037, 0.021, -0.008])
    blaze = wide - np.abs(x - 0.01 * soft(y, 1.2, 1.3))
    blaze = np.where(z > 0.86, blaze, -0.05)
    under = 1.125 + 0.1 * (0.86 - z) - y
    head = np.maximum(blaze, under)
    return np.where(in_head(p), head, np.where(z < -0.7, -0.1, body))


def colour(p, n, down):
    """What colour he is. `down` is how deep in the fur, 0 at the tips."""
    x, y, z = p.T
    edge = white(p) + 0.012 * noise(p, 26, 1) + 0.006 * noise(p, 75, 2)
    head = in_head(p)
    ginger = np.tile(GINGER, (len(p), 1))
    # Tabby, very faintly, round his body, and plainly on his forehead.
    wave = np.sin(z * 27 + 2.2 * noise(p, 4, 3) + 3 * np.abs(x)) * 0.5 + 0.5
    body = 0.4 * wave**2 * soft(y, 0.45, 0.75) + 0.3 * soft(y, 0.88, 1.0)
    legs = (0.35 * (np.sin(y * 52 + 1.5 * noise(p, 6, 4)) * 0.5 + 0.5) ** 2) * (y < 0.5)
    lines = np.cos((x - 0.004) * 125 / (0.8 + 1.6 * np.clip(y - 1.25, 0, 1)) + 0.7 * noise(p, 14, 5)) * 0.5 + 0.5
    brow = 1.15 * soft(lines, 0.3, 0.8) * soft(y, 1.285, 1.325) * (np.abs(x) < 0.125) * soft(-y, -1.385, -1.36)
    side = np.sin(y * 75 + (z - 0.9) * 22 + 0.6 * noise(p, 12, 6)) * 0.5 + 0.5
    cheek = side**3 * soft(np.abs(x), 0.09, 0.12) * (y < 1.29) * 0.75
    dark = np.where(head, np.maximum(brow, cheek), np.maximum(body, legs))
    ginger = mix(ginger, np.tile(STRIPE, (len(p), 1)), np.clip(dark, 0, 0.9))
    # Paler round the eyes, down his sides, and on his muzzle.
    d = np.linalg.norm(np.stack([np.abs(x), y, z], 1) - EYE, axis=1)
    pale = np.where(head, 0.55 * soft(-d, -0.085, -0.05), 0.4 * soft(-y, -0.75, -0.55) * (y > 0.4))
    ginger = mix(ginger, np.tile(PALE, (len(p), 1)), pale)
    # His tail goes from ginger to nearly white.
    t = soft(-z, 0.72, 1.7) * (z < -0.7)
    ginger = mix(ginger, np.tile(PALE, (len(p), 1)), np.clip(t * 2.2, 0, 1) * 0.8)
    ginger = mix(ginger, np.tile(CREAM, (len(p), 1)), soft(t, 0.3, 0.95))
    out = mix(ginger, np.tile(WHITE, (len(p), 1)), soft(edge, -0.005, 0.005))
    # Deeper in, ginger is darker, and white is only a little.
    deep = mix(np.array([[0.2, 0.3, 0.38]]), np.array([[0.09, 0.1, 0.11]]), soft(edge, -0.005, 0.005))
    return out * (1 - np.asarray(down)[:, None] * deep)


def to_mouth(a):
    """How far from his mouth, or the line down to it from his nose. Both sides
    are the left one here."""
    down = np.linspace((0, 1.184, 1.085), (0, 1.156, 1.083), 7)
    along = np.concatenate([np.linspace((0, 1.153, 1.078), (0.026, 1.138, 1.07), 8), np.linspace((0.026, 1.138, 1.07), (0.056, 1.139, 1.035), 8)])
    return np.min([np.linalg.norm(a - q, axis=1) for q in (*down, *along)], 0)


def bare(p, n):
    """How bald he is at a spot, and what colour the skin there is."""
    x, y, z = p.T
    a = np.stack([np.abs(x), y, z], 1)
    out = np.zeros(len(p))
    skin = np.tile(PINK, (len(p), 1))

    def on(much, c):
        nonlocal out, skin
        much = np.clip(much, 0, 1)
        skin = mix(skin, np.tile(c, (len(p), 1)), much)
        out = np.maximum(out, much)

    # Inside the ears.
    inner = np.max([egg(a, (t[0], t[1], t[2]), (t[3] * 1.2, 0.05, t[4] + 0.012)) for t in EAR_IN], 0)
    on(soft(inner, 0.0, 0.12) * (n[:, 2] > -0.1) * (y > 1.325) * 0.95, PINK)
    # Round the eyes, and the tear marks under them.
    e = (a - EYE) @ eye_axes().T
    ring = np.maximum(np.abs(e[:, 0]) / GAP[0], 0) ** 2 + (np.abs(e[:, 1]) / GAP[1]) ** 2
    on(soft(-ring, -1.45, -1.12) * (e[:, 2] > 0), RIM)
    tear = egg(a, (0.041, 1.222, 1.0), (0.011, 0.026, 0.03))
    on(0.6 * soft(tear, 0, 0.5), STAIN)
    # The nose is a triangle, and pink; the lips are too.
    wide = np.interp(y, [1.17, 1.182, 1.204, 1.212], [0, 0.012, 0.026, 0.018])
    on(soft(wide - np.abs(x), -0.002, 0.002) * soft(1.214 - y, 0, 0.004) * (z > 1.066), NOSE)
    on(0.3 * soft(-to_mouth(a), -0.01, -0.005) * (z > 0.99), LIP)
    # A freckle, on the bridge of it.
    on(0.5 * soft(egg(p, (0.006, 1.236, 1.055), (0.009, 0.008, 0.03)), 0, 0.4), STAIN)
    # And what is under his feet: four beans and a big one.
    for foot in (0.545, -0.4):
        under = (n[:, 1] < -0.25) & (y < 0.06)
        for q, s in zip(((0.074, foot - 0.01), (0.105, foot + 0.012), (0.138, foot + 0.012), (0.169, foot - 0.01)), (1, 1, 1, 1)):
            on(soft(1 - np.hypot((a[:, 0] - q[0]) / 0.0145, (z - q[1]) / 0.02), 0, 0.3) * under, PINK)
        on(soft(1 - np.hypot((a[:, 0] - 0.122) / 0.036, (z - foot + 0.062) / 0.027), 0, 0.25) * under, PINK)
    return out, skin


# ---- putting his head on ------------------------------------------------------

# His head is a bit big for him, is carried low, and his nose stands well out in
# front of his eyes: how much bigger, how far to move it, where along it the nose
# starts and how long that is, next to how it was sculpted.
HEAD_BIGGER = 1.09
HEAD_MOVES = np.array((0, -0.165, -0.07))
NOSE_FROM, NOSE_KEPT = 0.995, 1.3
# The corners of his eyes lie flat to the ball of them, or each is down a hole.
EYES_KEPT = 0.6


# His ears face half to the side: how far each is turned round where it grows.
EAR_TURNS = 0.62
EAR_AT = np.array(EAR[0][:3])


def round_ears(p, ear, spin=None):
    """Turns whatever is so much his ear, or the way that it faces."""
    s = np.sign(p[:, 0]) if spin is None else spin
    a = EAR_TURNS * ear * s
    on = 0 if spin is not None else EAR_AT * np.stack([s, np.ones(len(p)), np.ones(len(p))], 1)
    q = p - on
    c, d = np.cos(a), np.sin(a)
    return np.stack([q[:, 0] * c + q[:, 2] * d, q[:, 1], q[:, 2] * c - q[:, 0] * d], 1) + on


def put_on(p, share, neck):
    """Where a corner goes that is so much his head, and so much the neck."""
    q = np.array(p, float)
    past = np.maximum(q[:, 2] - NOSE_FROM, 0)
    off = np.linalg.norm(np.abs(q) * (1, 0, 0) + q * (0, 1, 1) - EYE, axis=1)
    kept = EYES_KEPT + (NOSE_KEPT - EYES_KEPT) * soft(off, 0.055, 0.095)
    q[:, 2] -= past * (1 - kept) * share
    on = np.array((0, 1.17, 0.75))
    q += ((q - on) * (HEAD_BIGGER - 1) + HEAD_MOVES) * share[:, None]
    return q + HEAD_MOVES * 0.55 * neck[:, None]
