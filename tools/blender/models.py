"""Stage 2: the building kit. Every model fits inside its plot (w wide, d deep), with the middle of the plot at 0, 0."""
from parts import *  # noqa: F403
from shapes import tinted

ALL = []


def model(name, title, w, d, floors, looks, set='building', **more):
    """looks: four versions, each with a colour for the walls, the trim and the accents."""
    def keep(make):
        ALL.append({'name': name, 'title': title, 'w': w, 'd': d, 'floors': floors, 'looks': looks, 'set': set, 'make': make, **more})
        return make
    return keep


CASE = {'kind': 'case', 'frame': 'wood', 'shade': 'trim'}
CASEW = {'kind': 'case', 'frame': 'frame', 'shade': 'trim'}
SLIDE = {'kind': 'slide', 'frame': 'darkframe'}
SLIDEW = {'kind': 'slide', 'frame': 'frame'}
TALL = {'kind': 'tall', 'frame': 'darkframe', 'sill': False}
VENT = {'kind': 'vent', 'frame': 'frame'}
STRIP = {'kind': 'strip', 'frame': 'darkframe', 'sill': False}
DOOR, GLASSDOOR, OPEN = {'kind': 'door'}, {'kind': 'glassdoor', 'frame': 'darkframe'}, {'kind': 'open'}


# ---- 1-3. independent houses ----
@model('house-modern', 'Modern house', 10.2, 11.2, 3, [(0xf0e6d4, 0xb9a88f, 0x9a5f36), (0xdcc3a0, 0x7d6f63, 0x5b4a40), (0xb9cbc4, 0xf2eee6, 0x3f5a5a), (0xe8c9a8, 0xb5644a, 0x6b4a34)])
def house_modern(m):
    # The house stands back behind a wall with a car gate. Upper floors reach out over the parking place.
    f, o1, o0 = FLOOR, 2.2, -5.3
    ground(m, -5, 5, o1 - .02, 5.3, 'floor')
    block(m, -4.6, 4.6, o0, o1, 0, f,
          front=[(-2.9, 1.2, 0, 2.3, DOOR), (1.4, 2.4, .8, 2.35, SLIDE)],
          right=[(-1.8, 1.4, .9, 2.3, SLIDE), (1.6, .7, 1.6, 2.2, VENT)], back=[(-2, 1.4, .9, 2.3, SLIDE), (2, 1, 0, 2.1, DOOR)], left=[(1.6, 1.4, .9, 2.3, SLIDE)])
    steps(m, -3.7, -2.1, 2, o1)
    front = 3.4
    # First and second floor
    m.box(-4.6, 4.6, o1, front, f - .22, f, 'trim', .03, 'b')
    side = lambda i: [(-2.3, 1.4, .9, 2.3, SLIDE), (.9, 1.4, .9, 2.3, SLIDE)]  # noqa: E731
    block(m, -4.6, .6, o0, front, f, 2 * f, front=rows((0, 1), lambda i: [(-.9, 2.2, .75, 2.4, {**SLIDE, 'arch': 'accentwood'}), (1.5, .55, .75, 2.4, {**SLIDE, 'kind': 'strip'})]),
          right=None, back=rows((0, 1), lambda i: [(-.8, 1.4, .9, 2.3, SLIDE), (1.5, .7, 1.6, 2.2, VENT)]), left=rows((0, 1), side))
    back = 1.3
    block(m, .6, 4.6, o0, back, f, 2 * f, front=rows((0, 1), lambda i: [(-.1, 2.6, .02, 2.4, TALL)]), right=rows((0, 1), side), back=rows((0, 1), lambda i: [(0, 1.4, .9, 2.3, SLIDE)]), left=None)
    with m.at(.6, (back + front) / 2, f, 90):  # The side of the bedroom, seen from the balcony
        wall(m, front - back, 0, 2 * f, [])
    # Timber screen beside the balconies, and the balconies between
    for i in (0, 1):
        z = f * (1 + i)
        if i:
            m.box(.6, 4.6, back, front, z - .18, z, 'trim', .02, 'bl')
        railing(m, .62, 4.55, front - .06, z, 'glass', 'steel')
        m.spot(2.4 + i * .9, front - .5, z, 'balcony')
        with m.at(4.54, (back + front) / 2, 0, 90):
            railing(m, -(front - back) / 2 + .02, (front - back) / 2 - .1, 0, z, 'glass', 'steel')
        pot(m, 4.15, front - .45, z, .36)
        pot(m, 1.05, front - .45, z, .36, 'flower')
    n = 3 if m.far else 9
    for i in range(n):
        u = 3.5 + i * (1.0 / n)
        m.box(u, u + .5 / n, front - .22, front - .14, f + 1.02, 3 * f - .02, 'accentwood', skip='td')
    top = 3 * f
    m.box(.5, 4.68, back - .1, front + .02, top - .02, top + .2, 'trim', .03)
    parapet(m, -4.6, .6, o0, front, top, .85)
    parapet(m, .6, 4.6, o0, back - .1, top + .0, .85)
    roofroom(m, -4.0, -1.4, -4.6, -1.8, top + .02, 2.45)
    tank(m, 2.9, -4.0, top + .02)
    solar(m, 2.6, -1.4, top + .02)
    with m.at(4.6, (o0 + o1) / 2, 0, 90):
        aircon(m, 2.6, f + 1.2)
        aircon(m, 2.6, 2 * f + 1.2)
        pipe(m, -3.4, 0, top)
    with m.at(0, o0, 0, 180):
        pipe(m, 0, 0, top)
    with m.at(0, o1):
        walllamp(m, -1.95, 1.9)
    column(m, 4.35, front - .25, .03, f - .22, .14)
    compound(m, -5, 5, 5.42, 1.4, (.6, 4.2), side_to=o1 - 2.5)
    planter(m, -4.7, -4.1, 2.5, 5.0, .03, .3, 'trim')
    planter(m, -1.7, .1, 4.55, 5.1, .03, .3, 'trim')
    m.solid(-4.6, 4.6, o0, o1)


# ---- 9-11. shop rows ----
def shoprow(m, count, floors, w, back=-5.3):
    f0, f = 4.0, 3.1
    m.lite = count > 3
    bay = w / count
    front, upper = 3.9, 4.4
    m.floor(-w / 2, w / 2, front - 2, 5.45, .1, 'floor')
    m.box(-w / 2, w / 2, front, 5.45, 0, .1, 'stone', .01, 'bdt')
    holes = []
    for i in range(count):
        c = -w / 2 + bay * (i + .5)
        holes.append((c, bay - .7, .1, 2.85, OPEN))
    block(m, -w / 2, w / 2, back, front, 0, f0, front=holes, right=[], left=[], back=[(-w / 4, 1, 0, 2.1, DOOR), (w / 4, 1.1, 1, 2.2, CASEW)])
    closed = m.random.randrange(count) if count > 2 else -1
    for i in range(count):
        c = -w / 2 + bay * (i + .5)
        a, b = c - bay / 2 + .35, c + bay / 2 - .35
        with m.at(0, front, .1):
            if i == closed:
                shutterdoor(m, a, b)
                m.shop(c, .2, bay, 'closed')
            else:
                shopbay(m, a, b)
        with m.at(0, front):
            signboard(m, c - bay / 2 + .12, c + bay / 2 - .12, 2.95, 3.75 if floors > 1 else 3.55, .5, 'shop')
            if i != closed and (i + count) % 2 == 0:
                awning(m, a - .2, b + .2, 2.9, 1.25)
    for i in range(count + 1):  # Pilasters between the shops
        u = min(max(-w / 2 + bay * i, -w / 2 + .15), w / 2 - .15)
        m.box(u - .15, u + .15, front, front + .1, .1, f0 - .1, 'trim', .02, 'bd')
    # Homes above, reaching out over the footpath a little
    m.box(-w / 2, w / 2, front, upper, f0 - .16, f0, 'trim', .02, 'b')
    n = max(2, round(w / 3.4))
    step = w / n
    def windows(i):
        out = []
        for k in range(n):
            c = -w / 2 + step * (k + .5)
            out.append((c, 1.5, .03, 2.3, {**TALL, 'frame': 'wood'}) if (k + i) % 2 == 0 else (c, 1.7, .85, 2.25, CASEW))
        return out
    side = lambda i: [(-2, 1.3, .9, 2.25, {**CASEW, 'shade': None}), (1.4, .7, 1.5, 2.25, VENT)]  # noqa: E731
    if upper - back < 5.5:
        side = lambda i: [(0, 1.2, .9, 2.25, {**CASEW, 'shade': None})]  # noqa: E731
    height = (floors - 1) * f
    up = range(floors - 1)
    block(m, -w / 2, w / 2, back, upper, f0, height, front=rows(up, windows, f), right=rows(up, side, f), left=rows(up, side, f),
          back=rows(up, lambda i: [(-w / 2 + step * (k + .5), 1.3, .9, 2.25, CASEW) for k in range(n)], f))
    for i in up:
        z = f0 + i * f
        with m.at(0, upper):
            for k in range(n):
                c = -w / 2 + step * (k + .5)
                if (k + i) % 2 == 0:
                    balcony(m, c - min(1.35, step / 2 - .1), c + min(1.35, step / 2 - .1), z, .95, 'bars', plants=(k + i) % 4 == 0)
                    shade(m, c - 1.2, c + 1.2, z + 2.36, out=.6)
                elif not m.far:
                    aircon(m, c + min(1.3, step / 2 - .45), z + .1)
            if i:
                band(m, -w / 2, w / 2, z - .12, .14, .05)
    top = f0 + height
    parapet(m, -w / 2, w / 2, back, upper, top, .9)
    roofroom(m, -w / 2 + .8, -w / 2 + 3.4, back + .6, back + 3.4, top + .02, 2.3)
    tank(m, w / 2 - 1.4, back + 1.4, top + .02)
    if w > 9:
        tank(m, w / 2 - 3.2, back + 1.4, top + .02, 'whitetank')
        solar(m, 0.6, -1.2, top + .02)
    with m.at(0, back, 0, 180):
        for u in (-w / 2 + .4, 0.6):
            pipe(m, u, 0, top)
    m.solid(-w / 2, w / 2, back, front)


SHOPLOOKS = [(0xe9d6b3, 0xf4ecdc, 0x9c3f2e), (0xd9a184, 0xf3e6cf, 0x2f6a5c), (0xb9c9bd, 0xf1ece0, 0x8a4a2f), (0xe6c078, 0xf6efe0, 0x35557a)]


@model('shops-3', 'Three shops, two floors of homes above', 13.2, 11.6, 3, SHOPLOOKS)
def shops_3(m):
    shoprow(m, 3, 3, 13)


# ---- 4-6. apartments ----
@model('flats-5', 'Apartments, 5 floors', 15.6, 13.4, 5, [(0xf0e2c8, 0xb8644a, 0x4a4f55), (0xdbe0dd, 0x5f8290, 0x3d4348), (0xe5c39a, 0x8b6f5a, 0x3f4a44), (0xc9d3bd, 0xc09a5a, 0x47505a)])
def flats_5(m):
    apartments(m, 15, 13, 5)


