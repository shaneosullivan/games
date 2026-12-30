"""
Build the three rally cars, each into a file of its own.

    npm --prefix kinsale run models

which is `blender -b --factory-startup -P kinsale/models/rally.py`. With `--
stratos` after it only that one is made, and with a `picture.png` too there are
pictures of it to look at. The .glb files are checked in.

  stratos   the Stratos HF of 1974, Group 4, in Alitalia's colours
  fulvia    the Fulvia Coupe 1.6 HF, in the blue of one that lives in Cork
  delta     the Delta HF Integrale of 1992, Group A, in Martini's

They were made from the published sizes and from photographs of the real ones.
As in kart.py +X is the driver's right, +Y is forwards and +Z is up, and what
moves is an object of its own: steer_L, steer_R, wheel_FL, wheel_FR, axle and
steering. Where the wheels are is in RALLY in src/config.ts as well.
"""

import math
import pathlib
import sys

import bmesh
import bpy
from mathutils import Matrix, Vector

HERE = pathlib.Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
from carkit import (  # noqa: E402
    Livery, both, box, cabin, curve, cut, ease, flip, hole, hull, inside, join,
    keep, lathe, lettering, link, material, painted, pane, plate, rod, rounded, sheet,
    solid, spread, tube,
)

ASSETS = HERE.parent / "src" / "assets"
WHITE, GREEN, RED, BLACK = 0xF4F4F0, 0x0B7A3B, 0xD8261C, 0x14161A


class Kit:
    """The stuff that all of them are made of."""

    def __init__(self):
        m = material
        self.black = m("plastic", 0x16171A, 0.55)
        self.dark = m("under", 0x0E0F11, 0.9)
        self.rubber = m("rubber", 0x1B1B1D, 0.88)
        self.chrome = m("chrome", 0xD5D9DE, 0.16, 0.9)
        self.steel = m("steel", 0x8F959C, 0.4, 0.7)
        self.glass = m("glass", 0x1A2428, 0.05, 0.0, 0.38)
        self.lens = m("lens", 0xF2F6F8, 0.08, 0.1, glow=0.25)
        self.amber = m("amber", 0xF08A1C, 0.2, glow=0.1)
        self.red = m("tail", 0xC4161A, 0.2, glow=0.12)
        self.cage = m("cage", 0xD9DBDC, 0.4)
        self.seat = m("seat", 0x24262B, 0.95)
        self.belt = m("belt", 0xC8221E, 0.8)
        self.mat = m("carpet", 0x1E1F22, 0.95)
        # Inside.
        self.white = m("ivory", 0xE9E6DA, 0.6)
        self.wood = m("veneer", 0x8A4A1E, 0.3)
        self.grey = m("binnacle", 0x55585D, 0.7)
        self.green = m("screen", 0x6FA36B, 0.3, glow=0.15)
        self.shield = m("boss", 0x1E3F8C, 0.3)


# ---- what they have in common ----------------------------------------------


def tyre(k, r, wide, rim, style, colour, out):
    """About the origin. `out` is the side to be seen."""
    w = wide / 2
    paint = colour
    parts = [
        lathe(
            [
                (-w * 0.8, rim), (-w * 0.98, rim + 0.012), (-w, (r + rim) / 2),
                (-w * 0.95, r * 0.95), (-w * 0.82, r * 0.99), (-w * 0.5, r),
                (w * 0.5, r), (w * 0.82, r * 0.99), (w * 0.95, r * 0.95),
                (w, (r + rim) / 2), (w * 0.98, rim + 0.012), (w * 0.8, rim),
            ],
            k.rubber, 48, smooth=50,
        ),
        lathe(
            [
                (-w * 0.9, rim + 0.007), (-w * 0.9, rim - 0.006),
                (-w * 0.55, rim - 0.022), (w * 0.55, rim - 0.022),
                (w * 0.9, rim - 0.006), (w * 0.9, rim + 0.007),
                (w * 0.75, rim + 0.002), (-w * 0.75, rim + 0.002),
            ],
            paint, 44,
        ),
        # The brake disc, seen between the spokes.
        lathe(
            [(-out * 0.02, 0.05), (-out * 0.02, rim * 0.74), (0, rim * 0.74), (0, 0.05)],
            k.steel, 30,
        ),
    ]
    # Blocks of tread across it.
    n = 40
    for i in range(n):
        for s in (-1, 1):
            a = 2 * math.pi * (i + (0.5 if s > 0 else 0)) / n
            parts.append(
                box(
                    Matrix.Rotation(a, 3, "X") @ Vector((s * w * 0.62, 0, r)),
                    (w * 0.62, 2 * math.pi * r / n * 0.62, 0.007),
                    k.rubber, 0, Matrix.Rotation(a, 3, "X"),
                )
            )
    deep = {"star": 0.25, "slots": 0.3, "turbine": 0.62}[style]
    f = out * w * deep
    R = rim - 0.018

    def ring(profile, sides=40):
        parts.append(lathe([(out * x + f, q) for x, q in profile], paint, sides))

    if style == "star":
        # Campagnolo's five broad spokes, each with a hollow down it.
        for i in range(5):
            t = Matrix.Rotation(2 * math.pi * i / 5, 3, "X")
            for s in (-1, 1):
                rows = []
                for q, wd, x in ((0.05, 0.026, 0.03), (0.1, 0.03, 0.028), (R * 0.75, 0.046, 0.01), (R + 0.004, 0.07, -0.012)):
                    rows.append(
                        [
                            t @ Vector((f + out * (x + e), s * wd * b, q))
                            for b, e in ((0.22, -0.012), (0.42, 0.012), (0.95, 0.012), (1.0, -0.03))
                        ]
                    )
                parts.append(sheet(rows, paint, 0.006))
            rows = [
                [t @ Vector((f + out * (x - 0.012), wd * b, q)) for b in (-0.25, 0.25)]
                for q, wd, x in ((0.05, 0.026, 0.03), (R * 0.75, 0.046, 0.01), (R, 0.07, -0.012))
            ]
            parts.append(sheet(rows, paint, 0.005))
        ring([(-0.02, 0.01), (-0.02, 0.062), (0.034, 0.06), (0.04, 0.05), (0.04, 0.01)], 24)
        nuts, at = 5, 0.043
    elif style == "slots":
        # Cromodora's: a dished face with eight windows near its edge.
        n = 8
        ring([(0.0, 0.02), (0.022, 0.03), (0.026, R * 0.5), (0.01, R * 0.56), (-0.012, R * 0.56), (-0.012, 0.02)])
        ring([(-0.02, R * 0.86), (-0.004, R * 0.86), (0.004, R + 0.004), (-0.02, R + 0.004)])
        for i in range(n):
            t = Matrix.Rotation(2 * math.pi * i / n, 3, "X")
            rows = [
                [t @ Vector((f + out * x, y * b, q)) for b in (-1, -0.5, 0.5, 1)]
                for q, y, x in ((R * 0.5, 0.026, 0.012), (R * 0.7, 0.02, 0.008), (R * 0.9, 0.03, 0.0))
            ]
            parts.append(sheet(rows, paint, 0.012, 0.003))
        parts.append(rod((f, 0, 0), (f + out * 0.05, 0, 0), 0.026, k.chrome, 16, bevel=0.004))
        nuts, at = 4, 0.049
    else:
        # Speedline's: many thin blades out from a flat middle.
        n = 18
        ring([(-0.03, 0.02), (0.0, 0.03), (0.004, R * 0.42), (-0.006, R * 0.47), (-0.03, R * 0.47)])
        ring([(-0.02, R * 0.88), (0.004, R * 0.88), (0.008, R + 0.004), (-0.02, R + 0.004)])
        for i in range(n):
            t = Matrix.Rotation(2 * math.pi * i / n, 3, "X")
            parts.append(
                box(
                    t @ Vector((f - out * 0.004, 0, R * 0.67)),
                    (0.014, R * 0.095, R * 0.48), paint, 0.003, t, 1,
                )
            )
        parts.append(rod((f, 0, 0), (f + out * 0.016, 0, 0), 0.03, k.black, 18, bevel=0.003))
        nuts, at = 5, 0.052
    for i in range(nuts):
        a = 2 * math.pi * (i + 0.5) / nuts
        p = Vector((f, math.sin(a) * at, math.cos(a) * at))
        parts.append(rod(p, p + Vector((out * (0.05 if style == "star" else 0.034), 0, 0)), 0.009, k.steel, 6))
    return parts


def lamp(k, at, r, way=(0, 1, 0), rim=None, deep=0.05, glass=None, ribs=True):
    """A round lamp: a bowl, a rim, and a glass that stands out a little."""
    turn = Vector(way).normalized().to_track_quat("X", "Z").to_matrix().to_4x4()
    glass = glass or k.lens
    parts = [
        lathe([(-deep, r * 0.4), (-deep * 0.6, r * 0.8), (0, r), (0.008, r), (0.012, r * 0.93), (0, r * 0.9)], rim or k.chrome, 28),
        lathe([(0.004, r * 0.92), (0.014, r * 0.7), (0.019, r * 0.35), (0.021, 0.001)], glass, 28, closed=False, smooth=60),
    ]
    if ribs:
        for i in (-2, -1, 0, 1, 2):
            half = math.sqrt(max(0, 0.8 - (i * 0.3) ** 2)) * r
            parts.append(
                box((0.0175 - 0.0022 * i * i, i * r * 0.3, 0), (0.002, 0.004, half * 1.9), k.steel, 0)
            )
    for o in parts:
        o.data.transform(Matrix.Translation(at) @ turn)
    return parts


def bucket(k, x, y, z, lean=0.42):
    """A racing seat, with its belts. `y`, `z` is where whoever is in it sits."""
    rows = []
    for t, dy, dz, w, wing in (
        (0, 0.3, 0.05, 0.2, 0.05), (1, 0.12, 0.0, 0.21, 0.07), (2, -0.08, -0.01, 0.21, 0.09),
        (3, -0.2, 0.08, 0.2, 0.1), (4, -0.27, 0.26, 0.2, 0.12), (5, -0.35, 0.46, 0.21, 0.11),
        (6, -0.4, 0.6, 0.15, 0.06), (7, -0.44, 0.74, 0.12, 0.05),
    ):
        row = []
        for a in (-1, -0.92, -0.6, 0, 0.6, 0.92, 1):
            up = wing if abs(a) == 1 else (wing * 0.45 if abs(a) > 0.9 else 0)
            row.append(
                Vector((x + a * w, y + dy + (up if t > 2 else 0), z + dz + (up if t <= 2 else 0)))
            )
        rows.append(row)
    parts = [sheet(rows, k.seat, 0.03, smooth=60)]
    for s in (-1, 1):
        parts.append(
            sheet(
                [[Vector((x + s * q + d, y + a, z + b)) for d in (-0.024, 0.024)]
                 for q, a, b in ((0.05, -0.375, 0.6), (0.07, -0.3, 0.45), (0.08, -0.22, 0.28), (0.07, -0.15, 0.1))],
                k.belt, 0.004,
            )
        )
    parts.append(box((x, y - 0.02, z - 0.07), (0.34, 0.4, 0.07), k.black, 0.01))
    return parts


