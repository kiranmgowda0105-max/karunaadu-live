"""Stage 1: the shared parts. Each one is written for a wall that faces the viewer (see shapes.py)."""
import math

from shapes import P, Shape, tinted

FLOOR = 3.2
DEEP = .2  # How far windows sit back in the wall


# ---- openings ----
def ring(m, u0, u1, z0, z1, o0, o1, t, paint, sill=True):
    """A frame of four flat bars with their inner sides, from o0 (back) to o1 (front)."""
    if m.lite:
        o0, o1 = o1, o0 + .035
    a, b = (u0, z0), (u1, z1)
    i0, i1, k0, k1 = u0 + t, u1 - t, z0 + (t if sill else 0), z1 - t
    m.face([(u0, o1, z0), (i0, o1, k0), (i0, o1, k1), (u0, o1, z1)], paint, (0, 1, 0))
    m.face([(u1, o1, z0), (i1, o1, k0), (i1, o1, k1), (u1, o1, z1)], paint, (0, 1, 0))
    m.face([(u0, o1, z1), (i0, o1, k1), (i1, o1, k1), (u1, o1, z1)], paint, (0, 1, 0))
    if m.lite:
        if sill:
            m.face([(u0, o1, z0), (u1, o1, z0), (i1, o1, k0), (i0, o1, k0)], paint, (0, 1, 0))
        return
    m.face([(i0, o0, k0), (i0, o1, k0), (i0, o1, k1), (i0, o0, k1)], paint, (1, 0, 0))
    m.face([(i1, o0, k0), (i1, o1, k0), (i1, o1, k1), (i1, o0, k1)], paint, (-1, 0, 0))
    m.face([(i0, o0, k1), (i1, o0, k1), (i1, o1, k1), (i0, o1, k1)], paint, (0, 0, -1))
    if sill:
        m.face([(u0, o1, z0), (u1, o1, z0), (i1, o1, k0), (i0, o1, k0)], paint, (0, 1, 0))
        m.face([(i0, o0, k0), (i1, o0, k0), (i1, o1, k0), (i0, o1, k0)], paint, (0, 0, 1))


def reveal(m, u0, u1, z0, z1, deep, paint, floor=True):
    """The thickness of the wall that you see around an opening."""
    m.face([(u0, 0, z0), (u0, -deep, z0), (u0, -deep, z1), (u0, 0, z1)], paint, (1, 0, 0))
    m.face([(u1, 0, z0), (u1, -deep, z0), (u1, -deep, z1), (u1, 0, z1)], paint, (-1, 0, 0))
    m.face([(u0, 0, z1), (u1, 0, z1), (u1, -deep, z1), (u0, -deep, z1)], paint, (0, 0, -1))
    if floor:
        m.face([(u0, 0, z0), (u1, 0, z0), (u1, -deep, z0), (u0, -deep, z0)], paint, (0, 0, 1))


def upright(m, u, z0, z1, o0, o1, w, paint):
    m.box(u - w / 2, u + w / 2, o0, o1 - .003, z0, z1, paint, skip='btd')


def across(m, u0, u1, z, o0, o1, h, paint):
    m.box(u0, u1, o0, o1 - .005, z - h / 2, z + h / 2, paint, skip='blr')


def pane(m, u0, u1, z0, z1, o, glass='glass'):
    """Glass. Some windows have a curtain on one side, and some rooms are lit."""
    dice = m.random.random()
    if glass != 'glass' or m.far:
        return m.panel(u0, u1, z0, z1, o, glass)
    if dice < .1:
        m.panel(u0, u1, z0, z1, o, 'glasswarm')
    elif dice < .45:
        c = u0 + (u1 - u0) * m.random.uniform(.25, .4)
        flip = m.random.random() < .5
        (a, b) = ('curtain', 'glass') if flip else ('glass', 'curtain')
        c = c if flip else u1 - (c - u0)
        m.panel(u0, c, z0, z1, o, a)
        m.panel(c, u1, z0, z1, o, b)
    else:
        m.panel(u0, u1, z0, z1, o, 'glass')


