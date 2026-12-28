"""Vidhana Soudha, built as one connected model from the ground up. Our own simplified design, without the state emblem.

Everything stands on what was made before it: base, steps, floors, pillars, beam and roof, corner domes, central dome.
"""
import math

from landmarks import model
from parts import *  # noqa: F403
from shapes import P, TRIM, WALL, Paint

GRANITE = {'wall granite': Paint('stone', 0xffffff, WALL), 'pale granite': Paint('plaster', 0xffffff, TRIM), 'base granite': Paint('stone', 0xd9c9ae), 'shade granite': Paint('plaster', 0xdccdb2),
           'dome granite': Paint('plaster', 0xe9dfcb), 'gold': Paint('metal', 0xd9a441), 'window dark': Paint('glass', 0x4d5f68), 'teak': Paint('wood', 0x7a4a2a)}
P.update(GRANITE)
WALL_, PALE, BASE, SHADE, DOME, DARK = 'wall granite', 'pale granite', 'base granite', 'shade granite', 'dome granite', 'window dark'

RISE, TREAD = .17, .36
B = RISE * 18  # The top of the stone base: eighteen steps up.
FLOORS = (5.0, 4.8, 4.4)
H = B + sum(FLOORS)  # The top of the walls
FRONT, BACK, SIDE = 42.5, -56.0, 99.5
OPENING = {'kind': 'open'}
FLAT = {'kind': 'case', 'glass': DARK}


def arch_points(w, spring, n):
    r = w / 2
    return [(-math.cos(i / n * math.pi) * r, spring + math.sin(i / n * math.pi) * r) for i in range(n + 1)]


def arched(m, c, w, z0, z1, deep=.45, rich=False, glass=DARK, n=None):
    """A window or door with a round top, set back into the wall. The wall has a square hole here: the corners above the arch are filled again."""
    if m.far:
        return
    n = n or (6 if rich else 4)
    r, spring = w / 2, z1 - w / 2
    ring = arch_points(w, spring, n)
    with m.at(c):
        m.panel(-r, r, z0, spring, -deep, glass)
        for (a, za), (b, zb) in zip(ring, ring[1:]):
            m.face([(a, -deep, za), (b, -deep, zb), (0, -deep, spring)], glass, (0, 1, 0))
            corner = (-r if a + b < 0 else r, 0, z1)
            m.face([(a, 0, za), (b, 0, zb), corner], WALL_, (0, 1, 0))
            m.face([(a, 0, za), (b, 0, zb), (b, -deep, zb), (a, -deep, za)], PALE, (-(a + b) / 2, 0, spring - (za + zb) / 2 - .01))
        for s in (-1, 1):
            m.face([(s * r, 0, z0), (s * r, -deep, z0), (s * r, -deep, spring), (s * r, 0, spring)], PALE, (-s, 0, 0))
        m.face([(-r, 0, z0), (r, 0, z0), (r, -deep, z0), (-r, -deep, z0)], PALE, (0, 0, 1))
        # The bars of the window
        m.panel(-.04, .04, z0, z1 - .02, -deep + .05, 'teak')
        m.panel(-r, r, spring - .05, spring + .05, -deep + .065, 'teak')
        if rich:  # A carved border around the arch, a keystone and a sill
            k = (r + .2) / r
            for (a, za), (b, zb) in zip(ring, ring[1:]):
                m.face([(a, .06, za), (b, .06, zb), (b * k, .06, spring + (zb - spring) * k), (a * k, .06, spring + (za - spring) * k)], PALE, (0, 1, 0))
            for s in (-1, 1):
                m.box(min(s * r, s * (r + .2)), max(s * r, s * (r + .2)), 0, .06, z0, spring, PALE, skip='btdl' if s > 0 else 'btdr')
            m.box(-.14, .14, 0, .14, z1 - .1, z1 + .3, PALE, skip='btd')
            m.box(-r - .3, r + .3, 0, .2, z0 - .2, z0, PALE, skip='blr')