def dial(k, x, y, z, r, rim, face, needle, turn=0.6, moves=None):
    """A clock on the dashboard, facing back at whoever drives. The needles of
    the big ones are put in `moves` instead, at nothing, for the game to turn."""
    parts = [
        rod((x, y + 0.01, z), (x, y - 0.012, z), r, rim, 24),
        rod((x, y, z), (x, y - 0.0135, z), r * 0.89, face, 24),
    ]
    big = r > 0.04
    n = 11 if big else 5
    for i in range(n):
        a = math.radians(225 - 270 * i / (n - 1))
        q = r * 0.74
        parts.append(
            box((x + q * math.cos(a), y - 0.0142, z + q * math.sin(a)),
                (r * 0.17, 0.001, r * 0.055), k.white, 0, Matrix.Rotation(-a, 3, "Y"))
        )
    a = math.radians(225 - 270 * (0 if moves is not None else turn))
    hand = parts if moves is None else []
    hand.append(
        rod((x - r * 0.15 * math.cos(a), y - 0.0155, z - r * 0.15 * math.sin(a)),
            (x + r * 0.68 * math.cos(a), y - 0.0155, z + r * 0.68 * math.sin(a)), r * 0.035, needle, 5)
    )
    parts.append(rod((x, y - 0.012, z), (x, y - 0.018, z), r * 0.12, k.black, 10))
    if moves is not None:
        moves.append((hand, (x, y, z)))
    return parts


def dashboard(k, car):
    """What each has in front of the driver, off photographs of the insides."""
    c = car["cab"]
    x = c["seat"][0]
    w, front, d = c["wide"], c["front"], c["dash"]
    dy = c["wheel"][0] + 0.14
    parts = [
        sheet(
            [[Vector((q, a, b)) for q in (-w, -w * 0.5, 0, w * 0.5, w)]
             for a, b in ((front, d + 0.0), (dy + 0.03, d + 0.01), (dy, d - 0.01), (dy + 0.02, d - 0.16), (dy + 0.1, d - 0.2))],
            k.black, 0.012,
        )
    ]
    y = dy - 0.004
    # How fast it goes, and how fast the engine turns, from the left.
    needles = car["needles"] = []

    def toggles(x0, x1, z, n, mats, tall=0.018, wide=0.011):
        for i in range(n):
            q = x0 + (x1 - x0) * i / max(1, n - 1)
            parts.append(box((q, y - 0.007, z), (wide, 0.016, tall), mats[i % len(mats)], 0.002))

    if car["name"] == "stratos":
        # One black panel from door to door: the two big clocks with the small
        # ones about them, then switches, and all the fuses to be got at.
        parts.append(box((0, y + 0.006, d - 0.08), (w * 1.9, 0.014, 0.135), k.dark, 0.004))
        for q, z, r in ((-0.075, -0.06, 0.047), (0.075, -0.06, 0.047), (0.0, -0.035, 0.024),
                        (0.0, -0.092, 0.024), (-0.155, -0.045, 0.025), (0.155, -0.045, 0.025),
                        (-0.155, -0.105, 0.025), (0.155, -0.105, 0.025), (-0.215, -0.06, 0.025)):
            parts.extend(dial(k, x + q, y, d + z, r, k.chrome, k.dark, k.white, 0.35, needles if r > 0.04 else None))
        toggles(-0.12, 0.05, d - 0.04, 7, (k.chrome,))
        toggles(-0.12, 0.05, d - 0.075, 7, (k.belt, k.chrome, k.amber))
        toggles(-0.5, 0.05, d - 0.122, 22, (k.white, k.white, k.belt, k.white, k.amber), 0.016, 0.014)
        # The co-driver's two trip meters, and the drilled plate for their feet.
        for q in (-0.4, -0.25):
            parts.append(box((q, y - 0.004, d - 0.06), (0.11, 0.03, 0.06), k.black, 0.006))
            parts.append(box((q, y - 0.021, d - 0.052), (0.07, 0.003, 0.018), k.white, 0))
        plate_y = front - 0.09
        parts.append(box((-x, plate_y, c["low"] + 0.15), (0.3, 0.008, 0.22), k.steel, 0.003, Matrix.Rotation(-0.35, 3, "X")))
        for i in range(4):
            for j in range(3):
                b = Matrix.Rotation(-0.35, 3, "X") @ Vector(((i - 1.5) * 0.07, -0.005, (j - 1) * 0.066))
                b += Vector((-x, plate_y, c["low"] + 0.15))
                parts.append(rod(b, b + Vector((0, -0.002, 0)), 0.02, k.dark, 12))
    elif car["name"] == "fulvia":
        # Veneer all the way across, under a padded roll.
        parts.append(tube([(q, dy - 0.004, d + 0.004) for q in (-w + 0.02, 0, w - 0.02)], 0.016, k.black, 10))
        parts.append(box((0, y + 0.004, d - 0.075), (w * 1.88, 0.016, 0.125), k.wood, 0.006))
        for q in (-0.135, 0.135):
            parts.extend(dial(k, x + q, y - 0.003, d - 0.075, 0.053, k.chrome, k.dark, k.white, moves=needles))
        for q in (-0.055, 0.0, 0.055):
            parts.extend(dial(k, x + q, y - 0.003, d - 0.048, 0.025, k.chrome, k.dark, k.white, 0.5))
        toggles(-0.09, 0.07, d - 0.055, 6, (k.black,), 0.03, 0.02)
        parts.append(box((-0.01, y - 0.004, d - 0.055), (0.2, 0.006, 0.042), k.chrome, 0.002))
        # Her name, on a bright strip.
        parts.append(box((-0.36, y - 0.003, d - 0.062), (0.3, 0.008, 0.042), k.steel, 0.012))
        o = lettering("Fulvia", "slant", 0.034, k.dark)
        o.data.transform(Matrix.Translation((-0.36, y - 0.0085, d - 0.074)) @ Matrix.Rotation(math.pi / 2, 4, "X"))
        parts.append(o)
        parts.append(tube([(q, dy - 0.05 * (1 - (q / 0.6) ** 4), d - 0.17) for q in (-0.6, -0.5, -0.3, 0, 0.3, 0.5, 0.6)], 0.013, k.black, 8))
        # The co-driver's trip meter hangs under it.
        parts.append(box((-0.3, dy - 0.03, d - 0.215), (0.16, 0.07, 0.065), k.black, 0.008))
        parts.append(box((-0.3, dy - 0.066, d - 0.21), (0.11, 0.003, 0.022), k.white, 0))
    else:
        # A square box over the clocks, a slab of switches, and the computer.
        parts.append(box((x, dy + 0.04, d + 0.012), (0.44, 0.13, 0.05), k.black, 0.012))
        parts.append(box((x, y - 0.002, d - 0.062), (0.42, 0.014, 0.115), k.grey, 0.006))
        for q, r in ((-0.155, 0.032), (-0.062, 0.05), (0.052, 0.05), (0.15, 0.032)):
            parts.extend(dial(k, x + q, y - 0.007, d - 0.06, r, k.black, k.dark, k.amber, 0.55, needles if r > 0.04 else None))
        parts.append(box((-0.035, y - 0.01, d - 0.075), (0.27, 0.04, 0.15), k.dark, 0.006))
        y -= 0.026
        for j, mats in enumerate(((k.belt, k.white, k.white), (k.amber, k.white, k.green), (k.white, k.belt, k.white), (k.white,))):
            toggles(-0.145, 0.075, d - 0.022 - 0.034 * j, 9, mats, 0.02, 0.016)
        y += 0.026
        parts.append(box((-0.4, y - 0.01, d - 0.07), (0.3, 0.05, 0.12), k.grey, 0.008))
        parts.append(box((-0.4, y - 0.036, d - 0.048), (0.2, 0.004, 0.045), k.green, 0))
        toggles(-0.52, -0.28, d - 0.105, 8, (k.white, k.belt))
    # Three pedals, drilled.
    foot = c["wheel"][0] + 0.32
    for q in (-0.1, 0.0, 0.1):
        parts.append(box((x + q, min(foot, front - 0.07), c["low"] + 0.14), (0.055, 0.01, 0.075), k.steel, 0.004, Matrix.Rotation(-0.4, 3, "X")))
    return parts


def inside_of(k, car):
    """Floor, seats, dashboard and cage."""
    c = car["cab"]
    x, y, z = c["seat"]
    w, front, back, sill = c["wide"], c["front"], c["back"], c["low"]
    parts = [
        box((0, (front + back) / 2, sill), (w * 2, front - back, 0.03), k.mat, 0),
        box((0, front, (sill + c["dash"]) / 2), (w * 2, 0.03, c["dash"] - sill), k.mat, 0),
        box((0, back, (sill + c["rear"]) / 2), (w * 2, 0.03, c["rear"] - sill), k.mat, 0),
        # Tunnel, lever and the handbrake that stands up beside it.
        box((0, (front + back) / 2 + 0.15, sill + 0.07), (0.2, front - back - 0.5, 0.14), k.mat, 0.03),
        rod((0.0, y + 0.42, sill + 0.13), (-0.02, y + 0.37, sill + 0.36), 0.008, k.steel, 8),
        rod((-0.02, y + 0.37, sill + 0.35), (-0.023, y + 0.362, sill + 0.4), 0.021, k.black, 10, bevel=0.006),
        rod((0.07, y + 0.3, sill + 0.13), (0.07, y + 0.24, sill + 0.4), 0.012, k.steel, 8),
    ]
    for s in (-1, 1):
        parts.append(box((s * w, (front + back) / 2, (sill + c["belt"]) / 2 - 0.03), (0.02, front - back, c["belt"] - sill - 0.1), k.mat, 0))
        parts += bucket(k, s * abs(x), y, z)
    parts += dashboard(k, car)
    # The cage follows the pillars, just inside them.
    h = c["hoop"]
    r = 0.017
    hoop = [(-h["w"], h["y"], sill), (-h["w"], h["y"], h["belt"]), (-h["top"], h["y"], h["high"]),
            (h["top"], h["y"], h["high"]), (h["w"], h["y"], h["belt"]), (h["w"], h["y"], sill)]
    parts.append(tube(hoop, r, k.cage))
    for s in (-1, 1):
        parts.append(
            tube(
                [(s * h["w"], h["foot"], sill + 0.1), (s * h["w"] * 0.99, h["foot"], h["belt"] - 0.05),
                 (s * h["top"], h["front"], h["high"] - 0.01), (s * h["top"], h["y"], h["high"])],
                r, k.cage,
            )
        )
        if h.get("stay"):
            parts.append(rod((s * h["top"] * 0.9, h["y"], h["high"]), (s * h["top"] * 0.8, *h["stay"]), r, k.cage, 8))
    parts.append(rod((-h["top"], h["front"], h["high"] - 0.01), (h["top"], h["front"], h["high"] - 0.01), r, k.cage, 8))
    parts.append(rod((-h["w"], h["y"], h["belt"] - 0.12), (h["w"], h["y"], h["belt"] - 0.12), r, k.cage, 8))
    parts.append(rod((-h["top"], h["y"], h["high"]), (h["w"], h["y"], sill + 0.2), r * 0.9, k.cage, 8))
    return parts