def window(m, u0, u1, z0, z1, style):
    """style: kind = case (old, wooden, with a grille), slide (new), tall (door to a balcony), strip (office), vent, bay."""
    kind, frame = style['kind'], style.get('frame', 'frame')
    if m.far:
        m.panel(u0, u1, z0, z1, .05, style.get('glass', 'glass'))
        return
    around = style.get('reveal', 'trim')
    reveal(m, u0, u1, z0, z1, DEEP, around, not m.lite or z0 <= .3 or not style.get('sill', True))
    t, back, front = style.get('t', .06), -DEEP, -DEEP + .07
    if m.ultra:
        pane(m, u0, u1, z0, z1, back, style.get('glass', 'glass'))
        for i in range(1, max(2, round((u1 - u0) / 1.4))):
            c = u0 + (u1 - u0) * i / max(2, round((u1 - u0) / 1.4))
            m.panel(c - .04, c + .04, z0, z1, back + .03, frame)
        return
    ring(m, u0, u1, z0, z1, back, front, t, frame)
    pane(m, u0, u1, z0, z1, back + .012, style.get('glass', 'glass'))
    w, h = u1 - u0, z1 - z0
    if kind == 'case':
        n = max(2, round(w / .55))
        for i in range(1, n):
            upright(m, u0 + w * i / n, z0, z1, back, front, .05, frame)
        across(m, u0, u1, z0 + h * .72, back, front, .05, frame)
        for i in range(1, 6, 2 if m.lite else 1):  # The grille that almost every home here has.
            m.panel(u0, u1, z0 + h * i / 6 - .009, z0 + h * i / 6 + .009, -.06, 'iron')
    elif kind == 'slide':
        upright(m, (u0 + u1) / 2, z0, z1, back, front + .02, .07, frame)
    elif kind == 'tall':
        upright(m, (u0 + u1) / 2, z0, z1, back, front + .02, .09, frame)
        across(m, u0, u1, z0 + .9, back, front, .06, frame)
    elif kind == 'strip':
        n = max(1, round(w / 1.3))
        for i in range(1, n):
            upright(m, u0 + w * i / n, z0, z1, back, front, .05, frame)
        across(m, u0, u1, z0 + h * .3, back, front, .045, frame)
    elif kind == 'vent' and not m.lite:
        for i in range(1, 4):
            m.face([(u0, front, z0 + h * i / 4), (u1, front, z0 + h * i / 4), (u1, back + .02, z0 + h * i / 4 + .07), (u0, back + .02, z0 + h * i / 4 + .07)], frame, (0, 1, .5))
    if style.get('arch'):
        surround(m, u0, u1, z0, z1, style['arch'])
    elif style.get('sill', True) and z0 > .3:
        m.box(u0 - .08, u1 + .08, -.02, .09, z0 - .08, z0 + .012, style.get('sillpaint', 'trim'), skip='b')
    if style.get('shade'):
        shade(m, u0 - .15, u1 + .15, z1 + .06, style['shade'])


def surround(m, u0, u1, z0, z1, paint, w=.12, out=.04):
    """A raised flat border around an opening."""
    full = z0 > .3
    m.box(u0 - w, u0, 0, out, z0, z1, paint, skip='brtd')
    m.box(u1, u1 + w, 0, out, z0, z1, paint, skip='bltd')
    m.box(u0 - w, u1 + w, 0, out, z1, z1 + w, paint, skip='b')
    if full:
        m.box(u0 - w, u1 + w, 0, out, z0 - w, z0, paint, skip='b')


def shade(m, u0, u1, z, paint='trim', out=.5):
    """The thin concrete shelf above a window that keeps rain and sun out."""
    m.box(u0, u1, 0, out, z, z + .09, paint, skip='b')


def door(m, u0, u1, z0, z1, style):
    kind = style['kind']
    if m.far:
        m.panel(u0, u1, z0, z1, .05, {'door': 'accentwood', 'glassdoor': 'glasswarm', 'gatedoor': 'accentshutter'}[kind])
        return
    frame = style.get('frame', 'white')
    deep = .22
    reveal(m, u0, u1, z0, z1, deep, 'trim', False)
    ring(m, u0, u1, z0, z1, -deep, -deep + .09, .08, frame, sill=False)
    if kind == 'glassdoor':
        m.panel(u0, u1, z0, z1, -deep + .01, 'glasswarm')
        n = max(1, round((u1 - u0) / 1.0))
        for i in range(1, n):
            upright(m, u0 + (u1 - u0) * i / n, z0, z1, -deep, -deep + .08, .07, frame)
        across(m, u0, u1, z0 + 2.15, -deep, -deep + .08, .07, frame)
        m.stick((u0 + (u1 - u0) / n - .16, -deep + .14, z0 + .8), (u0 + (u1 - u0) / n - .16, -deep + .14, z0 + 1.4), .02, 'steel')
    elif kind == 'gatedoor':
        m.panel(u0, u1, z0, z1, -deep + .01, 'accentshutter')
    else:
        a, b = u0 + .08, u1 - .08
        m.panel(a, b, z0, z1 - .08, -deep + .02, 'accentwood')
        leaves = 2 if b - a > 1.3 else 1
        for i in range(leaves):  # Raised squares, and a brass handle.
            l0, l1 = a + (b - a) * i / leaves, a + (b - a) * (i + 1) / leaves
            for lo, hi in ((.12, .85), (1.0, z1 - z0 - .25)):
                m.box(l0 + .12, l1 - .12, -deep + .02, -deep + .05, z0 + lo, z0 + hi, 'accentwood', .02, 'b')
            m.box(l1 - .1, l1 - .06, -deep + .02, -deep + .08, z0 + .95, z0 + 1.15, 'copper', skip='b')


