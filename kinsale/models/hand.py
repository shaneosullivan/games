"""A right hand, from the bones out.

The bones are as long as they are in people: the means of 66 adults, off X-rays
(Buryanov and Kotiuk, "Proportions of Hand Segments", Int. J. Morphol. 28(3),
2010). So is how much flesh there is past the end of each, and how far up the
fingers the webs between them are. How thick it all is, is not in there, and is
as an ordinary hand is.

The joints are closed one at a time, as when taking hold of something, until the
flesh of each bone is on what is held. The skin is then where the flesh over all
the bones comes to, and is flat where it is pressed.

The palm is towards -x, the thumb is on the +y side and the fingers go to -z.
"""

import math

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector

MM = 0.001

# Metacarpal, then each of the bones of the finger, and the flesh past the end.
BONES = {
    "thumb": (46.22, 31.57, 21.67, 5.67),
    "index": (68.12, 39.78, 22.38, 15.82, 3.84),
    "middle": (64.60, 44.63, 26.33, 17.40, 3.95),
    "ring": (58.00, 41.37, 25.65, 17.30, 3.95),
    "little": (53.69, 32.74, 18.11, 15.96, 3.73),
}
# From the knuckle to the web, as much of the finger that shows as the paper has.
WEBS = {"index": 11.0, "middle": 12.3, "ring": 13.8, "little": 14.0}
FOUR = ("index", "middle", "ring", "little")

# Where each metacarpal starts by the wrist, and where the knuckle at the end of
# it is: towards the thumb, and out of the back of the hand. The knuckles are in
# a curve both ways.
ROWS = {
    "index": ((13.5, -1.0), (27.0, -1.0)),
    "middle": ((3.5, 0.5), (6.0, 1.0)),
    "ring": ((-6.0, 0.0), (-14.0, -0.5)),
    "little": ((-14.5, -2.5), (-31.5, -4.5)),
}
# How far up the hand each of those starts.
STARTS = {"index": -1.5, "middle": 1.5, "ring": 0.5, "little": -2.0}
WRIST = -34.0

# Half as wide as each bone is, half way and at the joint past it; then how much
# there is over the bone on the back, and on the front, in the same places.
FLESH = {
    "thumb": (((11.6, 11.6), (10.6, 9.4), (12.6, 10.6)), ((11.6, 10.6), (7.8, 6.6), (10.4, 9.0))),
    "index": (((10.4, 10.3), (8.4, 8.3), (10.6, 8.7)), ((9.5, 9.0), (7.2, 7.0), (9.4, 7.8)), ((8.9, 7.7), (5.9, 4.9), (8.5, 7.0))),
    "middle": (((10.6, 10.6), (8.7, 8.6), (11.0, 9.0)), ((9.8, 9.3), (7.4, 7.2), (9.7, 8.1)), ((9.2, 8.0), (6.1, 5.1), (8.8, 7.2))),
    "ring": (((10.0, 9.9), (8.2, 8.1), (10.4, 8.5)), ((9.2, 8.7), (7.0, 6.8), (9.2, 7.7)), ((8.6, 7.5), (5.8, 4.8), (8.3, 6.8))),
    "little": (((9.0, 8.7), (7.2, 7.1), (9.2, 7.5)), ((8.0, 7.6), (6.1, 5.9), (8.0, 6.7)), ((7.5, 6.5), (5.0, 4.2), (7.2, 5.9))),
}
# How far a joint goes, degrees: the knuckle, and the two past it.
MOST = (88, 105, 68)


def unit(v):
    v = np.asarray(v, float)
    return v / np.linalg.norm(v)


def about(axis, a):
    return np.array(Matrix.Rotation(a, 3, Vector(axis)))


def smin(a, b, k):
    """The lesser of the two, with the corner between them filled in."""
    h = np.maximum(k - np.abs(a - b), 0) / k
    return np.minimum(a, b) - h * h * k / 4


def step(t):
    t = np.clip(t, 0, 1)
    return t * t * (3 - 2 * t)


class Rod:
    """What is held, for the flesh to come up against."""

    def __init__(self, a, b, r, end=None):
        self.a, self.b, self.r = np.asarray(a, float), np.asarray(b, float), r
        self.end = r if end is None else end

    def __call__(self, p):
        way = self.b - self.a
        long = np.linalg.norm(way)
        way = way / long
        s = (p - self.a) @ way
        off = np.linalg.norm(p - self.a - s[:, None] * way, axis=1) - self.r
        past = np.maximum(-s, s - long)
        return np.minimum(np.maximum(off, past), 0) + np.hypot(np.maximum(off, 0), np.maximum(past, 0))


