"""Stages 4 and 5: one landmark for each area, places of worship, and the things that stand on the streets."""
import json
import math
import os

from mathutils import Vector
from mathutils.geometry import tessellate_polygon

from models import CASEW, DOOR, GLASSDOOR, OPEN, SLIDE, SLIDEW, STRIP, TALL, VENT, curtain, lean, lights, model  # noqa: F401
from parts import *  # noqa: F403
from shapes import tinted

MAPS = os.path.join(os.path.dirname(os.path.abspath(__file__)), '../../frontend/src/game/map')
DECK = 8.8  # The metro line of the game runs at this height.


def outlines(area, kind):
    with open(os.path.join(MAPS, area + '.json'), encoding='utf8') as f:
        rows_ = json.load(f)['buildings']
    return [([(flat[i] / 10, flat[i + 1] / 10) for i in range(0, len(flat), 2)], name) for k, _, flat, _, name in rows_ if k == kind]


def middle(points):
    xs, zs = [p[0] for p in points], [p[1] for p in points]
    return (min(xs) + max(xs)) / 2, (min(zs) + max(zs)) / 2


def span(points):
    xs, zs = [p[0] for p in points], [p[1] for p in points]
    return max(xs) - min(xs), max(zs) - min(zs)


def sheet(m, ring, z, paint, up=1):
    """A flat floor or roof in the shape of an outline."""
    for tri in tessellate_polygon([[Vector((x, y, 0)) for x, y in ring]]):
        m.face([(*ring[i], z) for i in tri], paint, (0, 0, up))


def edges(ring):
    """Every side: its middle, its length, and the direction it looks (as in the game)."""
    for i, (x1, z1) in enumerate(ring):
        x2, z2 = ring[(i + 1) % len(ring)]
        w = math.hypot(x2 - x1, z2 - z1)
        if w > .05:
            yield (x1 + x2) / 2, (z1 + z2) / 2, w, math.degrees(math.atan2((z2 - z1) / w, -(x2 - x1) / w))


def within(ring, x, z):
    hit = False
    for i in range(len(ring)):
        (xi, zi), (xj, zj) = ring[i], ring[i - 1]
        if (zi > z) != (zj > z) and x < (xj - xi) * (z - zi) / (zj - zi) + xi:
            hit = not hit
    return hit


def inset(ring, by):
    """The same outline, smaller by a fixed distance."""
    out = []
    n = len(ring)
    for i in range(n):
        (x0, z0), (x1, z1), (x2, z2) = ring[i - 1], ring[i], ring[(i + 1) % n]
        a, b = math.hypot(x1 - x0, z1 - z0) or 1, math.hypot(x2 - x1, z2 - z1) or 1
        # Outside is to the right of each side, so inside is to the left.
        n1, n2 = ((z1 - z0) / a, -(x1 - x0) / a), ((z2 - z1) / b, -(x2 - x1) / b)
        k = 1 + n1[0] * n2[0] + n1[1] * n2[1]
        k = max(k, .5)
        out.append((x1 - (n1[0] + n2[0]) * by / k, z1 - (n1[1] + n2[1]) * by / k))
    return out


PLAIN = [(0xefe3cc, 0x8a5a38, 0x35564a)] * 4


# ---- Indiranagar: the raised metro station ----
METRO = [(0xe9e4da, 0x6a4a86, 0x6a4a86)] * 4


@model('metro-station', 'Raised metro station', 84, 21, 2, METRO, 'landmark')
def metro_station(m):
    """Two platforms beside the raised tracks, below a curved roof. Its middle is between the two tracks."""
    half, inner, outer, top = 40, 4.55, 8.6, DECK + 1.05
    n = 10
    bay = half * 2 / n
    for s in (-1, 1):
        a, b = (inner, outer) if s > 0 else (-outer, -inner)
        m.box(-half, half, a, b, top - .3, top, 'concrete', .03, 't')
        m.floor(-half, half, a, b, top, 'floor')
        edge = s * (inner + .5)
        m.box(-half, half, min(edge, edge + s * .35), max(edge, edge + s * .35), top, top + .012, 'yellow', skip='dlr' + ('b' if s > 0 else 'f'))
        # The outer side: a low wall, a long window and a coloured band outside
        with m.at(0, s * outer, 0, 0 if s > 0 else 180):
            m.box(-half, half, 0, .16, top - 1.5, top + 1.1, 'wall', .03, 'b')
            m.box(-half, half, .16, .22, top - .9, top - .35, 'trim', skip='blr')
            m.face([(-half, -.002, top), (half, -.002, top), (half, -.002, top + 1.1), (-half, -.002, top + 1.1)], 'offwhite', (0, -1, 0))
            for i in range(n):
                u = -half + bay * i
                if i % 3 == 1:
                    m.box(u + .6, u + bay - .6, .02, .08, top + 1.1, top + 2.5, 'glassblue', skip='')
            for i in (1, 5, 8):
                signboard(m, -half + bay * i + .8, -half + bay * i + 7.2, top + 1.05, top + 2.65, .1)
        # Steel arches carry the roof
        for i in range(n + 1):
            u = -half + bay * i + (.2 if i == 0 else -.2 if i == n else 0)
            o = s * (outer - .25)
            m.box(u - .14, u + .14, min(o, o - s * .3), max(o, o - s * .3), top, top + 3.6, 'accentmetal', .02, 'd')
        if not m.far:
            for i in range(n):
                u = -half + bay * (i + .5)
                with m.at(u, s * (outer - 1.0), top, 180 if s > 0 else 0):
                    m.box(-1.1, 1.1, -.22, .22, .42, .48, 'steel', .01)
                    for v in (-.9, .9):
                        m.box(v - .04, v + .04, -.18, .18, 0, .42, 'iron', skip='td')
                m.box(u - 1.6, u + 1.6, s * 6.6 - .06, s * 6.6 + .06, top + 3.55, top + 3.62, 'lamp', skip='t')
                for v in (-1.2, 1.2):
                    m.stick((u + v, s * 6.6, top + 3.6), (u + v, s * 6.6, top + 4.5), .02, 'steel', 3)
    # The roof: a shallow curve in long sheets, open over the tracks for light
    def arch(o):
        t = o / 9.7
        return top + 3.4 + 2.2 * (1 - t * t)
    steps_ = 3 if m.far else 6
    for s in (-1, 1):
        rows_ = [1.6 + (9.7 - 1.6) * k / steps_ for k in range(steps_ + 1)]
        for k in range(steps_):
            a, b = rows_[k], rows_[k + 1]
            na, nb = (0, s * 2 * 2.2 * a / 94, 1), (0, s * 2 * 2.2 * b / 94, 1)
            four = [(-half - .8, s * a, arch(a)), (half + .8, s * a, arch(a)), (half + .8, s * b, arch(b)), (-half - .8, s * b, arch(b))]
            m.face(four, 'white metal', normals=[na, na, nb, nb])
            m.face([(u, o, z - .1) for u, o, z in four], 'offwhite', normals=[tuple(-c for c in v) for v in (na, na, nb, nb)])
        for o, d in ((9.7, s), (1.6, -s)):
            m.face([(-half - .8, s * o, arch(o)), (half + .8, s * o, arch(o)), (half + .8, s * o, arch(o) - .1), (-half - .8, s * o, arch(o) - .1)], 'trim', (0, d, 0))
        for u, d in ((-half - .8, -1), (half + .8, 1)):
            for k in range(steps_):
                a, b = rows_[k], rows_[k + 1]
                m.face([(u, s * a, arch(a)), (u, s * b, arch(b)), (u, s * b, arch(b) - .1), (u, s * a, arch(a) - .1)], 'trim', (d, 0, 0))
        if not m.far:
            for i in range(n + 1):
                u = -half + bay * i + (.2 if i == 0 else -.2 if i == n else 0)
                for k in range(steps_):
                    a, b = rows_[k], rows_[k + 1]
                    m.stick((u, s * a, arch(a) - .2), (u, s * b, arch(b) - .2), .09, 'accentmetal')
    # Glass in the middle of the roof, a little higher
    m.box(-half - .8, half + .8, -1.75, 1.75, top + 5.75, top + 5.83, 'glassblue', skip='')
    if not m.far:
        for i in range(n + 1):
            u = -half + bay * i + (.2 if i == 0 else -.2 if i == n else 0)
            m.box(u - .07, u + .07, -1.7, 1.7, top + 5.55, top + 5.72, 'accentmetal', skip='')
            for s in (-1, 1):
                m.stick((u, s * 1.62, top + 5.4), (u, s * 1.62, top + 5.75), .06, 'accentmetal')
    # Beams below that carry the platforms
    for i in range(1, n):
        u = -half + bay * i
        for s in (-1, 1):
            a, b = (2.2, outer - .2) if s > 0 else (-outer + .2, -2.2)
            m.box(u - .35, u + .35, a, b, top - 1.1, top - .3, 'concrete', .04, 't')


