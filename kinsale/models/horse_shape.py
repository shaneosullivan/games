"""
What a horse is shaped like: used by horse.py.

It is sculpted as a field and not as pieces. Each muscle and bone is a tube or
an egg, and what is stored for every point in space is how far it is from the
nearest of them, with neighbours melted into each other. The skin is where that
comes to nothing. So there is one skin, with no seams in it anywhere: a leg is
not stuck on to a shoulder, it grows out of it.

In metres, as the game has it: it stands on y = 0 and faces +z, and its own left
is +x. Only that half is described; the other is its reflection.
"""

import numpy as np

STEP = 0.009

# Each tube: how softly it melts into what is there already, and its rings: x,
# y, z, and how far it goes to the side and fore and aft (or up and down).
TRUNK = [
    (0, 1.16, -0.775, 0.06, 0.1),
    (0, 1.145, -0.71, 0.15, 0.175),
    (0, 1.13, -0.58, 0.225, 0.232),
    (0, 1.13, -0.42, 0.252, 0.258),
    (0, 1.112, -0.22, 0.25, 0.258),
    (0, 1.072, 0.0, 0.268, 0.29),
    (0, 1.062, 0.2, 0.264, 0.308),
    (0, 1.08, 0.38, 0.23, 0.312),
    (0, 1.1, 0.52, 0.2, 0.27),
    (0, 1.1, 0.64, 0.15, 0.2),
    (0, 1.09, 0.71, 0.075, 0.115),
]
NECK = [
    (0, 1.12, 0.34, 0.145, 0.235),
    (0, 1.225, 0.475, 0.134, 0.25),
    (0, 1.36, 0.6, 0.112, 0.226),
    (0, 1.5, 0.705, 0.092, 0.197),
    (0, 1.62, 0.8, 0.08, 0.164),
    (0, 1.712, 0.88, 0.073, 0.13),
    (0, 1.775, 0.925, 0.056, 0.085),
]
SKULL = [
    (0, 1.795, 0.93, 0.05, 0.05),
    (0, 1.757, 0.982, 0.077, 0.074),
    (0, 1.696, 1.04, 0.083, 0.082),
    (0, 1.626, 1.102, 0.066, 0.076),
    (0, 1.555, 1.168, 0.053, 0.069),
    (0, 1.485, 1.228, 0.048, 0.061),
    (0, 1.43, 1.276, 0.055, 0.061),
    (0, 1.396, 1.304, 0.05, 0.05),
]
JAW = [
    (0, 1.65, 0.97, 0.052, 0.07),
    (0, 1.575, 1.03, 0.048, 0.06),
    (0, 1.49, 1.118, 0.037, 0.042),
    (0, 1.42, 1.2, 0.038, 0.034),
    (0, 1.382, 1.245, 0.036, 0.031),
]
FORE = [
    (0.135, 0.92, 0.42, 0.062, 0.125),
    (0.139, 0.83, 0.432, 0.064, 0.108),
    (0.141, 0.73, 0.444, 0.059, 0.086),
    (0.138, 0.63, 0.45, 0.047, 0.063),
    (0.135, 0.535, 0.452, 0.039, 0.047),
    (0.133, 0.465, 0.457, 0.046, 0.052),
    (0.132, 0.41, 0.452, 0.038, 0.046),
    (0.131, 0.35, 0.447, 0.03, 0.041),
    (0.131, 0.25, 0.446, 0.03, 0.042),
    (0.131, 0.19, 0.448, 0.039, 0.049),
    (0.131, 0.138, 0.473, 0.033, 0.037),
    (0.131, 0.098, 0.493, 0.041, 0.045),
    (0.131, 0.08, 0.5, 0.051, 0.056),
    (0.131, 0.04, 0.515, 0.056, 0.063),
    (0.131, -0.02, 0.538, 0.065, 0.074),
]
HIND = [
    (0.11, 1.2, -0.5, 0.115, 0.17),
    (0.128, 1.08, -0.5, 0.122, 0.21),
    (0.143, 0.95, -0.475, 0.11, 0.196),
    (0.148, 0.84, -0.468, 0.09, 0.165),
    (0.145, 0.745, -0.502, 0.07, 0.122),
    (0.141, 0.655, -0.55, 0.053, 0.085),
    (0.138, 0.575, -0.598, 0.045, 0.063),
    (0.137, 0.505, -0.606, 0.039, 0.055),
    (0.136, 0.42, -0.598, 0.032, 0.045),
    (0.135, 0.29, -0.589, 0.032, 0.045),
    (0.135, 0.205, -0.585, 0.04, 0.051),
    (0.135, 0.148, -0.558, 0.034, 0.038),
    (0.135, 0.102, -0.537, 0.041, 0.045),
    (0.135, 0.084, -0.531, 0.05, 0.054),
    (0.135, 0.042, -0.516, 0.055, 0.061),
    (0.135, -0.02, -0.493, 0.063, 0.071),
]
TUBES = [
    (0, TRUNK),
    # The withers, and the backbone to the croup.
    (0.09, [(0, 1.31, 0.02, 0.035, 0.05), (0, 1.365, 0.17, 0.036, 0.055), (0, 1.398, 0.3, 0.038, 0.058), (0, 1.392, 0.42, 0.04, 0.056), (0, 1.38, 0.54, 0.04, 0.05)]),
    (0.09, NECK),
    # The crest of it, and the windpipe.
    (0.05, [(0, 1.38, 0.47, 0.035, 0.045), (0, 1.545, 0.575, 0.03, 0.04), (0, 1.695, 0.69, 0.028, 0.036), (0, 1.8, 0.815, 0.027, 0.034), (0, 1.825, 0.9, 0.026, 0.03)]),
    (0.045, SKULL),
    (0.03, JAW),
    # Shoulder blade, the point of the shoulder, and the muscle behind them.
    (0.08, [(0.11, 1.3, 0.36, 0.055, 0.09), (0.14, 1.16, 0.46, 0.06, 0.115), (0.145, 1.02, 0.57, 0.06, 0.095)]),
    (0.08, [(0.155, 1.1, 0.42, 0.06, 0.115), (0.156, 0.98, 0.4, 0.063, 0.118), (0.144, 0.87, 0.392, 0.05, 0.085)]),
    (0.07, [(0.13, 1.01, 0.58, 0.065, 0.09), (0.138, 0.92, 0.51, 0.06, 0.085)]),
    (0.055, FORE),
    # The breast.
    (0.08, [(0.03, 1.19, 0.6, 0.05, 0.07), (0.065, 1.04, 0.64, 0.06, 0.075), (0.07, 0.94, 0.6, 0.055, 0.07)]),
    (0.12, HIND),
    # Hamstrings, from the seat down to the gaskin: the round of the quarters.
    (0.09, [(0.075, 1.2, -0.7, 0.065, 0.085), (0.1, 1.08, -0.705, 0.075, 0.1), (0.122, 0.95, -0.665, 0.07, 0.092), (0.135, 0.82, -0.615, 0.05, 0.07), (0.138, 0.72, -0.6, 0.032, 0.045)]),
    # The stifle, and the fold of skin at the flank.
    (0.09, [(0.15, 0.97, -0.35, 0.07, 0.085), (0.155, 0.88, -0.355, 0.06, 0.075)]),
    # The point of the hock, and the tendon up from it.
    (0.035, [(0.138, 0.56, -0.634, 0.02, 0.022), (0.138, 0.61, -0.636, 0.018, 0.021), (0.137, 0.69, -0.618, 0.016, 0.02), (0.134, 0.79, -0.59, 0.024, 0.032)]),
    # The cheek.
    (0.025, [(0.05, 1.685, 0.965, 0.03, 0.068), (0.052, 1.63, 0.998, 0.03, 0.074), (0.044, 1.585, 1.045, 0.024, 0.05)]),
    # Over the eye, and round the nostril.
    (0.022, [(0.068, 1.742, 1.03, 0.022, 0.022), (0.071, 1.708, 1.062, 0.02, 0.02)]),
    (0.016, [(0.037, 1.46, 1.298, 0.021, 0.023), (0.04, 1.428, 1.315, 0.021, 0.022)]),
    (0.018, [(0.042, 1.8, 0.928, 0.028, 0.022), (0.05, 1.848, 0.93, 0.037, 0.025), (0.057, 1.9, 0.94, 0.03, 0.02), (0.056, 1.952, 0.955, 0.009, 0.009)]),
]
# And what is cut out of it: the inside of the ear, the nostril, the eye, the
# groove down the throat, and the cleft of the breast.
CUTS = [
    (0.008, [(0.054, 1.838, 0.957, 0.019, 0.014), (0.061, 1.89, 0.965, 0.019, 0.015), (0.06, 1.93, 0.972, 0.008, 0.01)]),
    (0.008, [(0.052, 1.462, 1.322, 0.011, 0.011), (0.056, 1.434, 1.332, 0.015, 0.014)]),
    (0.01, [(0.101, 1.722, 1.05, 0.021, 0.019), (0.101, 1.71, 1.06, 0.021, 0.019)]),
    (0.06, [(0.0, 1.06, 0.82, 0.03, 0.05), (0.0, 0.9, 0.745, 0.03, 0.05)]),
]
# The eyelids, which go on once the eye is cut.
LIDS = [
    (0.012, [(0.083, 1.727, 1.028, 0.011, 0.01), (0.093, 1.741, 1.05, 0.012, 0.01), (0.083, 1.731, 1.075, 0.011, 0.01)]),
    (0.012, [(0.083, 1.708, 1.034, 0.009, 0.008), (0.09, 1.697, 1.053, 0.009, 0.008), (0.083, 1.704, 1.073, 0.009, 0.008)]),
]
# Muscle under skin, seen from the side: lines that are pressed in a little, or
# out where the first number is less than nothing. How deep, how wide, and the
# height and distance forward of each point along it.
MARKS = [
    # Behind the shoulder and the elbow; in front of the blade; the ridge of the
    # blade; and between the shoulder and the upper arm.
    (0.013, 0.036, [(1.27, 0.17), (1.04, 0.215), (0.86, 0.285)]),
    (0.011, 0.03, [(1.4, 0.4), (1.23, 0.55), (1.1, 0.655)]),
    (0.006, 0.02, [(1.34, 0.32), (1.2, 0.42), (1.09, 0.505)]),
    (0.009, 0.026, [(1.09, 0.505), (0.97, 0.485), (0.88, 0.5)]),
    (-0.01, 0.045, [(1.12, 0.35), (0.98, 0.36)]),
    # The groove down the neck.
    (0.01, 0.02, [(1.58, 0.92), (1.53, 0.885), (1.39, 0.815), (1.24, 0.72)]),
    # The point of the hip, the flank, and the line down the hamstrings.
    (-0.014, 0.05, [(1.27, -0.29), (1.25, -0.32)]),
    (0.017, 0.045, [(1.24, -0.18), (1.1, -0.195), (0.94, -0.25)]),
    (0.01, 0.026, [(1.22, -0.6), (1.02, -0.6), (0.86, -0.555), (0.74, -0.54)]),
    (-0.008, 0.04, [(0.9, -0.36), (0.88, -0.37)]),
    # The tendons behind the cannons.
    (0.006, 0.011, [(0.4, 0.436), (0.23, 0.43)]),
    (0.006, 0.011, [(0.46, -0.606), (0.25, -0.6)]),
    # Along the cheek bone, and the mouth.
    (-0.005, 0.013, [(1.665, 1.065), (1.58, 1.125)]),
    (0.007, 0.009, [(1.398, 1.29), (1.445, 1.215)]),
]
# Which of the tubes are head and which are leg, for one built differently.
HEADS = (4, 5, 15, 16, 17, 18)
LEGS = (9, 11, 14)
EARS = 18
EYE = (0.074, 1.718, 1.052, 0.0235)