def apartments(m, w, d, floors):
    m.lite = True
    f = 3.1
    hw, back, front = w / 2 - .3, -d / 2 + .3, d / 2 - 3.1
    ground(m, -w / 2, w / 2, front, d / 2 - .1, 'floor')
    # Open parking below on pillars, with a glass entrance in the middle.
    h0 = 2.9
    inner = front - 3.2
    block(m, -hw, hw, back, inner, 0, h0, front=[(0, 2.4, 0, 2.4, GLASSDOOR), (-hw * .62, 1.6, 1.5, 2.2, VENT), (hw * .62, 1.6, 1.5, 2.2, VENT)], right=[(1, 1.4, 1.4, 2.2, VENT)], left=[(-1, 1.4, 1.4, 2.2, VENT)], back=[(-2, 1.2, 0, 2.1, DOOR), (3, 1.4, 1.4, 2.2, VENT)])
    m.floor(-hw, hw, inner, front, .05, 'darkfloor')
    m.floor(-hw, hw, inner, front, h0, 'white', -1)
    for u in (-hw + .25, -hw * .45, hw * .45, hw - .25):
        column(m, u, front - .25, .05, h0, .2, 'trim')
        m.solid(u - .22, u + .22, front - .47, front - .03)
    if not m.far:
        for u in (-hw * .7, 0, hw * .7):
            m.box(u - .6, u + .6, inner + 1.4, inner + 1.5, h0 - .06, h0 - .01, 'lamp', skip='t')
    z0 = h0 + .25
    m.box(-hw, hw, back, front, h0 + .001, z0, 'trim', skip='td')
    # Two wings with balconies, and a set-back middle with the stairs.
    mid = 1.5
    deep = 1.2
    up = range(floors - 1)
    height = f * (floors - 1)
    wing = hw - mid
    def fronts(sign):
        return lambda i: [(-sign * wing * .2, min(2.6, wing * .5), .03, 2.35, TALL), (sign * wing * .33, 1.1, .85, 2.35, SLIDEW)]
    sides = lambda i: [(-d * .22, 1.5, .85, 2.35, SLIDEW), (.2, .7, 1.5, 2.35, VENT), (d * .2, 1.5, .85, 2.35, SLIDEW)]  # noqa: E731
    for sign in (-1, 1):
        a, b = (mid, hw) if sign > 0 else (-hw, -mid)
        block(m, a, b, back, front, z0, height, front=rows(up, fronts(sign), f), right=rows(up, sides, f) if sign > 0 else None, left=rows(up, sides, f) if sign < 0 else None,
              back=rows(up, lambda i: [(-wing * .22, 1.4, .85, 2.35, SLIDEW), (wing * .25, .7, 1.5, 2.35, VENT)], f))
        with m.at(a if sign > 0 else b, front - deep / 2, z0, -90 if sign > 0 else 90):
            wall(m, deep, 0, height, [], 'trim')
    with m.at(0, front - deep, z0):
        wall(m, mid * 2, 0, height, [(-.9, .9, i * f + .5, i * f + 2.5, {'kind': 'strip', 'frame': 'darkframe'}) for i in up], 'trim')
    with m.at(0, back, z0, 180):
        wall(m, mid * 2, 0, height, [(-.6, .6, i * f + 1.2, i * f + 2.2, VENT) for i in up])
    kind = 'glass' if floors > 4 else 'bars'
    with m.at(0, front):
        for sign in (-1, 1):
            c = (mid + wing / 2) * sign - sign * wing * .2
            bw = min(3.1, wing * .62)
            for i in up:
                balcony(m, c - bw / 2, c + bw / 2, z0 + i * f, 1.35, kind, 'accentmetal', plants=(i + (sign > 0)) % 3 == 0)
                if not m.far and (i + sign) % 2 == 0:
                    aircon(m, sign * (hw - .55), z0 + i * f + .1)
            m.box(sign * hw - (.35 if sign > 0 else 0), sign * hw + (.35 if sign < 0 else 0), 0, .14, z0, z0 + height, 'accent', .02, 'bd')
    with m.at(hw, 0, 0, 90):
        for i in list(up)[1::2]:
            aircon(m, 1.4, z0 + i * f + 1.2)
        pipe(m, .4 - front, 0, z0 + height)
    with m.at(-hw, 0, 0, -90):
        pipe(m, front - .4, 0, z0 + height)
        for i in list(up)[::2]:
            aircon(m, -1.4, z0 + i * f + 1.2)
    with m.at(0, back, 0, 180):
        for u in (-mid - .3, mid + .3):
            pipe(m, u, 0, z0 + height)
    top = z0 + height
    for a, b in ((-hw, -mid), (mid, hw)):
        parapet(m, a, b, back, front, top, 1.0, 'wall')
    parapet(m, -mid, mid, back, front - deep, top + .001, 1.0, 'trim')
    roofroom(m, -mid + .1, mid - .1, back + 2, back + 5, top + .05, 2.6)
    m.box(-mid - .1, mid + .1, front - deep - .3, front - deep + .3, top + 1.15, top + 1.6, 'accent', .03)
    for s in (-1, 1):
        tank(m, s * (hw - 1.6), back + 1.6, top + .02)
        solar(m, s * (hw - 1.6), back + 4.6, top + .02)
    # Name, wall and gate
    with m.at(0, inner):
        m.box(-1.9, 1.9, 0, .9, 2.45, 2.62, 'accent', .02, 'b')
    e = d / 2 - .1
    compound(m, -w / 2, w / 2, e, 1.4, (-w * .16, w * .16), side_to=back + 2, bars=True)
    with m.at(0, e):
        signboard(m, w * .16 + .6, w * .16 + 3.4, .72, 1.42, .02)
    for s in (-1, 1):
        planter(m, s * w * .34 - w * .13, s * w * .34 + w * .13, front + .5, front + 1.1, .03, .35, 'brick')
    m.solid(-hw, hw, back, inner)


@model('flats-3', 'Apartments, 3 floors', 12.4, 12, 3, [(0xe9c79c, 0xf4ecdc, 0x8c4a34), (0xc4d4cc, 0xf4f0e6, 0x3f6470), (0xe8a98a, 0xf6ead6, 0x5a4038), (0xefe2c4, 0xa8b08a, 0x4d5a44)])
def flats_3(m):
    apartments(m, 11.9, 11.6, 3)
    m.lite = False


@model('flats-9', 'Apartments, 9 floors', 19, 16, 9, [(0xf1e8d8, 0xc27a4e, 0x4b5560), (0xdde3e2, 0x5d8494, 0x39424a), (0xe9d0ab, 0x7f8f72, 0x4a4a42), (0xe6dcd2, 0xa65a4c, 0x494f58)])
def flats_9(m):
    # A tower: a tall core with the lifts, two wings, and balconies stacked at the corners.
    m.lite = m.ultra = True
    f, h0, n = 3.05, 3.6, 8
    hw, back, front = 8.4, -7.4, 4.0
    ground(m, -9.3, 9.3, front, 7.8, 'floor')
    block(m, -hw, hw, back, front - 1.4, 0, h0, front=[(0, 5, 0, 2.9, GLASSDOOR), (-5.8, 3, .9, 2.8, SLIDE), (5.8, 3, .9, 2.8, SLIDE)], right=[(-1, 3, .9, 2.6, SLIDE)], left=[(1, 3, .9, 2.6, SLIDE)], back=[(-3, 1.6, 0, 2.2, DOOR), (3, 2, 1, 2.4, SLIDE)])
    m.floor(-hw, hw, front - 1.4, front, h0, 'white', -1)
    for u in (-hw + .3, -3, 3, hw - .3):
        column(m, u, front - .3, .03, h0, .26, 'trim')
        m.solid(u - .3, u + .3, front - .6, front)
    H = n * f
    top = h0 + H
    up = range(n)
    big = lambda i: [(-1.6, 2.6, .02, 2.4, TALL), (1.45, 1.3, .85, 2.35, SLIDEW)]  # noqa: E731
    small = lambda i: [(1.6, 2.6, .02, 2.4, TALL), (-1.45, 1.3, .85, 2.35, SLIDEW)]  # noqa: E731
    sides = lambda i: [(-3.2, 1.6, .85, 2.35, SLIDEW), (.2, .8, 1.4, 2.35, VENT), (3.2, 1.6, .85, 2.35, SLIDEW)]  # noqa: E731
    for s in (-1, 1):
        a, b = (2.6, hw) if s > 0 else (-hw, -2.6)
        block(m, a, b, back, front, h0, H, front=rows(up, small if s > 0 else big, f), right=rows(up, sides, f) if s > 0 else [], left=rows(up, sides, f) if s < 0 else [], back=rows(up, lambda i: [(-1.4, 1.5, .85, 2.35, SLIDEW), (1.5, 1.5, .85, 2.35, SLIDEW)], f))
        with m.at(0, front, h0):
            for i in up:
                c = s * 7.05
                balcony(m, c - 1.3, c + 1.3, i * f, 1.3, 'glass' if i % 2 else 'solid', 'accentmetal' if i % 2 else 'trim', plants=i in (1, 4))
        parapet(m, a, b, back, front, top, 1.1)
    m.box(-2.6, 2.6, back + .6, front + .5, h0, top + 2.6, 'trim', .05, 'd')  # The core, higher than the rest
    with m.at(0, front + .5, h0):
        for i in up:
            z = i * f
            m.panel(-1.5, 1.5, z + .6, z + 2.4, .012, 'glass')
            m.box(-1.52, 1.52, 0, .12, z + .45, z + .6, 'accent', skip='blr')
        for u in (-1.6, 1.52):
            m.box(u, u + .08, 0, .14, .6, H - .4, 'accent', skip='btd')
    m.box(-3, 3, back + .2, front + .9, top + 2.6, top + 2.85, 'accent', .03)
    with m.at(0, front):
        m.box(-3.2, 3.2, 0, 2.6, h0 - .35, h0 - .06, 'accent', .03, 'b')
        for u in (-2.9, 2.9):
            column(m, u, 2.3, .03, h0 - .35, .12, 'trim')
    with m.at(0, back, 0, 180):
        for u in (-2.9, 2.9):
            pipe(m, u, 0, top)
    for s in (-1, 1):
        tank(m, s * 6.6, back + 1.8, top + .02)
        tank(m, s * 4.6, back + 1.8, top + .02)
        solar(m, s * 5.4, -1, top + .02)
    compound(m, -9.3, 9.3, 7.75, 1.5, (-3, 3), side_to=back + 3, bars=True)
    with m.at(0, 7.75):
        signboard(m, 3.8, 8, .75, 1.75, .06)
    for s in (-1, 1):
        planter(m, s * 6.2 - 2.6, s * 6.2 + 2.6, 5.9, 6.7, .03, .4, 'stone')
    m.solid(-hw, hw, back, front - 1.4)