def square(m, c, w, z0, z1, deep=.45, rich=False, glass=DARK):
    """A tall window with a flat top, for the main floor."""
    if m.far:
        return
    r = w / 2
    with m.at(c):
        m.panel(-r, r, z0, z1, -deep, glass)
        reveal(m, -r, r, z0, z1, deep, PALE)
        m.panel(-.04, .04, z0, z1, -deep + .05, 'teak')
        m.panel(-r, r, z0 + (z1 - z0) * .7, z0 + (z1 - z0) * .7 + .1, -deep + .065, 'teak')
        if rich:
            for a, b, skip in ((-r - .2, -r, 'btdr'), (r, r + .2, 'btdl')):
                m.box(a, b, 0, .06, z0, z1, PALE, skip=skip)
            m.box(-r - .2, r + .2, 0, .08, z1, z1 + .2, PALE, skip='bdlr')
            m.box(-r - .3, r + .3, 0, .2, z0 - .2, z0, PALE, skip='blr')


def cornice(m, u0, u1, z, out=.9, teeth=True, ends='lr'):
    """The ledge at the top of a wall: three layers that reach out further each time, with small blocks below."""
    for k, (o, a, b) in enumerate(((out * .35, -.5, -.25), (out * .65, -.25, 0), (out, 0, .3))):
        m.box(u0 - (o if 'l' in ends else 0), u1 + (o if 'r' in ends else 0), 0, o, z + a, z + b, PALE if k != 1 else SHADE, skip='b' + ('t' if k < 2 else ''))
    if teeth and not m.far:
        n = max(1, round((u1 - u0) / 1.3))
        for i in range(n):
            c = u0 + (u1 - u0) * (i + .5) / n
            m.box(c - .2, c + .2, 0, out * .5, z - .8, z - .5, PALE, skip='bt')


def band(m, u0, u1, z, h=.7, step=1.1, o=.0):
    """A carved band: a row of raised diamonds between two thin lines."""
    for a in (z, z + h - .08):
        m.box(u0, u1, 0, o + .09, a, a + .08, PALE, skip='blr')
    if m.far:
        return
    n = max(1, round((u1 - u0) / step))
    for i in range(n):
        c, y, r = u0 + (u1 - u0) * (i + .5) / n, z + h / 2, h * .3
        m.face([(c - r * 1.3, o + .04, y), (c, o + .04, y - r), (c + r * 1.3, o + .04, y), (c, o + .04, y + r)], PALE, (0, 1, 0))


def pilaster(m, u, z0, z1, w=.62, d=.26, rich=True):
    """A flat pillar that belongs to the wall, with a foot and a head."""
    if m.far:
        return m.box(u - w / 2, u + w / 2, 0, d, z0, z1, PALE, skip='btd')
    if not rich:
        m.box(u - w / 2, u + w / 2, 0, d, z0, z1 - .3, PALE, skip='btd')
        return m.box(u - w / 2 - .14, u + w / 2 + .14, 0, d + .14, z1 - .3, z1, PALE, skip='bt')
    m.box(u - w / 2, u + w / 2, 0, d, z0 + .6, z1 - .3, PALE, skip='btd')
    m.box(u - w / 2 - .12, u + w / 2 + .12, 0, d + .12, z0, z0 + .6, PALE, skip='bd')
    m.box(u - w / 2 - .16, u + w / 2 + .16, 0, d + .16, z1 - .3, z1, PALE, skip='bt')