class Build:
    """How another breed is built: where everything goes that is on a horse."""

    def __init__(self, high, along, wide, body, leg, head, broad=1.0, ear=1.0):
        # Heights on a horse, and on this one.
        self.high = np.array(high, float)
        self.along, self.wide, self.body, self.leg, self.head = along, wide, body, leg, head
        # How wide its head is for its length, and how big its ears are for that.
        self.broad, self.ear = broad, ear
        self.poll = np.array((0, 1.79, 0.93))

    def up(self, y):
        a, b = self.high
        return np.where(y < a[0], b[0] + (y - a[0]) * (b[1] - b[0]) / (a[1] - a[0]), np.interp(y, a, b))

    def place(self, p, what="body"):
        """Where a point goes."""
        p = np.asarray(p, float)
        if what == "head":
            to = self.place(self.poll)
            return to + (p[..., :3] - self.poll) * self.head * np.array([self.broad, 1, 1])
        out = p[..., :3].copy()
        out[..., 0] = p[..., 0] * self.wide
        out[..., 1] = self.up(p[..., 1])
        out[..., 2] = p[..., 2] * self.along
        return out

    def tube(self, tube, what):
        p = np.array(tube, float)
        size = {"body": self.body, "leg": (self.leg, self.leg), "head": (self.head * self.broad, self.head * self.broad**0.5)}[what]
        return np.hstack([self.place(p, what), p[:, 3:] * np.array(size)])

    def tubes(self):
        kind = lambda k: "head" if k in HEADS else "leg" if k in LEGS else "body"
        small = lambda what: self.head if what == "head" else self.along
        def ears(t):
            t = np.array(t, float)
            t[:, :3] = t[0, :3] + (t[:, :3] - t[0, :3]) * self.ear
            t[:, 3:] *= self.ear**0.6
            return t

        tubes, cuts = list(TUBES), list(CUTS)
        tubes[EARS] = (TUBES[EARS][0], ears(TUBES[EARS][1]))
        cuts[0] = (CUTS[0][0], ears(np.vstack([[0.042, 1.8, 0.928, 0, 0], CUTS[0][1]]))[1:])
        on = [(k * small(kind(n)), self.tube(t, kind(n))) for n, (k, t) in enumerate(tubes)]
        off = [(k * small(w), self.tube(t, w)) for (k, t), w in zip(cuts, ("head", "head", "head", "body"))]
        lids = [(k * self.head, self.tube(t, "head")) for k, t in LIDS]
        return on, off, lids


