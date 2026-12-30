"""
How a horse goes: used by horse.py.

It is worked out from the ground up. What is written down for each gait is when
each hoof lands and for how long it stays, as on a real horse, how far a stride
is and how high the feet are picked up. A hoof on the ground stays where it is
while the horse goes over it. Everything above, the knee and the elbow, the hock
and the stifle and the slide of the shoulder blade, is found from where the foot
has to be, with the bones the length they are.

Nearly all of it is in one plane, so a point there is a complex number, up + i
forward, and to turn it about +x is to multiply it.
"""

import cmath
import math

import numpy as np

KEYS = 32
TURN = 2 * math.pi

# Joint, what it hangs from, and where it is on a horse stood square. x is that
# of the left side.
MIDDLE = [
    ("root", None, (0, 1.12, 0)),
    ("croup", "root", (0, 1.2, -0.2)),
    ("neck1", "root", (0, 1.17, 0.46)),
    ("neck2", "neck1", (0, 1.38, 0.64)),
    ("neck3", "neck2", (0, 1.585, 0.8)),
    ("head", "neck3", (0, 1.755, 0.935)),
    ("tail1", "croup", (0, 1.285, -0.765)),
    ("tail2", "tail1", (0, 1.17, -0.875)),
    ("tail3", "tail2", (0, 0.98, -0.92)),
    ("tail4", "tail3", (0, 0.78, -0.925)),
]
SIDES = [
    ("ear", "head", (0.045, 1.82, 0.927)),
    ("blade", "root", (0.095, 1.29, 0.37)),
    ("shoulder", "blade", (0.133, 1.02, 0.595)),
    ("elbow", "shoulder", (0.137, 0.865, 0.42)),
    ("knee", "elbow", (0.133, 0.462, 0.452)),
    ("fetlock", "knee", (0.131, 0.188, 0.449)),
    ("hoof", "fetlock", (0.131, 0.078, 0.5)),
    ("hip", "croup", (0.12, 1.1, -0.475)),
    ("stifle", "hip", (0.148, 0.87, -0.35)),
    ("hock", "stifle", (0.137, 0.575, -0.605)),
    ("pastern", "hock", (0.135, 0.203, -0.585)),
    ("toe", "pastern", (0.135, 0.083, -0.531)),
]
# Where each hoof meets the ground in front.
TIPS = {"hoof": (0.131, 0.0, 0.585), "toe": (0.135, 0.0, -0.44)}
MUZZLE = (0, 1.375, 1.335)


def joints(build):
    """Every joint with what it hangs from and where it is, on one breed."""
    kind = lambda n: "head" if n in ("head", "ear") else "body"
    out = [(n, on, build.place(p, kind(n))) for n, on, p in MIDDLE]
    middle = {n for n, _, _ in MIDDLE}
    for s, side in ((1, "L"), (-1, "R")):
        for n, on, p in SIDES:
            q = build.place(p, kind(n)) * (s, 1, 1)
            out.append((n + side, on if on in middle else on + side, q))
    return out


def bell(t, top=0.5, sharp=1.0):
    """From nothing up to 1 at `top` and back, over 0 to 1."""
    if t <= 0 or t >= 1:
        return 0.0
    b = sharp
    a = b * top / (1 - top)
    return (t**a * (1 - t) ** b) / (top**a * (1 - top) ** b)


def ease(t, a=0.0, b=1.0):
    t = min(1, max(0, (t - a) / (b - a)))
    return t * t * (3 - 2 * t)


def wave(u, top):
    """1 at `top` in every stride, and -1 half a stride from it."""
    return math.cos(TURN * (u - top))