def facade(m, w, bays, rich=False, skip=(), ends=True, top=True, corners='', cut=(0, 0)):
    """One side of the building: three floors of arched windows between flat pillars, ledges at every floor and a cornice."""
    step = w / bays
    wide = min(1.9, step * .45)
    holes, z = [], B
    for i, f in enumerate(FLOORS):
        low, high = z + .75, z + f - 1.35
        for k in range(bays):
            if (k, i) in skip:
                continue
            c = -w / 2 + step * (k + .5)
            holes.append((c - wide / 2, c + wide / 2, low, high, i == 1))
        z += f
    wall(m, w, B, H, [(*hole[:4], FLAT if m.far else OPENING) for hole in holes], WALL_)
    for u0, u1, low, high, flat in holes:
        (square if flat else arched)(m, (u0 + u1) / 2, u1 - u0, low, high, rich=rich)
    for k in range(bays + 1):
        if ends or 0 < k < bays:
            pilaster(m, min(max(-w / 2 + step * k, -w / 2 + .31), w / 2 - .31), B, H - .8, rich=rich)
    z = B
    for i, f in enumerate(FLOORS[:2]):
        z += f
        m.box(-w / 2, w / 2, 0, .32, z - .16, z + .1, PALE, skip='blr')
        if rich and not m.far:
            for k in range(bays):  # A small ledge on two brackets over each window
                c = -w / 2 + step * (k + .5)
                m.box(c - wide / 2 - .35, c + wide / 2 + .35, 0, .62, z - .72, z - .58, PALE, skip='b')
                for s in (-1, 1) if i else ():
                    m.box(c + s * (wide / 2 + .12) - .08, c + s * (wide / 2 + .12) + .08, 0, .4, z - 1.05, z - .72, SHADE, skip='btd')
    if top:
        cornice(m, -w / 2 + cut[0], w / 2 - cut[1], H, teeth=rich, ends=corners)
        m.box(-w / 2, w / 2, -.35, 0, H, H + 1.25, WALL_, skip='dlr')
        m.box(-w / 2, w / 2, -.45, .1, H + 1.25, H + 1.42, PALE, skip='lr')


def base_side(m, w, bays, out=1.2, ends=''):
    """The stone base below a wall: a foot, rough stone with small windows, and a rounded top that people can walk on."""
    m.box(-w / 2, w / 2, -.3, out, 0, B - .3, BASE, skip='btd' + ('' if 'l' in ends else 'l') + ('' if 'r' in ends else 'r'))
    m.box(-w / 2, w / 2, 0, out + .25, 0, .55, SHADE, skip='bdlr')
    m.box(-w / 2, w / 2, -.3, out + .15, B - .3, B, PALE, skip='bdlr')
    if m.far:
        return
    for k in range(bays):
        c = -w / 2 + w * (k + .5) / bays
        with m.at(c, out):
            m.panel(-.65, .65, 1.05, 2.05, .02, 'iron')
            m.box(-.8, .8, 0, .08, 2.05, 2.2, PALE, skip='blr')


def pillar(m, u, o, z0, z1, r=.62):
    """A round pillar: square foot, two rings, a slightly thinner top, a carved head like an open lotus, and a square plate."""
    if m.far:
        m.box(u - r * 1.3, u + r * 1.3, o - r * 1.3, o + r * 1.3, z0, z0 + .5, PALE, skip='d')
        m.round(u, o, z0 + .5, z1 - .5, r, PALE, 12, top=False, r2=r * .9)
        return m.box(u - r * 1.5, u + r * 1.5, o - r * 1.5, o + r * 1.5, z1 - .5, z1, PALE, skip='t')
    n, a = 12, r * 1.38
    m.box(u - a, u + a, o - a, o + a, z0, z0 + .42, PALE, .04, 'd')
    m.round(u, o, z0 + .42, z0 + .62, r * 1.28, PALE, n)
    m.round(u, o, z0 + .62, z0 + .9, r * 1.16, SHADE, n, top=False, r2=r)
    head = z1 - 1.55
    m.round(u, o, z0 + .9, head, r, PALE, n, top=False, r2=r * .87)
    m.round(u, o, head, head + .16, r * 1.02, SHADE, n, bottom=True)
    m.round(u, o, head + .16, z1 - .4, r * .84, PALE, n, top=False, r2=r * 1.3)
    for i in range(8):  # The petals
        t = (i + .5) / 8 * math.tau
        c, s = math.cos(t), math.sin(t)
        at = lambda out, side, z: (u + c * out - s * side, o + s * out + c * side, z)  # noqa: E731, B023
        wide = r * .34
        m.face([at(r * .9, -wide, head + .16), at(r * .9, wide, head + .16), at(r * 1.42, wide * 1.15, head + .8), at(r * 1.42, -wide * 1.15, head + .8)], SHADE, (c, s, -.5))
        m.face([at(r * 1.42, -wide * 1.15, head + .8), at(r * 1.42, wide * 1.15, head + .8), at(r * 1.52, 0, z1 - .4)], SHADE, (c, s, -.2))
    m.box(u - r * 1.55, u + r * 1.55, o - r * 1.55, o + r * 1.55, z1 - .4, z1, PALE, .04, 't')