def wall(m, w, z0, z1, holes, paint='wall', cuts=()):
    """A wall from -w/2 to w/2 with openings: (u0, u1, z0, z1, style). The openings are really cut out."""
    us, zs = {-w / 2, w / 2}, {z0, z1, *cuts}
    cut = [h for h in holes if h[4]['kind'] == 'open'] if m.far else holes  # From far away, windows simply lie on the wall.
    for u0, u1, a, b, _ in cut:
        us |= {u0, u1}
        zs |= {a, b}
    us, zs = sorted(us), sorted(zs)
    us = [u for i, u in enumerate(us) if i == 0 or u - us[i - 1] > 1e-6]
    zs = [z for i, z in enumerate(zs) if i == 0 or z - zs[i - 1] > 1e-6]
    for i in range(len(us) - 1):
        for k in range(len(zs) - 1):
            cu, cz = (us[i] + us[i + 1]) / 2, (zs[k] + zs[k + 1]) / 2
            if not any(a < cu < b and c < cz < d for a, b, c, d, _ in cut):
                chosen = paint(cu, cz) if callable(paint) else paint
                m.panel(us[i], us[i + 1], zs[k], zs[k + 1], 0, chosen)
    for u0, u1, a, b, style in holes:
        if style['kind'] in ('door', 'glassdoor', 'gatedoor'):
            door(m, u0, u1, a, b, style)
        elif style['kind'] == 'open':
            pass  # Something else is built there, such as a shop or a porch.
        else:
            window(m, u0, u1, a, b, style)


# ---- balconies and railings ----
def railing(m, u0, u1, o, z, kind, paint='iron', h=1.0):
    """A railing along one line. kind: bars, lines, glass, solid."""
    m.part((u0 + u1) / 2, o, u1 - u0, .1, z, z + h)  # Nobody fits between the bars.
    if kind == 'solid':
        m.box(u0, u1, o - .06, o + .06, z, z + h - .06, paint, skip='d')
        m.box(u0 - .03, u1 + .03, o - .1, o + .1, z + h - .06, z + h, 'trim', .02)
        return
    if m.far:
        if kind == 'glass':
            m.box(u0, u1, o - .02, o + .02, z, z + h, 'glassblue', skip='dlrt')
        else:
            for k in (.4, .93):
                m.box(u0, u1, o - .02, o + .02, z + h * k, z + h * k + .07, paint, skip='lrtd')
        return
    m.box(u0, u1, o - .03, o + .03, z + h - .06, z + h, paint, skip='lrd' if m.lite else 'lr')
    if kind == 'glass':
        n = 1 if m.lite else max(1, round((u1 - u0) / 1.3))
        m.box(u0, u1, o - .012, o + .012, z + .05, z + h - .06, 'glassblue', skip='td')
        for i in range(n + 1):
            u = u0 + (u1 - u0) * i / n
            m.box(u - .025, u + .025, o - .03, o + .03, z, z + h - .06, paint, skip='tdlr' if m.lite else 'td')
    elif kind == 'lines':
        for k in range(1, 5):
            m.box(u0, u1, o - .012, o + .012, z + h * k * .19 - .012, z + h * k * .19 + .012, paint, skip='lr')
        for u in (u0 + .03, u1 - .03):
            m.box(u - .025, u + .025, o - .025, o + .025, z, z + h - .06, paint, skip='td')
    else:
        m.box(u0, u1, o - .02, o + .02, z + .07, z + .1, paint, skip='lr')
        n = max(2, round((u1 - u0) / (.25 if m.lite else .16)))
        for i in range(n + 1):
            u = u0 + (u1 - u0) * i / n
            m.box(u - .011, u + .011, o - .011, o + .011, z + (.1 if 0 < i < n else 0), z + h - .06, paint, skip='tdlr' if m.lite else 'td')