HORSE = Build([(0, 1, 2), (0, 1, 2)], 1, 1, (1, 1), 1, 1)
# Hardly up to a grown person's waist. It is short, and its legs are too for the
# rest of it, with a neck as thick as a horse's; and its head is nearly half as
# long as its body.
SHETLAND = Build(
    [(0, 0.1, 0.8, 1.2, 1.8, 2.1), (0, 0.078, 0.465, 0.795, 1.13, 1.33)],
    0.7, 0.82, (0.86, 0.86), 0.84, 0.86, broad=1.2, ear=0.62,
)


def rings(tube, fine=7):
    """The same tube with many more rings, gone round smoothly."""
    p = np.array(tube, float)
    if len(p) < 3:
        fine = 5
    q = np.vstack([2 * p[0] - p[1], p, 2 * p[-1] - p[-2]])
    out = []
    for k in range(1, len(q) - 2):
        for t in np.arange(fine) / fine:
            a, b, c, d = q[k - 1 : k + 3]
            out.append(
                0.5
                * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t**3)
            )
    out.append(p[-1])
    out = np.array(out)
    out[:, 3:] = np.maximum(out[:, 3:], 0.004)
    return out


def tube_far(p, tube):
    """How far each of some points is outside a tube."""
    r = rings(tube)
    far = np.full(p.shape[:-1], 1e3, np.float32)
    for a, b in zip(r[:-1], r[1:]):
        way = b[:3] - a[:3]
        long = np.linalg.norm(way)
        way = way / long
        side = np.array([1.0, 0, 0]) - way * way[0]
        side /= np.linalg.norm(side)
        up = np.cross(way, side)
        q = p - a[:3]
        s = q @ way
        t = np.clip(s / long, 0, 1)
        over = s - t * long
        rs = a[3] + (b[3] - a[3]) * t
        ru = a[4] + (b[4] - a[4]) * t
        # From the point on the middle line, so that it leans with it.
        u = (q @ side) / rs
        v = (q @ up) / ru
        w = over / np.minimum(rs, ru)
        k1 = np.sqrt(u * u + v * v + w * w) + 1e-6
        k2 = np.sqrt((u / rs) ** 2 + (v / ru) ** 2 + (w / np.minimum(rs, ru)) ** 2) + 1e-6
        far = np.minimum(far, k1 * (k1 - 1) / k2)
    return far