# When each foot lands: left fore, right fore, left hind, right hind. `stays` is
# the share of a stride that it is then on the ground, `stride` metres, on a
# horse; `lift` how high the fetlock comes up, fore and hind; `knee` how far that
# folds; `sag` how far a fetlock sinks with the weight on it. Angles in radians;
# more than nothing is nose down, or a leg going back.
GAITS = {
    # Four beats, each foot by itself: hind, then the fore of the same side.
    "walk": dict(
        lands=(0.25, 0.75, 0.0, 0.5), stays=(0.61, 0.63), stride=1.52, lift=(0.09, 0.05), knee=0.95, sag=0.13,
        up=lambda u: -0.012 + 0.009 * wave(2 * u, 0.1), pitch=lambda u: 0.008 * wave(2 * u, 0.55),
        croup=lambda u: 0.025 * wave(2 * u, 0.2), roll=0.028,
        neck=lambda u: (0.1 + 0.05 * wave(2 * u, 0.62), 0.02 + 0.02 * wave(2 * u, 0.7), 0, -0.07 - 0.05 * wave(2 * u, 0.66)),
    ),
    # Two: a hind and the fore across from it, and off the ground between.
    "trot": dict(
        lands=(0.5, 0.0, 0.0, 0.5), stays=(0.36, 0.37), stride=2.35, lift=(0.17, 0.1), knee=1.35, sag=0.26,
        up=lambda u: -0.036 - 0.03 * wave(2 * u, 0.42), pitch=lambda u: 0.006 * wave(2 * u, 0.4),
        croup=lambda u: 0.02 * wave(2 * u, 0.3), roll=0.012,
        neck=lambda u: (-0.04 + 0.018 * wave(2 * u, 0.55), -0.03, 0, 0.07 - 0.02 * wave(2 * u, 0.6)),
    ),
    # Three: a hind, the other hind with the fore across from it, the last fore.
    "canter": dict(
        lands=(0.27, 0.53, 0.0, 0.27), stays=(0.29, 0.3), stride=3.15, lift=(0.24, 0.15), knee=1.6, sag=0.34,
        up=lambda u: -0.046 - 0.032 * wave(u, 0.42), pitch=lambda u: 0.085 * wave(u, 0.7),
        croup=lambda u: -0.1 * wave(u, 0.98), roll=0.02,
        neck=lambda u: (0.08 + 0.075 * wave(u, 0.66), 0.01 + 0.03 * wave(u, 0.7), 0, -0.05 - 0.1 * wave(u, 0.7)),
    ),
    # Four again, two hinds and two fores, and then all of them gathered up
    # under it in the air.
    "gallop": dict(
        lands=(0.36, 0.5, 0.0, 0.12), stays=(0.225, 0.23), stride=4.55, lift=(0.34, 0.24), knee=1.85, sag=0.42,
        up=lambda u: -0.055 - 0.03 * wave(u, 0.37), pitch=lambda u: 0.055 * wave(u, 0.62),
        croup=lambda u: -0.2 * wave(u, 0.96), roll=0.01,
        neck=lambda u: (0.3 + 0.09 * wave(u, 0.6), 0.06 + 0.04 * wave(u, 0.66), 0.02, -0.27 - 0.13 * wave(u, 0.63)),
    ),
}