# ---- 1-3. houses again ----
def lean(m, u0, u1, o0, o1, z0, z1, paint='rooftile'):
    """One sloping sheet of roof, high at the wall and low in front."""
    drop, run = z0 - z1, o1 - o0
    m.face([(u0, o0, z0), (u1, o0, z0), (u1, o1, z1), (u0, o1, z1)], paint, (0, drop, run))
    m.face([(u0, o0, z0 - .1), (u1, o0, z0 - .1), (u1, o1, z1 - .1), (u0, o1, z1 - .1)], 'palewood', (0, -drop, -run))
    m.face([(u0, o1, z1), (u1, o1, z1), (u1, o1, z1 - .1), (u0, o1, z1 - .1)], 'darkwood', (0, 1, 0))
    for u, s in ((u0, -1), (u1, 1)):
        m.face([(u, o0, z0), (u, o1, z1), (u, o1, z1 - .1), (u, o0, z0 - .1)], 'darkwood', (s, 0, 0))


@model('house-old', 'Old tiled house', 9, 10.8, 1, [(0xf0d9a8, 0xf6efe0, 0x7a3b2e), (0xb9cfc0, 0xf4efe2, 0x35564a), (0xe3a988, 0xf7ecd8, 0x4a3a55), (0xdfe0d2, 0xc9b48c, 0x2f5a6a)])
def house_old(m):
    ground(m, -4.4, 4.4, 1.6, 5.2, 'path')
    p = .45  # Old homes stand on a plinth.
    m.box(-3.9, 3.9, -4.7, 1.6, 0, p, 'granite', .02, 'df')
    block(m, -3.8, 3.8, -4.6, 1.4, p, 3.1,
          front=[(0, 1.2, 0, 2.2, DOOR), (-2.3, 1.4, .8, 2.2, CASE), (2.3, 1.4, .8, 2.2, CASE)],
          right=[(-1.2, 1.3, .8, 2.1, CASE), (1.6, 1.3, .8, 2.1, CASE)], left=[(-1.2, 1.3, .8, 2.1, CASE), (1.6, 1.3, .8, 2.1, CASE)], back=[(-1.8, 1.0, 0, 2.1, DOOR), (1.6, 1.3, .8, 2.1, CASE)])
    # The veranda, where people sit in the evening
    m.box(-3.9, 3.9, 1.6, 3.2, 0, p, 'granite', .02, 'bd')
    m.floor(-3.75, 3.75, 1.6, 3.05, p + .012, 'floor')
    for u in (-3.55, -1.2, 1.2, 3.55):
        column(m, u, 2.95, p, 2.55, .13, 'trim', square=False)
    m.box(-3.75, 3.75, 2.88, 3.02, 2.55, 2.72, 'darkwood', skip='t')
    for a, b in ((-3.4, -1.35), (1.35, 3.4)):
        m.box(a, b, 2.72, 3.1, p + .012, p + .42, 'trim', .03, 'd')  # A low seat between the pillars
    lean(m, -4.2, 4.2, 1.4, 3.75, 3.42, 2.72)
    tiled(m, -3.8, 3.8, -4.6, 1.4, p + 3.1, 1.75, .4)
    steps(m, -.8, .8, 2, 3.2, .17, .3)
    with m.at(0, 1.4):
        walllamp(m, -1.05, 2.1)
    for u in (-1.05, 1.05):
        pot(m, u, 3.55, .03, .34, 'flower')
    compound(m, -4.4, 4.4, 5.2, 1.15, (-1, 1), side_to=.8)
    planter(m, -4.1, -2.2, 4.3, 4.8, .03, .2, 'brick')
    planter(m, 2.2, 4.1, 4.3, 4.8, .03, .2, 'brick')
    m.solid(-3.8, 3.8, -4.6, 1.4)
    m.solid(-3.8, -1.2, 1.4, 3.1, 1)
    m.solid(1.2, 3.8, 1.4, 3.1, 1)


@model('house-garden', 'House with a garden', 12.4, 13, 2, [(0xf2e6cf, 0xa8563c, 0x7a4a2c), (0xe6b98a, 0xf6eedd, 0x4a5a48), (0xcfd9cf, 0x7c6a58, 0x35564a), (0xe9d5a8, 0xf4efe4, 0x8a3f34)])
def house_garden(m):
    f = 3.1
    back, front = -6.0, 1.2
    ground(m, -6, 6, -4, 6.3, 'grass', .02)
    ground(m, 2.6, 5.4, -1, 6.2, 'path', .035)
    ground(m, -1.6, -.4, 1.2, 6.2, 'path', .035)
    block(m, -5.2, 2.2, back, front, 0, 2 * f,
          front=[(.45, 1.2, .3, 2.4, DOOR), (-2.6, 2.2, .85, 2.35, {**SLIDEW, 'arch': 'trim'}), (-2.6, 2.4, f + .02, f + 2.4, {**TALL, 'frame': 'wood'}), (2.4 - .3, 1.5, f + .85, f + 2.3, {**SLIDEW, 'arch': 'trim'})],
          right=rows((0, 1), lambda i: [(-1.8, 1.5, .85, 2.3, SLIDEW), (1.6, 1.5, .85, 2.3, SLIDEW)], f), left=rows((0, 1), lambda i: [(-1.6, 1.4, .85, 2.3, SLIDEW), (1.8, .7, 1.5, 2.2, VENT)], f),
          back=rows((0, 1), lambda i: [(-2, 1.4, .85, 2.3, SLIDEW), (1.6, 1.4, .85, 2.3, SLIDEW)], f))
    # A tiled porch at the door
    c = -1.5 + .45
    with m.at(-1.05, front):
        m.box(-1.3, 1.3, 0, 1.7, 0, .3, 'stone', .02, 'bd')
        steps(m, -.8, .8, 1, 1.7, .15, .32)
        for u in (-1.12, 1.12):
            column(m, u, 1.5, .3, 2.55, .11, 'trim')
        m.box(-1.25, 1.25, 1.42, 1.58, 2.55, 2.68, 'darkwood', skip='')
        lean(m, -1.55, 1.55, 0, 2.05, 3.0, 2.5)
        walllamp(m, -.85, 2.0)
    with m.at(-4.1, front):
        balcony(m, -1.05, 1.5 - .1, f, 1.25, 'bars', 'iron', plants=True)
    top = 2 * f
    # Half of the roof is tiled, half is a terrace with a pergola
    tiled(m, -5.2, -1.2, back, front, top + .1, 1.7, .35)
    m.box(-5.2, -1.2, back, front, top, top + .1, 'trim', skip='tdr')
    parapet(m, -1.2, 2.2, back, front, top, .9)
    for u in (-.9, 1.9):
        for o in (-1.6, .8):
            m.box(u - .06, u + .06, o - .06, o + .06, top + .02, top + 2.3, 'accentwood', skip='td')
    for u in (-.9, 1.9):
        m.box(u - .05, u + .05, -1.8, 1.0, top + 2.2, top + 2.3, 'accentwood', skip='d')
    for i in range(7):
        o = -1.8 + i * .45
        m.box(-1.1, 2.1, o, o + .07, top + 2.3, top + 2.42, 'accentwood')
    pot(m, .5, -.4, top + .02, .4, 'flower')
    tank(m, 1.1, back + 1.0, top + .02)
    # The parking place beside the house, with a light roof
    with m.at(4.0, 0):
        for o in (-2.6, .9):
            for u in (-1.5, 1.55):
                m.box(u - .06, u + .06, o - .06, o + .06, 0, 2.5, 'iron', skip='td')
        m.box(-1.75, 1.8, -2.9, 1.2, 2.5, 2.6, 'white metal', .01)
        m.box(-1.6, -1.5, -2.6, .9, 2.4, 2.5, 'iron', skip='t')
        m.box(1.5, 1.6, -2.6, .9, 2.4, 2.5, 'iron', skip='t')
    for u, o, w, h, c in ((-4.7, 4.6, 2.3, 2.4, 'green'), (-3.0, 3.4, 1.1, .9, 'flower'), (-4.9, 2.6, 1.0, .9, 'flower'), (-2.6, 5.5, 1.0, .8, 'green'), (.6, 5.4, 1.1, .9, 'flower'), (1.6, 3.6, 1.2, 1.1, 'green'), (1.7, 5.3, 1.0, .9, 'yellow'), (-3.8, 5.6, .9, .8, 'yellow')):
        m.plant(u, o, .05, w, h, c)
    with m.at(1, 4.4):  # A bench on the grass
        m.box(-.7, .7, -.2, .2, .4, .46, 'accentwood', .01)
        for u in (-.55, .55):
            m.box(u - .04, u + .04, -.16, .16, .02, .4, 'iron', skip='td')
    compound(m, -6, 6, 6.35, 1.2, (2.8, 5.3), side_to=-4, bars=True)
    with m.at(-5.2, -2.4, 0, -90):
        aircon(m, 0, f + 1.2)
    with m.at(0, back, 0, 180):
        pipe(m, 0, 0, top)
    m.solid(-5.2, 2.2, back, front)


@model('shops-2', 'Two shops with homes above', 8.8, 11.6, 2, SHOPLOOKS)
def shops_2(m):
    shoprow(m, 2, 2, 8.6)


@model('shops-4', 'Four shops with homes above', 17.4, 11.6, 4, [(0xd9a184, 0xf3e6cf, 0x2f6a5c), (0xead9ba, 0xb8644a, 0x44617a), (0xc3cfc0, 0xf1ece0, 0x9c3f2e), (0xe3b86e, 0xf6efe0, 0x5a4038)])
def shops_4(m):
    shoprow(m, 4, 4, 17.2)


# ---- 7-8. offices ----
def curtain(m, w, z0, z1, floors, bays, paint='darkframe', o=.0, solid='panel'):
    """A front made of glass: panes, dark strips at the floors, and thin upright bars."""
    f = (z1 - z0) / floors
    for i in range(floors):
        for k in range(bays if not m.far else 1):
            n = bays if not m.far else 1
            a, b = -w / 2 + w * k / n, -w / 2 + w * (k + 1) / n
            m.panel(a, b, z0 + i * f + .5, z0 + (i + 1) * f, o, 'glasswarm' if m.random.random() < .12 and not m.far else 'glass')
        m.panel(-w / 2, w / 2, z0 + i * f, z0 + i * f + .5, o, solid)
        m.box(-w / 2, w / 2, o, o + .07, z0 + i * f + .46, z0 + i * f + .54, paint, skip='blr')
    if not m.far:
        for k in range(bays + 1):
            u = -w / 2 + w * k / bays
            m.box(max(-w / 2, u - .035), min(w / 2, u + .035), o, o + .12, z0, z1, paint, skip='btd')