def balcony(m, u0, u1, z, out=1.1, rail='bars', paint='iron', slab='trim', plants=False, thick=.16):
    m.box(u0, u1, 0, out, z - thick, z, slab, 0 if m.lite else .03, 'b')
    m.spot(u0 + (u1 - u0) * .62, out - .42, z, 'balcony')
    o = out - .07
    railing(m, u0 + .05, u1 - .05, o, z, rail, paint)
    for u in (u0 + .07, u1 - .07):
        # The short sides. They look sideways, so turn them.
        with m.at(u, o, 0, 90 if u > (u0 + u1) / 2 else -90):
            side = 1 if u > (u0 + u1) / 2 else -1
            a, b = (.05, o) if side > 0 else (-o, -.05)
            railing(m, a, b, 0, z, rail, paint)
    if plants:
        for u in (u0 + .35, u1 - .35):
            pot(m, u, out - .35, z)


def pot(m, u, o, z, size=.32, color='green'):
    m.round(u, o, z, z + size, size * .38, 'pot', 8, r2=size * .5)
    m.plant(u, o, z + size, size * 1.9, size * 2, color)


def planter(m, u0, u1, o0, o1, z=0, h=.45, paint='brick', colors=('green', 'flower')):
    """A long box with plants."""
    m.box(u0, u1, o0, o1, z, z + h, paint, .02, 'd')
    m.floor(u0 + .07, u1 - .07, o0 + .07, o1 - .07, z + h + .004, 'soil')
    n = max(1, round((u1 - u0) / .7))
    for i in range(n):
        m.plant(u0 + (u1 - u0) * (i + .5) / n, (o0 + o1) / 2, z + h - .05, .85, .7, colors[i % len(colors)])


# ---- roofs ----
def parapet(m, u0, u1, o0, o1, z, h=.95, paint='wall', cap='trim', t=.16):
    """A low wall around a flat roof, with a cap, and the roof floor inside it."""
    m.floor(u0 + t, u1 - t, o0 + t, o1 - t, z + .02, 'roof')
    if min(u1 - u0, o1 - o0) > 2.8:
        m.spot(u0 + .5, o1 - .5, z + .02, 'flag')
        m.spot(u1 - (u1 - u0) * .3, o1 - t - .36, z + .02, 'roof')
    for a0, a1, b0, b1, inner in ((u0, u1, o1 - t, o1, 'b'), (u0, u1, o0, o0 + t, 'f'), (u0, u0 + t, o0 + t, o1 - t, 'r'), (u1 - t, u1, o0 + t, o1 - t, 'l')):
        long = inner in 'bf'
        m.box(a0, a1, b0, b1, z, z + h, paint, skip='td' + ('' if long else 'fb'))
        e = .05
        if long:
            m.box(a0 - e, a1 + e, b0 - e, b1 + e, z + h, z + h + .09, cap, .02)
        else:
            m.box(a0 - e, a1 + e, b0 + e, b1 - e, z + h, z + h + .09, cap, .02, 'fb')


def tank(m, u, o, z, paint='tank', r=.62):
    """A round water tank on a stand."""
    if not m.far:
        for a in (-.4, .4):
            m.box(u + a - .08, u + a + .08, o - .5, o + .5, z, z + .5, 'concrete', skip='td')
    m.box(u - .7, u + .7, o - .6, o + .6, z + .5, z + .6, 'concrete')
    sides = 10 if m.lite else 14
    m.round(u, o, z + .6, z + 1.65, r, paint, sides, top=False)
    if not m.far and not m.lite:
        for k in (.85, 1.1, 1.35):
            m.round(u, o, z + k, z + k + .05, r + .025, paint, 14, top=False)
    m.round(u, o, z + 1.65, z + 1.85, r, paint, sides, r2=r * .35, top=True)
    m.round(u, o, z + 1.85, z + 1.93, r * .33, paint, 10)


def solar(m, u, o, z):
    """A solar water heater: a sloping dark panel and a silver tank."""
    m.face([(u - .9, o + .7, z + .2), (u + .9, o + .7, z + .2), (u + .9, o - .5, z + 1.05), (u - .9, o - .5, z + 1.05)], 'panel', (0, .6, .8))
    m.face([(u - .9, o + .7, z + .17), (u + .9, o + .7, z + .17), (u + .9, o - .5, z + 1.02), (u - .9, o - .5, z + 1.02)], 'steel', (0, -.6, -.8))
    if m.far:
        return m.box(u - 1, u + 1, o - .85, o - .45, z + 1.0, z + 1.4, 'white metal')
    for i in range(1, 8, 3 if m.lite else 1):
        a = u - .9 + 1.8 * i / 8
        m.face([(a - .015, o + .7, z + .215), (a + .015, o + .7, z + .215), (a + .015, o - .5, z + 1.065), (a - .015, o - .5, z + 1.065)], 'steel', (0, .6, .8))
    m.stick((u - 1, o - .65, z + 1.2), (u + 1, o - .65, z + 1.2), .23, 'white metal', 10)
    for s in (-1, 1):
        for q in range(10):
            a0, a1 = q / 10 * math.tau, (q + 1) / 10 * math.tau
            m.face([(u + s, o - .65, z + 1.2), (u + s, o - .65 + math.cos(a0) * .23, z + 1.2 + math.sin(a0) * .23), (u + s, o - .65 + math.cos(a1) * .23, z + 1.2 + math.sin(a1) * .23)], 'white metal', (s, 0, 0))
        m.stick((u + s * .75, o - .6, z), (u + s * .75, o - .6, z + 1.05), .025, 'steel')
        m.stick((u + s * .75, o + .66, z), (u + s * .75, o + .66, z + .22), .025, 'steel')