class Bone:
    """One of them, and which way is out of the back of it."""

    def __init__(self, at, way, back, long):
        self.at, self.way, self.long = np.asarray(at, float), unit(way), long
        self.back = unit(back - self.way * np.dot(back, self.way))
        self.side = np.cross(self.back, self.way)
        self.end = self.at + self.way * long

    def own(self, p):
        q = p - self.at
        return q @ self.side, q @ self.back, q @ self.way


class Hand:
    def __init__(self, held, spread, thumb, most=None):
        """`spread` is how far each finger leans to the thumb's side, `thumb`
        the way each bone of that goes before it closes, and its back, and `most`
        how far the joints of a finger go that is to one side of what is held."""
        self.held, self.digits, self.palm = held, {}, {}
        self.angles = {}
        for name in FOUR:
            (r0, u0), (r1, u1) = ROWS[name]
            m = BONES[name][0]
            on = math.sqrt(m * m - (r1 - r0) ** 2 - (u1 - u0) ** 2)
            a = np.array((u0, r0, -STARTS[name])) * MM
            b = np.array((u1, r1, -STARTS[name] - on)) * MM
            self.palm[name] = Bone(a, b - a, np.array((1.0, 0, 0)), m * MM)
            self.close(name, b, math.radians(spread[name]), (most or {}).get(name, MOST))
        at = np.array((-9.0, 21.0, 7.0)) * MM
        bones = []
        for i, ((way, back), long) in enumerate(zip(thumb, BONES["thumb"])):
            one = Bone(at, way, np.asarray(back, float), long * MM)
            if i:
                thick = FLESH["thumb"][i - 1][1][1] * MM * 0.84
                t = np.linspace(0.4, 1.0, 14)[:, None]
                for bend in range(0, 60):
                    turn = about(one.side, math.radians(bend))
                    on = turn @ one.way
                    if self.held(at + on * t * long * MM).min() < thick:
                        break
                one = Bone(at, on, turn @ one.back, long * MM)
            bones.append(one)
            at = one.end
        self.palm["thumb"], self.digits["thumb"] = bones[0], bones[1:]

    def close(self, name, at, lean, most):
        ahead = np.array((0, math.sin(lean), -math.cos(lean)))
        axis = np.cross(ahead, (1.0, 0, 0))
        turned, bones, all_ = 0.0, [], []
        for i, long in enumerate(BONES[name][1:4]):
            bend = 0.0
            thick = FLESH[name][i][1][1] * MM * 0.86
            while bend < most[i]:
                way = about(axis, -math.radians(turned + bend)) @ ahead
                t = np.linspace(0.3 if i == 0 else 0.45, 1.0, 14)[:, None]
                if self.held(at + way * t * long * MM).min() < thick:
                    break
                bend += 0.5
            # The end joint cannot be bent on its own, or stay straight by itself.
            if i == 2:
                bend = max(bend, 0.35 * all_[1])
            bend = min(most[i], bend)
            turned += bend
            all_.append(bend)
            turn = about(axis, -math.radians(turned))
            one = Bone(at, turn @ ahead, turn @ np.array((1.0, 0, 0)), long * MM)
            bones.append(one)
            at = one.end
        self.digits[name], self.angles[name] = bones, all_

    # ----- the flesh

    def digit(self, name, p):
        d = None
        bones, flesh = self.digits[name], FLESH[name]
        for i, one in enumerate(bones):
            w, h, s = (v / MM for v in one.own(p))
            long = one.long / MM
            (w1, w2), (b1, b2), (f1, f2) = flesh[i]
            before = flesh[i - 1] if i else tuple((v[0],) * 2 for v in flesh[0])
            t = np.clip(s / long, 0, 1)
            last = i == len(bones) - 1
            # Thick half way along each bone, and in at the creases.
            hump = np.sin(math.pi * t) ** 1.3

            def at(k):
                a, m, b = before[k][1], flesh[i][k][0], flesh[i][k][1]
                return a + (b - a) * t + (m - (a + b) / 2) * hump

            wide = at(0)
            over = step(h / 5 + 0.5)
            deep = at(2) + (at(1) - at(2)) * over
            past = np.where(s < 0, s, np.where(s > long, s - long, 0.0))
            cap = (BONES[name][-1] + (0.6 if last else 0)) if last else 9.0
            cap = np.where(s > long, cap, f1 + (b1 - f1) * over if i else 9.0)
            # The end of a finger is a little square, and full underneath.
            if last:
                q = np.hypot(w / wide, h / deep)
                q = (np.abs(q) ** 2.3 + np.abs(past / cap) ** 2.3) ** (1 / 2.3)
            else:
                q = np.sqrt((w / wide) ** 2 + (h / deep) ** 2 + (past / cap) ** 2)
            # What this comes to must not jump anywhere, near the skin or not, or
            # that is torn where it goes over to the next part.
            thin = np.minimum(wide, deep)
            if last:
                thin = thin + (np.minimum(thin, cap) - thin) * step((s - long) / 3)
            e = (q - 1) * thin
            d = e if d is None else smin(d, e, 3.2)
        return d * MM

    def tube(self, p, points):
        """Round, through each of the points: at, half across, half through."""
        d = None
        for (a, wa, ha), (b, wb, hb) in zip(points, points[1:]):
            a, b = np.asarray(a, float) * MM, np.asarray(b, float) * MM
            one = Bone(a, b - a, np.array((1.0, 0, 0)), np.linalg.norm(b - a))
            w, h, s = one.own(p)
            t = np.clip(s / one.long, 0, 1)
            past = s - t * one.long
            wide, deep = (wa + (wb - wa) * t) * MM, (ha + (hb - ha) * t) * MM
            q = np.sqrt((w / wide) ** 2 + (h / deep) ** 2 + (past / np.minimum(wide, deep)) ** 2)
            e = (q - 1) * np.minimum(wide, deep)
            d = e if d is None else np.minimum(d, e)
        return d

    def sheet(self, p, a, b, c, d):
        """Skin from the line a-b across to the line c-d, thinner to its edge."""
        u, v = np.full(len(p), 0.5), np.full(len(p), 0.5)
        # Where on it is nearest, a line at a time.
        for _ in range(6):
            one, two = a + (b - a) * u[:, None], c + (d - c) * u[:, None]
            way = two - one
            v = np.clip(((p - one) * way).sum(1) / (way * way).sum(1), 0, 1)
            one, two = a + (c - a) * v[:, None], b + (d - b) * v[:, None]
            way = two - one
            u = np.clip(((p - one) * way).sum(1) / (way * way).sum(1), 0, 1)
        at = one + way * u[:, None]
        # The edge of it hangs in between the two.
        thick = (8.5 - 4.5 * u - 2.0 * u * np.sin(math.pi * v)) * MM
        return np.linalg.norm(p - at, axis=1) - thick

    def body(self, p):
        """All that is not a finger."""
        d = None
        for name in FOUR:
            one = self.palm[name]
            w, h, s = (v / MM for v in one.own(p))
            t = np.clip(s * MM / one.long, 0, 1)
            past = s - t * one.long / MM
            little = 0.88 if name == "little" else 1.0
            wide = (10.0 + 1.4 * t) * little
            back, front = 9.6 + 0.3 * step((t - 0.75) * 4), 15.0 + 1.5 * t
            deep = (front + (back - front) * step(h / 6 + 0.5)) * little
            q = np.sqrt((w / wide) ** 2 + (h / deep) ** 2 + (past / 9.0) ** 2)
            e = (q - 1) * np.minimum(wide, np.minimum(deep, 9.0)) * MM
            d = e if d is None else smin(d, e, 15 * MM)
        # The wrist. It is round about the joint, so that it stays in the cuff
        # whichever way it is bent.
        d = smin(d, self.tube(p, (((-4, 1, -8), 27, 15), ((-4, 0, 18), 26.5, 17), ((-3.5, -1, 34), 24.5, 17), ((-3.5, -1, 41), 21, 15))), 14 * MM)
        # The heel of the hand, on the side of the little finger.
        d = smin(d, self.tube(p, (((-10, -19, 6), 11, 11), ((-11, -26, -22), 11, 11), ((-10, -28, -36), 9, 9))), 12 * MM)
        # The ball of the thumb, and the bone in it.
        m = self.palm["thumb"]
        a, b = m.at / MM, m.end / MM
        palmar = -m.back
        ball = smin(
            self.tube(p, ((a, 12.5, 12.5), ((a + b) / 2, 11.5, 11.5), (b, 11.2, 10.8))),
            self.tube(p, ((a + palmar * 3 + (0, -7, -1), 13, 13), ((a + b) / 2 + palmar * 5, 13, 13), (a * 0.2 + b * 0.8 + palmar * 2, 10, 10))),
            8 * MM,
        )
        d = smin(d, ball, 13 * MM)
        # The skin from the thumb across to the first finger, which hangs in.
        i = self.palm["index"]
        web = self.sheet(p, m.at + m.way * m.long * 0.2, m.end, i.at + i.way * i.long * 0.2 - i.back * 0.005, i.at + i.way * i.long * 0.86 - i.back * 0.005)
        d = smin(d, web, 9 * MM)
        # The webs between the fingers.
        for one, two in zip(FOUR, FOUR[1:]):
            f, g = self.digits[one][0], self.digits[two][0]
            a = (f.at + f.way * (WEBS[one] - 3.6) * MM - f.back * 0.0025) / MM
            b = (g.at + g.way * (WEBS[two] - 3.6) * MM - g.back * 0.0025) / MM
            d = smin(d, self.tube(p, ((a, 4.6, 5.2), (b, 4.6, 5.2))), 5 * MM)
        return d

    def __call__(self, p, pressed=True):
        fingers = None
        for name in FOUR:
            e = self.digit(name, p)
            # Two fingers that touch have a crease between them.
            fingers = e if fingers is None else smin(fingers, e, 2.2 * MM)
        d = smin(self.body(p), fingers, 6.5 * MM)
        thumb = self.digit("thumb", p)
        near = np.linalg.norm(p - self.palm["thumb"].end, axis=1)
        k = (2.2 + 5.0 * np.clip(1 - (near / MM - 12) / 14, 0, 1)) * MM
        h = np.maximum(k - np.abs(d - thumb), 0) / k
        d = np.minimum(d, thumb) - h * h * k / 4
        if pressed:
            d = smax(d, 0.0002 - self.held(p), 1.6 * MM)
        return d

    def slope(self, p, pressed=True, e=0.0003):
        out = np.empty_like(p)
        for k in range(3):
            q = np.zeros(3)
            q[k] = e
            out[:, k] = self(p + q, pressed) - self(p - q, pressed)
        n = np.linalg.norm(out, axis=1)
        return out / np.maximum(n, 1e-12)[:, None], n / (2 * e)

    def settle(self, p, times=3, most=0.004):
        """On to the skin, from anywhere near it."""
        for _ in range(times):
            n, steep = self.slope(p)
            go = np.clip(self(p) / np.clip(steep, 1, 3), -most, most)
            p = p - n * go[:, None]
        return p

    # ----- which bone goes where, for another way of holding on

    def loose(self, p):
        """How far each place is from being on one bone and no other, 0 to 1:
        the hand, and as far as the start of the fingers."""
        each = {n: self.digit(n, p) for n in self.digits}
        least = np.min(list(each.values()), axis=0)
        out = np.ones(len(p))
        for n, e in each.items():
            s = self.digits[n][0].own(p)[2] / MM
            out = np.where(e == least, 1 - step((s - (4 if n == "thumb" else 13)) / 10), out)
        return out

    def carried(self, to, p):
        """Where each place on the skin of this goes when the bones are as they
        are in the hand `to`."""
        total, out = np.zeros(len(p)), np.zeros_like(p)

        def add(weight, a, b):
            nonlocal total, out
            m = np.stack((b.side, b.back, b.way), 1) @ np.stack((a.side, a.back, a.way))
            out += weight[:, None] * ((p - a.at) @ m.T + b.at)
            total += weight

        body = self.body(p)
        each = {n: self.digit(n, p) for n in self.digits}
        least = np.minimum(body, np.min(list(each.values()), axis=0))
        near = {n: np.exp(-np.maximum(e - least, 0) / (1.6 * MM)) for n, e in each.items()}
        left = np.ones(len(p))
        sum_ = sum(near.values())
        for n, bones in self.digits.items():
            w = near[n] / sum_
            # Into the finger, over the knuckle, and so on along it.
            s = bones[0].own(p)[2] / MM
            past = step((s + 9) / 20)
            if n == "thumb":
                past = step((self.palm[n].own(p)[2] / MM - 6) / 30)
            w = w * past
            left = left - w
            for i, a in enumerate(bones):
                on = np.ones(len(p)) if i == len(bones) - 1 else 1 - step((bones[i + 1].own(p)[2] / MM + 6) / 12)
                add(w * on, a, to.digits[n][i])
                w = w * (1 - on)
        out += left[:, None] * p
        total += left
        return out / total[:, None]