def melt(a, b, k):
    if k <= 0:
        return np.minimum(a, b)
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * h * k / 6


def field(build=HORSE):
    """How far every point of a grid is outside the skin, and where its first
    corner is. Both halves."""
    on, off, lids = build.tubes()
    lo = np.array([0.0, -0.045, -0.93])
    hi = np.array([0.36, 2.02, 1.44])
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

    for k, tube in on:
        box = near(tube, 0.1)
        far[box] = melt(far[box], tube_far(grid[box], tube), k)
    for k, tube in off:
        box = near(tube, 0.05)
        far[box] = -melt(-far[box], tube_far(grid[box], tube), k)
    for k, tube in lids:
        box = near(tube, 0.05)
        far[box] = melt(far[box], tube_far(grid[box], tube), k)
    for deep, wide, line in MARKS:
        what = "head" if line[0][0] > 1.3 and line[0][1] > 1 else "body"
        p = build.place([(0.1, y, z) for y, z in line], what)[:, 1:]
        small = build.head if what == "head" else build.along
        tube = [(0.1, y, z, 0.01, 0.01) for y, z in p]
        box = (slice(None), *near(tube, 3 * wide * small)[1:])
        q = grid[box][0, :, :, 1:]
        d = np.full(q.shape[:2], 9.0)
        for a, b in zip(p[:-1], p[1:]):
            t = np.clip((q - a) @ (b - a) / ((b - a) @ (b - a)), 0, 1)[..., None]
            d = np.minimum(d, np.linalg.norm(q - a - t * (b - a), axis=-1))
        # Not across the middle, where the two sides meet.
        out = np.clip((axes[0] - 0.015) / 0.05, 0, 1)[:, None, None]
        far[box] += deep * small * out * np.exp(-((d / (wide * small)) ** 2))
    # Flat on the ground.
    far = np.maximum(far, -grid[..., 1])
    both = np.concatenate([far[:0:-1], far], 0)
    return both, np.array([-(n[0] - 1) * STEP, lo[1], lo[2]])


def look_up(both, first, p, step=STEP):
    """The field at any points, from the grid."""
    u = (p - first) / step
    i = np.clip(np.floor(u).astype(int), 0, np.array(both.shape) - 2)
    f = u - i
    out = 0
    for a in (0, 1):
        for b in (0, 1):
            for c in (0, 1):
                w = np.abs(1 - a - f[:, 0]) * np.abs(1 - b - f[:, 1]) * np.abs(1 - c - f[:, 2])
                out = out + w * both[i[:, 0] + a, i[:, 1] + b, i[:, 2] + c]
    return out


def slope(both, first, p, d=0.007):
    """Which way is out of the skin at some points."""
    g = np.stack(
        [
            look_up(both, first, p + np.eye(3)[i] * d) - look_up(both, first, p - np.eye(3)[i] * d)
            for i in range(3)
        ],
        -1,
    )
    return g / (np.linalg.norm(g, axis=1, keepdims=True) + 1e-9)