@model('office-glass', 'Small glass office', 13.4, 13, 4, [(0xe8e2d6, 0x8f6a4c, 0x3a4148), (0xcfd6d6, 0x4c6470, 0xc06a3a), (0xe2c8a4, 0x5a5048, 0x2f4a55), (0xd9ddd2, 0xa8553c, 0x37423c)])
def office_glass(m):
    f, n = 3.4, 4
    back, front, hw = -6.0, 4.2, 6.2
    H = n * f
    ground(m, -6.6, 6.6, front, 6.4, 'floor')
    block(m, -hw, hw, back, front - .4, 0, H, front=None,
          right=rows(range(n), lambda i: [(-2.4, 2.2, .9, 2.6, SLIDE), (1.6, 2.2, .9, 2.6, SLIDE)], f), left=rows(range(n), lambda i: [(-1.6, 2.2, .9, 2.6, SLIDE), (2.4, 2.2, .9, 2.6, SLIDE)], f),
          back=rows(range(n), lambda i: [(-3, 1.8, .9, 2.6, SLIDE), (0, .8, 1.6, 2.6, VENT), (3, 1.8, .9, 2.6, SLIDE)], f))
    # A stone frame around a glass front
    with m.at(0, front - .4):
        m.box(-hw, -hw + 1.7, 0, .55, 0, H + .9, 'trim', .03, 'bd')
        m.box(hw - .5, hw, 0, .55, 0, H + .9, 'trim', .03, 'bd')
        m.box(-hw + 1.7, hw - .5, 0, .55, H - .3, H + .9, 'trim', .03, 'blr')
        with m.at(.6, .1):
            curtain(m, 2 * hw - 2.2, f + .1, H - .3, n - 1, 7)
            m.panel(-hw + 1.1, hw - 1.1, 0, f + .1, 0, 'glasswarm')
            for u in (-3.4, -1.1, 1.1, 3.4):
                m.box(u - .04, u + .04, 0, .09, 0, 2.7, 'darkframe', skip='bd')
            m.box(-hw + 1.1, hw - 1.1, 0, .09, 2.65, 2.75, 'darkframe', skip='blr')
            m.stick((-.12, .1, .8), (-.12, .1, 1.7), .022, 'steel')
            m.stick((.12, .1, .8), (.12, .1, 1.7), .022, 'steel')
        with m.at(.6, .55):
            m.box(-2.6, 2.6, -.46, 1.5, 2.95, 3.15, 'accent', .03, 'b')
            m.box(-2.3, 2.3, .3, 1.2, 2.935, 2.95, 'lamp', skip='t')
            for u in (-2.4, 2.4):
                m.stick((u, 1.35, 3.12), (u, .02, 3.9), .02, 'steel')
        for i in range(1, n + 1):
            for k in range(3):
                m.box(-hw + .25, -hw + 1.45, .55, .6, i * f - 1.0 - k * .5, i * f - .82 - k * .5, 'accent', .01, 'b') if i < n else None
        signboard(m, -1.8, 3.2, H - .15, H + .75, .55)
    steps(m, -2, 3.2, 2, front + .15, .14, .35)
    for a, b in ((-6.3, -2.4), (3.6, 6.3)):
        planter(m, a, b, front + .35, front + 1.0, .03, .5, 'stone')
    parapet(m, -hw, hw, back, front - .4, H, .9)
    for u in (-3.6, -1.2):
        m.box(u - .9, u + .9, -4.2, -2.4, H + .02, H + 1.5, 'white metal', .03, 'd')
        m.round(u, -3.3, H + 1.5, H + 1.62, .62, 'iron', 12)
    roofroom(m, 1.6, 4.6, -4.8, -1.6, H + .02, 2.6)
    tank(m, 4.6, .6, H + .02)
    m.solid(-hw, hw, back, front)


@model('office-tech', 'Large tech office', 26, 21, 6, [(0xe6e4dc, 0xd2703a, 0x3a434b), (0xd3dadb, 0x35748a, 0x3d3f44), (0xe5d6bd, 0x55735c, 0x35424a), (0xdcd6cc, 0x9c4a3e, 0x47423e)])
def office_tech(m):
    f, n, h0 = 3.6, 5, 4.4
    back, front, hw = -9.8, 6.4, 12.4
    H = h0 + n * f
    ground(m, -12.9, 12.9, front - 2, 10.4, 'floor')
    # The ground floor stands back behind round pillars.
    with m.at(0, front - 2):
        m.panel(-hw + .6, hw - .6, 0, h0, 0, 'glasswarm')
        for k in range(14 if not m.far else 0):
            u = -hw + .6 + (2 * hw - 1.2) * k / 13
            m.box(u - .04, u + .04, 0, .1, 0, h0, 'darkframe', skip='btd')
        m.box(-hw + .6, hw - .6, 0, .1, 2.6, 2.7, 'darkframe', skip='blr')
    block(m, -hw + .6, hw - .6, back + .6, front - 2, 0, h0, front=None, right=[(0, 9, 1, 3.4, STRIP), ], left=[(0, 9, 1, 3.4, STRIP)], back=[(-6, 2.4, 0, 2.4, DOOR), (3, 9, 1.6, 3.2, STRIP)])
    m.floor(-hw, hw, back, front, h0, 'white', -1)
    for k in range(7):
        u = -hw + .7 + (2 * hw - 1.4) * k / 6
        if abs(u) > 1:
            m.round(u, front - .6, .03, h0, .3, 'trim', 14, top=False)
            m.solid(u - .3, u + .3, front - .9, front - .3)
    # Long bands of windows, with a fin every few metres
    def band_windows(w):
        return rows(range(n), lambda i: [(0, w, .95, 3.0, STRIP)], f)
    block(m, -hw, hw, back, front, h0, n * f, front=[(-hw + 8.6, 14.6, i * f + .95, i * f + 3.0, STRIP) for i in range(n)] + [(9.6, 4, i * f + .95, i * f + 3.0, STRIP) for i in range(n)],
          right=band_windows(13), left=band_windows(13), back=band_windows(20))
    with m.at(0, front, h0):
        for i in range(n):
            for a, b in ((-hw + 1, 4.2), (7.4, hw - .6)):
                m.box(a, b, 0, .5, i * f + 3.0, i * f + 3.12, 'accentmetal', skip='b')
        # The tall coloured part with the lifts
        m.box(4.6, 7.0, 0, 1.0, -h0 + 2.9, n * f + 2.4, 'trim', .04, 'b')
        for i in range(n):
            m.box(4.95, 6.65, 1.0, 1.05, i * f + .8, i * f + 2.9, 'darkframe', skip='b')
            m.panel(5.0, 6.6, i * f + .85, i * f + 2.85, 1.056, 'glass')
    for turn, w, u, o in ((90, front - back, hw, (front + back) / 2), (-90, front - back, -hw, (front + back) / 2)):
        with m.at(u, o, h0, turn):
            for i in range(n):
                m.box(-6.7, 6.7, 0, .4, i * f + 3.0, i * f + 3.12, 'accentmetal', skip='b')
    parapet(m, -hw, hw, back, front, H, 1.2)
    with m.at(0, front):
        signboard(m, -9.4, -1.8, H + .05, H + 1.75, .06)
        # A wide porch over the door
        m.box(-5.4, 1.4, 0, 2.6, 3.3, 3.6, 'accent', .04, 'b')
        m.box(-5.0, 1.0, .4, 2.2, 3.285, 3.3, 'lamp', skip='t')
        for u in (-5.1, 1.1):
            m.round(u, 2.3, .03, 3.3, .13, 'steel', 10, top=False)
    steps(m, -5, 1, 1, front - 1.9, .14, .6)
    for a, b in ((-12.4, -6.4), (2.2, 6.4), (8.4, 12.4)):
        planter(m, a, b, 8.6, 9.6, .03, .5, 'stone')
    for u, o in ((-8, -5), (-4.4, -5), (-8, -1.6), (-4.4, -1.6)):
        m.box(u - 1.3, u + 1.3, o - 1.2, o + 1.2, H + .02, H + 1.9, 'white metal', .04, 'd')
        m.round(u, o, H + 1.9, H + 2.05, .85, 'iron', 14)
    roofroom(m, 3.4, 8.2, -5.5, .5, H + .02, 3)
    # Solar panels, as many new offices have
    for k in range(4 if not m.far else 1):
        u = -.6 + k * .9 - 1.2
        m.box(-1.9, 2.4, -8.2 + k * 1.7, -7.0 + k * 1.7, H + .5, H + .56, 'panel', skip='d')
        for v in (-1.6, 2.1):
            m.box(v - .04, v + .04, -7.8 + k * 1.7, -7.4 + k * 1.7, H + .02, H + .5, 'steel', skip='td')
    m.solid(-hw + .6, hw - .6, back, front - 2)


# ---- 12-13. cafes ----
def umbrella(m, u, o, z=0, r=1.15, paint='cloth'):
    m.round(u, o, z, z + .1, .24, 'iron', 8)
    m.round(u, o, z + .1, z + 2.45, .025, 'steel', 5, top=False)
    n = 8
    for i in range(n):
        a0, a1 = i / n * math.tau, (i + 1) / n * math.tau
        p, q = (u + math.cos(a0) * r, o + math.sin(a0) * r, z + 2.1), (u + math.cos(a1) * r, o + math.sin(a1) * r, z + 2.1)
        c = paint if i % 2 or m.far else 'cream'
        mid = (a0 + a1) / 2
        m.face([p, q, (u, o, z + 2.55)], c, (math.cos(mid) * .45, math.sin(mid) * .45, 1))
        m.face([(p[0], p[1], p[2] - .02), (q[0], q[1], q[2] - .02), (u, o, z + 2.53)], c, (-math.cos(mid) * .45, -math.sin(mid) * .45, -1))


def lights(m, a, b, count=9, sag=.35):
    """A string of small bulbs."""
    if m.far:
        return
    points = []
    for i in range(count):
        t = i / (count - 1)
        points.append((a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t - math.sin(t * math.pi) * sag))
    for p, q in zip(points, points[1:]):
        m.stick(p, q, .008, 'iron', 3)
    for p in points[1:-1]:
        m.round(p[0], p[1], p[2] - .12, p[2] - .02, .05, 'lamp', 5, r2=.03)