def smax(a, b, k):
    return -smin(-a, -b, k)


# ----- what is on the skin


def lines(hand, p, n):
    """How far in or out it is at each place: the creases inside the joints, the
    wrinkles over them, and the cords and veins on the back of the hand."""
    d = np.zeros(len(p))
    each = {k: hand.digit(k, p) for k in hand.digits}
    names = list(each)
    which = np.argmin(np.stack([each[k] for k in names]), 0)
    on = np.min(np.stack([each[k] for k in names]), 0) < 0.0016
    for i, name in enumerate(names):
        mine = on & (which == i)
        bones = hand.digits[name]
        for j, one in enumerate(bones):
            w, h, s = (v / MM for v in one.own(p))
            out = n @ one.back
            if j:
                before = bones[j - 1]
                bent = math.degrees(math.acos(np.clip(np.dot(before.way, one.way), -1, 1)))
                front = step((-out - 0.1) / 0.5)
                d -= mine * front * 0.55 * np.exp(-((s - 0.04 * w * w * 0.2) / 0.8) ** 2)
                if j == 1:
                    d -= mine * front * 0.3 * np.exp(-((s - 2.6) / 0.6) ** 2)
                # Over the joint: loose when that is straight, and tight when not.
                loose = max(0.12, 1 - bent / 70) * (1.0 if j == 1 or name == "thumb" else 0.6)
                back = step((out - 0.35) / 0.4)
                for at, deep in ((-4.6, 0.16), (-2.7, 0.26), (-0.8, 0.3), (1.2, 0.3), (3.0, 0.24), (4.8, 0.14)):
                    curl = at + np.sign(at) * 0.035 * w * w * 0.5
                    d -= mine * back * loose * deep * np.exp(-((s - curl) / 0.42) ** 2) * np.exp(-((w / 6.5) ** 4))
            elif name != "thumb":
                front = step((-out - 0.2) / 0.5)
                d -= mine * front * 0.5 * np.exp(-((s - WEBS[name] - 5) / 0.8) ** 2)
    clear = np.min(np.stack([each[k] for k in each]), 0) > 0.0005
    back = step((n[:, 0] - 0.45) / 0.4)
    for name in FOUR:
        one = hand.palm[name]
        w, h, s = (v / MM for v in one.own(p))
        t = s * MM / one.long
        # On the back of the bone, and not down between it and the thumb.
        off = clear * step((h - 3) / 4)
        d += back * off * 0.16 * np.exp(-((w / 3.0) ** 2)) * step((t - 0.12) / 0.3) * step((1.02 - t) / 0.2)
        d -= back * off * 0.08 * np.exp(-(((np.abs(w) - 7.5) / 3) ** 2)) * step((t - 0.55) / 0.3) * step((1.05 - t) / 0.2)
    # Veins, which go where they like.
    for pts in (((-4, -20), (6, 4), (-1, 24), (4, 46)), ((-18, -12), (-12, 12), (-22, 34)), ((-12, 12), (-6, 30), (-8, 48)), ((16, -4), (13, 20), (18, 40))):
        near = np.full(len(p), 1e3)
        y, z = p[:, 1] / MM, -p[:, 2] / MM
        smooth = [np.array(q, float) for q in pts]
        for _ in range(3):
            smooth = [smooth[0]] + [m for a, b in zip(smooth, smooth[1:]) for m in (a * 0.75 + b * 0.25, a * 0.25 + b * 0.75)] + [smooth[-1]]
        for a, b in zip(smooth, smooth[1:]):
            q = b - a
            t = np.clip(((y - a[0]) * q[0] + (z - a[1]) * q[1]) / (q @ q), 0, 1)
            near = np.minimum(near, np.hypot(y - a[0] - t * q[0], z - a[1] - t * q[1]))
        d += back * clear * step((p[:, 0] / MM - 3) / 4) * 0.11 * np.exp(-((near / 1.6) ** 2))
    return d * MM