def horn(k):
    """The button in the middle of the wheel: black and domed, in a bright ring,
    with Lancia's badge on it. That is a shield with a steering wheel on it, and
    the name on a flag across the middle, on a lance."""
    parts = [rod((0, 0, -0.03), (0, 0, 0.002), 0.041, k.black, 40, bevel=0.005)]
    ring = [(0.0355 * math.cos(a), 0.0355 * math.sin(a), 0.0022) for a in (2 * math.pi * i / 48 for i in range(48))]
    parts.append(tube(ring, 0.0016, k.chrome, 8, 0.0001, closed=True))
    parts.append(rod((0, 0, 0.0), (0, 0, 0.0068), 0.034, k.black, 40, bevel=0.0045))
    # Down the right-hand side of the shield from the middle of the top.
    side = [(0, 0.0245), (0.007, 0.0241), (0.0145, 0.0228), (0.0205, 0.0205), (0.0214, 0.0135), (0.0206, 0.005), (0.018, -0.004), (0.0135, -0.0125), (0.0072, -0.0195), (0, -0.0245)]
    shield = side + [(-x, y) for x, y in side[-2:0:-1]]

    def cut_out(size, z, mat, thick):
        return plate([(x * size, y * size - 0.0008, z) for x, y in shield], mat, thick)

    parts.append(cut_out(1.0, 0.0078, k.chrome, 0.002))
    parts.append(cut_out(0.9, 0.0083, k.shield, 0.002))
    # The wheel on it, with four spokes.
    top = 0.0088
    white = material("enamel", 0xE8ECF2, 0.35)
    rim = [(0.0128 * math.cos(a), 0.0128 * math.sin(a), top) for a in (2 * math.pi * i / 40 for i in range(40))]
    parts.append(tube(rim, 0.00105, k.chrome, 6, 0.0001, closed=True))
    for a in (0.25, 0.75, 1.25, 1.75):
        c, n = math.cos(a * math.pi), math.sin(a * math.pi)
        parts.append(rod((0, 0, top), (0.0128 * c, 0.0128 * n, top), 0.0008, k.chrome, 6))
    # The lance up the left of it, and its flag.
    parts.append(rod((-0.0142, -0.0105, top + 0.0006), (-0.0142, 0.0135, top + 0.0006), 0.0006, k.chrome, 6))
    for grow, z, mat in ((0.0008, top + 0.0009, white), (0.0, top + 0.0014, k.shield)):
        x, y = 0.0142 + grow, 0.0046 + grow
        parts.append(plate([(-x, -y, z), (x, -y, z), (x, y, z), (-x, y, z)], mat, 0.0012))
    name = lettering("LANCIA", "serif", 0.0084, white)
    wide = max(v.co.x for v in name.data.vertices) - min(v.co.x for v in name.data.vertices)
    tall = max(v.co.y for v in name.data.vertices)
    name.data.transform(Matrix.Translation((0, -tall * 0.5, top + 0.0024)) @ Matrix.Diagonal((0.0252 / wide, 1, 0.5, 1)))
    parts.append(name)
    return parts


def steering(k, car):
    c = car["cab"]
    y, z, r, lean = c["wheel"]
    x = c["seat"][0]
    ring = [
        (r * math.cos(a), r * math.sin(a), 0)
        for a in (2 * math.pi * i / 36 for i in range(36))
    ]
    style = car["name"]
    parts = [tube(ring, 0.0135, k.wood if style == "fulvia" else k.black, 10, closed=True)]
    spokes = k.black if style == "delta" else k.steel
    # Three flat spokes with a row of holes in each.
    for a in (0, math.pi, -math.pi / 2):
        m = Matrix.Rotation(a, 3, "Z")
        wide = 0.02 if style == "fulvia" else 0.026
        rows = [
            [m @ Vector((q, s * b, z)) for s in (-1, 1)]
            for q, b, z in ((0.02, wide * 0.95, -0.022), (r * 0.5, wide * 0.7, -0.014), (r - 0.006, wide * 0.55, 0.0))
        ]
        parts.append(sheet(rows, spokes, 0.004))
        for q in (0.42, 0.58, 0.74):
            at = m @ Vector((r * q, 0, -0.013 + 0.012 * (q - 0.5)))
            parts.append(rod(at + Vector((0, 0, -0.004)), at + Vector((0, 0, 0.0045)), 0.0065, k.dark, 10))
    parts += horn(k)
    parts.append(rod((0, 0, -0.26), (0, 0, -0.02), 0.014, k.steel, 10))
    # The mark at the top, for when it is straight.
    if style != "fulvia":
        parts.append(box((0, r, 0), (0.02, 0.0285, 0.0285), k.amber if style == "delta" else k.belt, 0.003))
    turn = Matrix.Rotation(lean, 3, "X")
    m = Matrix.Translation((x, y, z)) @ turn.to_4x4()
    for o in parts:
        o.data.transform(m)
    return parts, Vector((x, y, z)), turn


def flap(mat, x, y, z0, z1, wide):
    return sheet(
        [[Vector((x - wide / 2, y - b, z)), Vector((x + wide / 2, y - b, z))]
         for z, b in ((z1, 0.0), ((z0 + z1) / 2, 0.012), (z0, 0.04))],
        mat, 0.008,
    )


def mirror(k, body, x, y, z, paint, wide=0.17, tall=0.1):
    a = rod((x - 0.07, y, z - 0.06), (x, y - 0.01, z - 0.01), 0.011, k.black, 8)
    b = box((x + wide * 0.4, y - 0.02, z + 0.02), (wide, 0.07, tall), paint, 0.022, segments=3)
    c = box((x + wide * 0.4, y - 0.057, z + 0.02), (wide * 0.86, 0.004, tall * 0.78), k.chrome, 0)
    return [a, b, c]


def wiper(k, a, b, on):
    """From the foot of the glass to its tip, lying on it."""
    p = [Vector((a[0] + (b[0] - a[0]) * t / 6, 0, a[1] + (b[1] - a[1]) * t / 6)) for t in range(7)]
    out = []
    for q in p:
        hit, at, normal, _ = on.ray_cast(Vector((q.x, 4, q.z)), Vector((0, -1, 0)))
        if hit:
            out.append(at + normal * 0.014)
    return [tube(out, 0.0055, k.black, 6, 0.01)] if len(out) > 2 else []


def panes_of(k):
    return [None, k.black, k.glass, k.dark, k.chrome]


def wells(k, car):
    """What is behind the wheels, so that nothing is seen through."""
    parts = []
    for y, r, x in ((car["axles"], car["arch"][0], car["well"]), (-car["axles"], car["arch"][1], car["well"])):
        rows = []
        for i in range(15):
            a = math.pi * (0.0 + 1.0 * i / 14)
            rows.append([Vector((q, y + math.cos(a) * r, car["wheel"][0 if y > 0 else 1] + math.sin(a) * r)) for q in (x, car["half"] - 0.05)])
        parts.append(sheet(rows, k.dark))
        bm = bmesh.new()
        ring = [bm.verts.new(row[0]) for row in rows]
        bm.faces.new(ring)
        parts.append(keep(bm, k.dark))
    return both(parts)


def finish(k, car, bodywork, moving):
    """Everything into the few objects that the game looks for."""
    name = car["name"]
    root = join("car", bodywork)
    a, r, t = car["axles"], car["wheel"], car["track"]
    for side, s in (("L", -1), ("R", 1)):
        hub = [
            rod((s * (t[0] - 0.12), a, r[0]), (s * (t[0] - 0.03), a, r[0]), 0.045, k.steel, 14),
            box((s * (t[0] - 0.05), a + 0.1, r[0]), (0.05, 0.06, 0.12), k.steel, 0.008),
        ]
        h = join(f"steer_{side}", hub, (s * t[0], a, r[0]), root)
        parts = tyre(k, r[0], car["tyres"][0], car["rim"], car["style"], car["alloy"], s)
        for o in parts:
            o.data.transform(Matrix.Translation((s * t[0], a, r[0])))
        join(f"wheel_F{side}", parts, (s * t[0], a, r[0]), h)
    parts = [rod((-t[1], -a, r[1]), (t[1], -a, r[1]), 0.03, k.steel, 12)]
    for s in (-1, 1):
        one = tyre(k, r[1], car["tyres"][1], car["rim"], car["style"], car["alloy"], s)
        for o in one:
            o.data.transform(Matrix.Translation((s * t[1], -a, r[1])))
        parts += one
    join("axle", parts, (0, -a, r[1]), root)
    wheel, at, turn = steering(k, car)
    join("steering", wheel, at, root, turn)
    for which, (hand, at) in zip(("speed", "revs"), car["needles"]):
        join(f"needle_{which}", hand, at, root)
    faces = 0
    for o in bpy.context.scene.objects:
        n = sum(len(p.vertices) - 2 for p in o.data.polygons)
        faces += n
        print(f"  {o.name:10} {n:6} triangles, {len(o.data.materials)} materials")
    out = ASSETS / f"{name}.glb"
    bpy.ops.export_scene.gltf(
        filepath=str(out), export_format="GLB", export_yup=True, export_apply=True,
        export_texcoords=True, export_animations=False, export_cameras=False,
        export_lights=False, export_image_format="JPEG", export_image_quality=88,
    )
    print(f"  {name}: {faces} triangles, {out.stat().st_size // 1024} KB")


def arches(car, p, side):
    """How far out the skin is pushed over the wheels."""
    out = 0.0
    for i, y in enumerate((car["axles"], -car["axles"])):
        R = car["arch"][i]
        d = math.hypot(p.y - y, (p.z - car["wheel"][i]) * 1.0)
        if d < R + 0.2:
            f = car["flare"][i]
            out = max(out, f[0] * (1 - ease(R + f[1], R + f[2], d)))
    return out


def body_of(k, car, stations, section, warp, after):
    """The skin of the lower half, with the wheel arches in it. `after` cuts
    whatever else there is to cut."""

    def shaped(p):
        q = warp(p.copy())
        up = ease(car["wheel"][0] - 0.12, car["wheel"][0] + 0.02, q.z)
        if q.x > car["half"] * 0.62:
            q.x += arches(car, q, 0) * up * ease(car["half"] * 0.62, car["half"] * 0.86, q.x)
        return q

    bm = hull(section, stations, shaped)
    sides = lambda c, n: abs(n.x) > 0.25 and c.x > car["half"] * 0.6
    for i, y in enumerate((car["axles"], -car["axles"])):
        R, z = car["arch"][i], car["wheel"][i]
        f = lambda p, y=y, R=R, z=z: (
            math.hypot(p.y - y, p.z - z) - R if p.z > z else abs(p.y - y) - R
        )
        hole(bm, f, Vector((-0.07, 0, 0)), 3, lambda c, n: c.x > car["half"] * 0.6 and c.z < car["wheel"][0] + R + 0.02, False)
    # Nothing under the glass, or it would be seen through it.
    foot = inside(car["cab"]["open"])
    bmesh.ops.delete(
        bm,
        geom=cut(bm, lambda p: foot(p.x, p.y), lambda c, n: n.z > 0.5 and c.z > 0.5),
        context="FACES",
    )
    after(bm)
    del sides
    return bm


def skin(k, bm, paint, name, shift=None):
    mats = panes_of(k)
    mats[0] = paint
    o = keep(bm, mats, name, smooth=38, tidy=False)
    two = both([o])
    for x in two:
        spread(x, shift=shift)
    return two


def louvre(paint, x, y, z, wide, long, lift, tilt=0.0):
    return sheet(
        [[Vector((x + s * wide / 2, y + a, z + b + a * tilt)) for s in (-1, -0.9, 0.9, 1)]
         for a, b in ((long / 2, 0.0), (0, lift * 0.55), (-long / 2, lift))],
        paint, 0.004,
    )


# ---- the Stratos -----------------------------------------------------------