@model('cafe-corner', 'Corner cafe', 11.4, 11, 2, [(0xe8d8bc, 0x4a3a30, 0x2f5a48), (0xc4775a, 0xf3e8d6, 0x3a3f44), (0xd7dcd0, 0x3f4f52, 0xb5533c), (0xe0b070, 0x5a4038, 0x35607a)])
def cafe_corner(m):
    f0, f = 3.7, 3.2
    back, front, hw = -4.9, 2.6, 4.6
    ground(m, -5.5, 5.5, front, 5.3, 'floor')
    cafe_front = {'kind': 'tall', 'frame': 'darkframe', 'glass': 'glasswarm', 'sill': False}
    block(m, -hw, hw, back, front, 0, f0, front=[(-2.6, 2.9, .45, 2.75, cafe_front), (0, 1.3, 0, 2.5, GLASSDOOR), (2.6, 2.9, .45, 2.75, cafe_front)],
          right=[(-1.9, 2.8, .45, 2.75, cafe_front), (1.6, 2.6, .45, 2.75, cafe_front)], left=[(1.4, 2.6, .9, 2.6, SLIDE)], back=[(-2, 1, 0, 2.1, DOOR), (2, 1.3, 1.2, 2.3, SLIDE)])
    for turn, w, u, o in ((0, 2 * hw, 0, front), (90, front - back, hw, (front + back) / 2)):
        with m.at(u, o, 0, turn):
            m.box(-w / 2, w / 2, 0, .1, f0 - .12, f0 + .12, 'trim', .02, 'b')
            awning(m, -w / 2 + .15 if turn else -4.45, -.75 if not turn else w / 2 - .4, 3.0, .85 if turn else 1.3, .4)
            if not turn:
                awning(m, .75, 4.45, 3.0, 1.3, .4)
    # Above: brick walls and tall windows, and a terrace at the front
    block(m, -hw, 1.4, back, front - .001, f0 + .12, f, front=[(-1.6, 1.3, .6, 2.5, {**CASE, 'shade': None, 'arch': 'trim'}), (1.2, 1.3, .6, 2.5, {**CASE, 'shade': None, 'arch': 'trim'})], right=[(-1.6, 1.8, .02, 2.4, GLASSDOOR)], left=[(-1.6, 1.3, .7, 2.3, CASE), (1.6, 1.3, .7, 2.3, CASE)], back=[(0, 1.4, .8, 2.3, CASE)], paint='brick')
    parapet(m, -hw, 1.4, back, front - .001, f0 + .12 + f, .7, 'brick')
    m.floor(1.4, hw, back, front, f0 + .13, 'floor')
    railing(m, 1.45, hw - .06, front - .1, f0 + .13, 'lines', 'iron')
    with m.at(hw - .08, (back + front) / 2, 0, 90):
        railing(m, -(front - back) / 2 + .12, (front - back) / 2, 0, f0 + .13, 'lines', 'iron')
    with m.at(3, back + .08):
        railing(m, -1.55, 1.5, 0, f0 + .13, 'lines', 'iron')
    umbrella(m, 3, .6, f0 + .13)
    for o in (-1.6, .9):
        table(m, 3 if o < 0 else 3.0, o if o < 0 else .6 - .0, f0 + .13) if o < 0 else None
    for u in (1.9, 4.2):
        pot(m, u, front - .5, f0 + .13, .36, 'flower' if u > 3 else 'green')
    lights(m, (1.45, front - .2, f0 + 3.0), (hw - .1, front - .2, f0 + 2.3), 7)
    m.stick((hw - .1, front - .2, f0 + .1), (hw - .1, front - .2, f0 + 2.35), .03, 'iron')
    with m.at(0, front):
        signboard(m, -1.9, 1.9, 3.02, 3.72, .14)
    # Tables on the footpath side
    for u in (-3.7, 3.7):
        table(m, u, 4.3, .03, turn=0)
    for u in (-5.1, -1.5, 1.5, 5.1):
        pot(m, u, 5.0 if abs(u) > 3 else 3.2, .03, .36, 'green')
    lights(m, (-4.6, 2.75, 3.4), (4.6, 2.75, 3.4), 11, .2)
    tank(m, -3.4, back + 1.3, f0 + f + .14, 'whitetank')
    with m.at(-1, back, 0, 180):
        pipe(m, 0, 0, f0 + f)
    with m.at(0, front):
        m.shop(-1.35, .55, 3, 'tea')
    m.solid(-hw, hw, back, front)


@model('cafe-house', 'Old house, now a cafe', 13, 13.4, 1, [(0xf4ead4, 0x6b4a34, 0x2f5a48), (0xe0a884, 0xf6ecd8, 0x35607a), (0xb7c9ae, 0xf4efe2, 0x7a4030), (0xead08e, 0x5a4a3c, 0x9c3f4a)])
def cafe_house(m):
    p = .35
    back, front = -6.2, -.2
    ground(m, -6.2, 6.2, front, 6.4, 'path')
    m.box(-5.3, 5.3, back - .1, front, 0, p, 'granite', .02, 'df')
    glass = {'kind': 'tall', 'frame': 'wood', 'glass': 'glasswarm', 'sill': False}
    block(m, -5.2, 5.2, back, front, p, 3.2, front=[(0, 1.7, 0, 2.35, {'kind': 'glassdoor', 'frame': 'wood'}), (-3.1, 2.4, .35, 2.35, glass), (3.1, 2.4, .35, 2.35, glass)],
          right=[(-1.4, 1.5, .7, 2.2, CASE), (1.6, 1.5, .7, 2.2, CASE)], left=[(-1.4, 1.5, .7, 2.2, CASE), (1.6, 1.5, .7, 2.2, CASE)], back=[(-2.4, 1, 0, 2.1, DOOR), (2.4, 1.4, .8, 2.2, CASE)])
    tiled(m, -5.2, 5.2, back, front, p + 3.2, 2.0, .45)
    # A wooden deck with a tiled roof over it
    m.box(-5.3, 5.3, front, 2.1, 0, p, 'wood', .02, 'bd')
    for u in (-5.0, -1.7, 1.7, 5.0):
        m.box(u - .08, u + .08, 1.8, 1.96, p, 2.5, 'accentwood', .01, 'td')
    m.box(-5.1, 5.1, 1.8, 1.96, 2.5, 2.66, 'accentwood')
    lean(m, -5.6, 5.6, front, 2.5, 3.4, 2.66)
    for a, b in ((-4.9, -1.8), (1.8, 4.9)):
        railing(m, a, b, 1.88, p, 'bars', 'accentmetal', .8)
    steps(m, -1.2, 1.2, 1, 2.1, .18, .35)
    for u in (-3.4, 3.4):
        table(m, u, .8, p, turn=0)
    # The front garden: tables under umbrellas
    for u, o in ((-4.2, 4.0), (4.2, 4.0)):
        umbrella(m, u, o, .03)
        table(m, u, o + .001, .03, chairs=3 if not m.far else 2, turn=30)
    lights(m, (-5.0, 1.98, 2.75), (5.0, 1.98, 2.75), 12, .15)
    lights(m, (-5.0, 1.98, 2.7), (-6.0, 6.2, 2.7), 7)
    lights(m, (5.0, 1.98, 2.7), (6.0, 6.2, 2.7), 7)
    for u in (-6.0, 6.0):
        m.stick((u, 6.2, 0), (u, 6.2, 2.75), .035, 'iron')
    for a, b in ((-6.1, -1.3), (1.3, 6.1)):
        planter(m, a, b, 5.75, 6.3, .03, .45, 'accentwood')
        m.solid(a, b, 5.75, 6.3, .7)
    # The sign stands beside the gate, on two posts
    with m.at(2.9, 6.36):
        for u in (-1.15, 1.15):
            m.box(u - .05, u + .05, -.05, .05, .4, 2.6, 'accentwood', skip='d')
        signboard(m, -1.3, 1.3, 1.75, 2.5, .05)
    for u, o, w, c in ((-5.6, 2.9, 1.2, 'green'), (5.6, 2.9, 1.2, 'green'), (-1.9, 2.8, .8, 'flower'), (1.9, 2.8, .8, 'flower')):
        m.plant(u, o, .03, w, w, c)
    m.shop(-1.35, .5, 3, 'tea')
    m.solid(-5.2, 5.2, back, front)


# ---- 14-15. darshini, bakery and tea ----
def small_home(m, w, back, upper, z, height=3.1, door_at=-1):
    """One floor of homes with a balcony, on top of a shop."""
    q = w * .24
    block(m, -w / 2, w / 2, back, upper, z, height, front=[(door_at * q, 1.5, .03, 2.3, {**TALL, 'frame': 'wood'}), (-door_at * q, 1.7, .85, 2.25, CASEW)], right=[(-1.6, 1.3, .9, 2.25, SLIDEW), (1.6, .7, 1.5, 2.2, VENT)], left=[(-1.6, .7, 1.5, 2.2, VENT), (1.6, 1.3, .9, 2.25, SLIDEW)], back=[(-q, 1.3, .9, 2.25, SLIDEW), (q, 1.3, .9, 2.25, SLIDEW)])
    with m.at(0, upper):
        balcony(m, door_at * q - 1.3, door_at * q + 1.3, z, .95, 'bars', plants=True)
        shade(m, door_at * q - 1.1, door_at * q + 1.1, z + 2.36, out=.6)
        aircon(m, -door_at * q + 1.2, z + .1)
    top = z + height
    parapet(m, -w / 2, w / 2, back, upper, top, .85)
    roofroom(m, -w / 2 + .5, -w / 2 + 2.9, back + .5, back + 3.1, top + .02, 2.3)
    tank(m, w / 2 - 1.3, back + 1.3, top + .02)
    with m.at(0, back, 0, 180):
        pipe(m, .2, 0, top)


@model('darshini', 'Darshini with standing tables', 10, 11.2, 2, [(0xf0dcb0, 0x9c3f2e, 0xc8402f), (0xe8e4d8, 0x2f6a5c, 0x2f6a5c), (0xe9b27a, 0xf6efe0, 0x7a2f3a), (0xd3dcc8, 0xc07a35, 0xb5533c)])
def darshini(m):
    f0 = 4.0
    w, back, front = 9.6, -5.1, 2.6
    m.floor(-4.9, 4.9, front - 3, 5.4, .06, 'floor')
    m.box(-4.9, 4.9, front, 5.4, 0, .06, 'stone', skip='bdt')
    block(m, -w / 2, w / 2, back, front, 0, f0, front=[(0, 8.4, .06, 3.0, OPEN)], right=[(-1, 1.6, 1.4, 2.4, SLIDE)], left=[(1, 1.6, 1.4, 2.4, SLIDE)], back=[(-2, 1, 0, 2.1, DOOR), (2, 1.4, 1.2, 2.2, SLIDE)])
    with m.at(0, front, .06):
        h, deep = 2.94, 2.4
        reveal(m, -4.2, 4.2, 0, h, deep, 'inside', False)
        m.panel(-4.2, 4.2, 0, h, -deep, 'inside')
        if not m.far:
            # The kitchen window with the big menu above, a long steel counter and a cash desk
            m.box(-1.4, 2.8, -deep, -deep + .05, 1.0, 1.9, 'glasswarm', skip='b')
            m.box(-1.5, 2.9, -deep, -deep + .12, .9, 1.0, 'steel', skip='b')
            m.box(-3.9, 4.1, -deep, -deep + .08, 2.1, 2.75, 'accent', .01, 'b')
            for k in range(6):
                for r in range(3):
                    m.box(-3.7 + k * 1.3, -2.75 + k * 1.3, -deep + .08, -deep + .09, 2.2 + r * .17, 2.27 + r * .17, 'white', skip='blrtd')
            m.box(-1.8, 4.0, -1.35, -.75, 0, 1.0, 'steel', .02, 'd')
            m.box(-1.85, 4.05, -1.4, -.68, 1.0, 1.05, 'white metal', .015)
            for k in range(5):  # Vessels
                m.round(-1.3 + k * .62, -1.05, 1.05, 1.3 + (k % 2) * .1, .2, 'white metal' if k % 2 else 'copper', 9)
            m.box(-4.0, -2.9, -1.3, -.7, 0, 1.1, 'accentwood', .02, 'd')
            m.box(-3.6, 3.6, -1.0, -.88, h - .1, h - .05, 'lamp', skip='t')
        else:
            m.box(-1.8, 4.0, -.95, -.75, 0, 1.0, 'steel', skip='bd')
        m.shop(-2.3, -.6, 8, 'darshini')
    # Round steel tables where people eat standing up
    for u, o in ((-3.3, 4.5), (-1.1, 4.0), (1.1, 4.5), (3.3, 4.0)):
        m.round(u, o, 1.02, 1.07, .36, 'white metal', 12, bottom=True)
        m.round(u, o, .09, 1.02, .035, 'steel', 6, top=False)
        m.round(u, o, .06, .1, .24, 'steel', 10)
        if not m.far:
            m.round(u - .1, o, 1.07, 1.1, .13, 'steel', 8)
            m.round(u + .16, o + .1, 1.07, 1.17, .045, 'white metal', 6)
        m.solid(u - .3, u + .3, o - .3, o + .3, 1)
    with m.at(0, front):
        signboard(m, -2.4, 2.4, 3.08, 3.8, .12, 'shop')
        for a, b in ((-4.6, -2.5), (2.5, 4.6)):
            m.box(a, b, 0, .1, 3.08, 3.8, 'accent', .015, 'b')
        for u in (-4.5, 4.5):
            m.box(u - .15, u + .15, 0, .08, .06, 3.0, 'trim', .02, 'bd')
    m.box(-w / 2, w / 2, front, front + .6, f0 - .16, f0, 'trim', .02, 'b')
    small_home(m, w, back, front + .6, f0)
    m.solid(-w / 2, w / 2, back, front - 1.4)
    for s in (-1, 1):
        m.solid(s * 4.5 - .3, s * 4.5 + .3, front - 1.4, front)