def crowded(hand, p, n, far=0.005):
    """How much there is just in front of each place, 0 to 1."""
    return np.clip(1.1 - 2 * hand(p + n * far, False) / far, 0, 1)


def eased(p, edges, much, times):
    """Drawn towards what is round it, where there is `much` cause to."""
    a, b = edges.T
    count = np.bincount(np.concatenate((a, b)), minlength=len(p)).astype(float)
    for _ in range(times):
        mean = np.stack([np.bincount(a, p[b, k], len(p)) + np.bincount(b, p[a, k], len(p)) for k in range(3)], 1) / count[:, None]
        p = p + (mean - p) * (much * 0.6)[:, None]
    return p


def tint(hand, p, n):
    """Redder over the joints and at the ends, paler inside, and dark where two
    parts of it are close together."""
    red = np.zeros(len(p))
    for name, bones in hand.digits.items():
        close = np.clip(1 - hand.digit(name, p) / (2 * MM), 0, 1)
        for j, one in enumerate(bones):
            _, _, s = (v / MM for v in one.own(p))
            out = step((n @ one.back + 0.1) / 0.6)
            red = np.maximum(red, close * out * np.exp(-((s / 6.5) ** 2)) * (0.75 if j else 0.6))
            if j == len(bones) - 1:
                red = np.maximum(red, close * 0.6 * step((s - 6) / 9))
    pale = step((-n[:, 0] - 0.2) / 0.6) * 0.35
    red = np.maximum(red, pale)
    c = 1 - red[:, None] * np.array((0.02, 0.17, 0.19))
    shut = np.zeros(len(p))
    for far, much in ((0.0025, 0.5), (0.006, 0.35), (0.013, 0.25)):
        shut += much * np.clip(1 - hand(p + n * far, False) / far, 0, 1)
    dark = np.clip(shut, 0, 1)[:, None]
    return c * (1 - dark * np.array((0.5, 0.62, 0.66)))