def roofroom(m, u0, u1, o0, o1, z, h=2.5, paint='wall'):
    """The room at the top of the stairs, with a door."""
    with m.at((u0 + u1) / 2, o1, z):
        wall(m, u1 - u0, 0, h, [(-.42, .42, 0, 2.05, {'kind': 'door'})], paint)
    for a, b, w, turn in ((u1, (o0 + o1) / 2, o1 - o0, 90), ((u0 + u1) / 2, o0, u1 - u0, 180), (u0, (o0 + o1) / 2, o1 - o0, -90)):
        with m.at(a, b, z, turn):
            wall(m, w, 0, h, [(-.35, .35, 1.4, 2.0, {'kind': 'vent', 'sill': False})] if turn == 90 else [], paint)
    m.box(u0 - .25, u1 + .25, o0 - .25, o1 + .25, z + h, z + h + .13, 'trim', .03)


def tiled(m, u0, u1, o0, o1, z, h, over=.45, paint='rooftile', gable=False):
    """A sloping tiled roof. The long way is left to right."""
    a0, a1, b0, b1 = u0 - over, u1 + over, o0 - over, o1 + over
    half = (b1 - b0) / 2
    run = 0 if gable else half * .8
    c = (b0 + b1) / 2
    r0, r1 = a0 + run, a1 - run
    m.face([(a0, b1, z), (a1, b1, z), (r1, c, z + h), (r0, c, z + h)], paint, (0, h, half))
    m.face([(a0, b0, z), (a1, b0, z), (r1, c, z + h), (r0, c, z + h)], paint, (0, -h, half))
    if gable:
        for u, s in ((u0, -1), (u1, 1)):
            m.face([(u, o0, z + h * over / half), (u, o1, z + h * over / half), (u, c, z + h)], 'wall', (s, 0, 0))
    else:
        m.face([(a0, b0, z), (a0, b1, z), (r0, c, z + h)], paint, (-h, 0, run))
        m.face([(a1, b0, z), (a1, b1, z), (r1, c, z + h)], paint, (h, 0, run))
    m.floor(a0, a1, b0, b1, z - .1, 'palewood', -1)
    for p, q in (((a0, b1), (a1, b1)), ((a1, b1), (a1, b0)), ((a1, b0), (a0, b0)), ((a0, b0), (a0, b1))):  # The board along the edge
        n = (q[1] - p[1], p[0] - q[0], 0)
        n = (-n[0], -n[1], 0)
        m.face([(*p, z - .1), (*q, z - .1), (*q, z), (*p, z)], 'darkwood', n)
    if not m.far:
        m.stick((r0, c, z + h), (r1, c, z + h), .11, paint, 6)
        if not gable:
            for r, a in ((r0, a0), (r1, a1)):
                for b in (b0, b1):
                    m.stick((a, b, z + .02), (r, c, z + h), .09, paint, 6)


# ---- shops ----
GOODS = [0xc8553d, 0xe0a83c, 0x5f8f6a, 0x4f7ea8, 0xe9dcc6, 0xb0607a, 0xd9cfc0, 0x8a5a38]