@model('metro-entrance', 'Metro entrance with stairs', 36, 12.8, 3, METRO, 'landmark')
def metro_entrance(m):
    """The building beside the road that leads up to the platforms. The road is in front, the tracks behind."""
    hw, back, front = 16.6, -5.6, 4.4
    H = DECK + 5.1
    ground(m, -17.8, 17.8, front, 6.1, 'floor')
    side = [(0, 6.4, 1.2, 3.2, STRIP), (0, 6.4, 5.4, 7.6, STRIP), (0, 6.4, 10.2, 12.4, STRIP)]
    block(m, -hw, hw, back, front, 0, H, front=[(-8.6, 12.6, .02, 3.6, OPEN), (9.2, 9, 1, 3.4, STRIP), (9.2, 9, 5.4, 7.6, STRIP), (9.2, 9, 10.2, 12.4, STRIP)], right=side, left=side,
          back=[(-9, 10, 1.4, 3.2, STRIP), (9, 10, 1.4, 3.2, STRIP), (0, 4.2, DECK + 1.05, DECK + 3.7, GLASSDOOR), (-10, 8, 10.2, 12.4, STRIP), (10, 8, 10.2, 12.4, STRIP)])
    with m.at(-8.6, front):
        # The ticket hall, seen from the road
        reveal(m, -6.3, 6.3, .02, 3.6, 5.2, 'offwhite', False)
        m.panel(-6.3, 6.3, .02, 3.6, -5.2, 'offwhite')
        m.floor(-6.3, 6.3, -5.2, 0, .03, 'floor')
        for u in (-4, -1.3, 1.4, 4.1):
            m.box(u - .7, u + .7, -2.4, -2.28, 3.52, 3.59, 'lamp', skip='t') if not m.far else None
        if not m.far:
            for k in range(6):  # Gates for the tickets
                u = -3 + k * 1.15
                m.box(u - .12, u + .12, -3.6, -2.2, .03, 1.0, 'steel', .02, 'd')
                m.box(u - .1, u + .1, -2.5, -2.3, 1.0, 1.08, 'greenmark', skip='d')
            m.box(-6.0, -4.2, -4.8, -3.6, .03, 1.1, 'trim', .02, 'd')
            m.box(-6.0, -4.2, -4.0, -3.95, 1.1, 2.4, 'glassblue', skip='d')
        # A long glass front above it, where the stairs go up
        with m.at(0, .02):
            curtain(m, 12.6, 5.0, H - .6, 3, 9, o=.02)
        m.box(-6.6, -6.3, 0, .5, 4.6, H, 'trim', .03, 'b')
        m.box(6.3, 6.6, 0, .5, 4.6, H, 'trim', .03, 'b')
        if not m.far:  # The stairs, seen through the glass as slanted lines
            for a, b, z in ((-5.6, 0, 5.0), (0, 5.6, 9.2)):
                m.stick((a, .2, z), (b, .2, z + 3.4), .09, 'accentmetal')
        m.box(-7.4, 7.4, 0, 1.9, 3.9, 4.2, 'accent', .04, 'b')
        m.box(-6.8, 6.8, .3, 1.6, 3.885, 3.9, 'lamp', skip='t')
        for u in (-6.9, 6.9):
            m.round(u, 1.5, .03, 3.9, .14, 'steel', 10, top=False)
            m.solid(u - .15, u + .15, 1.35, 1.65)
        signboard(m, -4.4, 4.4, 4.3, 6.1, 1.3)
    with m.at(9.2, front):
        band(m, -7.2, 7.2, 4.4, .3, .1, 'trim')
        band(m, -7.2, 7.2, 8.8, .3, .1, 'trim')
    m.box(-hw - .5, hw + .5, back - .3, front + .8, H, H + .35, 'trim', .05)
    for u in (-13, -10, 11):
        m.box(u - 1, u + 1, -3.4, -1.4, H + .35, H + 1.6, 'white metal', .03, 'd')
    # The lift tower
    m.box(1.0, 3.6, front, front + 1.5, 0, H + 1.4, 'accent', .04, 'bd')
    m.panel(1.35, 3.25, 5, H + .7, front + 1.51, 'glassblue')
    m.box(1.4, 3.2, front + 1.5, front + 1.54, .1, 2.4, 'steel', .01, 'b')
    for u, o in ((6.4, 5.5), (12.4, 5.5)):
        planter(m, u - 2, u + 2, o - .4, o + .4, .03, .45, 'stone')
    m.solid(-hw, -14.9, back, front)
    m.solid(-14.9, -2.3, back, front - 4.6)
    m.solid(-2.3, hw, back, front)


@model('metro-bridge', 'Bridge to the platform', 4.2, 10, 1, METRO, 'landmark')
def metro_bridge(m):
    z = DECK + 1.05
    m.box(-1.9, 1.9, -5, 5, z - .35, z, 'concrete', .03, 'fb')
    m.box(-2.05, 2.05, -5, 5, z + 2.9, z + 3.05, 'white metal', .02, 'fb')
    for s in (-1, 1):
        m.box(s * 1.9 - .05, s * 1.9 + .05, -5, 5, z, z + 1.1, 'trim', skip='fbd')
        m.box(s * 1.9 - .02, s * 1.9 + .02, -5, 5, z + 1.1, z + 2.9, 'glassblue', skip='fbdt')
        for i in range(5):
            o = -4.8 + i * 2.4
            m.box(s * 1.9 - .08, s * 1.9 + .08, o - .06, o + .06, z, z + 2.9, 'accentmetal', skip='td')