@model('bakery', 'Bakery and tea stall', 10, 11, 2, [(0xf2d9b0, 0x7a4a2c, 0xb5533c), (0xe9b8a4, 0xf6eedd, 0x8a3f55), (0xcfdcd0, 0xf2ece0, 0x2f6a5c), (0xe8cf86, 0x6a4a38, 0x35557a)])
def bakery(m):
    f0 = 4.0
    w, back, front = 9.6, -5.0, 3.0
    m.floor(-4.9, 4.9, front, 5.3, .08, 'floor')
    m.box(-4.9, 4.9, front, 5.3, 0, .08, 'stone', skip='bdt')
    block(m, -w / 2, w / 2, back, front, 0, f0, front=[(-1.6, 5.4, .08, 2.85, OPEN), (3.05, 2.7, .08, 2.85, OPEN)], right=[(-1, 1.4, 1.4, 2.4, SLIDE)], left=[(1, 1.4, 1.4, 2.4, SLIDE)], back=[(-2, 1, 0, 2.1, DOOR), (2, 1.4, 1.2, 2.2, SLIDE)])
    with m.at(0, front, .08):
        shopbay(m, -4.3, 1.1, 2.77, 1.7, counter=False, trade='bakery')
        # A glass case full of buns and cakes
        m.box(-3.0, .9, -.75, -.1, .02, .5, 'accentwood', .02, 'd')
        m.box(-3.0, .9, -.75, -.68, .5, 1.2, 'inside', skip='d')
        m.box(-3.05, .95, -.78, -.06, 1.2, 1.26, 'white metal', .01)
        if not m.far:
            for z in (.5, .84):
                m.box(-2.98, .88, -.68, -.16, z, z + .025, 'white metal', skip='blr')
                for k in range(13):
                    u = -2.8 + k * .29
                    m.box(u, u + .2, -.55, -.3, z + .025, z + .13 + (k % 3) * .03, tinted('inside', [0xd9984a, 0xe8c07a, 0xb0603a, 0xf3e2c4, 0xc8506a][(k + int(z * 3)) % 5]), .02, 'd')
            for u in (-3.0, .86):
                m.box(u, u + .04, -.68, -.12, .5, 1.2, 'steel', skip='td')
            m.box(-3.0, .9, -.14, -.11, .5, .56, 'steel', skip='')
        shopbay(m, 1.7, 4.4, 2.77, 1.7, trade='tea')
        if not m.far:  # The kettle and glasses
            m.round(3.6, -.4, 1.06, 1.36, .15, 'copper', 10, r2=.09)
    with m.at(0, front):
        awning(m, -4.5, 1.3, 2.95, 1.3, .42)
        awning(m, 1.5, 4.6, 2.95, 1.1, .42)
        signboard(m, -4.3, 1.1, 3.05, 3.78, .16, 'shop')
        signboard(m, 1.6, 4.5, 3.05, 3.78, .16, 'shop')
    # A bench under the awning, and a tall table for tea glasses
    m.box(-4.2, -2.4, 4.55, 4.9, .48, .54, 'palewood', .015)
    for u in (-4.0, -2.6):
        m.box(u - .04, u + .04, 4.58, 4.87, .08, .48, 'iron', skip='td')
    m.solid(-4.2, -2.4, 4.5, 4.9, .6)
    m.round(3.4, 4.6, 1.0, 1.05, .33, 'white metal', 12, bottom=True)
    m.round(3.4, 4.6, .08, 1.0, .035, 'steel', 6, top=False)
    m.solid(3.1, 3.7, 4.3, 4.9, 1)
    pot(m, 1.4, 3.35, .08, .4, 'green')
    m.box(-w / 2, w / 2, front, front + .5, f0 - .16, f0, 'trim', .02, 'b')
    small_home(m, w, back, front + .5, f0, door_at=1)
    m.solid(-w / 2, w / 2, back, front)


# ---- 16-17. hotels ----
@model('lodge', 'Old lodge', 11.4, 10.8, 5, [(0xf0c987, 0xf8efdc, 0x8c2f2a), (0xc9d8c8, 0xf4efe2, 0x35557a), (0xe7a183, 0xf6e9d2, 0x4a5a3a), (0xe8dcc0, 0xb0683f, 0x5a2f3a)])
def lodge(m):
    m.lite = True
    f0, f, n = 3.8, 3.05, 4
    hw, back, front = 5.5, -5.1, 2.9
    m.floor(-5.6, 5.6, front, 5.2, .1, 'floor')
    m.box(-5.6, 5.6, front, 5.2, 0, .1, 'stone', skip='bdt')
    m.lite = False
    block(m, -hw, hw, back, front, 0, f0, front=[(-3.2, 3.2, .1, 2.85, OPEN), (.9, 1.9, .1, 2.6, GLASSDOOR), (3.8, 1.9, .8, 2.5, CASE)], right=[], left=[], back=[(0, 1, 0, 2.1, DOOR)])
    with m.at(0, front, .1):
        shopbay(m, -4.8, -1.6, 2.75)
    m.lite = True
    # Every floor has an open corridor along the front, behind round-topped openings
    H = n * f
    inner = front - .4
    block(m, -hw, hw, back, inner, f0, H, front=rows(range(n), lambda i: [(-4 + k * 2.67, 1.0, .02, 2.15, DOOR) if (k + i) % 2 else (-4 + k * 2.67, 1.3, .8, 2.15, CASEW) for k in range(4)], f),
          right=rows(range(n), lambda i: [(-1.6, 1.2, .9, 2.2, SLIDEW), (1.4, .7, 1.4, 2.2, VENT)], f), left=rows(range(n), lambda i: [(-1.4, .7, 1.4, 2.2, VENT), (1.6, 1.2, .9, 2.2, SLIDEW)], f), back=rows(range(n), lambda i: [(-3, 1.2, .9, 2.2, SLIDEW), (0, .7, 1.4, 2.2, VENT), (3, 1.2, .9, 2.2, SLIDEW)], f))
    o1 = 4.2
    for i in range(n):
        z = f0 + i * f
        m.box(-hw, hw, inner, o1, z - .16, z, 'trim', skip='b')
        for k in range(5):
            u = -hw + .13 + (2 * hw - .26) * k / 4
            m.box(u - .12, u + .12, o1 - .28, o1 - .04, z, z + f - .16, 'trim', skip='td')
        for k in range(4):
            a, b = -hw + .25 + (2 * hw - .26) * k / 4, -hw + .01 + (2 * hw - .26) * (k + 1) / 4
            if (k + i) % 4 == 1:
                m.box(a, b, o1 - .22, o1 - .1, z, z + .95, 'accent', skip='lrd')
            else:
                railing(m, a, b, o1 - .16, z, 'bars' if not m.far else 'solid', 'iron')
            # Corners that make the opening look arched
            for s, c in ((1, a), (-1, b)):
                m.face([(c, o1 - .05, z + f - .16), (c + s * .55, o1 - .05, z + f - .16), (c, o1 - .05, z + f - .75)], 'trim', (0, 1, 0))
                m.face([(c, o1 - .06, z + f - .16), (c + s * .55, o1 - .06, z + f - .16), (c, o1 - .06, z + f - .75)], 'trim', (0, -1, 0))
        for s, u in ((-1, -hw), (1, hw)):
            with m.at(u - s * .16, (inner + o1) / 2, 0, 90 * s):
                m.box(-.8, .55, -.05, .05, z, z + .95, 'wall', skip='lrd')
    top = f0 + H
    m.box(-hw - .15, hw + .15, inner, o1 + .25, top - .16, top + .04, 'trim', .03, 'b')
    parapet(m, -hw, hw, back, o1, top + .04, .85)
    with m.at(0, o1):
        m.box(-2.4, 2.4, -.12, .06, top + .98, top + 1.7, 'wall', .03, 'd')
        signboard(m, -2.2, 2.2, top + .45, top + 1.55, .07)
    with m.at(0, front):
        signboard(m, -.5, 2.6, 2.8, 3.5, .1)
        signboard(m, -4.8, -1.6, 2.98, 3.6, .1, 'shop')
    with m.at(hw - .02, 4.45, 0, 90):
        m.box(-.35, .35, -.1, -.02, f0 + 1.0, f0 + 1.1, 'iron')
    roofroom(m, -4.6, -1.8, back + .5, back + 3.3, top + .06, 2.4)
    tank(m, 4, back + 1.3, top + .06)
    tank(m, 2.4, back + 1.3, top + .06)
    solar(m, 1.2, -.6, top + .06)
    with m.at(0, back, 0, 180):
        for u in (-1.5, 1.5):
            pipe(m, u, 0, top)
    for u in (-.4, 2.3):
        pot(m, u, 3.4, .1, .36, 'green')
    m.solid(-hw, hw, back, front)