def shopbay(m, u0, u1, h=2.75, deep=1.7, back='inside', trade='any', closed=0.0, counter=True):
    """An open shop: a lit room behind the wall, shelves with goods, a counter and a rolled-up shutter."""
    w = u1 - u0
    c = (u0 + u1) / 2
    if m.far:
        reveal(m, u0, u1, 0, h, .7, 'inside', False)
        m.panel(u0, u1, 0, h, -.7, 'inside')
        m.panel(u0 + .1, u1 - .1, .5, h - .7, -.68, tinted('inside', 0x9a7458))
        if counter:
            m.box(u0 + w * .25, u1 - .15, -.5, -.05, 0, .95, 'accentwood', skip='bd')
        m.shop(u0 + w * .15, -.45, w, trade)
        return
    reveal(m, u0, u1, 0, h, deep, back, False)
    m.panel(u0, u1, 0, h, -deep, back)
    m.floor(u0, u1, -deep, 0, .02, 'floor')
    # Shelves along the back wall, full of boxes and jars.
    for k in range(3):
        z = .55 + k * .62
        m.box(u0 + .12, u1 - .12, -deep, -deep + .34, z, z + .04, 'palewood', skip='blr')
        a = u0 + .16
        while a < u1 - .35:
            b = min(a + m.random.uniform(.18, .42) * (1.7 if m.lite else 1), u1 - .14)
            tall = m.random.uniform(.2, .46)
            m.box(a, b - .03, -deep + .04, -deep + .3, z + .04, z + .04 + tall, tinted('inside', m.random.choice(GOODS)), skip='bd')
            a = b
    if counter:
        m.box(u0 + w * .3, u1 - .12, -.62, -.12, .02, .92, 'accentwood', .02, 'd')
        m.box(u0 + w * .3 - .05, u1 - .08, -.68, -.06, .92, .98, 'slab', .02)
        for i in range(max(1, int(w / 1.4))):  # Jars on the counter
            m.round(u0 + w * .42 + i * .5, -.4, .98, 1.24, .1, tinted('inside', GOODS[(i * 3 + 1) % 8]), 8)
    m.box(u0 + .3, u1 - .3, -.9, -.78, h - .1, h - .05, 'lamp', skip='t')
    m.stick((u0, -.16, h - .16), (u1, -.16, h - .16), .15, 'shutter', 8)
    m.shop(u0 + w * .16, -.4, w, trade)


def shutterdoor(m, u0, u1, h=2.75, paint='accentshutter'):
    """A shop that is closed."""
    if m.far:
        return m.panel(u0, u1, 0, h, 0, paint)
    reveal(m, u0, u1, 0, h, .15, 'trim', False)
    m.panel(u0, u1, .06, h, -.13, paint)
    m.box(u0, u1, -.13, -.06, .02, .12, 'steel', skip='bd')
    m.box(u0, u1, -.13, .06, h - .3, h, 'steel', .02, 'b')


def signboard(m, u0, u1, z0, z1, o=.0, kind='name', thick=.12, frame='darkframe'):
    """A framed board. The game writes the words."""
    if m.far:
        m.box(u0, u1, o, o + thick, z0, z1, 'accent', skip='b')
    else:
        m.box(u0, u1, o, o + thick, z0, z1, frame, .02, 'b')
    m.sign((u0 + u1) / 2, (z0 + z1) / 2, o + thick + .012, u1 - u0 - .1, z1 - z0 - .1, kind)


def awning(m, u0, u1, z, out=1.2, drop=.45, paint='cloth', stripes=True):
    """Striped cloth on a frame."""
    n = max(3, round((u1 - u0) / .42)) if stripes and not m.far else 1
    slope = (0, drop, out)
    for i in range(n):
        a, b = u0 + (u1 - u0) * i / n, u0 + (u1 - u0) * (i + 1) / n
        c = 'cream' if i % 2 else paint
        m.face([(a, 0, z), (b, 0, z), (b, out, z - drop), (a, out, z - drop)], c, slope)
        m.face([(a, 0, z - .02), (b, 0, z - .02), (b, out, z - drop - .02), (a, out, z - drop - .02)], c, tuple(-t for t in slope))
        m.face([(a, out, z - drop), (b, out, z - drop), (b, out, z - drop - .2), (a, out, z - drop - .2)], c, (0, 1, 0))
        m.face([(a, out - .01, z - drop), (b, out - .01, z - drop), (b, out - .01, z - drop - .2), (a, out - .01, z - drop - .2)], c, (0, -1, 0))
    if not m.far:
        for u in (u0 + .04, u1 - .04):
            m.stick((u, 0, z - drop - .1), (u, out - .03, z - drop - .05), .018, 'steel')


def canopy(m, u0, u1, z, out=1.6, paint='trim', thick=.2):
    """A flat concrete porch roof."""
    m.box(u0, u1, 0, out, z, z + thick, paint, .03, 'b')
    if not m.far:
        m.box(u0 + .25, u1 - .25, .3, out - .3, z - .015, z, 'lamp', skip='t')


# ---- ground and walls outside ----
def steps(m, u0, u1, count, o=0, rise=.15, tread=.3, paint='stone'):
    """Steps that go up towards the wall. The top one is a landing against the wall."""
    for i in range(count):
        # Each step is a box in front of the higher one, so no faces share a place.
        z = rise * (i + 1)
        far_edge = o + tread * (count - i)
        m.box(u0, u1, o if i == count - 1 else far_edge - tread, far_edge, 0, z, paint, .015, 'bd' if i == count - 1 else 'bd')