# ---- Koramangala: the indoor stadium ----
@model('stadium', 'Indoor stadium', 60, 52, 3, [(0xe9e2d2, 0xb5533c, 0x35607a)] * 4, 'landmark')
def stadium(m):
    """An eight-sided hall with a shallow metal roof, raked legs outside, and a wide porch."""
    rx, ry = 26.5, 21.0
    n = 32
    def at(a, k=1.0):
        # Between a circle and a box
        c, s = math.cos(a), math.sin(a)
        p = 2 / 3.2
        return (math.copysign(abs(c) ** p, c) * rx * k, math.copysign(abs(s) ** p, s) * ry * k - 2.5)
    ring = [at(i / n * math.tau) for i in range(n)]
    ground(m, -29.5, 29.5, -25.5, 25.5, 'path')
    m.lite = True
    H = 9.6
    for i in range(n):
        a, b = ring[i], ring[(i + 1) % n]
        cx, cy, w = (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, math.hypot(b[0] - a[0], b[1] - a[1])
        # Facing out: from the middle of the hall
        turn = math.degrees(math.atan2((b[1] - a[1]) / w, -(b[0] - a[0]) / w))
        if math.cos(math.radians(turn)) * cy + math.sin(math.radians(turn)) * cx < 0:
            turn += 180
        front = cy > ry * .8 - 2.5 and abs(cx) < 9
        with m.at(cx, cy, 0, turn):
            m.part(0, -.4, w, .8, 0, H)
            if front:
                m.panel(-w / 2, w / 2, 0, 4.2, 0, 'glasswarm')
                if not m.far:
                    m.box(-.05, .05, 0, .1, 0, 4.2, 'darkframe', skip='bdt')
                    m.box(-w / 2, w / 2, 0, .08, 2.7, 2.8, 'darkframe', skip='blr')
            else:
                m.panel(-w / 2, w / 2, 0, 1.2, 0, 'stone')
                m.panel(-w / 2, w / 2, 1.2, 4.2, 0, 'wall')
                if w > 2.4 and not m.far:
                    window(m, -w * .32, w * .32, 1.9, 3.3, STRIP)
            m.box(-w / 2, w / 2, 0, .5, 4.2, 4.6, 'trim', skip='blr')
            # A band of glass under the roof lets daylight in
            m.panel(-w / 2, w / 2, 4.6, 6.6, 0, 'wall')
            m.panel(-w / 2, w / 2, 6.6, 8.4, 0, 'glassblue')
            m.panel(-w / 2, w / 2, 8.4, H, 0, 'trim')
        # Slanted concrete legs, as many halls of the 1990s have
        ux, uy = a[0], a[1] + 2.5
        k = math.hypot(ux, uy)
        d = (ux / k, uy / k)
        if not (a[1] > ry * .8 - 2.5 and abs(a[0]) < 8.5):
            with m.at(a[0], a[1], 0, math.degrees(math.atan2(d[0], d[1]))):
                m.part(0, 1, .6, 1.8, 0, H - .3)
                m.face([(-.3, 1.9, 0), (.3, 1.9, 0), (.3, .7, H - .2), (-.3, .7, H - .2)], 'concrete', (0, 1, .1))
                for s in (-1, 1):
                    m.face([(s * .3, .05, 0), (s * .3, 1.9, 0), (s * .3, .7, H - .2), (s * .3, .05, H - .2)], 'concrete', (s, 0, 0))
    # The roof: three rings that get flatter, with ribs
    levels = [(1.07, H - .25), (1.05, H + .3), (.8, H + 2.4), (.5, H + 3.9), (.2, H + 4.6)]
    if m.far:
        levels = [levels[0], levels[1], levels[3], levels[4]]
    for (k0, z0), (k1, z1) in zip(levels, levels[1:]):
        for i in range(n):
            p, q = i / n * math.tau, (i + 1) / n * math.tau
            four = [(*at(p, k0), z0), (*at(q, k0), z0), (*at(q, k1), z1), (*at(p, k1), z1)]
            rise = (k0 - k1) * 23 / max(.3, z1 - z0)
            slope = lambda a: (math.cos(a) / rise, math.sin(a) / rise, 1) if rise > 1 else (math.cos(a), math.sin(a), .1)  # noqa: E731
            m.face(four, 'trim' if k0 > 1.06 else 'white metal', normals=[slope(p), slope(q), slope(q), slope(p)])
            if not m.far and i % 2 == 0 and 1.06 > k0:
                m.stick((*at(p, k0), z0 + .03), (*at(p, k1), z1 + .03), .1, 'steel', 3)
    under = [at(i / n * math.tau, 1.07) for i in range(n)]
    for i in range(n):  # The underside of the edge
        a, b, c, d = ring[i], ring[(i + 1) % n], under[(i + 1) % n], under[i]
        m.face([(*a, H - .25), (*b, H - .25), (*c, H - .25), (*d, H - .25)], 'offwhite', (0, 0, -1))
    m.round(0, -2.5, H + 4.5, H + 5.6, 5.0, 'glassblue', 20, r2=4.6, top=False)
    m.round(0, -2.5, H + 5.6, H + 6.5, 5.7, 'white metal', 20, r2=.6)
    # The porch and the steps
    o = ry - 2.5
    m.lite = False
    m.box(-9.5, 9.5, o - 1, o + 5.2, 4.7, 5.2, 'accent', .06)
    m.box(-8.6, 8.6, o + .6, o + 4.6, 4.685, 4.7, 'lamp', skip='t')
    for u in (-8.6, -4.3, 4.3, 8.6):
        m.round(u, o + 4.4, .0, 4.7, .28, 'trim', 14, top=False)
        m.solid(u - .3, u + .3, o + 4.1, o + 4.7)
    with m.at(0, o + 5.2):
        signboard(m, -6.2, 6.2, 5.3, 7.3, -.9)
    for i in range(3):
        m.box(-9 - i * .4, 9 + i * .4, o + .1, o + 5.6 + (2 - i) * .0 + i * .4, .45 - i * .15 - .15, .45 - i * .15, 'stone', skip='d') if i == 0 else None
    # Flower beds, lamps on the forecourt and a ticket window
    for s in (-1, 1):
        planter(m, s * 19 - 6, s * 19 + 6, 22.6, 23.6, .03, .5, 'stone')
        m.box(s * 13.4 - 1.6, s * 13.4 + 1.6, 19.4, 21.8, 0, 2.9, 'wall', .04, 'd')
        m.box(s * 13.4 - 1.9, s * 13.4 + 1.9, 19.1, 22.3, 2.9, 3.05, 'accent', .03)
        m.box(s * 13.4 - .9, s * 13.4 + .9, 21.8, 21.84, 1.1, 2.1, 'glasswarm', skip='b')
        m.box(s * 13.4 - 1.1, s * 13.4 + 1.1, 21.8, 22.15, 1.0, 1.08, 'slab', skip='b')
        m.solid(s * 13.4 - 1.6, s * 13.4 + 1.6, 19.4, 21.8)
    # Solid: three boxes are close enough to the rounded hall
    m.solid(-rx * .97, rx * .97, -2.5 - ry * .62, -2.5 + ry * .62)
    m.solid(-rx * .8, rx * .8, -2.5 - ry * .95, -2.5 + ry * .9)


# ---- HSR Layout: the front of Agara Lake ----
LAKE = [(0xe6d8bc, 0x5a7a4c, 0x35607a)] * 4


@model('lake-walk', 'Walkway beside the lake, 6 m', 6.1, 3.4, 1, LAKE, 'street')
def lake_walk(m):
    """The water is behind (o below 0), the land in front."""
    m.box(-3, 3, -1.5, 1.5, 0, .06, 'stone', skip='dlrt')
    m.floor(-3, 3, -1.5, 1.5, .06, 'floor')
    m.box(-3.02, 3.02, -1.7, -1.4, -.0, .22, 'granite', .02, 'dlr')
    for u in (-2.0, 0, 2.0):
        m.box(u - .05, u + .05, -1.6, -1.5, .22, 1.2, 'iron', skip='td')
    m.box(-3, 3, -1.59, -1.51, 1.2, 1.27, 'accentwood', skip='lr')
    m.part(0, -1.55, 6, .1, 0, 1.27)
    if m.far:
        return
    for z in (.45, .7, .95):
        m.box(-3, 3, -1.565, -1.535, z - .015, z + .015, 'steel', skip='lr')


@model('lake-deck', 'Viewing deck with a pavilion', 15, 12, 1, LAKE, 'landmark')
def lake_deck(m):
    """A wooden deck at the edge of the water. The land is in front."""
    m.box(-7, 7, -5.8, 4.2, 0, .06, 'palewood', .02)
    m.box(-2, 2, 4.2, 5.8, 0, .06, 'palewood', .02, 'bd')
    # The railing around it
    for u0, u1, o, turn, c in ((-7, 7, 5.7, 180, 0), (-5, 5, 6.9, 90, -.8), (-5, 5, 6.9, -90, -.8)):
        with m.at(0, c, 0, turn):
            railing(m, u0 + .05, u1 - .05, o, .06, 'lines', 'steel', 1.05)
    with m.at(0, 4.1):
        for a, b in ((-6.95, -2.05), (2.05, 6.95)):
            railing(m, a, b, 0, .06, 'lines', 'steel', 1.05)
    # An eight-sided pavilion with a tiled roof
    r = 3.0
    for i in range(8):
        a, b = (i + .5) / 8 * math.tau, (i + 1.5) / 8 * math.tau
        p, q = (math.cos(a) * r, math.sin(a) * r - 1), (math.cos(b) * r, math.sin(b) * r - 1)
        m.round(p[0], p[1], .06, 3.0, .11, 'trim', 8, top=False)
        m.solid(p[0] - .12, p[0] + .12, p[1] - .12, p[1] + .12)
        P0, Q0 = (p[0] * 1.25, (p[1] + 1) * 1.25 - 1), (q[0] * 1.25, (q[1] + 1) * 1.25 - 1)
        P1, Q1 = (p[0] * .35, (p[1] + 1) * .35 - 1), (q[0] * .35, (q[1] + 1) * .35 - 1)
        mid = (a + b) / 2
        out = (math.cos(mid) * .5, math.sin(mid) * .5, 1)
        m.face([(*P0, 2.95), (*Q0, 2.95), (*Q1, 4.5), (*P1, 4.5)], 'rooftile', out)
        m.face([(*P0, 2.9), (*Q0, 2.9), (*Q1, 4.45), (*P1, 4.45)], 'palewood', tuple(-c for c in out))
        m.face([(*P1, 4.7), (*Q1, 4.7), (0, -1, 5.7)], 'rooftile', out)
        m.face([(*P0, 2.95), (*Q0, 2.95), (*Q0, 2.9), (*P0, 2.9)], 'darkwood', (math.cos(mid), math.sin(mid), 0))
        if i % 2 == 0 and i != 0:
            m.stick((*p, 2.9), (*q, 2.9), .07, 'darkwood')
    m.round(0, -1, 4.4, 4.72, 1.02, 'trim', 8, top=False)
    m.round(0, -1, 5.65, 6.0, .09, 'copper', 8, r2=.02)
    for u in (-1.2, 1.2):
        with m.at(u, -1):
            m.box(-.25, .25, -1, 1, .46, .52, 'accentwood', .02)
            for o in (-.8, .8):
                m.box(-.2, .2, o - .05, o + .05, .06, .46, 'iron', skip='td')
    for a, b, c, d in ((-7, 7, -5.9, -5.6), (-7.05, -6.8, -5.8, 4.2), (6.8, 7.05, -5.8, 4.2), (-7, -2, 4, 4.2), (2, 7, 4, 4.2)):
        m.solid(a, b, c, d, 1.4)


@model('lake-gate', 'Gate of the lake park', 13, 3, 1, LAKE, 'landmark')
def lake_gate(m):
    for s in (-1, 1):
        m.box(s * 4.4 - .7, s * 4.4 + .7, -.6, .6, 0, 4.4, 'stone', .05, 'd')
        m.box(s * 4.4 - .85, s * 4.4 + .85, -.75, .75, 4.4, 4.65, 'trim', .04)
        m.box(s * 4.4 - .5, s * 4.4 + .5, .6, .64, 1.2, 3.6, 'accent', .01, 'b')
        m.box(s * 5.75 - .65, s * 5.75 + .65, -.2, .2, 0, 1.5, 'wall', .03, 'd')
        m.box(s * 5.75 - .7, s * 5.75 + .7, -.28, .28, 1.5, 1.6, 'trim', .02)
        m.round(s * 4.4, 0, 4.65, 5.1, .2, 'lamp', 10, r2=.14)
        m.solid(s * 5.05 - 1.35, s * 5.05 + 1.35, -.6, .6)
    m.box(-3.7, 3.7, -.3, .3, 3.3, 4.3, 'accent', .04, 'lr')
    tiled(m, -3.9, 3.9, -.5, .5, 4.4, .7, .25)
    with m.at(0, .3):
        signboard(m, -3.2, 3.2, 3.36, 4.24, .0)
    with m.at(0, -.3, 0, 180):
        signboard(m, -3.2, 3.2, 3.36, 4.24, .0)


# ---- Majestic: the bus station ----
def bus_outlines():
    return [ring for ring, _ in outlines('majestic', 'roof') if span(ring)[0] * span(ring)[1] > 900 and middle(ring)[0] > -760 and middle(ring)[1] > -200]


BUS = bus_outlines()
BUSMID = middle([p for ring in BUS for p in ring])
BUSSIZE = span([p for ring in BUS for p in ring])


@model('bus-station', 'Bus station', BUSSIZE[0] + 6, BUSSIZE[1] + 6, 1, [(0xf0e8d8, 0xc8402f, 0x35607a)] * 4, 'landmark', at=BUSMID)
def bus_station(m):
    """Every shelter has the real shape from the map: a roof on pillars over a raised platform."""
    m.lite = True
    H = 4.7
    signs, poles = 0, []
    for k, ring in enumerate(BUS):
        ring = [(x - BUSMID[0], z - BUSMID[1]) for x, z in ring]
        up = H + (k % 3) * .35  # Neighbouring roofs are at different heights, so they never touch.
        floor = inset(ring, 1.3)
        sheet(m, ring, up + .45, 'white metal')
        sheet(m, ring, up, 'offwhite', -1)
        for x, z, w, turn in edges(ring):
            with m.at(x, z, 0, turn):
                m.panel(-w / 2, w / 2, up, up + .45, 0, 'trim')
                if m.far:
                    continue
                n = int(w // 9)
                for i in range(max(1, n) if w > 4 else 0):
                    u = -w / 2 + w * (i + .5) / max(1, n)
                    spot = m.place((u, -1.7, 0))
                    # Not beside another pillar, and not in the air outside a sharp corner
                    if any(math.hypot(spot[0] - a, spot[1] - b) < 3 for a, b in poles) or not within(ring, spot[0], -spot[1]):
                        continue
                    poles.append(spot[:2])
                    m.round(u, -1.7, .0, up, .17, 'accentmetal', 7, top=False)
                    m.round(u, -1.7, .0, .9, .24, 'yellow', 7)
                    for s in (-1, 1):  # Arms that hold the roof
                        m.stick((u, -1.7, up - 1.1), (u + s * 1.2, -1.7, up - .02), .06, 'accentmetal', 3)
                    m.solid(u - .2, u + .2, -1.9, -1.5)
                    if i % 2 == 0:
                        m.box(u - 1.2, u + 1.2, -2.8, -2.68, up - .12, up - .05, 'lamp', skip='tlr')
                    if w > 14 and i % 3 == 1 and signs < 26:
                        signs += 1
                        signboard(m, u - 2.2, u + 2.2, up - .95, up - .08, -.5)
                    if i % 2 == 1:  # Seats that look at the buses
                        m.box(u + 1.6, u + 4.0, -2.9, -2.5, .55, .61, 'steel', skip='')
                        m.box(u + 1.6, u + 4.0, -2.95, -2.9, .58, 1.05, 'steel', skip='')
                        for v in (1.8, 3.8):
                            m.box(u + v - .04, u + v + .04, -2.85, -2.55, .05, .55, 'iron', skip='td')
        for i, (x, z, w, turn) in enumerate(edges(floor)):
            with m.at(x, z, 0, turn):  # Lines that cross at a corner lie at different heights, so they don't flicker.
                m.box(-w / 2 + .6, w / 2 - .6, -.25, 0, .02, .055 + i % 3 * .004, 'yellow', skip='bdlr') if w > 4 else None
        sheet(m, inset(ring, 1.55), .05, 'floor')


# ---- larger buildings in the exact shape of their outline ----
def hall(m, ring, floors, f, style, sign_walls=3, porch=True):
    """Walls along every side of an outline, with windows, pilasters, a ledge at each floor, and a flat roof."""
    m.lite = m.ultra = True
    H = floors * f
    sides = list(edges(ring))
    longest = sorted(sides, key=lambda e: -e[2])[:sign_walls]
    for side in sides:
        x, z, w, turn = side
        with m.at(x, z, 0, turn):
            n = int(w // style['bay']) if w > 6.5 else 0
            holes = []
            main = side in longest and w > 12
            for i in range(floors):
                for k in range(n):
                    c = -w / 2 + w * (k + .5) / n
                    ww = min(style['wide'], w / n - .9)
                    if i == 0 and main and abs(c) < min(9, w * .22):
                        holes.append((c - w / n / 2 + .25, c + w / n / 2 - .25, 0, 3.1, GLASSDOOR))
                    else:
                        holes.append((c - ww / 2, c + ww / 2, i * f + 1.0, i * f + min(f - .8, 3.0), style['window']))
            m.panel(-w / 2, w / 2, H, H + 1.0, 0, 'wall')
            m.face([(-w / 2, -.2, H + .02), (w / 2, -.2, H + .02), (w / 2, -.2, H + 1), (-w / 2, -.2, H + 1)], 'wall', (0, -1, 0))
            wall(m, w, 0, H, holes)
            m.box(-w / 2, w / 2, -.25, .12, H + 1.0, H + 1.14, 'trim', skip='dlr')
            for i in range(1, floors + 1):
                m.box(-w / 2, w / 2, 0, .1, i * f - .25, i * f, 'trim', skip='blr')
            if not m.far:
                for k in range(n + 1):
                    u = min(max(-w / 2 + w * k / n, -w / 2 + .22), w / 2 - .22) if n else 0
                    m.box(u - .2, u + .2, 0, .16, 0, H - .25, 'trim', skip='bdt')
            if main:
                p = min(w * .8, 22)
                if porch:
                    m.box(-p / 2, p / 2, 0, 2.2, 3.5, 3.8, 'accent', skip='b')
                    m.floor(-p / 2 + .4, p / 2 - .4, .4, 1.8, 3.49, 'lamp', -1)
                signboard(m, -min(5, w * .3), min(5, w * .3), 4.0, 5.9, .25)
    sheet(m, ring, H + .02, 'roof')
    # Machines and water tanks, wherever the roof has room
    (w, d), done = span(ring), 0
    for i in range(1, 12):
        for k in range(1, 8):
            u, o = -w / 2 + w * i / 12, -d / 2 + d * k / 8
            if (i * 5 + k * 3) % 7 or done > 9 or not all(within(ring, u + a, o + b) for a in (-2.6, 2.6) for b in (-2.6, 2.6)):
                continue
            done += 1
            if done % 2:
                m.box(u - 1.4, u + 1.4, o - 1, o + 1, H + .02, H + 1.7, 'white metal', skip='d')
            else:
                tank(m, u, o, H + .02)
    for x, z, w, turn in sides:
        with m.at(x, z, 0, turn):
            m.walls.append((*m.place((-w / 2, 0, 0))[:2], *m.place((w / 2, 0, 0))[:2]))


WIDE = {'bay': 5.2, 'wide': 3.4, 'window': STRIP}
OLD = {'bay': 4.4, 'wide': 1.8, 'window': CASEW}
_stations = sorted(outlines('majestic', 'station'), key=lambda e: -span(e[0])[0] * span(e[0])[1])
HALLS = []


def add_hall(name, title, ring, floors, f, style, looks):
    c, size = middle(ring), span(ring)
    local = [(x - c[0], z - c[1]) for x, z in ring]
    HALLS.append(name)

    @model(name, title, size[0] + 5.2, size[1] + 5.2, floors, [looks] * 4, 'landmark', at=c)
    def made(m):
        hall(m, local, floors, f, style)


for i, (ring, name) in enumerate(_stations):
    rail = middle(ring)[0] < -900
    add_hall(f'station-{i + 1}', 'Railway station' if rail else 'Station building', ring, 2, 4.2 if rail else 4.4, OLD if rail else WIDE,
             (0xe6b98a, 0xf6ecd8, 0x9c3f2e) if rail else ((0xe4dfd6, 0x6a4a86, 0x4a3560) if span(ring)[0] > 80 or middle(ring)[1] > 0 else (0xf0e2c4, 0xc8402f, 0x35607a)))


# ---- places of worship: calm, clean and simple ----
def gopuram(m, w, d, z, tiers, colors):
    """A stepped gateway tower, a little smaller on every step, with a row of small niches and gold tips."""
    h = 1.35
    for i in range(tiers):
        s = 1 - i * .13
        a, b = w * s / 2, d * s / 2
        m.box(-a, a, -b, b, z, z + h, tinted('white', colors[i % len(colors)]), .04, 'd')
        m.box(-a - .14, a + .14, -b - .14, b + .14, z + h, z + h + .16, 'cream', .04)
        if not m.far:
            n = 5 if i < 2 else 3
            for turn, half, out in ((0, a, b), (180, a, b), (90, b, a), (-90, b, a)):
                with m.at(0, 0, 0, turn):
                    for k in range(n if turn in (0, 180) else 3):
                        c = n if turn in (0, 180) else 3
                        u = -half + half * 2 * (k + .5) / c
                        r = half / c * .62
                        m.box(u - r, u + r, out, out + .12, z + .18, z + .78, 'cream', .03, 'b')
                        m.panel(u - r * .6, u + r * .6, z + .22, z + .68, out + .125, tinted('white', colors[(i + k + 1) % len(colors)]))
                        m.face([(u - r, out + .1, z + .78), (u + r, out + .1, z + .78), (u, out + .1, z + 1.12)], tinted('white', colors[(i + 2) % len(colors)]), (0, 1, 0))
        z += h + .16
    s = 1 - tiers * .13
    a, b = w * s / 2, d * s / 2
    n = 3 if m.far else 8  # A barrel-shaped top
    for i in range(n):
        p, q = math.pi * i / n, math.pi * (i + 1) / n
        P0, Q0 = (-math.cos(p) * b, math.sin(p) * 1.1), (-math.cos(q) * b, math.sin(q) * 1.1)
        m.face([(-a, P0[0], z + P0[1]), (a, P0[0], z + P0[1]), (a, Q0[0], z + Q0[1]), (-a, Q0[0], z + Q0[1])], tinted('white', colors[0]), normals=[(0, P0[0], P0[1] + .01), (0, P0[0], P0[1] + .01), (0, Q0[0], Q0[1] + .01), (0, Q0[0], Q0[1] + .01)])
        for u, e in ((-a, -1), (a, 1)):
            m.face([(u, 0, z), (u, P0[0], z + P0[1]), (u, Q0[0], z + Q0[1])], 'cream', (e, 0, 0))
    for k in (-1, 0, 1):
        u = k * a * .6
        m.round(u, 0, z + 1.05, z + 1.4, .13, GOLD, 8, r2=.17)
        m.round(u, 0, z + 1.4, z + 1.95, .17, GOLD, 8, r2=.02)


GOLD = tinted('copper', 0xe0a93a)
STONES = [0xd9a85a, 0x7fae9f, 0xd98a7a, 0x8fa9c4, 0xe0bf7a]


def shrine_walls(m, u0, u1, o0, o1, h, door_u=0, door_w=1.6):
    """Walls with the red and white stripes of South Indian temples."""
    for turn, u, o, w in ((0, (u0 + u1) / 2, o1, u1 - u0), (90, u1, (o0 + o1) / 2, o1 - o0), (180, (u0 + u1) / 2, o0, u1 - u0), (-90, u0, (o0 + o1) / 2, o1 - o0)):
        with m.at(u, o, 0, turn):
            holes = [(door_u - door_w / 2, door_u + door_w / 2, .3, 2.6, {'kind': 'door', 'frame': 'stone'})] if turn == 0 else []
            wall(m, w, 0, h, holes)
            n = max(2, round(w / 1.0))
            for i in range(n):
                a = -w / 2 + w * i / n
                if turn == 0 and abs(a + w / n * .25 - door_u) < door_w / 2 + .4:
                    continue
                m.box(a, a + w / n * .5, 0, .025, .35, 2.2, 'accent', skip='bd')
            m.box(-w / 2, w / 2, 0, .1, 2.2, 2.34, 'cream', skip='b')
            m.box(-w / 2 - .05, w / 2 + .05, 0, .12, 0, .3, 'granite', skip='bdlr')
            m.box(-w / 2, w / 2, 0, .4, h - .2, h, 'trim', skip='b')


TEMPLE = [(0xf4e6c8, 0xf8f0de, 0xb5473a)] * 4


@model('temple', 'Temple', 17, 18, 1, TEMPLE, 'landmark')
def temple(m):
    ground(m, -8.3, 8.3, -8.8, 8.8, 'path')
    # The hall and the inner shrine with its own tower
    shrine_walls(m, -5, 5, -7.6, 1.2, 4.2, door_w=1.8)
    m.floor(-5, 5, -7.6, 1.2, 4.2, 'roof')
    m.box(-5.1, 5.1, 1.0, 1.25, 4.2, 4.6, 'cream', .03)
    with m.at(0, -4.6, 4.2):
        for i in range(4):
            r = 1.9 - i * .36
            m.box(-r, r, -r, r, i * .85, i * .85 + .7, tinted('white', STONES[i]), .05, 'd')
            m.box(-r - .1, r + .1, -r - .1, r + .1, i * .85 + .7, i * .85 + .85, 'cream', .03)
        m.dome(0, 0, 3.4, .95, 1.1, tinted('white', STONES[0]), 14, 5)
        m.round(0, 0, 4.4, 4.75, .16, GOLD, 8, r2=.22)
        m.round(0, 0, 4.75, 5.4, .22, GOLD, 8, r2=.02)
    # An open hall of pillars
    m.box(-4.2, 4.2, 1.2, 4.6, 0, .29, 'granite', .03, 'bd')
    for u in (-3.8, -1.4, 1.4, 3.8):
        for o in (2.0, 4.2):
            column(m, u, o, .3, 3.2, .17, 'stone')
            m.solid(u - .2, u + .2, o - .2, o + .2)
    m.box(-4.5, 4.5, 1.2, 4.9, 3.2, 3.5, 'trim', .04, 'b')
    steps(m, -1.3, 1.3, 1, 4.6, .15, .4)
    # The gateway tower in the front wall
    with m.at(0, 7.0):
        for s in (-1, 1):
            m.box(s * 1.95 - .85, s * 1.95 + .85, -1.2, 1.2, 0, 3.4, 'stone', .05, 'd')
            m.solid(s * 1.95 - .85, s * 1.95 + .85, -1.2, 1.2)
        m.box(-2.9, 2.9, -1.3, 1.3, 3.4, 3.8, 'trim', .04)
        gopuram(m, 5.2, 2.3, 3.8, 5, STONES)
        with m.at(0, 1.3):
            signboard(m, -1.9, 1.9, 2.72, 3.38, -.1)
    compound(m, -8.2, -2.8, 8.1, 1.9)
    compound(m, 2.8, 8.2, 8.1, 1.9)
    for s in (-1, 1):
        m.box(s * 8.12 - .08, s * 8.12 + .08, -8.6, 7.9, 0, 1.9, 'wall', skip='dfb')
        m.box(s * 8.12 - .12, s * 8.12 + .12, -8.6, 7.86, 1.9, 1.98, 'trim', skip='fb')
        m.solid(s * 8.12 - .08, s * 8.12 + .08, -8.6, 7.9, 2)
        m.plant(s * 6.6, 5.4, .03, 1.5, 1.6, 'flower' if s < 0 else 'yellow')
        None
    # The lamp pillar, which is lit on festival days
    m.round(-5.6, 3.0, 0, .5, .5, 'granite', 10)
    m.round(-5.6, 3.0, .5, 3.6, .16, 'stone', 10, r2=.11)
    for k in range(4):
        m.round(-5.6, 3.0, 1.2 + k * .65, 1.28 + k * .65, .36 - k * .05, 'copper', 10)
    m.solid(-6, -5.2, 2.6, 3.4)
    m.solid(-5, 5, -7.6, 1.2)


@model('temple-small', 'Small temple', 7.4, 13.6, 1, TEMPLE, 'landmark')
def temple_small(m):
    ground(m, -3.6, 3.6, -6.7, 6.6, 'path')
    shrine_walls(m, -2.7, 2.7, -6.2, .6, 3.6, door_w=1.3)
    m.floor(-2.7, 2.7, -6.2, .6, 3.6, 'roof')
    with m.at(0, -3.4, 3.6):
        for i in range(3):
            r = 1.5 - i * .34
            m.box(-r, r, -r, r, i * .75, i * .75 + .6, tinted('white', STONES[i]), .04, 'd')
            m.box(-r - .08, r + .08, -r - .08, r + .08, i * .75 + .6, i * .75 + .75, 'cream', .03)
        m.dome(0, 0, 2.25, .72, .85, tinted('white', STONES[0]), 12, 4)
        m.round(0, 0, 3.05, 3.7, .17, GOLD, 8, r2=.02)
    m.box(-2.5, 2.5, .6, 3.4, 0, .25, 'granite', .03, 'bd')
    for u in (-2.1, 2.1):
        column(m, u, 3.0, .25, 2.9, .15, 'stone')
        m.solid(u - .2, u + .2, 2.8, 3.2)
    m.box(-2.7, 2.7, .6, 3.7, 2.9, 3.2, 'trim', .04, 'b')
    with m.at(0, 3.5, 3.2):
        m.box(-1.7, 1.7, -.2, .1, 0, 1.0, 'cream', .04, 'd')
        m.face([(-1.7, .1, 1.0), (1.7, .1, 1.0), (0, .1, 1.9)], tinted('white', STONES[0]), (0, 1, 0))
        m.face([(-1.7, -.2, 1.0), (1.7, -.2, 1.0), (0, -.2, 1.9)], tinted('white', STONES[0]), (0, -1, 0))
        for s in (-1, 1):
            m.face([(s * 1.7, .1, 1.0), (s * 1.7, -.2, 1.0), (0, -.2, 1.9), (0, .1, 1.9)], 'cream', (s, 0, 1.6))
        m.round(0, -.05, 1.85, 2.4, .13, GOLD, 8, r2=.02)
        signboard(m, -1.5, 1.5, .12, .86, .11)
    steps(m, -.9, .9, 1, 3.4, .13, .35)
    compound(m, -3.5, 3.5, 6.5, 1.5, (-1.1, 1.1), side_to=-6.4)
    m.plant(-2.4, 5.2, .03, 1.1, 1.2, 'flower')
    m.plant(2.4, 5.2, .03, 1.1, 1.2, 'yellow')
    m.solid(-2.7, 2.7, -6.2, .6)


@model('church', 'Church', 28, 27, 1, [(0xf6f1e6, 0xd9cdb8, 0x6b4634)] * 4, 'landmark')
def church(m):
    ground(m, -13.8, 13.8, -13.3, 13.3, 'path')
    ground(m, -12.6, -7.4, -11, 11, 'grass', .045)
    ground(m, 7.4, 12.6, -11, 11, 'grass', .045)
    hw, back, front, h = 5.6, -12.4, 6.2, 6.4
    rise = 4.6
    pointed = {**TALL, 'glass': 'glassblue', 'frame': 'stone', 'sill': True}
    n = 6
    d = front - back
    side = [(-d / 2 + d * (i + .5) / n, 1.2, 1.6, 4.6, pointed) for i in range(n)]
    block(m, -hw, hw, back, front, 0, h, front=[(-3.9, 1.1, 1.6, 4.2, pointed), (3.9, 1.1, 1.6, 4.2, pointed)], right=side, left=side, back=[(0, 2.2, 2.4, 5.6, pointed)])
    for s, turn in ((1, 90), (-1, -90)):
        with m.at(s * hw, (back + front) / 2, 0, turn):
            for i in range(n):  # Pointed tops over the windows, and buttresses between them
                u = -d / 2 + d * (i + .5) / n
                m.face([(u - .6, .015, 4.6), (u + .6, .015, 4.6), (u, .015, 5.5)], 'glassblue', (0, 1, 0))
                for t in (-1, 1):
                    m.face([(u + t * .6, .05, 4.6), (u + t * .78, .05, 4.6), (u, .05, 5.75), (u, .05, 5.5)], 'trim', (0, 1, 0))
            for i in range(n + 1):
                u = min(max(-d / 2 + d * i / n, -d / 2 + .3), d / 2 - .3)
                m.box(u - .28, u + .28, 0, .7, 0, 3.6, 'trim', .03, 'bd')
                m.box(u - .24, u + .24, 0, .4, 3.6, 5.6, 'trim', .03, 'bd')
    # The steep tiled roof, with gables
    over = .5
    for s in (-1, 1):
        a = [(s * (hw + over), back - .3, h - over * rise / hw), (s * (hw + over), front + .3, h - over * rise / hw), (0, front + .3, h + rise), (0, back - .3, h + rise)]
        m.face(a, 'rooftile', (s * rise, 0, hw))
        m.face([(u, o, z - .16) for u, o, z in a], 'palewood', (-s * rise, 0, -hw))
        m.face([a[0], a[1], (a[1][0], a[1][1], a[1][2] - .16), (a[0][0], a[0][1], a[0][2] - .16)], 'darkwood', (s, 0, 0))
        for o, e in ((front + .3, 1), (back - .3, -1)):
            m.face([(s * (hw + over), o, h - over * rise / hw), (0, o, h + rise), (0, o, h + rise - .22), (s * (hw + over), o, h - over * rise / hw - .16)], 'trim', (0, e, 0))
    m.stick((0, back - .3, h + rise + .02), (0, front + .3, h + rise + .02), .13, 'rooftile', 6)
    for o, e in ((front, 1), (back, -1)):
        m.face([(-hw, o, h), (hw, o, h), (0, o, h + rise - .1)], 'wall', (0, e, 0))
    # The bell tower in the middle of the front
    with m.at(0, front):
        m.box(-2.1, 2.1, -1.2, 2.4, 0, 12.6, 'wall', .05, 'd')
        for u in (-2.1, 2.1):
            for o in (-1.2, 2.4):
                m.box(u - .28, u + .28, o - .28, o + .28, 0, 13.3, 'trim', .04, 'd')
                m.round(u, o, 13.3, 14.6, .3, 'trim', 4, r2=.02)
        for z in (5.2, 9.2, 12.4):
            m.box(-2.3, 2.3, -1.4, 2.6, z, z + .22, 'trim', .03)
        with m.at(0, 2.4):
            m.box(-1.1, 1.1, .02, .12, .3, 3.2, 'accentwood', .03, 'b')
            m.box(-.03, .03, .12, .15, .35, 3.1, 'darkwood', skip='b')
            m.face([(-1.1, .1, 3.2), (1.1, .1, 3.2), (0, .1, 4.6)], 'accentwood', (0, 1, 0))
            for t in (-1, 1):
                m.face([(t * 1.1, .14, 3.2), (t * 1.35, .14, 3.2), (0, .14, 4.95), (0, .14, 4.6)], 'trim', (0, 1, 0))
                m.box(min(t * 1.1, t * 1.35), max(t * 1.1, t * 1.35), 0, .14, .3, 3.2, 'trim', skip='bd')
            for i in range(14):  # A round window
                a0, a1 = i / 14 * math.tau, (i + 1) / 14 * math.tau
                m.face([(0, .03, 7.3), (math.cos(a0) * .95, .03, 7.3 + math.sin(a0) * .95), (math.cos(a1) * .95, .03, 7.3 + math.sin(a1) * .95)], 'glassblue', (0, 1, 0))
                m.face([(math.cos(a0) * .92, .07, 7.3 + math.sin(a0) * .92), (math.cos(a1) * .92, .07, 7.3 + math.sin(a1) * .92), (math.cos(a1) * 1.15, .07, 7.3 + math.sin(a1) * 1.15), (math.cos(a0) * 1.15, .07, 7.3 + math.sin(a0) * 1.15)], 'trim', (0, 1, 0))
            steps(m, -1.7, 1.7, 2, 0, .15, .4)
        for turn, u, o in ((0, 0, 2.4), (90, 2.1, .6), (-90, -2.1, .6)):
            with m.at(u, o, 0, turn):  # Louvres where the bell hangs
                m.box(-.75, .75, 0, .06, 9.9, 11.7, 'trim', .02, 'b')
                m.panel(-.6, .6, 10.0, 11.6, .062, 'dark')
                for k in range(5):
                    m.face([(-.6, .13, 10.1 + k * .3), (.6, .13, 10.1 + k * .3), (.6, .07, 10.3 + k * .3), (-.6, .07, 10.3 + k * .3)], 'trim', (0, 1, .4))
        c = .6
        for s0, s1 in (((-2.3, -1.4), (2.3, -1.4)), ((2.3, -1.4), (2.3, 2.6)), ((2.3, 2.6), (-2.3, 2.6)), ((-2.3, 2.6), (-2.3, -1.4))):
            mid = ((s0[0] + s1[0]) / 2, (s0[1] + s1[1]) / 2 - c)
            m.face([(*s0, 12.63), (*s1, 12.63), (0, c, 18.6)], 'rooftile', (mid[0], mid[1], .8))
        m.box(-.06, .06, c - .06, c + .06, 18.4, 20.4, 'white metal', skip='d')
        m.box(-.5, .5, c - .055, c + .055, 19.5, 19.62, 'white metal')
    with m.at(0, 13.1):
        for u in (4.2, 8.2):
            m.box(u - .06, u + .06, -.06, .06, 0, 1.0, 'iron', skip='d')
        signboard(m, 3.9, 8.5, .9, 1.9, -.05)
    m.solid(-hw, hw, back, front)
    m.solid(-2.4, 2.4, front, front + 2.7)
    for u, o in ((-10, 7), (-10, -2), (10, 7), (10, -2), (-10, -8), (10, -8)):
        m.plant(u, o, .04, 1.8, 2, 'green')
    for u, o in ((-8.6, 9.6), (8.6, 9.6), (-8.4, 3), (8.4, 3)):
        m.plant(u, o, .04, 1.1, 1, 'flower')


# ---- things on the streets ----
STREET = [(0xe6d8bc, 0x4a4f55, 0x2f5a48), (0xe6d8bc, 0x4a4f55, 0x35607a), (0xe6d8bc, 0x4a4f55, 0x8a4a2f), (0xe6d8bc, 0x4a4f55, 0x4a4f55)]


@model('street-lamp', 'Street light', 1, 5, 1, STREET, 'street')
def street_lamp(m):
    """The arm reaches over the road, which is in front."""
    m.round(0, 0, 0, .5, .15, 'trim', 8, r2=.12)
    m.round(0, 0, .5, 6.2, .075, 'trim', 6, r2=.055, top=False)
    m.stick((0, 0, 6.1), (0, .7, 6.65), .05, 'trim')
    m.stick((0, .7, 6.65), (0, 1.7, 6.8), .045, 'trim')
    m.box(-.17, .17, 1.5, 2.4, 6.76, 6.88, 'trim', .03)
    m.box(-.13, .13, 1.6, 2.32, 6.745, 6.76, 'lamp', skip='t')
    if not m.far:
        m.stick((0, 0, 4.6), (0, -.62, 4.85), .035, 'trim')  # A small lamp for the footpath
        m.box(-.12, .12, -.85, -.5, 4.8, 4.9, 'trim', .02)
        m.box(-.09, .09, -.82, -.53, 4.785, 4.8, 'lamp', skip='t')
    m.solid(-.13, .13, -.13, .13, 6)


@model('flag-post', 'Flagpole with a painted base', 1.9, 1.9, 1, STREET, 'street')
def flag_post(m):
    """The yellow and red flagpoles that stand at street corners all over Karnataka."""
    yellow, red = tinted('yellow', 0xf7c21c), tinted('red', 0xc9222b)
    m.solid(-.8, .8, -.8, .8, .5)
    z = 0
    for half, h, paint in ((.85, .16, 'granite'), (.68, .2, red), (.52, .2, yellow), (.36, .2, red)):
        m.box(-half, half, -half, half, z, z + h, paint, .02, 'd')
        z += h
    m.box(-.2, .2, -.2, .2, z, z + .62, yellow, .02, 'd')
    m.box(-.24, .24, -.24, .24, z + .62, z + .7, red, .015)
    m.round(0, 0, z + .7, z + 1.0, .075, 'steel', 10, r2=.05)
    m.round(0, 0, z + 1.0, 7.3, .045, 'white metal', 8, r2=.03)
    m.dome(0, 0, 7.36, .085, .085, 'copper', 10, 3)
    m.round(0, 0, 7.29, 7.36, .035, 'copper', 8, r2=.085)
    if not m.far:
        for turn in (0, 90, 180, 270):  # A yellow band on the lowest step, and a rope hook
            with m.at(0, 0, 0, turn):
                m.box(-.5, .5, .68, .69, .21, .31, yellow, skip='b')
        m.box(.05, .11, -.02, .02, 2.3, 2.34, 'steel')
    m.spot(0, 0, 7.18, 'flag')


@model('street-bench', 'Bench', 2, 1, 1, STREET, 'street')
def street_bench(m):
    n = 1 if m.far else 4
    for i in range(n):
        w = .44 / n
        m.box(-.9, .9, -.2 + i * w, -.2 + i * w + w * .8, .42, .47, 'palewood', .008)
    for i in range(1 if m.far else 3):
        m.box(-.9, .9, -.3, -.26, .58 + i * .13, .68 + i * .13 + (.2 if m.far else 0), 'palewood', .008)
    for u in (-.7, .7):
        m.box(u - .035, u + .035, -.24, .24, .36, .42, 'iron', skip='t')
        m.box(u - .035, u + .035, .16, .22, 0, .36, 'iron', skip='td')
        m.box(u - .035, u + .035, -.34, -.28, 0, .92, 'iron', skip='d')
    m.solid(-.9, .9, -.34, .24, .9)


@model('tree-guard', 'Tree guard', 1.7, 1.7, 1, STREET, 'street')
def tree_guard(m):
    """A square of earth with a stone edge, and a low iron ring around the trunk."""
    m.solid(-.5, .5, -.5, .5, 1.14)
    m.floor(-.7, .7, -.7, .7, .03, 'soil')
    for turn in (0, 90, 180, 270):
        with m.at(0, 0, 0, turn):
            m.box(-.8, .68, .68, .8, 0, .09, 'granite', skip='d')
    if m.far:
        return
    for turn in (0, 90, 180, 270):
        with m.at(0, 0, 0, turn):
            for z in (.35, 1.1):
                m.box(-.43, .43, .43, .45, z, z + .04, 'accentmetal', skip='lr')
            for k in range(4):
                u = -.45 + k * .225
                m.box(u - .012, u + .012, .43, .454, .03, 1.2, 'accentmetal', skip='td')


@model('street-planter', 'Planter', 2.2, .9, 1, STREET, 'street')
def street_planter(m):
    planter(m, -1, 1, -.35, .35, 0, .5, 'stone')
    m.solid(-1, 1, -.35, .35, .8)


@model('street-bin', 'Two bins', 1.3, .7, 1, STREET, 'street')
def street_bin(m):
    for u, c in ((-.3, 'green'), (.3, 'blue')):
        m.box(u - .22, u + .22, -.2, .2, .15, .85, c, .03)
        m.box(u - .24, u + .24, -.22, .22, .85, .92, 'iron', .02, 'd')
    m.box(-.56, .56, -.04, .04, 0, 1.05, 'iron', skip='d') if m.far else None
    if not m.far:
        for u in (-.58, .58):
            m.box(u - .025, u + .025, -.03, .03, 0, 1.0, 'iron', skip='d')
        m.box(-.6, .6, -.02, .02, .55, .6, 'iron')
    m.solid(-.6, .6, -.22, .22, 1)


@model('bus-stop', 'Bus shelter', 7.6, 3, 1, [(0xf0e8d8, 0xb5533c, 0x35607a), (0xf0e8d8, 0x35607a, 0xb5533c), (0xf0e8d8, 0x3f6b45, 0x35607a), (0xf0e8d8, 0x6a4a86, 0x35607a)], 'street')
def bus_stop(m):
    """The road is in front."""
    m.box(-3.5, 3.5, -.95, .75, 0, .1, 'stone', .015, 'dt')
    m.floor(-3.49, 3.49, -.94, .74, .1, 'floor')
    for u in (-3.3, 0, 3.3):
        m.box(u - .06, u + .06, -.86, -.74, .1, 2.75, 'steel', skip='td')
        m.stick((u, -.8, 2.7), (u, .8, 2.85), .05, 'steel')
    for a, b in ((-3.2, -.1), (.1, 3.2)):
        m.box(a, b, -.82, -.79, .5, 2.4, 'glassblue', skip='')
    m.box(-3.27, -3.23, -.7, .3, .5, 2.4, 'accent', skip='')
    m.box(-3.6, 3.6, -1.1, 1.05, 2.86, 2.98, 'trim', .03)
    m.box(-2.8, 2.8, -.1, .0, 2.84, 2.86, 'lamp', skip='t')
    for a, b in ((-2.6, -.3), (.3, 2.6)):
        m.box(a, b, -.6, -.2, .52, .57, 'steel', .015)
        for u in (a + .3, b - .3):
            m.box(u - .03, u + .03, -.55, -.25, .1, .52, 'iron', skip='td')
        m.solid(a, b, -.6, -.2, .7)
    signboard(m, -2.0, 2.0, 3.0, 3.95, .88)
    for u in (-3.3, 0, 3.3):
        m.solid(u - .08, u + .08, -.88, -.72)


@model('name-board', 'Area name board', 6.6, 1.3, 1, STREET, 'street')
def name_board(m):
    for u in (-2.6, 2.6):
        m.box(u - .28, u + .28, -.28, .28, 0, .6, 'stone', .03, 'd')
        m.box(u - .09, u + .09, -.09, .09, .6, 4.7, 'trim', .02, 'd')
        m.solid(u - .28, u + .28, -.28, .28, 5)
    m.box(-3.05, 3.05, -.08, .08, 2.7, 4.6, 'accent', .03)
    m.box(-3.15, 3.15, -.2, .2, 4.7, 4.8, 'trim', .02)
    for turn in (0, 180):
        with m.at(0, 0, 0, turn):
            m.sign(0, 3.65, .092, 5.8, 1.7)
    for i in range(4):
        m.plant(-1.5 + i, 0, 0, .8, .7, 'flower' if i % 2 else 'green')


@model('road-plate', 'Road name plate', 2.7, .5, 1, STREET, 'street')
def road_plate(m):
    for u in (-.95, .95):
        m.box(u - .04, u + .04, -.04, .04, 0, 2.62, 'trim', skip='d')
        m.solid(u - .06, u + .06, -.06, .06, 3)
    m.box(-1.25, 1.25, -.035, .035, 1.92, 2.58, 'accent', .015)
    for turn in (0, 180):
        with m.at(0, 0, 0, turn):
            m.sign(0, 2.25, .045, 2.4, .58)


@model('parked-bus', 'Bus waiting at the station', 3.2, 11.4, 1, [(0x2f6aa8, 0xf2ead8, 0xc8402f), (0xb5402f, 0xf2ead8, 0x35607a), (0x3f7a4c, 0xf2ead8, 0xd9a83a), (0xd9a23a, 0xf2ead8, 0x8a3a2a)], 'street')
def parked_bus(m):
    """Our own design, with no operator's name. The front of the bus is in front."""
    hw, a, b = 1.25, -5.4, 5.4
    m.box(-hw, hw, a, b, .38, 1.35, 'wall', .06, 't')
    m.box(-hw - .012, hw + .012, a - .012, b + .012, 1.2, 1.36, 'accent', skip='td')
    m.box(-hw + .03, hw - .03, a + .03, b - .03, 1.35, 2.5, 'glassblue', skip='td')
    m.box(-hw, hw, a, b, 2.5, 3.0, 'trim', .08, 'd')
    m.box(-hw + .25, hw - .25, a + .6, b - .8, 3.0, 3.12, 'white metal', .03, 'd')
    for s in (-1, 1):
        with m.at(s * hw, 0, 0, 90 * s):
            for i in range(9):  # The posts between the windows
                u = -5.3 + i * 10.6 / 8
                m.box(u - .06, u + .06, -.05, .0, 1.35, 2.5, 'trim', skip='btd')
            if s > 0 and not m.far:  # Doors are on the left in India
                for u in (.6, -4.55):
                    m.box(u - .5, u + .5, .0, .02, .45, 2.45, 'glassblue', skip='b')
                    m.box(u - .03, u + .03, .02, .04, .45, 2.45, 'darkframe', skip='b')
        for o in (-3.3, 3.4):
            n = 6 if m.far else 14
            for i in range(n):  # Wheels
                p, q = i / n * math.tau, (i + 1) / n * math.tau
                x = s * (hw + .03)
                P, Q = (o + math.cos(p) * .48, .48 + math.sin(p) * .48), (o + math.cos(q) * .48, .48 + math.sin(q) * .48)
                m.face([(x, o, .48), (x, *P), (x, *Q)], 'iron', (s, 0, 0))
                m.face([(x + s * .012, o, .48), (x + s * .012, o + math.cos(p) * .22, .48 + math.sin(p) * .22), (x + s * .012, o + math.cos(q) * .22, .48 + math.sin(q) * .22)], 'steel', (s, 0, 0))
                if P[1] < .5 or Q[1] < .5:
                    m.face([(x, *P), (x, *Q), (x - s * .3, *Q), (x - s * .3, *P)], 'iron', (0, math.cos((p + q) / 2), math.sin((p + q) / 2)))
    with m.at(0, b):
        m.box(-1.0, 1.0, .0, .03, 2.55, 2.92, 'darkframe', skip='b')
        m.box(-1.24, 1.24, .0, .1, .38, .62, 'iron', .02, 'b')
        for u in (-.95, .95):
            m.box(u - .17, u + .17, .0, .03, .72, .94, 'lamp', skip='b')
        m.box(-.03, .03, -.03, .012, 1.36, 2.5, 'darkframe', skip='btd')
    with m.at(0, a, 0, 180):
        for u in (-1.0, 1.0):
            m.box(u - .1, u + .1, .0, .03, .8, 1.1, 'accent', skip='b')
    m.solid(-hw, hw, a, b, 3.1)


@model('street-palm', 'Palm tree', 7, 6, 1, STREET, 'street')
def street_palm(m):
    """A coconut palm in one piece: the leaves grow out of the top of the trunk."""
    bark, scar = tinted('concrete', 0x9c8a74), tinted('concrete', 0x93816c)
    leaf, light = tinted('green', 0x4f7a34), tinted('green', 0x6d9442)
    top = 7.0
    spine = lambda s: Vector((.55 * s * s, 0, top * s))
    steps = 3 if m.far else 8
    for i in range(steps):
        a, b = spine(i / steps), spine((i + 1) / steps)
        m.stick(tuple(a), tuple(b + (b - a) * .04), .2 - .07 * i / steps, scar if i % 2 and not m.far else bark, 4 if m.far else 7)
    if not m.far:
        m.round(0, 0, 0, .35, .32, bark, 7, r2=.2, top=False)
    head = spine(1)
    count = 8 if m.far else 15
    for i in range(count):
        turn = i * 2.39996
        long = 2.7 + .35 * math.sin(i * 5)
        lift = 1.5 - 1.5 * i / count  # The oldest leaves hang lowest.
        out, side = Vector((math.cos(turn), math.sin(turn), 0)), Vector((-math.sin(turn), math.cos(turn), 0))
        rib = lambda s: head + out * (long * s * (1 - .12 * s)) + Vector((0, 0, lift * s - 2.1 * s * s + .1))
        parts = 4 if m.far else 9
        for k in range(parts):
            s0, s1 = k / parts, (k + 1) / parts
            a, b = rib(s0), rib(s1)
            wide = .78 * math.sin(math.pi * (.12 + .8 * (s0 + s1) / 2))
            for way in (-1, 1):
                tip = b + side * way * wide + (b - a) * .7 - Vector((0, 0, wide * .45))
                paint = light if (k + i) % 3 == 0 else leaf
                up = (0, 0, 1)
                m.face([tuple(a), tuple(b), tuple(tip)], paint, up)
                m.face([tuple(a), tuple(b), tuple(tip)], paint, (0, 0, -1))
    if not m.far:
        for i in range(5):
            a = i * 1.26
            m.dome(head.x + .2 * math.cos(a), .2 * math.sin(a), top - .28, .13, .2, tinted('pot', 0x7c7a3a), 6, 2)
    m.solid(-.22, .22, -.22, .22, 6.5)