def finial(m, z, size):
    """The golden pot and spike on a dome."""
    m.round(0, 0, z - .15, z + size * .18, size * .3, 'gold', 10, r2=size * .22)
    m.dome(0, 0, z + size * .18, size * .34, size * .3, 'gold', 10, 2)
    m.round(0, 0, z + size * .42, z + size * 1.3, size * .1, 'gold', 8, r2=.02, top=False)


def domed(m, r, z, tall, columns, sides=24, rings=6, ribs=0):
    """A drum with pillars and dark windows, a ledge, a ring of petals, and the dome that rests on it."""
    top = z + tall
    n = columns
    m.round(0, 0, z, z + .35, r * 1.12, PALE, sides)
    m.round(0, 0, z + .35, top, r * .92, WALL_, sides, top=False)
    if not m.far:
        for i in range(n):
            with m.at(0, 0, 0, i / n * 360):
                w = r * 2.2 / n
                m.panel(-w / 2, w / 2, z + tall * .22, z + tall * .68, r * .93, DARK)
                for a, b in ((-1, 0), (0, 1)):
                    m.face([(a * w / 2, r * .93, z + tall * .68), (b * w / 2, r * .93, z + tall * .68), (0, r * .93, z + tall * .82)], DARK, (0, 1, 0))
            with m.at(0, 0, 0, (i + .5) / n * 360):
                m.round(0, r * .99, z + .35, top, r * .075, PALE, 7, top=False)
    m.round(0, 0, top, top + tall * .09, r * 1.0, SHADE, sides, r2=r * 1.14, top=False)
    m.round(0, 0, top + tall * .09, top + tall * .17, r * 1.16, PALE, sides, bottom=True)
    if not m.far and r > 2:
        for i in range(n * 2):  # Petals around the foot of the dome
            t = i / (n * 2) * math.tau
            c, s, w = math.cos(t), math.sin(t), r * 2.4 / n
            at = lambda out, side, up: (c * out - s * side, s * out + c * side, up)  # noqa: E731, B023
            y = top + tall * .17
            m.face([at(r * 1.06, -w / 2, y), at(r * 1.06, w / 2, y), at(r * 1.09, 0, y + r * .16)], PALE, (c, s, .2))
    y = top + tall * .17
    m.round(0, 0, y, y + r * .1, r * 1.0, DOME, sides, top=False)
    m.dome(0, 0, y + r * .1, r, r * .92, DOME, sides, rings)
    if ribs and not m.far:
        for i in range(ribs):
            t = i / ribs * math.tau
            for k in range(rings):
                a, b = k / rings * math.pi / 2, (k + 1) / rings * math.pi / 2
                spot = lambda q: (math.cos(t) * math.cos(q) * r * 1.0, math.sin(t) * math.cos(q) * r * 1.0, y + r * .1 + math.sin(q) * r * .92)  # noqa: E731, B023
                m.stick(spot(a), spot(b), r * .016, PALE, 3)
    finial(m, y + r * 1.02, r * .42)