def stairs(m, u0, o0, w, rise, paint='slab', rail='iron'):
    """An outside staircase along the wall, from left (down) to right (up)."""
    n = round(rise / .18)
    run = .27
    if m.far:
        m.face([(u0, o0 + w, 0), (u0 + n * run, o0 + w, 0), (u0 + n * run, o0 + w, rise)], paint, (0, 1, 0))
        m.face([(u0, o0, 0), (u0, o0 + w, 0), (u0 + n * run, o0 + w, rise), (u0 + n * run, o0, rise)], paint, (-1, 0, 1))
        return n * run
    for i in range(n):
        a, z = u0 + i * run, rise * (i + 1) / n
        m.floor(a, a + run, o0, o0 + w, z, 'floor')
        m.face([(a, o0, z - rise / n), (a, o0 + w, z - rise / n), (a, o0 + w, z), (a, o0, z)], paint, (-1, 0, 0))
        low = max(0, z - .42)
        m.face([(a, o0 + w, low), (a + run, o0 + w, low + (rise / n if low > 0 else 0)), (a + run, o0 + w, z), (a, o0 + w, z)], paint, (0, 1, 0))
    e = n * run
    m.face([(u0 + .3, o0, 0), (u0 + e, o0, rise - .42), (u0 + e, o0 + w, rise - .42), (u0 + .3, o0 + w, 0)], paint, (1, 0, -1))
    m.stick((u0 + .1, o0 + w - .05, 1.0), (u0 + e, o0 + w - .05, rise + .9), .03, rail)
    for i in range(0, n + 1, 3):
        a = u0 + .1 + (e - .1) * i / n
        z = rise * i / n
        m.stick((a, o0 + w - .05, max(0, z - .02)), (a, o0 + w - .05, z + .95), .016, rail)
    return e


def compound(m, u0, u1, o, h=1.35, gate=None, paint='wall', side_to=None, bars=False):
    """A wall in front of a house with a gate. gate = (from, to). side_to = how far back the side walls go."""
    t = .15
    parts = [(u0, u1)] if not gate else [(u0, gate[0]), (gate[1], u1)]
    base = h * .55 if bars else h
    for a, b in parts:
        if b - a < .2:
            continue
        m.box(a, b, o - t, o, 0, base, paint, skip='d')
        m.box(a - .01, b + .01, o - t - .04, o + .04, base, base + .08, 'trim', .02)
        if bars:
            railing(m, a + .05, b - .05, o - t / 2, base + .08, 'lines', 'iron', h - base)
        m.solid(a, b, o - t, o, h)
    if side_to is not None:
        for u, s in ((u0, 1), (u1 - t, -1)):
            m.box(u, u + t, side_to, o - t, 0, h, paint, skip='dfb')
            m.box(u - .04, u + t + .04, side_to, o - t - .04, h, h + .08, 'trim', .02, 'fb')
            m.solid(u, u + t, side_to, o - t, h)
    if gate:
        g0, g1 = gate
        for u in (g0 - .17, g1 + .17):
            m.box(u - .2, u + .2, o - .32, o + .08, 0, h + .35, 'trim', .03, 'd')
            m.box(u - .25, u + .25, o - .37, o + .13, h + .35, h + .43, paint, .02)
            m.round(u, o - .12, h + .43, h + .66, .1, 'lamp', 8)
        gate_leaf(m, g0 + .04, (g0 + g1) / 2 - .02, o - .12, h)
        gate_leaf(m, (g0 + g1) / 2 + .02, g1 - .04, o - .12, h)
        m.solid(g0, g1, o - .2, o, h)


def gate_leaf(m, u0, u1, o, h):
    """Half of a steel gate: a frame, bars, and a solid lower part."""
    m.box(u0 + .01, u1 - .01, o - .015, o + .015, .12, h * .5 + .01, 'accentmetal')
    if m.far:
        return m.box(u0, u1, o - .02, o + .02, h * .9, h, 'accentmetal')
    for z in (.1, h * .5, h - .05):
        m.box(u0, u1, o - .03, o + .03, z, z + .05, 'accentmetal')
    n = max(3, round((u1 - u0) / (.24 if m.lite else .16)))
    for i in range(n + 1):
        u = u0 + .015 + (u1 - u0 - .03) * i / n
        m.box(u - .012, u + .012, o - .012, o + .012, h * .5 + .05, h - .05, 'accentmetal', skip='td')


def ground(m, u0, u1, o0, o1, paint='path', z=.03):
    m.floor(u0, u1, o0, o1, z, paint)