@model('hotel-modern', 'Clean modern hotel', 15.4, 13, 7, [(0xe9dfcf, 0x7a5a42, 0x3a3f46), (0xd9dfe0, 0x9c6a44, 0x2f4a5e), (0xe6c8a0, 0x4a4642, 0x7a2f3a), (0xdcd8c8, 0x5a7268, 0x44403a)])
def hotel_modern(m):
    m.lite = m.ultra = True
    f, h0, n = 3.1, 4.3, 6
    hw, back, front = 7.4, -6.2, 3.4
    H = n * f
    top = h0 + H
    ground(m, -7.6, 7.6, front - .5, 6.4, 'floor')
    block(m, -hw, hw, back, front - .6, 0, h0, front=[(0, 9, .02, 3.3, GLASSDOOR)], right=[(0, 4, 1, 3, STRIP)], left=[(0, 4, 1, 3, STRIP)], back=[(-3, 1.4, 0, 2.2, DOOR), (3, 2, 1.2, 2.6, SLIDE)])
    m.floor(-hw, hw, front - .6, front, h0, 'white', -1)
    six = lambda i: [(-6.05 + k * 2.42, 1.5, .5, 2.55, SLIDE) for k in range(4)]  # noqa: E731
    block(m, -hw, hw, back, front, h0, H, front=rows(range(n), six, f), right=rows(range(n), lambda i: [(-2.8, 1.5, .7, 2.5, SLIDE), (0, .7, 1.4, 2.5, VENT), (2.8, 1.5, .7, 2.5, SLIDE)], f), left=rows(range(n), lambda i: [(-2.8, 1.5, .7, 2.5, SLIDE), (0, .7, 1.4, 2.5, VENT), (2.8, 1.5, .7, 2.5, SLIDE)], f),
          back=rows(range(n), lambda i: [(-5 + k * 3.33, 1.4, .8, 2.4, SLIDE) for k in range(4)], f))
    with m.at(0, front, h0):
        # Timber-coloured panels beside the windows, moving from floor to floor
        for i in range(n):
            for k in range(4):
                u = -6.05 + k * 2.42 + (1.02 if (i + k) % 2 else -1.02)
                m.box(u - .2, u + .2, 0, .06, i * f + .5, i * f + 2.55, 'accentwood', skip='b')
            m.box(-hw, 2.3, 0, .1, i * f - .02, i * f + .16, 'trim', skip='bl')
        # The tall glass side with the rooms' lounge, and the sign beside it
        m.box(2.9, 7.4, 0, .5, 0, H + 1.6, 'trim', .04, 'b')
        with m.at(5.15, .51):
            curtain(m, 3.7, .3, H - .1, n, 3)
    with m.at(5.15, front + .5, h0):
        signboard(m, -1.9, 1.9, H + .2, H + 1.4, .02)
    # The porch where cars and autos stop
    with m.at(-1.6, front):
        m.box(-3.4, 3.4, 0, 2.7, 3.5, 3.85, 'accent', .04, 'b')
        m.box(-3.0, 3.0, .4, 2.3, 3.485, 3.5, 'lamp', skip='t')
        for u in (-3.0, 3.0):
            m.box(u - .2, u + .2, 2.1, 2.5, .03, 3.5, 'trim', .03, 'td')
            m.solid(u - .2, u + .2, 2.1, 2.5)
        signboard(m, -2.0, 2.0, 3.92, 4.8, 2.3)
    for u in (-6.6, 3.4, 6.6):
        pot(m, u, 5.6 if u < 0 else 4.8, .03, .6, 'palm')
    planter(m, 3.0, 7.2, 5.6, 6.2, .03, .45, 'stone')
    parapet(m, -hw, hw, back, front, top, 1.1)
    roofroom(m, -3, 0, -4, -1, top + .02, 2.6)
    for u in (3, 5.2):
        m.box(u - .8, u + .8, -4.4, -2.6, top + .02, top + 1.5, 'white metal', .03, 'd')
    tank(m, -5.6, -4.6, top + .02)
    m.solid(-hw, hw, back, front - .6)


# ---- 18. market ----
@model('market', 'Busy market building', 13.4, 11.4, 3, [(0xeab865, 0xf6ecd4, 0xa83a2e), (0x9cc0b0, 0xf4ecd8, 0x8a3f2a), (0xe39a80, 0xf6e6c8, 0x2f6a5c), (0xe6dcbc, 0xc9793f, 0x35557a)])
def market(m):
    m.lite = True
    f0, f, n = 3.7, 3.0, 2
    w, back, front = 13, -5.3, 3.4
    bays = 4
    bay = w / bays
    m.floor(-w / 2, w / 2, front, 5.4, .1, 'floor')
    m.box(-w / 2, w / 2, front, 5.4, 0, .1, 'stone', skip='bdt')
    c = lambda i: -w / 2 + bay * (i + .5)  # noqa: E731
    block(m, -w / 2, w / 2, back, front, 0, f0, front=[(c(i), bay - .4, .1, 2.7, OPEN) for i in range(bays)], right=[], left=[], back=[(-3, 1, 0, 2.1, DOOR), (3, 1.2, 1, 2.2, SLIDEW)])
    for i in range(bays):
        a, b = c(i) - bay / 2 + .2, c(i) + bay / 2 - .2
        with m.at(0, front, .1):
            shopbay(m, a, b, 2.6, 1.3, counter=False)
            # Baskets piled with fruit, vegetables and flowers
            for k in range(3):
                u = a + .55 + k * (b - a - .9) / 2.2 + .15
                colors = [0xd9402f, 0xe8a33d, 0x5f9a4a, 0xe0c23d, 0xb04a7a, 0xe2762f]
                m.round(u, .3, 0, .42, .3, 'palewood', 9, r2=.4, top=False)
                m.dome(u, .3, .4, .37, .22, tinted('inside', colors[(i * 2 + k) % 6]), 8, 2)
        with m.at(0, front):
            awning(m, a - .1, b + .1, 2.75, 1.5, .5, 'cloth' if i % 2 else 'accentshutter')
            signboard(m, a, b, 2.85, 3.5, .12, 'shop')
    up = range(n)
    front2 = 4.0
    m.box(-w / 2, w / 2, front, front2, f0 - .15, f0, 'trim', skip='b')
    block(m, -w / 2, w / 2, back, front2, f0, n * f, front=rows(up, lambda i: [(c(k), 2.0, 1.25, 2.55, CASEW) for k in range(bays)], f), right=rows(up, lambda i: [(-2, 1.4, .9, 2.3, SLIDEW), (2, 1.4, .9, 2.3, SLIDEW)], f), left=rows(up, lambda i: [(-2, 1.4, .9, 2.3, SLIDEW), (2, 1.4, .9, 2.3, SLIDEW)], f), back=rows(up, lambda i: [(-4, 1.3, .9, 2.3, SLIDEW), (0, .8, 1.4, 2.3, VENT), (4, 1.3, .9, 2.3, SLIDEW)], f))
    with m.at(0, front2):
        for i in up:
            z = f0 + i * f
            for k in range(bays):
                if (i, k) == (1, 1) or (i, k) == (1, 2):
                    continue
                signboard(m, c(k) - 1.25, c(k) + 1.25, z + .3, z + .92, .1, 'shop')
            m.box(-w / 2, w / 2, 0, .5, z + 2.72, z + 2.82, 'trim', skip='b')
        signboard(m, -2.6, 2.6, f0 + f + .15, f0 + f + 1.15, .14)
        for k in range(bays + 1):
            u = min(max(-w / 2 + bay * k, -w / 2 + .12), w / 2 - .12)
            m.box(u - .12, u + .12, 0, .14, f0, f0 + n * f, 'trim', skip='bd')
    top = f0 + n * f
    parapet(m, -w / 2, w / 2, back, front2, top, .9)
    roofroom(m, -5.6, -2.8, back + .6, back + 3.4, top + .02, 2.3)
    for u in (4.8, 3.2):
        tank(m, u, back + 1.4, top + .02, 'tank' if u > 4 else 'whitetank')
    with m.at(0, back, 0, 180):
        pipe(m, 1.5, 0, top)
    m.solid(-w / 2, w / 2, back, front)


# ---- 19. school ----
@model('school', 'School', 25, 17, 2, [(0xf0cf86, 0xf8f0de, 0x9c3f2e), (0xe9e2d0, 0x35657a, 0x35657a), (0xe6a586, 0xf6ecd8, 0x3f5a48), (0xc9d8c4, 0xf4efe2, 0x7a4a2c)])
def school(m):
    f, n = 3.5, 2
    back, front, hw = -8.0, 0.6, 11.6
    ground(m, -12.3, 12.3, front, 8.2, 'path')
    H = f * n
    inner = front - 2.2
    m.lite = True
    # Class rooms behind a long corridor on each floor
    def room(i):
        out = []
        for k in range(6):
            u = -9.6 + k * 3.84
            out += [(u - .95, 1.0, 0.02, 2.2, DOOR), (u + .75, 1.5, .8, 2.2, CASE)]
        return out
    lights_ = lambda i: [(-8.6 + k * 3.44, 2.0, .9, 2.4, CASEW) for k in range(6)]  # noqa: E731
    block(m, -hw, hw, back, inner, .3, H, front=rows(range(n), room, f), right=rows(range(n), lambda i: [(-1.4, 1.6, .9, 2.4, CASEW), (1.6, 1.6, .9, 2.4, CASEW)], f), left=rows(range(n), lambda i: [(-1.4, 1.6, .9, 2.4, CASEW), (1.6, 1.6, .9, 2.4, CASEW)], f), back=rows(range(n), lights_, f))
    m.box(-hw - .1, hw + .1, back - .1, front, 0, .3, 'granite', .02, 'd')
    for i in range(n):
        z = .3 + i * f
        if i:
            m.box(-hw, hw, inner, front, z - .2, z, 'trim', .02, 'b')
        for k in range(9):
            u = -hw + .18 + (2 * hw - .36) * k / 8
            if abs(u) < 1.5 and i == 0:
                continue
            m.box(u - .16, u + .16, front - .36, front - .04, z, z + f - .2, 'trim', skip='td')
            m.solid(u - .16, u + .16, front - .36, front - .04) if not i else None
        for k in range(8):
            a, b = -hw + .34 + (2 * hw - .36) * k / 8, -hw + .02 + (2 * hw - .36) * (k + 1) / 8
            if i:
                railing(m, a, b, front - .2, z, 'bars' if not m.far else 'solid', 'accentmetal')
            for s, c in ((1, a), (-1, b)):
                if i == 0 and k in (3, 4):
                    continue
                m.face([(c, front - .06, z + f - .2), (c + s * .9, front - .06, z + f - .2), (c + s * .28, front - .06, z + f - .5), (c, front - .06, z + f - 1.1)], 'trim', (0, 1, 0))
                m.face([(c, front - .07, z + f - .2), (c + s * .9, front - .07, z + f - .2), (c + s * .28, front - .07, z + f - .5), (c, front - .07, z + f - 1.1)], 'trim', (0, -1, 0))
    top = .3 + H
    m.box(-hw - .3, hw + .3, inner - .001, front + .3, top - .2, top + .02, 'trim', .03, 'b')
    parapet(m, -hw, hw, back, front, top + .02, .8)
    # The middle: a porch, the name, and a clock
    with m.at(0, front):
        for u in (-2.1, 2.1):
            column(m, u, 1.9, 0, 3.2, .2, 'trim')
            m.solid(u - .2, u + .2, 1.7, 2.1)
        m.box(-2.6, 2.6, 0, 2.3, 3.2, 3.5, 'trim', .03, 'b')
        signboard(m, -2.3, 2.3, 3.55, 4.5, 2.1)
        m.box(-2.2, 2.2, -.3, .1, top - .1, top + 2.2, 'wall', .04, 'd')
        m.box(-2.4, 2.4, -.4, .2, top + 2.2, top + 2.36, 'trim', .03)
        for i in range(12):
            a0, a1 = i / 12 * math.tau, (i + 1) / 12 * math.tau
            m.face([(0, .115, top + 1.35), (math.cos(a0) * .6, .115, top + 1.35 + math.sin(a0) * .6), (math.cos(a1) * .6, .115, top + 1.35 + math.sin(a1) * .6)], 'white', (0, 1, 0))
        m.box(-.03, .03, .12, .13, top + 1.35, top + 1.8, 'iron', skip='b')
        m.box(0, .3, .12, .13, top + 1.32, top + 1.38, 'iron', skip='bl')
    steps(m, -1.8, 1.8, 2, front, .15, .35)
    # A yard with a flagless pole base, trees and a compound wall
    for u in (-10.4, -7.4, -4.6, 4.6, 7.4, 10.4):
        planter(m, u - 1.1, u + 1.1, 1.6, 2.2, .03, .35, 'brick')
    compound(m, -12.3, 12.3, 8.25, 1.6, (-2.2, 2.2), side_to=1.2)
    for u in (8, -8):
        tank(m, u, back + 1.6, top + .04)
    with m.at(0, back, 0, 180):
        for u in (-5.2, 5.2):
            pipe(m, u, 0, top)
    m.solid(-hw, hw, back, inner)