def flight(m, half, o, cheek):
    """Eighteen wide steps with a landing in the middle, between two side walls. o is the edge of the platform."""
    landing = 1.6
    length = 17 * TREAD + landing
    for i in range(1, 18):
        far_edge = o + (17 - i) * TREAD + TREAD + (landing if i <= 9 else 0)
        near = far_edge - TREAD - (landing if i == 9 else 0)
        m.box(-half, half, near, far_edge, 0, RISE * i, PALE if i % 2 else BASE, skip='bdlr')
    for s in (-1, 1):
        a, b = sorted((s * half, s * (half + cheek)))
        for o0, o1, z in ((o, o + 3.2, B), (o + 3.2, o + length + .5, B / 2 + .35)):
            m.box(a, b, o0, o1, 0, z, BASE, skip='bd')
            m.box(a - .12, b + .12, o0 if z == B else o0 - .05, o1 + .12, z, z + .22, PALE, skip='d')
        for q, z in ((o + 1.6, B + .22), (o + length - 1.0, B / 2 + .57)):  # Stone pots
            if not m.far:
                c = (a + b) / 2
                m.box(c - .55, c + .55, q - .55, q + .55, z, z + .5, PALE, skip='d')
                m.round(c, q, z + .5, z + .95, .3, PALE, 10, r2=.62, top=False)
                m.round(c, q, z + .95, z + 1.12, .7, SHADE, 10, bottom=True)
                m.plant(c, q, z + 1.1, 1.1, .9, 'green')
    return length


def portico(m, count, half, depth, sides, doors, cheek=2.2, side_pillars=2):
    """The porch in front of the wall at o = 0: platform, pillars on it, the beam and the roof that rest on them."""
    edge = depth
    flight(m, half - cheek, edge, cheek)
    # The platform is part of the base.
    for s in (-1, 1):
        with m.at(s * half, depth / 2, 0, s * 90):
            m.box(-depth / 2, depth / 2, -.5, 0, 0, B - .3, BASE, skip='btdlr')
            m.box(-depth / 2, depth / 2, -.5, .15, B - .3, B, PALE, skip='bdlr')
            m.box(-depth / 2, depth / 2, 0, .25, 0, .55, SHADE, skip='bdlr')
    m.box(-half + .5, half - .5, edge - .3, edge, B - .3, B, PALE, skip='bdlr')
    m.floor(-half + .5, half - .5, 0, edge - .3, B, 'floor')
    m.solid(-half, half, -2, edge, B)
    # Pillars: a row in front, and some along both sides
    top = H - 1.7
    row = depth - 2.0
    reach = half - 2.1
    places = [(-reach + 2 * reach * i / (count - 1), row) for i in range(count)]
    places += [(s * reach, row * (k + 1) / (side_pillars + 1)) for s in (-1, 1) for k in range(side_pillars)]
    for u, o in places:
        pillar(m, u, o, B, top)
        m.solid(u - .8, u + .8, o - .8, o + .8)
    # Beams on the pillars, then the ceiling and the roof
    k = 1.0
    m.box(-reach - k, reach + k, row - k, row + k, top, H - .5, WALL_, skip='t')
    for s in (-1, 1):
        m.box(s * reach - k, s * reach + k, 0, row - k, top, H - .5, WALL_, skip='tbf')
    m.floor(-reach + k, reach - k, 0, row - k, H - .8, PALE, -1)
    with m.at(0, row + k):
        band(m, -reach - k, reach + k, top + .2, .75, 1.2)
        cornice(m, -reach - k, reach + k, H, 1.1)
    for s in (-1, 1):
        with m.at(s * (reach + k), (row + k) / 2, 0, s * 90):
            band(m, -(row + k) / 2, (row + k) / 2, top + .2, .75, 1.2)
            cornice(m, -(row + k) / 2, (row + k) / 2, H, 1.1, ends='')
    m.floor(-reach - k, reach + k, 0, row + k, H + .02, 'roof')
    # A low wall on the roof with a raised middle
    for a, b, o0, o1 in ((-reach - k, reach + k, row + k - .5, row + k), (-reach - k, -reach - k + .5, 0, row + k - .5), (reach + k - .5, reach + k, 0, row + k - .5)):
        m.box(a, b, o0, o1, H + .02, H + 1.5, WALL_, skip='d')
        m.box(a - .1, b + .1, o0 - .1, o1 + .1, H + 1.5, H + 1.68, PALE, skip='d')
    return row + k