# ---- small things on walls ----
def aircon(m, u, z):
    """The outside box of an air conditioner."""
    if m.far and m.lite:
        return
    if m.far:
        return m.box(u - .42, u + .42, .05, .38, z, z + .6, 'offwhite', skip='bd')
    m.box(u - .42, u + .42, .05, .38, z, z + .6, 'offwhite', skip='b')
    n = 7 if m.lite else 10
    for k in range(n):
        a0, a1 = k / n * math.tau, (k + 1) / n * math.tau
        m.face([(u - .1, .386, z + .3), (u - .1 + math.cos(a0) * .23, .386, z + .3 + math.sin(a0) * .23), (u - .1 + math.cos(a1) * .23, .386, z + .3 + math.sin(a1) * .23)], 'iron', (0, 1, 0))
    for s in () if m.lite else (-.3, .3):
        m.box(u + s - .02, u + s + .02, 0, .36, z - .05, z, 'iron', skip='b')


def pipe(m, u, z0, z1, out=.09, r=.05):
    """A rain pipe with clamps."""
    if m.far:
        return
    m.stick((u, out, z0), (u, out, z1), r, 'pipe', 6)
    for i in range(0 if m.lite else int((z1 - z0) / 1.6)):
        m.box(u - .075, u + .075, 0, out + .06, z0 + .8 + i * 1.6, z0 + .85 + i * 1.6, 'pipe', skip='b')


def walllamp(m, u, z):
    m.box(u - .06, u + .06, 0, .1, z, z + .2, 'iron', skip='b')
    m.box(u - .08, u + .08, .1, .26, z + .02, z + .24, 'lamp', .02)


def column(m, u, o, z0, z1, r=.16, paint='trim', square=True):
    if square:
        m.box(u - r, u + r, o - r, o + r, z0, z1, paint, .025, 'td')
        for a, b in ((z0, z0 + .12), (z1 - .12, z1)):
            m.box(u - r - .04, u + r + .04, o - r - .04, o + r + .04, a, b, paint, .015)
    else:
        m.round(u, o, z0, z1, r, paint, 12, top=False)
        for a, b in ((z0, z0 + .14), (z1 - .14, z1)):
            m.box(u - r - .06, u + r + .06, o - r - .06, o + r + .06, a, b, paint, .02)


def band(m, u0, u1, z, h=.18, out=.08, paint='trim'):
    """A ledge that runs along the wall."""
    m.box(u0, u1, 0, out, z, z + h, paint, .02, 'b')


def table(m, u, o, z=0, h=.74, r=.38, chairs=2, paint='palewood', turn=0):
    m.round(u, o, z + h - .04, z + h, r, paint, 12, bottom=True)
    m.round(u, o, z, z + h - .04, .035, 'iron', 6, top=False)
    m.round(u, o, z, z + .03, .2, 'iron', 8)
    m.solid(u - r, u + r, o - r, o + r, 1)
    for i in range(chairs):
        a = math.radians(turn) + math.tau * i / chairs
        with m.at(u + math.cos(a) * (r + .32), o + math.sin(a) * (r + .32), z, math.degrees(a) - 90):
            chair(m)


def chair(m):
    if m.far:
        return m.box(-.2, .2, -.2, .2, .4, .46, 'accentwood')
    m.box(-.2, .2, -.2, .2, .42, .46, 'accentwood', .01)
    m.box(-.2, .2, .17, .2, .62, .86, 'accentwood', .01)
    for a in (-.17, .17):
        m.stick((a, .18, 0), (a, .19, .86), .014, 'iron', 3)
        m.stick((a, -.17, 0), (a, -.17, .42), .014, 'iron', 3)


# ---- whole masses ----
def block(m, u0, u1, o0, o1, z, height, front=(), right=(), back=(), left=(), paint='wall', cuts=()):
    """Four walls with their openings. Each side is a list of (middle, width, from, to, style), measured along that side."""
    sides = ((0, (u0 + u1) / 2, o1, u1 - u0, front), (90, u1, (o0 + o1) / 2, o1 - o0, right), (180, (u0 + u1) / 2, o0, u1 - u0, back), (-90, u0, (o0 + o1) / 2, o1 - o0, left))
    for turn, u, o, w, holes in sides:
        if holes is None:
            continue
        with m.at(u, o, z, turn):
            wall(m, w, 0, height, [(a - b / 2, a + b / 2, c, d, s) for a, b, c, d, s in holes], paint, cuts)


def rows(floors, make, height=FLOOR):
    """The same openings on several floors. make(floor) gives (middle, width, from, to, style) with heights inside that floor."""
    return [(u, w, i * height + a, i * height + b, s) for i in floors for u, w, a, b, s in make(i)]