# ---- 20. clinic ----
@model('clinic', 'Clinic and medical shop', 11, 11.4, 2, [(0xf0ebdf, 0x3f8a6a, 0x2f7a5a), (0xdbe6e4, 0x35708a, 0x35708a), (0xf0dcc0, 0x7a9a6a, 0x3f6a4a), (0xe6e2da, 0xa85a4c, 0x3a5a6a)])
def clinic(m):
    f0, f = 3.9, 3.2
    hw, back, front = 5.2, -5.3, 2.9
    m.floor(-5.4, 5.4, front, 5.5, .1, 'floor')
    m.box(-5.4, 5.4, front, 5.5, 0, .1, 'stone', skip='bdt')
    block(m, -hw, hw, back, front, 0, f0, front=[(-2.9, 3.8, .1, 2.85, OPEN), (1.0, 1.7, .1, 2.5, GLASSDOOR), (3.5, 2.0, .9, 2.4, {**SLIDE, 'glass': 'curtain'})], right=[(-1, 1.8, 1, 2.4, SLIDEW), (2, 1.2, 1, 2.4, SLIDEW)], left=[(1, 1.8, 1, 2.4, SLIDEW)], back=[(-2, 1, 0, 2.1, DOOR), (2, 1.4, 1, 2.3, SLIDEW)])
    with m.at(0, front, .1):
        shopbay(m, -4.8, -1.0, 2.75, trade='medical')
    with m.at(0, front):
        signboard(m, -4.9, -.9, 2.95, 3.7, .12, 'shop')
        signboard(m, -.3, 2.9, 2.95, 3.7, .12)
        m.box(-.4, 2.5, 0, 1.3, 2.68, 2.8, 'accent', .02, 'b')
        for a, b, c, d in ((3.55, 4.65, 3.18, 3.48), (3.95, 4.25, 2.88, 3.78)):  # A green plus, the usual mark of a medical shop
            m.box(a, b, .02, .14 if a < 3.9 else .15, c, d, 'greenmark', skip='b')
        m.box(-.95, -.55, 0, .14, .1, f0 - .16, 'accent', .02, 'bd')
    # A ramp with a rail, for wheelchairs
    m.face([(5.2, 3.3, .02 + .1), (5.2, 4.3, .12), (2.0, 4.3, .25), (2.0, 3.3, .25)], 'concrete', (-.05, 0, 1))
    m.face([(5.2, 4.3, .1), (2.0, 4.3, .1), (2.0, 4.3, .25), (5.2, 4.3, .12)], 'concrete', (0, 1, 0))
    m.box(.1, 2.0, 2.9, 4.3, .1, .25, 'stone', .015, 'bd')
    railing(m, 2.0, 5.1, 4.36, .1, 'lines', 'steel', 1.0)
    m.solid(2.0, 5.1, 4.3, 4.4, 1.1)
    m.box(-hw, hw, front, front + .5, f0 - .16, f0, 'trim', .02, 'b')
    up2 = front + .5
    blind = {**SLIDE, 'arch': 'trim'}
    block(m, -hw, hw, back, up2, f0, f, front=[(-3.4, 2.0, .8, 2.4, blind), (0, 2.0, .8, 2.4, blind), (3.4, 2.0, .8, 2.4, blind)], right=[(-1.6, 1.6, .9, 2.4, SLIDEW), (1.8, 1.6, .9, 2.4, SLIDEW)], left=[(-1.6, 1.6, .9, 2.4, SLIDEW), (1.8, 1.6, .9, 2.4, SLIDEW)], back=[(-2.6, 1.4, .9, 2.3, SLIDEW), (0, .7, 1.4, 2.3, VENT), (2.6, 1.4, .9, 2.3, SLIDEW)])
    top = f0 + f
    with m.at(0, up2):
        m.box(-hw - .05, hw + .05, 0, .3, top - .3, top, 'trim', .02, 'b')
        for u in (-1.7, 1.7):
            aircon(m, u, f0 + .2)
    parapet(m, -hw, hw, back, up2, top, .9)
    roofroom(m, -4.6, -2, back + .5, back + 3.1, top + .02, 2.3)
    tank(m, 3.8, back + 1.3, top + .02, 'whitetank')
    solar(m, .8, -1.4, top + .02)
    with m.at(0, back, 0, 180):
        pipe(m, -1.2, 0, top)
    for u in (-.2, 2.3):
        pot(m, u, 3.3 if u < 0 else 3.25, .1 if u < 0 else .25, .34, 'green')
    # A bench for people who wait
    m.box(-3.6, -1.6, 4.6, 5.0, .5, .56, 'palewood', .015)
    for u in (-3.4, -1.8):
        m.box(u - .04, u + .04, 4.63, 4.97, .1, .5, 'iron', skip='td')
    m.solid(-3.6, -1.6, 4.55, 5.0, .6)
    m.solid(-hw, hw, back, front)


# ---- two small ones, for the many narrow plots on the map ----
@model('shop-small', 'One shop with a home above', 6.2, 8.7, 2, [(0xc9d6c0, 0xf4efe2, 0x9c3f2e), (0xe9c078, 0xf6efe0, 0x2f6a5c), (0xe2a68c, 0xf3e6cf, 0x35557a), (0xeadcc0, 0xb8644a, 0x5a4038)])
def shop_small(m):
    with m.at(0, -1.6):
        shoprow(m, 1, 2, 5.8, back=-2.2)


@model('house-slim', 'Narrow house', 6.4, 9, 3, [(0xeec9a0, 0xf6efe0, 0x7a4a2c), (0xb9cdc6, 0xf4f0e6, 0x3a4a55), (0xefe4cc, 0xa8553c, 0x4a4038), (0xe4b0a0, 0xf6ead6, 0x35564a)])
def house_slim(m):
    f = 3.05
    hw, back, front = 2.95, -4.2, 2.3
    ground(m, -3.05, 3.05, front, 4.3, 'floor')
    sides = lambda i: [(-1.4, 1.2, .9, 2.25, SLIDEW), (1.3, .6, 1.5, 2.2, VENT)]  # noqa: E731
    block(m, -hw, hw, back, front, 0, 3 * f, front=[(-1.55, 1.1, 0, 2.2, DOOR), (1.1, 2.0, .85, 2.25, SLIDEW)] + rows((1, 2), lambda i: [(-1.35, 1.9, .02, 2.35, TALL), (1.6, 1.2, .8, 2.35, {**SLIDEW, 'arch': 'trim'})], f),
          right=rows((0, 1, 2), sides, f), left=rows((0, 1, 2), sides, f), back=[(-1.4, .95, 0, 2.1, DOOR)] + rows((1, 2), lambda i: [(-1.3, 1.2, .9, 2.25, SLIDEW)], f) + rows((0, 1, 2), lambda i: [(1.4, .6, 1.5, 2.2, VENT)], f))
    with m.at(0, front):
        for i in (1, 2):
            balcony(m, -hw + .02, .55, i * f, 1.15, 'glass' if i == 2 else 'bars', 'steel' if i == 2 else 'iron', plants=i == 1)
        m.box(-hw, .75, 0, 1.25, 3 * f - .16, 3 * f - .02, 'trim', .02, 'b')
        m.box(.62, .8, 0, .3, f - .1, 3 * f - .16, 'accent', .02, 'b')
        aircon(m, 1.7, f + .02) if not m.far else None
        walllamp(m, -.75, 2.0)
    top = 3 * f
    parapet(m, -hw, hw, back, front, top, .85)
    roofroom(m, -2.5, -.1, back + .4, back + 2.8, top + .02, 2.3)
    tank(m, 1.9, back + 1.0, top + .02)
    solar(m, 1.6, .5, top + .02)
    with m.at(0, back, 0, 180):
        pipe(m, .2, 0, top)
    compound(m, -3.05, 3.05, 4.3, 1.25, (-2.5, -.6), side_to=front - .8)
    planter(m, .2, 2.7, 3.5, 4.0, .03, .3, 'trim')
    m.solid(-hw, hw, back, front)


@model('shop-row', 'Shallow shop with a home above', 6.2, 6.7, 2, [(0xe6c79a, 0xf4efe2, 0x35557a), (0xbfd0cb, 0xf6efe0, 0x9c3f2e), (0xe8b09a, 0xf3e6cf, 0x2f6a5c), (0xe9dcb4, 0x8a6a4a, 0x5a2f3a)])
def shop_row(m):
    with m.at(0, -2.9):
        shoprow(m, 1, 2, 5.8, back=.1)


@model('house-row', 'Shallow house', 7, 5.4, 2, [(0xf0d6a4, 0xf6efe0, 0x35564a), (0xd99f86, 0xf4ecdc, 0x4a3a40), (0xc6d4be, 0xf6f0e2, 0x7a4a2c), (0xe9e0cc, 0x6f8790, 0x3a4a55)])
def house_row(m):
    f = 3.05
    hw, back, front = 3.3, -2.5, 1.3
    ground(m, -3.35, 3.35, front, 2.6, 'floor')
    side = lambda i: [(0, 1.3, .9, 2.25, SLIDEW)]  # noqa: E731
    block(m, -hw, hw, back, front, 0, 2 * f, front=[(-.2, 1.1, .15, 2.3, DOOR), (-2.1, 1.4, .85, 2.25, CASEW), (1.9, 1.7, .85, 2.25, CASEW), (-1.6, 1.9, f + .02, f + 2.35, {**TALL, 'frame': 'wood'}), (1.6, 1.6, f + .8, f + 2.3, CASEW)],
          right=rows((0, 1), side, f), left=rows((0, 1), side, f), back=[(-1.8, .95, 0, 2.1, DOOR)] + rows((0, 1), lambda i: [(1.6, 1.3, .9, 2.25, SLIDEW)], f) + rows((1,), lambda i: [(-1.6, 1.3, .9, 2.25, SLIDEW)], f))
    with m.at(0, front):
        balcony(m, -3.05, -.1, f, 1.05, 'bars', 'iron', plants=True)
        shade(m, -2.8, -.4, f + 2.45, out=.6)
        steps(m, -.9, .5, 1, 0, .15, .6)
        aircon(m, 2.2, f + .02)
        walllamp(m, .6, 2.0)
        for u in (-3.0, .95):
            pot(m, u, .75, .03, .36, 'flower')
    top = 2 * f
    parapet(m, -hw, hw, back, front, top, .85)
    roofroom(m, -3.0, -.6, back + .4, back + 2.8, top + .02, 2.3)
    tank(m, 2.2, back + 1.1, top + .02)
    with m.at(0, back, 0, 180):
        pipe(m, 0, 0, top)
    m.solid(-hw, hw, back, front)