def alitalia(l, view, at, tall, turn=0.0, slant=0.18):
    """The word, with the A that is a tail fin."""
    wide = tall * 4.55
    c, s = math.cos(turn), math.sin(turn)

    def put(x, y):
        x, y = x * tall + y * tall * slant, y * tall
        return (at[0] + x * c - y * s, at[1] + x * s + y * c)

    l.text(view, "litalia", put(0.52, 0), tall, GREEN, "black", wide * 0.76, turn, 0, slant)
    a = -2.25
    l.poly(view, [put(a, -0.5), put(a + 0.3, -0.5), put(a + 0.98, 0.5), put(a + 0.66, 0.5)], GREEN)
    l.poly(view, [put(a + 0.98, 0.5), put(a + 0.66, 0.5), put(a + 0.68, -0.5), put(a + 0.98, -0.5)], GREEN)
    l.poly(view, [put(a + 0.34, -0.5), put(a + 0.62, -0.5), put(a + 0.62, -0.06)], RED)


def hf(l, view, at, tall):
    x, y = at
    d = tall * 0.36
    for i, c in enumerate((GREEN, WHITE, RED)):
        l.rect(view, (x + (i - 1) * d, y + tall * 0.42), d, tall * 0.34, c)
    l.rect(view, (x, y - tall * 0.18), tall * 1.12, tall * 0.7, WHITE)
    l.text(view, "HF", (x, y - tall * 0.18), tall * 0.58, BLACK, "black", tall * 1.0)


def seams(l, both_sides, lines, wide=0.007, colour=0x23262A):
    for view in both_sides:
        s = -1 if view == "L" else 1
        for path in lines:
            l.line(view, [(s * y, z) for y, z in path], wide, colour, smooth=len(path) > 3)


def stratos(k):
    car = {
        "name": "stratos", "axles": 1.09, "wheel": (0.3, 0.315), "track": (0.735, 0.745),
        "tyres": (0.21, 0.27), "rim": 0.195, "style": "star",
        "alloy": material("alloy", 0xF0C419, 0.35), "arch": (0.355, 0.375),
        "flare": ((0.035, 0.02, 0.13), (0.05, 0.02, 0.15)), "half": 0.86, "well": 0.44,
        "cab": {
            "seat": (0.31, -0.2, 0.2), "wide": 0.68, "front": 0.62, "back": -0.55, "low": 0.17,
            "dash": 0.7, "rear": 0.86, "belt": 0.76, "wheel": (0.24, 0.58, 0.155, 1.05),
            "open": [(-0.1, 0.72), (0.3, 0.68), (0.6, 0.3), (0.66, -0.45), (0.5, -0.53), (-0.1, -0.53)],
            "hoop": {"w": 0.62, "y": -0.46, "belt": 0.76, "top": 0.42, "high": 1.03, "front": 0.0, "foot": 0.42},
        },
    }
    l = Livery(WHITE)
    # Over the top: green, with red and white darts running back along the nose
    # to the glass, and again from the roof to the tail.
    l.poly("T", [(1.62, -0.33), (1.62, 0.33), (0.42, 0.62), (0.3, 0.5), (0.3, -0.5), (0.42, -0.62)], GREEN)
    for s in (-1, 1):
        l.poly("T", [(1.55, s * 0.12), (0.5, s * 0.2), (0.5, s * 0.42)], WHITE)
        l.poly("T", [(1.22, s * 0.165), (0.5, s * 0.225), (0.5, s * 0.385)], RED)
        l.line("T", [(1.6, s * 0.03), (0.5, s * 0.05)], 0.022, WHITE, False)
    # The roof, and the engine lid behind it.
    l.poly("T", [(0.34, -0.7), (0.34, 0.7), (-0.6, 0.66), (-0.6, -0.66)], GREEN)
    for s in (-1, 1):
        l.poly("T", [(0.2, s * 0.17), (0.2, s * 0.46), (-0.62, s * 0.47), (-0.62, s * 0.2)], WHITE)
        l.poly("T", [(0.2, s * 0.19), (0.2, s * 0.45), (-0.62, s * 0.45), (-0.62, s * 0.22)], RED)
        l.poly("T", [(-0.5, s * 0.84), (-0.5, s * 0.46), (-1.62, s * 0.3), (-1.62, s * 0.62), (-0.9, s * 0.84)], GREEN)
        l.poly("T", [(-0.6, s * 0.2), (-0.6, s * 0.48), (-1.5, s * 0.36)], WHITE)
        l.poly("T", [(-0.6, s * 0.22), (-0.6, s * 0.45), (-1.4, s * 0.355)], RED)
    l.poly("T", [(-0.5, -0.17), (-0.5, 0.17), (-1.2, 0.13), (-1.2, -0.13)], GREEN)
    for view, s in (("L", -1), ("R", 1)):
        p = lambda pts: [(s * y, z) for y, z in pts]
        # The pillar and what sweeps down from it across the door's back edge.
        l.poly(view, p([(0.5, 0.8), (0.5, 1.3), (-0.95, 1.3), (-0.98, 0.9), (-0.62, 0.83), (-0.2, 0.775)]), GREEN)
        l.poly(view, p([(-0.18, 0.77), (-0.62, 0.83), (-0.68, 0.64), (-0.66, 0.2), (-0.12, 0.2), (-0.34, 0.45)]), GREEN)
        l.poly(view, p([(-0.46, 0.63), (-0.665, 0.2), (-0.19, 0.2)]), WHITE)
        l.poly(view, p([(-0.462, 0.56), (-0.62, 0.225), (-0.25, 0.225)]), RED)
        # Along the sill and round under the nose.
        l.poly(view, p([(2.05, 0.1), (2.05, 0.305), (1.4, 0.3), (0.74, 0.3), (-0.2, 0.3), (-0.2, 0.1)]), GREEN)
        alitalia(l, view, (s * -1.12 if s > 0 else 1.12, 0.775), 0.1, 0.03 * s)
        alitalia(l, view, (s * 1.53, 0.475), 0.05, -0.2 * s)
        hf(l, view, (s * 0.5, 0.6), 0.18)
        l.disc(view, (s * 0.12, 0.52), 0.15, WHITE)
        l.text(view, "14", (s * 0.12, 0.52), 0.19, BLACK, "sans", 0.23)
        l.text(view, "PIRELLI", (s * 0.46, 0.36), 0.045, RED, "sans", 0.26)
        l.rect(view, (s * -1.52, 0.57), 0.11, 0.06, 0x2C9AD0)
        l.text(view, "BILSTEIN", (s * -1.52, 0.57), 0.018, WHITE, "sans", 0.095)
        l.disc(view, (s * -1.63, 0.57), 0.05, 0xF1D21C, 0.032)
        l.poly(view, p([(1.66, 0.365), (1.58, 0.365), (1.57, 0.39), (1.65, 0.39)]), 0xE98A1A)
        l.rect(view, (s * -0.27, 0.665), 0.085, 0.05, BLACK)
        seams(l, [view], [[(0.62, 0.79), (0.63, 0.55), (0.6, 0.26)], [(-0.36, 0.8), (-0.4, 0.5), (-0.36, 0.26)], [(0.6, 0.26), (-0.36, 0.26)]])
    l.poly("F", [(-0.95, 0.1), (0.95, 0.1), (0.95, 0.27), (-0.95, 0.27)], GREEN)
    for s in (-1, 1):
        l.text("F", "LANCIA", (s * 0.4, 0.362), 0.042, BLACK, "serif", 0.22)
    l.text("B", "LANCIA", (-0.27, 0.86), 0.085, BLACK, "serif", 0.42)
    alitalia(l, "B", (0.25, 0.86), 0.085)
    seams_t = [[(0.62, 0.62), (1.68, 0.36), (1.68, -0.36), (0.62, -0.62)], [(-0.52, 0.85), (-0.52, -0.85)]]
    for path in seams_t:
        l.line("T", path, 0.007, 0x23262A, False)
    paint = painted("paint", l)

    c = lambda *keys: curve(keys)
    zc = c((-1.76, 0.86), (-1.5, 0.85), (-1.2, 0.9), (-0.9, 0.98), (-0.55, 1.065), (-0.5, 1.06), (-0.3, 0.84), (0.3, 0.82), (0.62, 0.79), (1.1, 0.68), (1.5, 0.57), (1.8, 0.45), (1.96, 0.385))
    z1 = c((-1.76, 0.86), (-1.5, 0.85), (-1.2, 0.89), (-0.9, 0.96), (-0.55, 1.04), (-0.5, 1.03), (-0.3, 0.83), (0.3, 0.81), (0.62, 0.785), (1.1, 0.675), (1.5, 0.565), (1.8, 0.445), (1.96, 0.38))
    z2 = c((-1.76, 0.84), (-1.4, 0.83), (-1.09, 0.845), (-0.75, 0.83), (-0.45, 0.79), (0.2, 0.765), (0.62, 0.77), (0.95, 0.765), (1.2, 0.735), (1.5, 0.61), (1.8, 0.45), (1.96, 0.37))
    x1 = c((-1.76, 0.5), (-1.2, 0.47), (-0.55, 0.43), (0.3, 0.46), (1.2, 0.4), (1.96, 0.36))
    x2 = c((-1.76, 0.74), (-1.4, 0.76), (-1.0, 0.77), (-0.5, 0.715), (0.3, 0.69), (0.8, 0.7), (1.2, 0.7), (1.6, 0.665), (1.96, 0.6))
    x3 = c((-1.76, 0.8), (-1.4, 0.845), (-1.09, 0.86), (-0.6, 0.825), (0.0, 0.81), (0.6, 0.82), (1.09, 0.84), (1.5, 0.815), (1.8, 0.765), (1.96, 0.7))
    zlow = c((-1.76, 0.42), (-1.55, 0.3), (-1.3, 0.22), (-0.7, 0.17), (0.7, 0.17), (1.5, 0.18), (1.96, 0.23))
    mid = c((-1.76, 0.66), (-1.1, 0.6), (0.0, 0.52), (0.9, 0.52), (1.5, 0.42), (1.96, 0.33))

    def section(y):
        x, low, m = x3(y), zlow(y), mid(y)
        return (
            [(0, zc(y)), (x1(y), z1(y), 0.12), (x2(y), z2(y), 0)],
            [(x, m, 0.16), (x - 0.02, low + 0.1, 0.05), (x - 0.06, low, 0)],
            0.075,
        )

    def warp(p):
        # A nose that comes to a wide point, and a tail that leans in under.
        q = ease(1.2, 1.96, p.y)
        p.y -= 0.22 * q * (abs(p.x) / 0.75) ** 2.4
        t = ease(-1.3, -1.76, p.y)
        p.y += t * max(0, 0.8 - p.z) * 0.3 - t * 0.05 * (1 - (p.x / 0.8) ** 2)
        return p

    def after(bm):
        front = lambda c, n: n.y > 0.3 and c.y > 1.4
        g = inside([(-0.48, 0.255), (0.48, 0.255), (0.47, 0.315), (-0.47, 0.315)], 0.02)
        hole(bm, lambda p: g(p.x, p.z), Vector((0, -0.1, 0)), 3, front)
        back = lambda c, n: n.y < -0.3 and c.y < -1.4
        g2 = inside([(-0.52, 0.43), (0.52, 0.43), (0.45, 0.66), (0.36, 0.69), (-0.36, 0.69), (-0.45, 0.66)], 0.05)
        hole(bm, lambda p: g2(p.x, p.z), Vector((0, 0.12, 0)), 3, back)

    stations = [1.96, 1.94, 1.9, 1.84, 1.76] + [1.68 - 0.055 * i for i in range(61)]
    stations = [y for y in stations if y > -1.7] + [-1.7, -1.74, -1.76]
    bm = body_of(k, car, stations, section, warp, after)
    parts = skin(k, bm, paint, "body")

    # The glass wraps round like a visor, and climbs away at the side.
    bz = lambda y: 0.782 + 0.012 * ease(0.4, -0.4, y)
    belt = [(0, 0.71, 0.79), (0.36, 0.65, 0.79), (0.6, 0.36, 0.785), (0.675, -0.05, bz(0)), (0.655, -0.5, 0.8), (0.4, -0.54, 0.84), (0, -0.55, 0.84)]
    roof = [(0, 0.1, 1.075), (0.26, 0.065, 1.072), (0.42, -0.05, 1.066), (0.46, -0.22, 1.062), (0.455, -0.5, 1.06), (0.3, -0.53, 1.07), (0, -0.54, 1.075)]
    top = cabin(belt, roof, [0.5, 0.3, 0.3, 0.05, 0.04], 0.034, 0.016, run=5)
    f = inside([(-0.7, 0.815), (0.7, 0.815), (0.56, 0.93), (0.44, 1.04), (0.3, 1.06), (-0.3, 1.06), (-0.44, 1.04), (-0.56, 0.93)], 0.03)
    split = lambda p: p.y - (0.33 - (p.z - 0.79) * 1.28)
    pane(top, lambda p: max(f(p.x, p.z), -split(p)), 0.014, 1, 2, lambda c, n: n.y > 0.12 and c.z < 1.066)
    g = inside([(0.285, 0.818), (-0.03, 1.04), (-0.29, 1.043), (-0.42, 0.975), (-0.335, 0.865), (-0.1, 0.818)], 0.03)
    pane(top, lambda p: g(p.y, p.z), 0.014, 1, 2, lambda c, n: n.x > 0.3 and c.z < 1.058)
    glass = skin(k, top, paint, "cabin")
    parts += glass
    parts += wiper(k, (-0.2, 0.79), (0.34, 0.8), glass[0])
    # The hoop over the back of the roof, and the scoop on it.
    rows = []
    for x, y, z in ((0.0, -0.6, 1.135), (0.3, -0.6, 1.13), (0.44, -0.6, 1.105), (0.5, -0.61, 1.04), (0.56, -0.64, 0.95), (0.6, -0.68, 0.86)):
        rows.append([Vector((x, y + a, z + b)) for a, b in ((0.05, -0.005), (0, 0.004), (-0.09, 0.012))])
    hoop = both([sheet(rows, paint, 0.022, 0.004)])
    for o in hoop:
        spread(o)
    parts += hoop
    scoop = [box((0, -0.05, 1.12), (0.26, 0.2, 0.05), paint, 0.018, segments=3)]
    spread(scoop[0], only="T")
    parts += scoop + [box((0, 0.05, 1.12), (0.2, 0.01, 0.03), k.dark, 0)]
    # Slats over the engine: broad ones across it, each over the next.
    for i in range(6):
        y = -0.68 - i * 0.125
        o = louvre(paint, 0, y, zc(y) - 0.004, 0.84 - i * 0.03, 0.15, 0.03, 0.42 - 0.03 * i)
        spread(o, only="T")
        parts.append(o)
    for i in range(12):
        for x in (-0.2, 0.2):
            y = 0.86 + i * 0.062
            o = louvre(paint, x, y, z1(y) + 0.005 + 0.004, 0.3 - i * 0.008, 0.05, 0.012, -0.24)
            spread(o, only="T")
            parts.append(o)
    # The tail turns up at the end into its own spoiler.
    rows = []
    for x in (0, 0.3, 0.55, 0.7, 0.79, 0.83):
        b = 0.05 * (x / 0.8) ** 2
        rows.append([Vector((x, -1.5 + b, 0.852 - 0.03 * (x / 0.8) ** 4)), Vector((x, -1.68 + b, 0.885)), Vector((x, -1.83 + b, 0.94 + 0.02 * (x / 0.8) ** 3)), Vector((x, -1.835 + b, 0.92)), Vector((x, -1.795 + b, 0.8))])
    lip = both([sheet(rows, paint, 0.012, 0.003, offset=-1)])
    for o in lip:
        spread(o)
    parts += lip
    # Lights: up out of the nose, four more on a bar, and round ones behind.
    for s in (-1, 1):
        y, z = 1.56, 0.68
        pod = box((s * 0.53, y - 0.07, z - 0.015), (0.2, 0.2, 0.17), k.black, 0.03, Matrix.Rotation(-0.12, 3, "X"), 3)
        parts.append(pod)
        parts += lamp(k, (s * 0.53, y + 0.035, z), 0.078, (0, 1, 0.02))
        q = (s * 0.63, -1.77, 0.67)
        parts += lamp(k, q, 0.093, (0, -1, 0), k.black, 0.05, k.red, False)
        parts += lamp(k, (q[0], q[1] - 0.012, q[2]), 0.05, (0, -1, 0), k.amber, 0.02, k.amber, False)
        parts.append(box((s * 0.36, -1.79, 0.735), (0.1, 0.02, 0.05), k.lens, 0.006))
        parts.append(rod((s * 0.3, -1.5, 0.4), (s * 0.3, -1.86, 0.4), 0.048, k.black, 18, bevel=0.004))
        parts.append(rod((s * 0.3, -1.83, 0.4), (s * 0.3, -1.865, 0.4), 0.038, k.dark, 18))
        parts.append(flap(k.steel, s * 0.74, -1.5, 0.12, 0.4, 0.3))
        parts.append(flap(k.black, s * 0.74, 0.7, 0.1, 0.32, 0.24))
        parts += [box((s * 0.81, 0.62, 0.6), (0.02, 0.05, 0.07), k.black, 0.005)]
        if s < 0:
            continue
        m = mirror(k, None, 0.72, 0.35, 0.85, k.black, 0.13, 0.085)
        parts += both(m)
    parts.append(box((0, 1.85, 0.475), (0.92, 0.06, 0.05), k.black, 0.015))
    for i in range(4):
        x = -0.36 + 0.24 * i
        parts += lamp(k, (x, 1.93, 0.555), 0.098, (0, 1, 0.03), k.chrome, 0.09)
    parts.append(tube([(-0.55, -1.72, 0.5), (0.55, -1.72, 0.5)], 0.02, k.steel))
    for i in range(7):
        parts.append(box((0, -1.6, 0.46 + i * 0.032), (0.84, 0.01, 0.008), k.black, 0))
    parts.append(box((0, 1.78, 0.29), (1.1, 0.02, 0.14), k.dark, 0))
    # Or the names on the tail are read backwards through the windscreen.
    parts.append(box((0, -1.6, 0.87), (1.05, 0.006, 0.11), k.dark, 0))
    parts.append(box((0, -1.52, 0.5), (1.2, 0.02, 0.5), k.dark, 0))
    parts.append(box((0, 0.0, 0.15), (1.3, 3.0, 0.03), k.dark, 0))
    parts.append(rod((0.2, -0.3, 1.1), (0.22, -0.42, 1.55), 0.003, k.black, 5))
    return car, parts + inside_of(k, car) + wells(k, car)