VIEWS = {
    'front': ((-30, -215, 24), (0, -50, 17), 32), 'side': ((225, -70, 22), (0, 0, 14), 34), 'back': ((95, 190, 40), (0, 30, 10), 30), 'walk': ((-13, -103, 1.65), (3, -60, 15), 18),
    'steps': ((-13, -82, 2.6), (2, -58, 7), 20), 'pillars': ((-12, -66, 13), (-3, -58, 15.5), 26), 'left': ((-225, -70, 22), (0, 0, 14), 34), 'near': ((-64, -66, 1.65), (-46, -42, 9), 20),
}


@model('vidhana-soudha', 'Vidhana Soudha', 214, 152, 4, [(0xe3d2b2, 0xf0e4cb, 0xd9a441)] * 4, 'landmark', limit=40000, views=VIEWS)
def vidhana_soudha(m):
    m.lite = True
    P2 = 15.0  # The corner blocks are squares that stand out a little.
    # 1. The stone base, with a rounded foot. 2. The walls on it, side by side, so that no gap is left.
    fronts = [(0, 1, FRONT, 0, 14, True), (0, -1, -BACK, 180, 12, False)]
    centre = 19.0
    corner = SIDE + 2.5  # The outer edge of the corner blocks
    inner = corner - P2
    for _, _, o, turn, bays, rich in fronts:
        with m.at(0, 0, 0, turn):
            for s in (-1, 1):
                w = inner - centre
                with m.at(s * (centre + inner) / 2, o):
                    base_side(m, w - 2.7, bays // 2)  # The blocks at both ends bring their own corner.
                    facade(m, w, bays, rich, ends=False)
                # The corner block
                with m.at(s * (corner - P2 / 2), o + 4.0):
                    base_side(m, P2 + 2.7, 3, ends='lr')
                    facade(m, P2, 3, rich, corners='lr')
                for q in (-1, 1):  # Its outer side is long, its inner side only a short return
                    outer = q == s
                    long = P2 if outer else 4.0
                    with m.at(s * (corner - P2 / 2) + q * P2 / 2, o + 4.0 - long / 2, 0, q * 90):
                        base_side(m, long, 3 if outer else 1)
                        facade(m, long, 3 if outer else 1, rich and outer, cut=(0, 0) if outer else (0, .95) if q > 0 else (.95, 0))
            # The middle block, a little in front of the wings
            with m.at(0, o + 2.5):
                doors = {(k, 0) for k in range(9)}
                w = 2 * centre
                facade(m, w, 9, rich, skip=doors, top=False)
                for k in range(9):
                    c = -w / 2 + w / 9 * (k + .5)
                    if k in (3, 4, 5):  # Three tall doors of teak
                        m.box(c - 1.35, c + 1.35, 0, .16, B, B + 4.0, PALE, skip='bd')
                        m.panel(c - 1.0, c + 1.0, B, B + 3.6, .18, 'teak')
                        if not m.far:
                            m.box(c - .04, c + .04, .18, .24, B, B + 3.6, 'darkwood', skip='btd')
                            for a in (-.52, .52):
                                for z in (.3, 1.4, 2.5):
                                    m.box(c + a - .32, c + a + .32, .18, .23, B + z, B + z + .85, 'teak', skip='b')
                    elif not m.far:
                        m.panel(c - .8, c + .8, B + 1.0, B + 3.6, .03, DARK)
                        surround(m, c - .8, c + .8, B + 1.0, B + 3.6, PALE, .18, .1)
            if turn:  # The back porch is narrower than the middle block, so the base shows beside it.
                for s in (-1, 1):
                    with m.at(s * (14.0 + centre + 1.35) / 2, o + 2.5):
                        base_side(m, centre + 1.35 - 14.0, 1)
            for s in (-1, 1):
                with m.at(s * centre, o + 1.25, 0, s * 90):
                    wall(m, 2.5, B, H, [], WALL_)
                    base_side(m, 2.5, 0)
                    cornice(m, -1.25 + (.95 if s < 0 else 0), 1.25 - (.95 if s > 0 else 0), H, teeth=False, ends='')
                    m.box(-1.25, 1.25, -.35, 0, H, H + 1.25, WALL_, skip='dlr')
                    m.box(-1.25, 1.25, -.45, .1, H + 1.25, H + 1.42, PALE, skip='lr')
    # The two ends
    o0, o1 = BACK - 4.0 + P2, FRONT + 4.0 - P2
    for s in (-1, 1):
        with m.at(s * SIDE, (o0 + o1) / 2, 0, s * 90):
            base_side(m, o1 - o0, 8)
            facade(m, o1 - o0, 13, False)
        for o, e in ((o1, -1), (o0, 1)):  # The small return of each corner block
            m.face([(s * SIDE, o, 0), (s * (corner + 1.35), o, 0), (s * (corner + 1.35), o, B), (s * SIDE, o, B)], BASE, (0, e, 0))
            with m.at(s * (SIDE + 1.25), o, 0, 180 if e < 0 else 0):
                wall(m, 2.5, B, H + 1.25, [], WALL_)
                m.box(-1.25, 1.25, -.35, 0, H + 1.25, H + 1.42, PALE, skip='dlr')
    # 3. The porches: pillars on the platform, the beam on the pillars, the roof on the beam
    with m.at(0, FRONT + 2.5):
        reach = portico(m, 12, 21.0, 18.0, 2, 3)
        # The name, on a raised piece of the roof wall
        with m.at(0, reach):
            m.box(-7.6, 7.6, -.8, .12, H + .3, H + 3.5, WALL_, skip='d')
            m.box(-7.9, 7.9, -.95, .3, H + 3.5, H + 3.8, PALE)
            m.sign(0, H + 1.95, .14, 13.2, 2.6)
    with m.at(0, BACK - 2.5, 0, 180):
        portico(m, 8, 14.0, 9.0, 2, 3, side_pillars=1)
    # 4. The roof, in pieces that lie side by side, open over two courts
    court = (16.0, 84.0, -40.0, 27.0)
    c0, c1, q0, q1 = court
    for u0, u1, a, b in ((-SIDE, SIDE, q1, FRONT), (-SIDE, SIDE, BACK, q0), (-c0, c0, q0, q1), (-SIDE, -c1, q0, q1), (c1, SIDE, q0, q1), (-centre, centre, FRONT, FRONT + 2.5), (-centre, centre, BACK - 2.5, BACK)):
        m.floor(u0, u1, a, b, H + .02, 'roof')
    for s in (-1, 1):
        for a, b in ((FRONT, FRONT + 4), (BACK - 4, BACK)):
            m.floor(*sorted((s * inner, s * SIDE)), a, b, H + .02, 'roof')
        for a, b in ((o1, FRONT + 4), (BACK - 4, o0)):
            m.floor(*sorted((s * SIDE, s * corner)), a, b, H + .02, 'roof')
        # The walls of the courts, seen only from above
        for u, o, w, turn in ((s * (c0 + c1) / 2, q1, c1 - c0, 180), (s * (c0 + c1) / 2, q0, c1 - c0, 0), (s * c0, (q0 + q1) / 2, q1 - q0, s * 90), (s * c1, (q0 + q1) / 2, q1 - q0, -s * 90)):
            with m.at(u, o, 0, turn):
                m.panel(-w / 2, w / 2, 0, H + 1.2, 0, WALL_)
                m.box(-w / 2, w / 2, -.4, 0, H + 1.2, H + 1.35, PALE, skip='dlr')
                m.face([(-w / 2, -.4, H), (w / 2, -.4, H), (w / 2, -.4, H + 1.25), (-w / 2, -.4, H + 1.25)], WALL_, (0, -1, 0))
                if not m.far:
                    n = round(w / 5)
                    for i in range(n):
                        for z in (B + .5, B + 5.6, B + 10.4):
                            c = -w / 2 + w * (i + .5) / n
                            m.panel(c - .9, c + .9, z, z + 2.6, .03, DARK)
        m.floor(*sorted((s * c0, s * c1)), q0, q1, .05, 'grass')
    # 5. A dome on every corner block, standing on its own square stage
    for s in (-1, 1):
        for o in (FRONT + 4.0 - P2 / 2, BACK - 4.0 + P2 / 2):
            with m.at(s * (corner - P2 / 2), o):
                m.box(-5.4, 5.4, -5.4, 5.4, H, H + 1.9, WALL_, skip='d')
                m.box(-5.8, 5.8, -5.8, 5.8, H + 1.9, H + 2.25, PALE)
                domed(m, 4.3, H + 2.25, 3.4, 10, 20, 5)
    # 6. The tower in the middle, in two stages, then the drum and the central dome
    with m.at(0, FRONT - 13.0):
        t0, t1 = 14.0, 11.6
        s1, s2 = H + 6.2, H + 9.2
        for turn in (0, 90, 180, 270):
            with m.at(0, 0, 0, turn), m.at(0, t0):
                n = 7
                holes = [(-t0 + 2 * t0 * (k + .5) / n - .85, -t0 + 2 * t0 * (k + .5) / n + .85, H + 1.7, H + 4.7) for k in range(n)]
                wall(m, 2 * t0, H, s1, [(*h, FLAT if m.far else OPENING) for h in holes], WALL_)
                for h in holes:
                    arched(m, (h[0] + h[1]) / 2, h[1] - h[0], h[2], h[3], rich=turn == 0)
                for k in range(n + 1):
                    pilaster(m, min(max(-t0 + 2 * t0 * k / n, -t0 + .31), t0 - .31), H, s1 - .8, .55, .22, turn == 0)
                cornice(m, -t0, t0, s1, .8, teeth=turn == 0, ends='r')
        m.floor(-t0, t0, -t0, t0, s1 + .02, 'roof')
        m.box(-t1, t1, -t1, t1, s1, s2, WALL_, skip='d')
        for turn in (0, 90, 180, 270):
            with m.at(0, 0, 0, turn), m.at(0, t1):
                band(m, -t1 + .3, t1 - .3, s1 + 1.0, 1.0, 1.5)
        m.box(-t1 - .4, t1 + .4, -t1 - .4, t1 + .4, s2, s2 + .4, PALE)
        for a in (-1, 1):  # Four small domes at the corners of the tower
            for b in (-1, 1):
                with m.at(a * (t0 - 1.35), b * (t0 - 1.35)):
                    domed(m, 1.15, s1 + .02, 2.1, 6, 8, 3)
        domed(m, 9.6, s2 + .4, 6.4, 16, 28, 7, 14)
    # What you bump into: the base, and everything above it as one block
    m.solid(-SIDE - 1.35, SIDE + 1.35, BACK - 1.35, FRONT + 1.35, B)
    m.solid(-SIDE, SIDE, BACK, FRONT)
    m.solid(-centre, centre, BACK - 2.5, FRONT + 2.5)
    for s in (-1, 1):
        for a, b in ((FRONT + 4 - P2, FRONT + 4), (BACK - 4, BACK - 4 + P2)):
            u0, u1 = sorted((s * inner, s * corner))
            m.solid(u0, u1, a, b)
            m.solid(u0 - 1.35, u1 + 1.35, a - 1.35, b + 1.35, B)