# ----- making it


def grid(hand, cell):
    """The skin, in even squares."""
    import openvdb

    lo, hi = np.array((-0.075, -0.085, -0.115)), np.array((0.04, 0.085, 0.082))
    points = np.concatenate([[b.at, b.end] for bones in hand.digits.values() for b in bones] + [[b.at, b.end] for b in hand.palm.values()])
    lo = np.minimum(points.min(0) - 0.018, (-0.03, -0.045, 0.0))
    hi = np.maximum(points.max(0) + 0.018, (0.024, 0.045, 0.085))
    n = np.ceil((hi - lo) / cell).astype(int)
    axes = [lo[k] + np.arange(n[k]) * cell for k in range(3)]
    value = np.empty(n, np.float32)
    yz = np.stack(np.meshgrid(axes[1], axes[2], indexing="ij"), -1).reshape(-1, 2)
    for i in range(0, n[0], 8):
        xs = axes[0][i : i + 8]
        p = np.column_stack((np.repeat(xs, len(yz)), np.tile(yz, (len(xs), 1))))
        value[i : i + 8] = hand(p).reshape(len(xs), n[1], n[2])
    g = openvdb.FloatGrid(cell * 3)
    g.copyFromArray(np.clip(value / cell, -3, 3))
    points, quads = g.convertToQuads(0.0)
    return points * cell + lo, quads