class Rig:
    def __init__(self, build):
        self.build = build
        self.all = joints(build)
        self.names = [n for n, _, _ in self.all]
        self.on = {n: on for n, on, _ in self.all}
        self.at = {n: p for n, _, p in self.all}
        self.flat = {n: complex(p[1], p[2]) for n, p in self.at.items()}
        self.tips = {k: build.place(p) for k, p in TIPS.items()}
        self.size = build.along
        self.legs = float(self.at["elbowL"][1]) / 0.865
        # A stride goes by how long its legs are as well as how long it is.
        self.goes = (self.size * self.legs) ** 0.5
        self.worst = 0.0

    def bone(self, a, b):
        return self.flat[b] - self.flat[a]

    def trunk(self, up, pitch, croup):
        """The root, the croup, and where they put anything that hangs off
        them."""
        r = cmath.exp(1j * pitch)
        root = self.flat["root"] + up
        back = root + self.bone("root", "croup") * r
        return dict(root=(root, pitch), croup=(back, pitch + croup))

    def hang(self, trunk, name):
        on = self.on[name]
        at, turned = trunk[on]
        return at + self.bone(on, name) * cmath.exp(1j * turned), turned

    def fore(self, trunk, side, foot, knee, slide, pastern, hoof, out):
        """Bends a foreleg to put its fetlock at `foot`."""
        n = lambda k: k + side
        top, p = self.hang(trunk, n("blade"))
        blade = p + slide
        shoulder = top + self.bone(n("blade"), n("shoulder")) * cmath.exp(1j * blade)
        upper = self.bone(n("shoulder"), n("elbow"))
        # Below the elbow it is all one piece, bent at the knee.
        lower = self.bone(n("elbow"), n("knee")) + self.bone(n("knee"), n("fetlock")) * cmath.exp(1j * knee)
        far = foot - shoulder
        d = abs(far)
        most = (abs(upper) + abs(lower)) * 0.9995
        if d > most:
            self.worst = max(self.worst, d - most)
            far *= most / d
            d = most
        c = (abs(upper) ** 2 + d * d - abs(lower) ** 2) / (2 * abs(upper) * d)
        way = far / d * cmath.exp(1j * math.acos(max(-1, min(1, c))))
        arm = cmath.phase(way / upper)
        elbow = shoulder + way * abs(upper)
        fore = cmath.phase((shoulder + far - elbow) / lower)
        world = [blade, arm, fore, fore + knee, pastern, hoof]
        self.keep(out, p, ("blade", "shoulder", "elbow", "knee", "fetlock", "hoof"), side, world)

    def hind(self, trunk, side, foot, pastern, hoof, out):
        """And a hind one. Its hock can only bend as its stifle does: they are
        tied together, by the tendon in front and the one behind."""
        n = lambda k: k + side
        top, p = self.hang(trunk, n("hip"))
        thigh = self.bone(n("hip"), n("stifle"))
        gaskin = self.bone(n("stifle"), n("hock"))
        cannon = self.bone(n("hock"), n("pastern"))
        TIED = 1.04
        reach = lambda b: thigh + gaskin * cmath.exp(1j * b) + cannon * cmath.exp(1j * b * (1 - TIED))
        d = abs(foot - top)
        lo, hi = -0.62, 2.3
        if d > abs(reach(lo)):
            self.worst = max(self.worst, d - abs(reach(lo)))
        for _ in range(40):
            mid = (lo + hi) / 2
            if abs(reach(mid)) > d:
                lo = mid
            else:
                hi = mid
        a = cmath.phase((foot - top) / reach(lo))
        world = [a, a + lo, a + lo * (1 - TIED), pastern, hoof]
        self.keep(out, p, ("hip", "stifle", "hock", "pastern", "toe"), side, world)

    @staticmethod
    def keep(out, p, names, side, world):
        for k, a in zip(names, world):
            out[k + side] = a - p
            p = a

    def step(self, g, u, side, back, fore_or_hind):
        """Where a foot is at some moment since it landed: its fetlock, and how
        far the pastern and the hoof are turned."""
        low, tip = (("pastern", "toe") if back else ("fetlock", "hoof"))
        f0, c0 = self.flat[low + side], self.flat[tip + side]
        t0 = complex(self.tips[tip][1], self.tips[tip][2])
        S, H = self.size, self.legs
        stays = g["stays"][back]
        stride = g["stride"] * self.goes
        go = stride * stays
        # Under the hip, near enough; and in front of the shoulder a little.
        middle = t0 + 1j * S * (0.045 if back else -0.02)
        sag, off = g["sag"], (0.95 if back else 0.9)

        def down(s):
            toe = middle + 1j * go * (0.5 - s)
            heel = off * ease(s, 0.68, 1.12)
            load = math.sin(math.pi * min(1, s / 0.92)) ** 0.8 if s < 0.92 else 0
            pastern = -sag * load + 0.62 * ease(s, 0.6, 1.08)
            coffin = toe + (c0 - t0) * cmath.exp(1j * heel)
            return coffin - (c0 - f0) * cmath.exp(1j * pastern), pastern, heel

        if u < stays:
            return (*down(u / stays), 0.0)
        t = (u - stays) / (1 - stays)
        a, pa, ha = down(1.0)
        b, pb, hb = down(0.0)
        # It leaves the ground, and meets it, going back as fast as that does.
        m = -stride * (1 - stays) * 0.55
        h = (
            a.imag * (2 * t**3 - 3 * t * t + 1)
            + m * (t**3 - 2 * t * t + t)
            + b.imag * (3 * t * t - 2 * t**3)
            + m * (t**3 - t * t)
        )
        lift = g["lift"][back] * H
        v = a.real + (b.real - a.real) * ease(t) + lift * bell(t, 0.42 if back else 0.46, 1.5)
        fold = bell(t, 0.36, 1.4)
        big = min(1.0, g["knee"] / 1.6)
        pastern = pa + (pb - pa) * ease(t, 0.1, 0.92) + (1.0 if back else 1.35) * big * fold
        hoof = ha + (hb - ha) * ease(t, 0.1, 0.92) + (1.2 if back else 1.75) * big * fold
        return complex(v, h), pastern, hoof, g["knee"] * bell(t, 0.43, 1.7)

    def gait(self, name):
        g = GAITS[name]
        frames = []
        for k in range(KEYS):
            u = k / KEYS
            H = self.legs
            trunk = self.trunk(g["up"](u) * H, g["pitch"](u), g["croup"](u))
            out = {"root": g["pitch"](u), "croup": g["croup"](u), "up": g["up"](u) * H}
            for n, side in enumerate("LR"):
                foot, pastern, hoof, knee = self.step(g, (u - g["lands"][n]) % 1, side, 0, "fore")
                slide = -0.3 * (foot.imag - self.flat["fetlock" + side].imag) / (0.5 * self.size)
                self.fore(trunk, side, foot, knee, max(-0.35, min(0.3, slide)), pastern, hoof, out)
                foot, pastern, hoof, _ = self.step(g, (u - g["lands"][2 + n]) % 1, side, 1, "hind")
                self.hind(trunk, side, foot, pastern, hoof, out)
            for n, a in zip(("neck1", "neck2", "neck3", "head"), g["neck"](u)):
                out[n] = a
            # Down a little on the side that has nothing under it.
            out["roll"] = g["roll"] * wave(u, g["lands"][2] + 0.3)
            frames.append(out)
        return frames

    def stand(self, **with_):
        """One moment, with the feet put where they are asked for: how far each
        is moved on and up from where it stands, metres on a horse, how far its
        knee is bent, and its pastern and hoof."""
        up, pitch, croup = with_.get("up", 0) * self.legs, with_.get("pitch", 0), with_.get("croup", 0)
        trunk = self.trunk(up, pitch, croup)
        out = {"root": pitch, "croup": croup, "up": up}
        for side in "LR":
            on, high, knee, pastern, hoof = with_.get("fore" + side, (0, 0, 0, 0, 0))
            slide = -0.55 * on
            foot = self.flat["fetlock" + side] + complex(high * self.legs, on * self.size)
            self.fore(trunk, side, foot, knee, max(-0.4, min(0.3, slide)), pastern, hoof, out)
            on, high, pastern, hoof = with_.get("hind" + side, (0, 0, 0, 0))
            foot = self.flat["pastern" + side] + complex(high * self.legs, on * self.size)
            self.hind(trunk, side, foot, pastern, hoof, out)
        for n, a in zip(("neck1", "neck2", "neck3", "head"), with_.get("neck", (0, 0, 0, 0))):
            out[n] = a
        return out

    def swim(self):
        """All four going round, with its chin up."""
        frames = []
        for k in range(KEYS):
            u = k / KEYS
            with_ = dict(pitch=-0.14, up=0, neck=(-0.05, -0.12, -0.05, 0.02 + 0.03 * wave(2 * u, 0)))
            for n, side in enumerate("LR"):
                for kind, at in (("fore", 0.5 * n), ("hind", 0.5 * n + 0.42)):
                    a = TURN * (u - at)
                    on, high = 0.27 * math.cos(a), 0.24 - 0.17 * math.sin(a)
                    drawn = max(0.0, -math.sin(a)) ** 1.3
                    if kind == "fore":
                        with_[kind + side] = (on + 0.06, high + 0.06, 0.35 + 1.35 * drawn, 0.5 + 0.8 * drawn, 0.6 + 1.1 * drawn)
                    else:
                        with_[kind + side] = (on * 0.9 + 0.02, high * 0.85, 0.4 + 0.7 * drawn, 0.6 + 0.8 * drawn)
            frames.append(self.stand(**with_))
        return frames

    def jump(self):
        """Not by time but by how it is going: up at the start, over the top in
        the middle, and down at the end."""
        moments = [
            # Its hocks have just pushed off, and its knees come up to its chin.
            dict(croup=0.12, neck=(-0.12, -0.08, 0, 0.12), fore=(0.14, 0.33, 1.75, 1.5, 1.9), hind=(-0.5, 0.06, 0.95, 1.25)),
            dict(croup=0.02, neck=(0.12, 0.02, 0, -0.02), fore=(0.17, 0.44, 2.05, 1.9, 2.4), hind=(-0.42, 0.22, 1.1, 1.5)),
            # Round over the top of it, looking where it will land.
            dict(croup=-0.1, neck=(0.34, 0.1, 0.02, -0.18), fore=(0.18, 0.42, 1.95, 1.8, 2.3), hind=(-0.16, 0.34, 0.9, 1.4)),
            dict(croup=-0.06, neck=(0.18, 0.04, 0, -0.12), fore=(0.33, 0.2, 0.75, 0.5, 0.7), hind=(-0.2, 0.36, 1.0, 1.6)),
            # And reaching for it.
            dict(croup=0.0, neck=(-0.08, -0.04, 0, 0.02), fore=(0.36, 0.03, 0.05, -0.1, 0.0), hind=(-0.24, 0.28, 0.9, 1.4)),
        ]
        frames = []
        for m in moments:
            with_ = dict(m)
            for side, by in (("L", 1.0), ("R", 0.86)):
                f, h = m["fore"], m["hind"]
                with_["fore" + side] = (f[0] * by, *f[1:])
                with_["hind" + side] = (h[0] * by, *h[1:])
            frames.append(self.stand(**with_))
        return frames

    def graze(self):
        """Nose down in the grass, with one foot on and the other back."""
        legs = dict(
            foreL=(0.2, 0.0, 0.0, -0.05, 0.0), foreR=(-0.13, 0.0, 0.0, 0.1, 0.0),
            hindL=(-0.04, 0, 0, 0), hindR=(0.1, 0, 0, 0), up=-0.025, pitch=0.045,
        )
        lo, hi = 0.0, 2.0
        muzzle = self.build.place(MUZZLE, "head")
        for _ in range(30):
            k = (lo + hi) / 2
            pose = self.stand(neck=(1.2 * k, 0.45 * k, 0.2 * k, 0.85 * min(1, k) - 1.85 * k), **legs)
            if self.where(pose, "head", muzzle)[1] > 0.045 * self.size:
                lo = k
            else:
                hi = k
        return [pose]

    def rest(self, side):
        """One hind foot let off the ground, on its toe."""
        return [self.stand(**{"hind" + side: (0.09, 0.035, 0.5, 0.72)}, croup=0.0, up=-0.008)]

    # ---- and what any of that comes to -----------------------------------------

    def turns(self, pose):
        """Each joint's own turn, as a quaternion x y z w."""
        out = np.zeros((len(self.names), 4))
        for k, n in enumerate(self.names):
            a = pose.get(n, 0.0) / 2
            out[k] = (math.sin(a), 0, 0, math.cos(a))
        r = pose.get("roll", 0.0) / 2
        a = pose.get("root", 0.0) / 2
        out[0] = (math.sin(a) * math.cos(r), -math.sin(a) * math.sin(r), math.cos(a) * math.sin(r), math.cos(a) * math.cos(r))
        return out

    def matrices(self, pose):
        """What moves the skin with each joint."""
        done = {}
        for n, q in zip(self.names, self.turns(pose)):
            x, y, z, w = q
            r = np.array(
                [
                    [1 - 2 * (y * y + z * z), 2 * (x * y - z * w), 2 * (x * z + y * w)],
                    [2 * (x * y + z * w), 1 - 2 * (x * x + z * z), 2 * (y * z - x * w)],
                    [2 * (x * z - y * w), 2 * (y * z + x * w), 1 - 2 * (x * x + y * y)],
                ]
            )
            on = self.on[n]
            if on is None:
                done[n] = (r, self.at[n] + np.array([0, pose.get("up", 0.0), 0]))
            else:
                pr, pp = done[on]
                done[n] = (pr @ r, pp + pr @ (self.at[n] - self.at[on]))
        return done

    def where(self, pose, name, point):
        r, p = self.matrices(pose)[name]
        return p + r @ (np.asarray(point) - self.at[name])

    def clips(self):
        made = {n: self.gait(n) for n in GAITS}
        made["swim"] = self.swim()
        made["jump"] = self.jump()
        made["graze"] = self.graze()
        made["restL"] = self.rest("L")
        made["restR"] = self.rest("R")
        return made