# ---- the Fulvia ------------------------------------------------------------

# Sampled from a photograph of the car, out of the glare: 1970s Lancia blue.
BLUE = 0x2B4F7E


def fulvia(k):
    car = {
        "name": "fulvia", "axles": 1.165, "wheel": (0.292, 0.292), "track": (0.695, 0.68),
        "tyres": (0.175, 0.175), "rim": 0.178, "style": "slots",
        "alloy": material("alloy", 0xC2C6CA, 0.35, 0.5), "arch": (0.335, 0.33),
        "flare": ((0.028, 0.012, 0.075), (0.03, 0.012, 0.075)), "half": 0.775, "well": 0.4,
        "cab": {
            "seat": (0.32, -0.27, 0.36), "wide": 0.66, "front": 0.66, "back": -0.98, "low": 0.26,
            "dash": 0.87, "rear": 0.84, "belt": 0.9, "wheel": (0.2, 0.76, 0.18, 0.95),
            "open": [(-0.1, 0.63), (0.4, 0.59), (0.62, 0.46), (0.66, -0.85), (0.52, -1.16), (-0.1, -1.2)],
            "hoop": {"w": 0.62, "y": -0.55, "belt": 0.92, "top": 0.47, "high": 1.225, "front": 0.12, "foot": 0.5, "stay": (-1.1, 0.88)},
        },
    }
    l = Livery(BLUE)
    # Blue and yellow, down the middle, as on every works HF.
    for x, c in ((-0.045, 0xF3C81E), (0, 0x2F62C4), (0.045, 0xF3C81E)):
        for a, b in ((1.95, 0.8), (0.1, -0.85), (-1.22, -2.05)):
            l.line("T", [(a, x + 0.0), (b, x + 0.0)], 0.045, c, False)
    l.text("T", "LANCIA", (1.55, 0.33), 0.12, WHITE, "sans", 0.44, math.pi / 2)
    seam = 0x101B2C
    for view, s in (("L", -1), ("R", 1)):
        l.disc(view, (s * 0.0, 0.62), 0.2, WHITE)
        l.text(view, "14", (s * 0.0, 0.62), 0.24, BLACK, "sans", 0.29)
        hf(l, view, (s * 0.67, 0.66), 0.15)
        l.text(view, "PIRELLI", (s * 1.33, 0.7), 0.052, WHITE, "sans", 0.3)
        l.rect(view, (s * -0.52, 0.55), 0.2, 0.1, 0xF3C81E)
        l.text(view, "Agip", (s * -0.52, 0.55), 0.055, BLACK, "slant", 0.15)
        l.rect(view, (s * -0.52, 0.42), 0.2, 0.07, WHITE)
        l.text(view, "CIBIE", (s * -0.52, 0.42), 0.035, 0x1D3F9A, "sans", 0.14)
        l.text(view, "MARELLI", (s * 1.4, 0.62), 0.03, 0xF3C81E, "sans", 0.2)
        seams(l, [view], [[(0.52, 0.89), (0.5, 0.6), (0.44, 0.33)], [(-0.6, 0.89), (-0.64, 0.6), (-0.58, 0.33)], [(0.44, 0.33), (-0.58, 0.33)]], 0.007, seam)
        l.line(view, [(s * 1.98, 0.35), (s * -2.0, 0.35)], 0.004, seam, False)
    for s in (-1, 1):
        l.line("T", [(1.95, s * 0.56), (0.66, s * 0.585)], 0.007, seam, False)
        l.line("T", [(-1.22, s * 0.56), (-2.0, s * 0.52)], 0.007, seam, False)
    l.line("T", [(0.66, -0.585), (0.66, 0.585)], 0.007, seam, False)
    l.line("T", [(-1.22, -0.56), (-1.22, 0.56)], 0.007, seam, False)
    paint = painted("paint", l)

    c = lambda *keys: curve(keys)
    zc = c((-2.0, 0.83), (-1.7, 0.87), (-1.25, 0.905), (-0.9, 0.915), (0.5, 0.93), (0.8, 0.925), (1.2, 0.9), (1.6, 0.86), (1.85, 0.815), (1.925, 0.79))
    ze = c((-2.0, 0.785), (-1.7, 0.825), (-1.2, 0.865), (-0.5, 0.875), (0.5, 0.87), (1.2, 0.835), (1.6, 0.795), (1.85, 0.755), (1.925, 0.74))
    xe = c((-2.0, 0.6), (-1.7, 0.655), (-1.2, 0.71), (-0.6, 0.735), (0.4, 0.735), (1.0, 0.725), (1.6, 0.7), (1.925, 0.68))
    xm = c((-2.0, 0.63), (-1.7, 0.69), (-1.2, 0.752), (-0.5, 0.775), (0.5, 0.775), (1.1, 0.765), (1.6, 0.74), (1.925, 0.7))
    zlow = c((-2.0, 0.47), (-1.75, 0.38), (-1.4, 0.31), (-0.9, 0.24), (0.8, 0.24), (1.5, 0.28), (1.925, 0.35))

    def section(y):
        low = zlow(y)
        x = xm(y)
        zs = ze(y)
        return (
            [(0, zc(y)), (xe(y) * 0.76, zc(y) - 0.012, 0.18), (xe(y), zs, 0)],
            [(x, zs - 0.115, 0.13), (x - 0.045, low + 0.1, 0.12), (x - 0.12, low, 0)],
            0.035,
        )

    def warp(p):
        q = ease(1.55, 1.925, p.y)
        p.y -= 0.1 * q * (abs(p.x) / 0.7) ** 3
        # The front leans back below the bumper, and out over the lamps.
        p.y -= q * 0.16 * max(0, 0.56 - p.z)
        t = ease(-1.65, -2.0, p.y)
        p.y += t * (0.07 * (abs(p.x) / 0.62) ** 3 + 0.28 * max(0, 0.66 - p.z))
        return p

    grille = inside([(-0.665, 0.585), (0.665, 0.585), (0.665, 0.735), (-0.665, 0.735)], 0.07)
    tail = inside([(-0.58, 0.59), (0.58, 0.59), (0.565, 0.765), (-0.565, 0.765)], 0.03)

    def after(bm):
        front = lambda c, n: n.y > 0.35 and c.y > 1.6
        hole(bm, lambda p: grille(p.x, p.z) + 0.012, Vector((0, -0.05, 0)), 4, front)
        for x, z in ((0.12, 0.475), (0.34, 0.475), (0.12, 0.42), (0.34, 0.42)):
            g = inside([(x - 0.085, z - 0.014), (x + 0.085, z - 0.014), (x + 0.085, z + 0.014), (x - 0.085, z + 0.014)], 0.012)
            hole(bm, lambda p, g=g: g(p.x, p.z), Vector((0, -0.04, 0)), 3, front)

    stations = [1.925, 1.9, 1.86, 1.8] + [1.74 - 0.055 * i for i in range(67)] + [-1.93, -1.97, -2.0]
    stations = sorted({round(y, 3) for y in stations if y >= -2.0}, reverse=True)
    bm = body_of(k, car, stations, section, warp, after)
    parts = skin(k, bm, paint, "body")

    # Thin pillars and a great deal of glass.
    belt = [(0, 0.64, 0.927), (0.42, 0.6, 0.922), (0.66, 0.46, 0.89), (0.695, 0.1, 0.875), (0.69, -0.86, 0.872), (0.6, -1.17, 0.885), (0, -1.24, 0.905)]
    roof = [(0, 0.16, 1.262), (0.34, 0.135, 1.258), (0.515, 0.06, 1.248), (0.545, -0.2, 1.247), (0.53, -0.66, 1.243), (0.46, -0.76, 1.244), (0, -0.81, 1.252)]
    top = cabin(belt, roof, [0.2, 0.09, 0.3, 0.1, 0.09], 0.042, 0.014, run=5)
    f = inside([(-0.655, 0.945), (0.655, 0.945), (0.525, 1.232), (-0.525, 1.232)], 0.05)
    pane(top, lambda p: f(p.x, p.z), 0.01, 4, 2, lambda c, n: n.y > 0.35 and c.z < 1.246)
    # The door's, with a chrome bar, and then the little one behind it.
    g = inside([(0.44, 0.9), (0.055, 1.222), (-0.395, 1.222), (-0.48, 0.9)], 0.028)
    pane(top, lambda p: g(p.y, p.z), 0.01, 4, 2, lambda c, n: n.x > 0.4 and c.z < 1.236)
    h = inside([(-0.5, 0.9), (-0.415, 1.222), (-0.62, 1.215), (-0.86, 0.9)], 0.028)
    pane(top, lambda p: h(p.y, p.z), 0.01, 4, 2, lambda c, n: n.x > 0.4 and c.z < 1.236)
    b = inside([(-0.59, 0.925), (0.59, 0.925), (0.455, 1.215), (-0.455, 1.215)], 0.06)
    pane(top, lambda p: b(p.x, p.z), 0.01, 4, 2, lambda c, n: n.y < -0.3 and c.z < 1.236)
    glass = skin(k, top, paint, "cabin")
    parts += glass
    parts += wiper(k, (-0.5, 0.94), (-0.03, 0.955), glass[1])
    parts += wiper(k, (0.02, 0.94), (0.48, 0.955), glass[0])

    # Behind the grille, its bars, and a frame of chrome round the whole of it.
    parts.append(box((0, 1.835, 0.66), (1.24, 0.01, 0.16), k.dark, 0))
    for i in range(8):
        parts.append(box((0, 1.868, 0.603 + i * 0.0165), (0.72, 0.012, 0.005), k.steel, 0))
    ring = rounded([(-0.0, 0.735), (0.665, 0.735), (0.665, 0.585), (0.0, 0.585)], [0.07, 0.07], 6, 6)

    def nose(x, z, off=0.004):
        y = 1.925
        q = warp(Vector((x, y, z)))
        return Vector((x, q.y + off, z))

    trim = [nose(p.x, p.y) for p in ring] + [nose(-p.x, p.y) for p in ring[::-1][1:-1]]
    parts.append(tube(trim, 0.008, k.chrome, 6, closed=True))
    shield = [(0, 0.6), (0.035, 0.635), (0.056, 0.7), (0.03, 0.704), (0, 0.712), (-0.03, 0.704), (-0.056, 0.7), (-0.035, 0.635)]
    parts.append(plate([(x, 1.89, z) for x, z in shield], k.chrome, 0.02, 0.004))
    parts.append(plate([(x * 0.8, 1.905, 0.66 + (z - 0.66) * 0.8) for x, z in shield], material("badge", 0x1E3F8C, 0.3), 0.006))
    for s in (-1, 1):
        parts += lamp(k, (s * 0.575, 1.835, 0.66), 0.068)
        parts += lamp(k, (s * 0.425, 1.87, 0.66), 0.068)
        # And the two big ones that they were called Fanalone for the like of.
        parts += lamp(k, (s * 0.19, 1.995, 0.605), 0.09, (0, 1, 0), k.chrome, 0.08)
        parts.append(rod((s * 0.19, 1.95, 0.52), (s * 0.19, 1.95, 0.44), 0.01, k.black, 8))
        parts.append(rod((s * 0.19, 1.95, 0.44), (s * 0.19, 1.82, 0.42), 0.01, k.black, 8))
        parts.append(box((s * 0.6, 1.81, 0.455), (0.13, 0.03, 0.04), k.amber, 0.006))
        parts.append(rod((s * 0.735, 1.5, 0.66), (s * 0.748, 1.5, 0.66), 0.014, k.amber, 12))
        # Behind: a long lamp each side, amber at the end and red within.
        parts.append(box((s * 0.475, -1.965, 0.715), (0.17, 0.03, 0.075), k.chrome, 0.01))
        parts.append(box((s * 0.505, -1.98, 0.715), (0.095, 0.02, 0.06), k.amber, 0.006))
        parts += lamp(k, (s * 0.425, -1.978, 0.715), 0.034, (0, -1, 0), k.chrome, 0.01, k.red, False)
        parts.append(box((s * 0.48, -1.968, 0.64), (0.07, 0.02, 0.035), k.red, 0.004))
        parts += [box((s * 0.789, -0.42, 0.79), (0.02, 0.13, 0.018), k.chrome, 0.005)]
        parts.append(flap(k.black, s * 0.68, 0.79, 0.1, 0.3, 0.2))
        parts.append(flap(k.black, s * 0.66, -1.54, 0.12, 0.36, 0.2))
        if s < 0:
            continue
        m = [rod((0.7, 0.3, 0.88), (0.78, 0.28, 0.93), 0.007, k.chrome, 8)]
        m += lamp(k, (0.8, 0.27, 0.955), 0.052, (0, -1, 0), k.chrome, 0.03, k.steel, False)
        parts += both(m)
    parts.append(tube([(-0.45, 1.93, 0.44), (0.45, 1.93, 0.44)], 0.013, k.black))
    # The grille in front of the glass, where the heater breathes in.
    parts.append(box((0, 0.76, 0.93), (0.44, 0.06, 0.016), k.chrome, 0.007))
    parts.append(box((0, 0.785, 0.932), (0.41, 0.03, 0.014), k.dark, 0.003))
    for i in range(7):
        parts.append(box((-0.18 + 0.06 * i, 0.785, 0.936), (0.006, 0.034, 0.012), k.chrome, 0))
    parts.append(box((0, -1.985, 0.69), (0.3, 0.012, 0.13), k.black, 0.004))
    # Straps that hold the bonnet down.
    for s in (-1, 1):
        parts.append(box((s * 0.4, 1.77, 0.822), (0.03, 0.14, 0.012), k.black, 0.003, Matrix.Rotation(-0.2, 3, "X")))
        parts.append(rod((s * 0.4, 1.8, 0.815), (s * 0.4, 1.8, 0.835), 0.012, k.chrome, 10))
    parts.append(rod((0.22, -1.7, 0.27), (0.24, -2.08, 0.255), 0.027, k.steel, 14))
    parts.append(rod((0.24, -2.05, 0.2565), (0.24, -2.085, 0.2548), 0.021, k.dark, 14))
    parts.append(box((0, 0.0, 0.25), (1.2, 3.0, 0.03), k.dark, 0))
    parts.append(box((0, -0.8, 0.5), (1.1, 0.45, 0.12), k.seat, 0.05))
    return car, parts + inside_of(k, car) + wells(k, car)