def up(p):
    """To Blender's way round."""
    return np.column_stack((p[:, 0], -p[:, 2], p[:, 1]))


def down(p):
    return np.column_stack((p[:, 0], p[:, 2], -p[:, 1]))


def build(name, hand, skin, ratio=0.12, cell=0.0008):
    p, quads = grid(hand, cell)
    p = hand.settle(p, 2, 0.0003)
    n, _ = hand.slope(p)
    # Down between two parts of it the skin is only smooth.
    tight = step(crowded(hand, p, n) * 1.6)
    edges = np.unique(np.sort(np.concatenate([quads[:, [i, (i + 1) % 4]] for i in range(4)]), 1), axis=0).astype(int)
    p = eased(p, edges, tight, 12)
    p = p + n * (lines(hand, p, n) * (1 - tight))[:, None]
    me = bpy.data.meshes.new(name)
    me.from_pydata(up(p).tolist(), [], quads.tolist())
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(me)
    bm.free()
    me.materials.append(skin)
    me.shade_smooth()
    o = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(o)
    less = o.modifiers.new("less", "DECIMATE")
    less.ratio = ratio
    bpy.context.view_layer.objects.active = o
    bpy.ops.object.modifier_apply(modifier="less")
    p = places(o)
    n, _ = hand.slope(p)
    paint(o, tint(hand, p, n))
    return o


def places(o):
    v = np.empty(len(o.data.vertices) * 3)
    o.data.vertices.foreach_get("co", v)
    return down(v.reshape(-1, 3))


def paint(o, colours):
    a = o.data.color_attributes.new("Color", "FLOAT_COLOR", "POINT")
    a.data.foreach_set("color", np.column_stack((np.clip(colours, 0, 1), np.ones(len(colours)))).ravel())
    o.data.color_attributes.active_color = a


def nails(hand, mat):
    """A plate on the end of each, let into the skin, with a pale edge."""
    made = []
    for name, bones in hand.digits.items():
        one = bones[-1]
        wide = FLESH[name][-1][0][1] * 0.86
        end = one.long / MM + BONES[name][-1] * 0.72
        long = {"thumb": 15.0, "little": 9.5}.get(name, 12.0)
        many, rows = 16, 20
        bm = bmesh.new()
        verts, spots = [], []
        for j in range(rows + 1):
            t = j / rows
            s = end - long * (1 - t)
            # Round at the root, and a little round at the end.
            half = wide * (1 - (1 - min(1, t / 0.3)) ** 2.6) ** (1 / 2.6) * 0.98 if t < 0.3 else wide
            half = max(half, 0.25 * wide)
            for i in range(many + 1):
                u = 2 * i / many - 1
                bow = -1.5 * u * u
                spots.append((u * half, s + bow * step((t - 0.7) / 0.3), u, t))
        q = np.array([one.at + one.side * a * MM + one.back * 0.012 + one.way * b * MM for a, b, _, _ in spots])
        start = q.copy()
        # Straight down until it is on the skin.
        for _ in range(40):
            q = q - one.back * np.clip(hand.digit(name, q)[:, None] * 0.8, -0.001, 0.002)
        h = (q - start) @ one.back
        grid_h = h.reshape(rows + 1, many + 1)
        # A nail is stiff: smooth along, and round across.
        for _ in range(12):
            grid_h[1:-1] = (grid_h[:-2] + 2 * grid_h[1:-1] + grid_h[2:]) / 4
        middle = grid_h[:, many // 2].copy()
        for k, (a, b, u, t) in enumerate(spots):
            j, i = divmod(k, many + 1)
            rim = max(abs(u) ** 6, (1 - t) ** 9)
            lift = 0.00042 - 0.0009 * rim
            h = max(grid_h[j, i], middle[j] - 0.0042 * abs(u) ** 2.4)
            if t > 0.93:
                h = middle[j] - 0.0036 * abs(u) ** 2.4
            v = start[k] + one.back * (h + lift)
            verts.append(bm.verts.new(up(v[None])[0]))
        colours = []
        for _, _, u, t in spots:
            c = np.array((1.0, 0.93, 0.91))
            moon = step((0.2 - math.hypot(t - 0.02, u * 0.22)) / 0.05) * 0.5
            free = float(step((t - 0.9 + 0.05 * u * u) / 0.03))
            colours.append(np.clip(c + (1 - c) * max(moon, free), 0, 1) * (1 - 0.3 * float(step((max(abs(u), 1 - t) - 0.9) / 0.1))))
        for j in range(rows):
            for i in range(many):
                a = j * (many + 1) + i
                bm.faces.new((verts[a], verts[a + 1], verts[a + many + 2], verts[a + many + 1]))
        me = bpy.data.meshes.new("nail")
        bm.normal_update()
        if sum(f.normal.dot(Vector(up(one.back[None])[0])) for f in bm.faces) < 0:
            bmesh.ops.reverse_faces(bm, faces=bm.faces)
        bm.to_mesh(me)
        bm.free()
        me.materials.append(mat)
        me.shade_smooth()
        o = bpy.data.objects.new("nail", me)
        bpy.context.scene.collection.objects.link(o)
        paint(o, np.array(colours))
        made.append((o, name))
    return made