# ---- the Integrale ---------------------------------------------------------

SKY, NAVY, HOT = 0x3FA9E0, 0x14285A, 0xE2321F


def martini(l, view, at, wide):
    r = wide * 0.27
    l.disc(view, at, r, HOT)
    l.rect(view, at, wide, wide * 0.2, BLACK)
    l.text(view, "MARTINI", at, wide * 0.12, WHITE, "sans", wide * 0.88)


def delta(k):
    car = {
        "name": "delta", "axles": 1.24, "wheel": (0.312, 0.312), "track": (0.755, 0.75),
        "tyres": (0.215, 0.215), "rim": 0.215, "style": "turbine",
        "alloy": material("alloy", 0xF2F2EF, 0.35), "arch": (0.365, 0.365),
        "flare": ((0.055, 0.03, 0.16), (0.055, 0.03, 0.15)), "half": 0.83, "well": 0.45,
        "cab": {
            "seat": (0.35, -0.12, 0.4), "wide": 0.72, "front": 0.74, "back": -1.42, "low": 0.26,
            "dash": 0.92, "rear": 0.86, "belt": 0.94, "wheel": (0.34, 0.8, 0.175, 0.95),
            "open": [(-0.1, 0.78), (0.6, 0.72), (0.7, 0.55), (0.72, -1.45), (0.6, -1.6), (-0.1, -1.62)],
            "hoop": {"w": 0.67, "y": -0.42, "belt": 0.95, "top": 0.5, "high": 1.285, "front": 0.12, "foot": 0.6, "stay": (-1.35, 0.9)},
        },
    }
    l = Livery(WHITE)
    # The stripes come off the bonnet, over the wing and along the doors, then
    # turn up over the back wheel to the roof. Each is a line of its own.
    for view, s in (("L", -1), ("R", 1)):
        l.poly(view, [(s * y, z) for y, z in ((1.78, 0.84), (0.95, 0.96), (0.35, 0.93), (-0.4, 0.93), (-0.4, 0.86), (0.3, 0.84), (0.9, 0.77), (1.25, 0.76), (1.8, 0.79))], HOT)
        l.poly(view, [(s * y, z) for y, z in ((-0.4, 0.93), (-1.05, 0.95), (-1.42, 1.4), (-1.75, 1.4), (-2.05, 0.95), (-2.05, 0.62), (-1.62, 0.62), (-1.24, 0.72), (-0.95, 0.74), (-0.72, 0.84), (-0.4, 0.86))], HOT)
        for i, c in enumerate((NAVY, SKY, NAVY, SKY, NAVY)):
            d = 0.025 * i
            l.line(view, [(s * y, z - d) for y, z in ((1.85, 0.8), (1.3, 0.8), (0.9, 0.792), (0.3, 0.84), (-0.35, 0.855))] +
                   [(s * -0.6, 0.825 - d), (s * (-0.76 + d * 0.8), 0.72 - d * 0.6), (s * (-0.87 + d), 0.56), (s * (-0.95 + d), 0.3)], 0.026, c)
            l.line(view, [(s * (-1.08 - d * 1.1), 1.4), (s * (-1.22 - d * 1.2), 1.18), (s * (-1.42 - d * 1.2), 0.99 - d * 0.5), (s * -1.95, 0.925 - d)], 0.034, c)
        l.text(view, "1", (s * 0.42, 0.61), 0.23, BLACK, "sans", 0.1)
        martini(l, view, (s * -0.27, 0.62), 0.44)
        l.text(view, "MICHELIN", (s * 1.69, 0.658), 0.045, NAVY, "sans", 0.33)
        for j, (word, face) in enumerate((("MAGNETI MARELLI", "sans"), ("WEBER", "sans"), ("SELENIA", "slant"))):
            l.rect(view, (s * 1.76, 0.575 - j * 0.062), 0.18, 0.05, BLACK)
            l.rect(view, (s * 1.76, 0.575 - j * 0.062), 0.172, 0.042, WHITE)
            l.text(view, word, (s * 1.76, 0.575 - j * 0.062), 0.022, BLACK, face, 0.15)
        for j, word in enumerate(("SKF", "BILSTEIN", "brembo", "sparco", "CECOMP")):
            l.text(view, word, (s * 0.68, 0.68 - j * 0.055), 0.024, BLACK, "sans", 0.11)
        l.text(view, "SANREMO", (s * 0.1, 0.4), 0.05, BLACK, "slant", 0.36)
        seams(l, [view], [[(0.62, 0.93), (0.6, 0.6), (0.56, 0.32)], [(-0.36, 0.93), (-0.38, 0.32)], [(-0.36, 0.95), (-1.0, 0.94), (-0.93, 0.72), (-0.8, 0.5), (-0.78, 0.34)], [(0.56, 0.32), (-0.78, 0.32)]], 0.006)
        l.rect(view, (s * -0.23, 0.875), 0.12, 0.045, BLACK)
        l.rect(view, (s * -0.9, 0.9), 0.12, 0.045, BLACK)
        for j in range(3):
            l.line(view, [(s * (-1.27 - 0.03 * j), 1.2 - 0.02 * j), (s * (-1.33 - 0.03 * j), 1.02)], 0.01, BLACK, False)
        l.poly(view, [(s * y, z) for y, z in ((2.05, 0.43), (1.62, 0.43), (1.62, 0.48), (2.05, 0.48))], WHITE)
    for s in (-1, 1):
        l.poly("T", [(1.82, s * 0.7), (1.86, s * 0.95), (0.4, s * 0.95), (0.55, s * 0.62), (1.0, s * 0.52)], HOT)
        for i, c in enumerate((NAVY, SKY, NAVY, SKY, NAVY)):
            d = 0.031 * i
            l.line("T", [(1.84, s * (0.72 - d * 0.25)), (1.4, s * (0.62 - d * 0.7)), (1.0, s * (0.5 - d)), (0.5, s * (0.46 - d))], 0.032, c)
        l.text("T", "MICHELIN", (1.8, s * 0.4), 0.045, NAVY, "sans", 0.25, math.pi / 2)
    l.disc("T", (1.35, 0.0), 0.15, NAVY, 0.2)
    l.disc("T", (1.35, 0.0), 0.138, WHITE, 0.188)
    l.text("T", "LANCIA", (1.35, 0.0), 0.075, NAVY, "sans", 0.3, math.pi / 2)
    for i, c in enumerate((GREEN, WHITE, RED)):
        l.rect("T", (0.02, -0.15 + 0.15 * i), 0.12, 0.15, c)
    l.disc("T", (-0.6, 0), 0.3, WHITE)
    l.text("T", "1", (-0.6, 0), 0.4, BLACK, "sans", 0.18, math.pi / 2)
    l.line("T", [(0.8, -0.72), (0.8, 0.72)], 0.007, 0x23262A, False)
    for s in (-1, 1):
        l.line("T", [(0.8, s * 0.72), (1.88, s * 0.66)], 0.007, 0x23262A, False)
    # Vents along the bonnet.
    for s in (-1, 1):
        for i in range(8):
            l.line("T", [(0.98 + 0.045 * i, s * 0.14), (0.98 + 0.045 * i, s * 0.36)], 0.014, 0x2A2D31, False)
    # What is too high to be on the sheet is drawn where there are holes.
    l.rect("F", (0, 0.71), 1.2, 0.09, NAVY)
    l.text("F", "MARTINI RACING", (0, 0.705), 0.045, WHITE, "sans", 0.78)
    l.rect("B", (0, 1.055), 1.2, 0.15, WHITE)
    l.text("B", "MARTINI RACING", (0, 1.05), 0.062, NAVY, "sans", 0.98)
    l.text("F", "GARRETT", (0.42, 0.592), 0.026, HOT, "sans", 0.2)
    l.text("F", "CARELLO", (-0.42, 0.592), 0.026, NAVY, "slant", 0.2)
    for s in (-1, 1):
        l.poly("B", [(s * 0.95, 0.95), (s * 0.68, 0.95), (s * 0.68, 0.62), (s * 0.95, 0.62)], HOT)
        martini(l, "B", (s * 0.42, 0.89), 0.3)
    l.rect("B", (0, 0.515), 1.9, 0.09, BLACK)
    for s in (-1, 1):
        l.text("B", "MICHELIN", (s * 0.45, 0.515), 0.052, WHITE, "sans", 0.4)
    l.text("B", "Fiat Lubrificanti", (0, 0.42), 0.045, NAVY, "slant", 0.5)
    paint = painted("paint", l)

    c = lambda *keys: curve(keys)
    zc = c((-1.84, 0.93), (-1.6, 0.965), (-1.3, 0.95), (0.7, 0.955), (0.85, 0.955), (1.2, 0.935), (1.6, 0.885), (1.85, 0.835), (1.93, 0.815))
    ze = c((-1.84, 0.9), (-1.5, 0.925), (-0.5, 0.92), (0.6, 0.905), (1.2, 0.87), (1.6, 0.835), (1.93, 0.79))
    xe = c((-1.84, 0.715), (-1.5, 0.745), (-0.5, 0.765), (0.6, 0.76), (1.3, 0.745), (1.93, 0.71))
    xm = c((-1.84, 0.76), (-1.5, 0.8), (-1.0, 0.825), (-0.4, 0.82), (0.6, 0.82), (1.24, 0.825), (1.7, 0.795), (1.93, 0.745))
    zlow = c((-1.84, 0.4), (-1.6, 0.33), (-0.9, 0.235), (0.9, 0.235), (1.6, 0.27), (1.93, 0.3))

    def section(y):
        low, x, zs = zlow(y), xm(y), ze(y)
        return (
            [(0, zc(y)), (xe(y) * 0.72, zc(y) - 0.012, 0.16), (xe(y), zs, 0)],
            [(x, zs - 0.16, 0.12), (x - 0.01, low + 0.12, 0.1), (x - 0.05, low, 0)],
            0.04,
        )

    def warp(p):
        q = ease(1.6, 1.93, p.y)
        p.y -= 0.085 * q * (abs(p.x) / 0.75) ** 3 + q * 0.12 * max(0, p.z - 0.6)
        t = ease(-1.6, -1.84, p.y)
        p.y += t * (0.05 * (abs(p.x) / 0.75) ** 3 + 0.14 * max(0, p.z - 0.6))
        return p

    def after(bm):
        front = lambda c, n: n.y > 0.35 and c.y > 1.6
        g = inside([(-0.69, 0.635), (0.69, 0.635), (0.67, 0.785), (-0.67, 0.785)], 0.02)
        hole(bm, lambda p: g(p.x, p.z), Vector((0, -0.05, 0)), 3, front)

    stations = [1.93, 1.905, 1.86, 1.8] + [1.74 - 0.055 * i for i in range(65)] + [-1.79, -1.825, -1.84]
    stations = sorted({round(y, 3) for y in stations if y >= -1.84}, reverse=True)
    bm = body_of(k, car, stations, section, warp, after)
    parts = skin(k, bm, paint, "body")

    belt = [(0, 0.8, 0.955), (0.45, 0.76, 0.95), (0.7, 0.66, 0.925), (0.735, 0.3, 0.915), (0.725, -1.3, 0.93), (0.67, -1.63, 0.935), (0, -1.69, 0.955)]
    roof = [(0, 0.12, 1.325), (0.38, 0.1, 1.322), (0.545, 0.04, 1.312), (0.57, -0.3, 1.31), (0.56, -1.05, 1.3), (0.52, -1.2, 1.3), (0, -1.24, 1.305)]
    top = cabin(belt, roof, [0.12, 0.06, 0.3, 0.06, 0.05], 0.034, 0.012, run=6)
    f = inside([(-0.675, 0.975), (0.675, 0.975), (0.555, 1.3), (-0.555, 1.3)], 0.035)
    pane(top, lambda p: f(p.x, p.z), 0.02, 1, 2, lambda c, n: n.y > 0.35 and c.z < 1.31)
    # A strip across the top of it, for the name.
    strip = cut(top, lambda p: max(f(p.x, p.z) + 0.02, 1.225 - p.z), lambda c, n: n.y > 0.35 and c.z < 1.31)
    # And the back of it, or it is read the wrong way round from inside.
    back = bmesh.new()
    for x in strip:
        back.faces.new([back.verts.new(v.co - v.normal * 0.006) for v in x.verts])
    parts.append(keep(back, k.black))
    for x in strip:
        x.material_index = 0
    # Dark all the way along beside the doors, with three panes in it.
    side = lambda c, n: n.x > 0.45 and c.z < 1.298
    a = inside([(0.59, 0.935), (0.06, 1.283), (-0.98, 1.275), (-1.18, 0.945)], 0.03)
    for x in cut(top, lambda p: a(p.y, p.z), side):
        x.material_index = 1
    for poly in (
        [(0.5, 0.955), (0.075, 1.265), (-0.335, 1.265), (-0.36, 0.955)],
        [(-0.42, 0.955), (-0.395, 1.265), (-0.8, 1.26), (-0.86, 0.96)],
        [(-0.895, 0.96), (-0.835, 1.26), (-0.96, 1.255), (-1.13, 0.965)],
    ):
        w = inside(poly, 0.018)
        for x in cut(top, lambda p, w=w: w(p.y, p.z), side):
            x.material_index = 2
    b = inside([(-0.61, 0.99), (0.61, 0.99), (0.5, 1.275), (-0.5, 1.275)], 0.04)
    pane(top, lambda p: b(p.x, p.z), 0.024, 1, 2, lambda c, n: n.y < -0.3 and c.z < 1.292)
    glass = skin(k, top, paint, "cabin", (1.2, "F", 0.555))
    parts += glass
    parts += wiper(k, (-0.52, 0.97), (-0.02, 0.985), glass[1])
    parts += wiper(k, (0.03, 0.97), (0.52, 0.985), glass[0])

    # Grille: two halves with the shield between them, edged in red.
    parts.append(box((0, 1.83, 0.71), (1.36, 0.01, 0.16), k.dark, 0))
    edge = material("edging", 0xC4201C, 0.4)
    for s in (-1, 1):
        o = [(s * 0.035, 0.65), (s * 0.35, 0.65), (s * 0.35, 0.775), (s * 0.035, 0.775)]
        parts.append(tube([(x, 1.885 - (z - 0.65) * 0.1, z) for x, z in o] + [(o[0][0], 1.885, o[0][1])], 0.006, edge, 6, 0.01))
        for i in range(9):
            parts.append(box((s * 0.193, 1.868, 0.66 + i * 0.0135), (0.3, 0.01, 0.004), k.black, 0))
        parts += lamp(k, (s * 0.445, 1.865, 0.712), 0.063, (0, 1, 0), k.black)
        parts += lamp(k, (s * 0.595, 1.835, 0.712), 0.066, (0, 1, 0), k.black)
    shield = [(0, 0.655), (0.03, 0.69), (0.045, 0.77), (0, 0.785), (-0.045, 0.77), (-0.03, 0.69)]
    parts.append(plate([(x, 1.885, z) for x, z in shield], k.chrome, 0.02, 0.004))
    parts.append(plate([(x * 0.78, 1.9, 0.722 + (z - 0.722) * 0.78) for x, z in shield], material("badge", 0x1E3F8C, 0.3), 0.006))

    # Bumpers: a deep one in front with its mouth and slots, and one behind.
    def bumper(front, back, zs, half, r):
        rows = []
        for z, off in zs:
            line = rounded([(0, front, z), (half, front, z), (half + 0.012, back, z)], [r], 8, 5)
            rows.append([Vector((p.x, p.y - math.copysign(off, front), p.z)) for p in line])
        return rows

    rows = bumper(1.985, 1.56, ((0.625, 0.07), (0.618, 0.012), (0.6, 0.0), (0.52, 0.0), (0.4, 0.004), (0.33, 0.02), (0.29, 0.05), (0.285, 0.12)), 0.8, 0.13)
    bm = bmesh.new()
    vs = [[bm.verts.new(p) for p in row] for row in rows]
    for p, q in zip(vs, vs[1:]):
        for i in range(len(p) - 1):
            bm.faces.new((p[i], p[i + 1], q[i + 1], q[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if sum(x.normal.y for x in bm.faces) < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
    for x0, x1, z0, z1 in ((-0.33, 0.33, 0.475, 0.575), (0.4, 0.66, 0.49, 0.565), (-0.4, 0.4, 0.4, 0.43), (-0.4, 0.4, 0.35, 0.378), (0.5, 0.64, 0.36, 0.43)):
        g = inside([(x0, z0), (x1, z0), (x1, z1), (x0, z1)], 0.012)
        hole(bm, lambda p, g=g: g(p.x, p.z), Vector((0, -0.05, 0)), 3, lambda c, n: n.y > 0.5)
    parts += skin(k, bm, paint, "front")
    rows = bumper(-1.92, -1.58, ((0.6, 0.09), (0.59, 0.012), (0.57, 0.0), (0.46, 0.0), (0.38, 0.012), (0.34, 0.05)), 0.795, 0.1)
    bm = bmesh.new()
    vs = [[bm.verts.new(p) for p in row] for row in rows]
    for p, q in zip(vs, vs[1:]):
        for i in range(len(p) - 1):
            bm.faces.new((p[i], p[i + 1], q[i + 1], q[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if sum(x.normal.y for x in bm.faces) > 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
    parts += skin(k, bm, paint, "rear")
    parts.append(box((0, 1.944, 0.45), (1.34, 0.01, 0.27), k.dark, 0))
    for i in range(-3, 4):
        parts.append(box((i * 0.09, 1.955, 0.525), (0.012, 0.03, 0.11), paint, 0))
        spread(parts[-1], only="F")
    for s in (-1, 1):
        parts.append(box((s * 0.6, 1.94, 0.528), (0.13, 0.05, 0.06), k.amber, 0.006))
        parts += lamp(k, (s * 0.57, 1.945, 0.395), 0.035, (0, 1, 0), k.black)
        # Tail lamps: amber over red, with a white one at the bottom.
        x = s * 0.665
        parts.append(box((x, -1.805, 0.735), (0.15, 0.06, 0.24), k.black, 0.01))
        parts.append(box((x, -1.822, 0.8), (0.135, 0.05, 0.09), k.red, 0.008))
        parts.append(box((x, -1.826, 0.71), (0.135, 0.05, 0.075), k.amber, 0.008))
        parts.append(box((x, -1.829, 0.643), (0.135, 0.05, 0.045), k.red, 0.008))
        parts.append(flap(k.belt, s * 0.755, 0.83, 0.09, 0.36, 0.26))
        parts.append(flap(k.belt, s * 0.75, -1.66, 0.1, 0.38, 0.26))
        sill = box((s * 0.815, 0.0, 0.265), (0.06, 1.72, 0.07), paint, 0.015)
        spread(sill, only="R" if s > 0 else "L")
        parts.append(sill)
        if s < 0:
            continue
        m = mirror(k, None, 0.79, 0.5, 1.0, material("mirror", WHITE, 0.3), 0.16, 0.105)
        parts += both(m)
    parts.append(box((0, -1.852, 0.735), (0.5, 0.012, 0.13), k.black, 0.004))
    # Four big lamps across the nose, for the stages that are run at night.
    parts.append(tube([(-0.5, 1.98, 0.655), (0.5, 1.98, 0.655)], 0.012, k.black))
    for i in range(4):
        x = -0.42 + 0.28 * i
        parts += lamp(k, (x, 2.03, 0.765), 0.098, (0, 1, 0.02), k.black, 0.085)
        parts.append(rod((x, 1.985, 0.655), (x, 1.985, 0.7), 0.01, k.black, 8))
    # The wing at the back of the roof, up on its end plates.
    wing = sheet(
        [[Vector((x, y, z)) for x in (-0.57, -0.3, 0, 0.3, 0.57)]
         for y, z in ((-1.13, 1.35), (-1.24, 1.375), (-1.33, 1.46), (-1.345, 1.475))],
        paint, 0.02, 0.004,
    )
    parts.append(wing)
    spread(wing, "B", (1.2, "B", 0.36))
    for s in (-1, 1):
        p = plate([(s * 0.575, -1.08, 1.32), (s * 0.575, -1.3, 1.33), (s * 0.575, -1.36, 1.49), (s * 0.575, -1.3, 1.485), (s * 0.575, -1.12, 1.37)], paint, 0.014, 0.003)
        spread(p, "B", (1.2, "B", 0.36))
        parts.append(p)
    vent = box((0, -0.12, 1.365), (0.36, 0.22, 0.035), k.black, 0.012, Matrix.Rotation(0.12, 3, "X"))
    parts.append(vent)
    parts.append(rod((-0.42, -1.75, 0.31), (-0.44, -1.98, 0.3), 0.048, k.steel, 18))
    parts.append(rod((-0.44, -1.955, 0.301), (-0.44, -1.985, 0.2998), 0.04, k.dark, 18))
    parts.append(box((0, 0.0, 0.235), (1.4, 3.1, 0.03), k.dark, 0))
    parts.append(rod((0.3, -0.7, 1.33), (0.3, -0.95, 1.75), 0.003, k.black, 5))
    return car, parts + inside_of(k, car) + wells(k, car)


# ---- out -------------------------------------------------------------------

CARS = {"stratos": stratos, "fulvia": fulvia, "delta": delta}


def pictures(where, seat):
    scene = bpy.context.scene
    for name in ("steer_L", "steer_R"):
        bpy.data.objects[name].rotation_euler.z = 0.3
    scene.render.engine = "BLENDER_EEVEE"
    world = bpy.data.worlds.new("sky")
    world.use_nodes = True
    n = world.node_tree.nodes["Background"].inputs
    n[0].default_value = (0.6, 0.7, 0.85, 1)
    n[1].default_value = 0.9
    scene.world = world
    sun = bpy.data.objects.new("sun", bpy.data.lights.new("sun", "SUN"))
    sun.data.energy = 3.2
    sun.rotation_euler = (0.7, 0.35, 0.4)
    scene.collection.objects.link(sun)
    bm = bmesh.new()
    bmesh.ops.create_grid(bm, size=12)
    keep(bm, material("ground", 0x77797C, 0.9), "ground")
    cam = bpy.data.objects.new("cam", bpy.data.cameras.new("cam"))
    scene.collection.objects.link(cam)
    scene.camera = cam
    cam.data.lens = 50
    scene.render.resolution_x, scene.render.resolution_y = 960, 600
    scene.view_settings.view_transform = "Standard"
    for i, eye in enumerate((None, (-3.6, 5.0, 2.0), (3.9, -4.9, 2.2), (-6.6, 0.0, 0.9), (0.0, 6.6, 0.95), (0, -6.6, 1.0), (0.01, 0.0, 8.6))):
        if eye is None:
            # As the driver sees it.
            x, y, z = seat
            cam.data.lens = 21
            cam.data.clip_start = 0.02
            cam.location = (x, y + 0.02, z + 0.63)
            cam.rotation_euler = (math.pi / 2 - 0.2, 0, 0)
        else:
            cam.data.lens = 50
            cam.location = eye
            cam.rotation_euler = (
                (Vector((0, 0, 0.55)) - cam.location).to_track_quat("-Z", "Y" if i < 6 else "X").to_euler()
            )
        scene.render.filepath = where.replace(".png", f"{(i + 6) % 7}.png")
        bpy.ops.render.render(write_still=True)


if __name__ == "__main__":
    said = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    wanted = [a for a in said if a in CARS] or list(CARS)
    shots = next((a for a in said if a.endswith(".png")), None)
    for one in wanted:
        bpy.ops.wm.read_factory_settings(use_empty=True)
        import carkit

        carkit._fonts.clear()
        kit = Kit()
        spec, pieces = CARS[one](kit)
        finish(kit, spec, pieces, None)
        if shots:
            pictures(shots.replace(".png", f"-{one}-.png"), spec["cab"]["seat"])
