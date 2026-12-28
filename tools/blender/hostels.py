"""PGs: houses where students and office workers rent a bed. The ground floor is open, so you can walk in to the desk and see a room."""
from models import CASEW, DOOR, OPEN, SLIDEW, VENT, model
from parts import *  # noqa: F403
from shapes import tinted

CLOTHES = [0xd8563f, 0x3f6fa8, 0xf0ead8, 0x4f8f5c, 0xe8b23a, 0x8a4f8a, 0x2f3f5f, 0xf2f0ea, 0xc77a9a, 0x5a9aa8]


def cloth(m, corners, paint):
    """A thin piece of cloth that is seen from both sides."""
    m.face(corners, paint, (0, 1, 0))
    m.face([(u, o - .012, z) for u, o, z in corners], paint, (0, -1, 0))


def laundry(m, u0, u1, o, z, seed=0):
    """Washing on a line: shirts, trousers and towels, a little uneven."""
    m.stick((u0, o, z), (u1, o, z), .008, 'steel', 3)
    if m.far:
        return m.box(u0 + .3, u1 - .3, o - .01, o + .01, z - .6, z, tinted('cream', CLOTHES[seed % 10]))
    u, i = u0 + .15, seed
    while u < u1 - .62:
        paint, kind, sway = tinted('cream', CLOTHES[(i * 7) % 10]), i % 4, .03 * math.sin(i * 2.3)
        if kind == 0:  # A shirt
            cloth(m, [(u + .1, o + sway, z - .66), (u + .48, o + sway, z - .66), (u + .46, o, z), (u + .12, o, z)], paint)
            for s, a in ((-1, u + .12), (1, u + .46)):
                cloth(m, [(a, o, z), (a + s * .15, o + sway * .5, z - .2), (a + s * .06, o + sway * .5, z - .27), (a + s * .005, o + sway * .4, z - .2)], paint)
            u += .72
        elif kind == 1:  # Trousers
            for a in (u + .02, u + .2):
                cloth(m, [(a + .01, o + sway, z - .92), (a + .15, o + sway, z - .92), (a + .17, o, z), (a, o, z)], paint)
            u += .5
        else:  # A towel or a sheet with a stripe
            w = .5 if kind == 2 else .8
            if u + w > u1 - .1:
                break
            cloth(m, [(u, o + sway, z - .7), (u + w, o + sway, z - .66), (u + w, o, z), (u, o, z)], paint)
            cloth(m, [(u, o + sway + .004, z - .62), (u + w, o + sway + .004, z - .58), (u + w, o + sway + .004, z - .52), (u, o + sway + .004, z - .56)], 'white')
            u += w + .12
        i += 1


def fan(m, u, o, z):
    """A ceiling fan. z is the ceiling."""
    m.stick((u, o, z), (u, o, z - .28), .018, 'white metal', 5)
    m.round(u, o, z - .36, z - .26, .1, 'white metal', 10, bottom=True)
    for k in range(3):
        with m.at(u, o, z - .31, k * 120 + 20):
            m.box(-.07, .07, .1, .62, -.008, .008, 'white metal')


def cot(m, u, o, turn, color):
    """A steel cot with a mattress, a pillow and a folded blanket. Its head is at the back."""
    with m.at(u, o, 0, turn):
        m.box(-.46, .46, -.98, .98, .3, .36, 'iron', .01)
        for a in (-.43, .43):
            for b in (-.95, .95):
                m.box(a - .022, a + .022, b - .022, b + .022, .003, .3, 'iron', skip='td')
        for b, h in ((-.97, .92), (.97, .62)):
            m.stick((-.43, b, .3), (-.43, b, h), .02, 'iron', 5)
            m.stick((.43, b, .3), (.43, b, h), .02, 'iron', 5)
            m.stick((-.43, b, h), (.43, b, h), .02, 'iron', 5)
            for k in range(1, 5):
                a = -.43 + .86 * k / 5
                m.stick((a, b, .34), (a, b, h), .009, 'iron', 3)
        m.box(-.44, .44, -.94, .94, .363, .5, tinted('cream', color), .035)
        m.box(-.445, .445, -.1, .945, .47, .52, tinted('cream', 0xe9e2d2), .02)
        m.box(-.3, .3, -.9, -.56, .5, .61, 'white', .045)
        m.box(-.26, .26, .5, .82, .522, .62, tinted('cream', CLOTHES[color % 10]), .03)


def shoes(m, u0, u1, o0, o1, z):
    """A rack with a few pairs of shoes and slippers."""
    for k in (0, .26, .52):
        m.box(u0, u1, o0, o1, z + .06 + k, z + .085 + k, 'steel')
    for u in (u0, u1):
        m.box(u - .015, u + .015, o0 + .01, o1 - .01, z, z + .62, 'steel')
    for k in range(3):
        n = int((u1 - u0) / .26)
        for i in range(n):
            if (i * 5 + k * 3) % 4 == 3:
                continue
            c = u0 + .15 + i * .26
            for s in (-.055, .055):
                m.box(c + s - .04, c + s + .04, o0 + .03, o1 - .02, z + .086 + k * .26, z + .15 + k * .26, tinted('red', [0x2c2c30, 0x8a4a2c, 0xe6e2da, 0x3a5f8f, 0xb8443a][(i + k * 2) % 5]), .02, 'd')


def bucket(m, u, o, z, color):
    m.round(u, o, z, z + .3, .12, tinted('blue', color), 10, r2=.16, top=False)
    m.round(u, o, z, z + .24, .125, 'dark', 10, r2=.14)


def desk(m, u0, u1, o0, o1, z):
    """Where the owner sits: a register, a bell, a phone and a small flag."""
    m.box(u0, u1, o0, o1, z, z + .98, 'accentwood', .02, 'd')
    m.box(u0 - .06, u1 + .06, o0 - .05, o1 + .08, z + .98, z + 1.04, 'slab', .02)
    n = 4
    for i in range(n):  # Panels on the front
        a, b = u0 + (u1 - u0) * i / n + .06, u0 + (u1 - u0) * (i + 1) / n - .06
        m.box(a, b, o1, o1 + .018, z + .12, z + .86, 'palewood', .008, 'b')
    top, c = z + 1.04, (o0 + o1) / 2
    with m.at(u0 + .55, c, top, 12):
        m.box(-.24, .24, -.16, .16, 0, .03, tinted('cream', 0x7a2430), .01, 'd')
        m.box(-.22, -.005, -.145, .145, .03, .045, 'white', .005, 'd')
        m.box(.005, .22, -.145, .145, .03, .045, 'white', .005, 'd')
    m.round(u0 + 1.05, c + .1, top, top + .02, .07, 'steel', 10)
    m.dome(u0 + 1.05, c + .1, top + .02, .055, .045, 'copper', 10, 3)
    with m.at(u1 - .28, c + .02, top, -20):
        m.box(-.1, .1, -.13, .13, 0, .05, 'dark', .015, 'd')
        m.box(-.12, .12, -.13, -.06, .06, .1, 'dark', .02)
        m.box(-.02, .02, -.12, -.07, .05, .07, 'dark')
    m.round(u1 - .62, c + .12, top, top + .03, .06, 'wood', 8)
    m.stick((u1 - .62, c + .12, top), (u1 - .62, c + .12, top + .42), .008, 'steel', 5)
    for lo, hi, paint in ((.25, .335, tinted('red', 0xd3202a)), (.335, .42, tinted('yellow', 0xffc91f))):
        cloth(m, [(u1 - .61, c + .12, top + lo), (u1 - .36, c + .14, top + lo - .01), (u1 - .36, c + .14, top + hi - .01), (u1 - .61, c + .12, top + hi)], paint)


def keyboard(m, u, z):
    """The wooden board with the keys of all rooms, on a wall."""
    m.box(u - .55, u + .55, 0, .03, z, z + .8, 'wood', .01, 'b')
    m.box(u - .5, u + .5, .03, .036, z + .05, z + .75, 'palewood', skip='b')
    for r in range(3):
        for k in range(6):
            a, h = u - .4 + k * .16, z + .62 - r * .23
            m.box(a - .012, a + .012, .036, .065, h, h + .02, 'steel', skip='b')
            if (r * 6 + k * 5) % 7 != 2:
                m.box(a - .022, a + .022, .045, .055, h - .1, h, tinted('yellow', [0xe0b040, 0xc8402f, 0x3f7fae][(k + r) % 3]))


def inner(m, u0, u1, o0, o1, z0, z1, holes=(), paint='inside', floor='floor', back=None):
    """A room seen from the inside. holes are the openings in its front wall."""
    m.floor(u0, u1, o0, o1, z0 + .004, floor)
    m.floor(u0, u1, o0, o1, z1, 'white', -1)
    m.panel(u0, u1, z0, z1, o0, back or paint)
    m.face([(u0, o0, z0), (u0, o1, z0), (u0, o1, z1), (u0, o0, z1)], paint, (1, 0, 0))
    m.face([(u1, o0, z0), (u1, o1, z0), (u1, o1, z1), (u1, o0, z1)], paint, (-1, 0, 0))
    if holes:
        with m.at((u0 + u1) / 2, o1, 0, 180):
            c = (u0 + u1) / 2
            wall(m, u1 - u0, z0, z1, [(c - b, c - a, lo, hi, OPEN) for a, b, lo, hi in holes], paint)
    m.box((u0 + u1) / 2 - .6, (u0 + u1) / 2 + .6, (o0 + o1) / 2 + .5, (o0 + o1) / 2 + .56, z1 - .07, z1 - .02, 'lamp', skip='t')


def hostel(m, w, floors, rooms, split):
    """w wide, with this many rooms on each upper floor. split is where the wall between the sample room and the hall is, or None."""
    hw, back, front, edge, end = w / 2, -5.75, 3.0, 4.35, 6.0
    f0, f, base = 3.35, 3.0, .15
    m.box(-hw, hw, front, edge + .1, 0, base, 'stone', .015, 'bd')
    m.floor(-hw + .02, hw - .02, front, edge + .08, base + .004, 'floor')
    m.floor(-hw + .19, hw - .19, front - .21, front, base + .003, 'floor')
    ground(m, -hw, hw, edge + .1, end, 'path', .02)
    hall = (-hw + .2 if split is None else split + .1, hw - .2)
    room = None if split is None else (-hw + .2, split - .1)
    gate = (hall[0] + .35, hall[1] - .35, base, 2.85)
    holes = [gate]
    if room:
        door, view = (room[0] + .25, room[0] + 1.4, base, 2.3), (room[0] + 1.85, room[1] - .2, 1.0, 2.3)
        holes += [door, view]
    middle = lambda a, b, lo, hi, s=OPEN: ((a + b) / 2, b - a, lo, hi, s)  # noqa: E731
    block(m, -hw, hw, back, front, 0, f0, front=[middle(*h) for h in holes], right=[(-2.8, 1.2, 1.2, 2.3, SLIDEW)], left=[(3.0, 1.2, 1.2, 2.3, SLIDEW)], back=[(-1.4, 1, 0, 2.1, DOOR), (1.4, 1.3, 1, 2.3, SLIDEW)], paint=lambda u, z: 'wall' if z > .9 or z < 0 else 'trim', cuts=(.9,))
    for a, b, lo, hi in holes:
        with m.at(0, front):
            reveal(m, a, b, lo, hi, .2, 'trim', lo > .5)
    deep, close = -.6, -1.5  # How far the hall and the room go back
    if m.far:
        m.floor(-hw + .2, hw - .2, deep, front, base + .004, 'floor')
        m.panel(*hall, base, f0 - .1, deep, 'inside')
        if room:
            m.panel(*room, base, f0 - .1, deep, tinted('inside', 0xb9a078))
        m.box(hall[1] - 2.5, hall[1] - .4, .5, 1.05, base, 1.2, 'accentwood', skip='bd')
        m.shop(hall[1] - 1.45, .05, 3, 'pg')
    else:
        low = f0 - .25
        inner(m, *hall, deep, front - .2, base, low, [gate])
        fan(m, (hall[0] + hall[1]) / 2, 1.2, low)
        desk(m, hall[1] - 2.5, hall[1] - .5, .5, 1.05, base)
        m.shop(hall[1] - 1.45, .05, 3, 'pg')
        with m.at(0, deep, base):
            keyboard(m, hall[1] - .95, 1.25)
            m.box(hall[1] - 2.9, hall[1] - 1.75, 0, .03, 1.28, 1.95, 'darkwood', .01, 'b')
            m.sign(hall[1] - 2.325, 1.615, .036, 1.05, .57, 'info')
            with m.at(hall[1] - 1.65, .0, 2.35):  # A clock
                for k in range(12):
                    a, b = k / 12 * math.tau, (k + 1) / 12 * math.tau
                    m.face([(0, .04, 0), (math.cos(a) * .17, .04, math.sin(a) * .17), (math.cos(b) * .17, .04, math.sin(b) * .17)], 'white', (0, 1, 0))
                    m.face([(math.cos(a) * .17, 0, math.sin(a) * .17), (math.cos(a) * .17, .045, math.sin(a) * .17), (math.cos(b) * .17, .045, math.sin(b) * .17), (math.cos(b) * .17, 0, math.sin(b) * .17)], 'dark', normals=[(math.cos(a), 0, math.sin(a)), (math.cos(a), 0, math.sin(a)), (math.cos(b), 0, math.sin(b)), (math.cos(b), 0, math.sin(b))])
                m.box(-.008, .008, .042, .048, -.01, .12, 'dark')
                m.box(-.01, .09, .042, .048, -.008, .008, 'dark')
            a = hall[0] + .25  # The way to the rooms upstairs
            m.panel(a, a + 1.0, .004, 2.1, .012, 'dark')
            for u0, u1 in ((a - .07, a), (a + 1.0, a + 1.07)):
                m.box(u0, u1, 0, .06, .004, 2.17, 'accentwood', skip='bd')
            m.box(a, a + 1.0, 0, .06, 2.1, 2.17, 'accentwood', skip='blr')
            for i in range(6):
                m.box(a, a + 1.0, .013, .02 + .001 * i, .004 + i * .18, .15 + i * .18, tinted('slab', 0x9a9186 - i * 0x101010), skip='blrd')
        # Water for everyone: a blue can upside down on its stand
        u, o = hall[1] - 3.15, -.3
        m.box(u - .16, u + .16, o - .16, o + .16, base, base + .95, 'offwhite', .02, 'd')
        m.box(u - .1, u + .1, o + .16, o + .2, base + .62, base + .72, tinted('blue', 0x3a86c8), .01, 'b')
        m.round(u, o, base + .95, base + 1.02, .07, tinted('glassblue', 0x6fb4e0), 10, r2=.13, top=False)
        m.round(u, o, base + 1.02, base + 1.36, .135, tinted('glassblue', 0x6fb4e0), 12)
        shoes(m, hall[0] + .45, hall[0] + 1.75, front + .02, front + .34, base + .005)
        for k in range(2):
            with m.at(hall[0] + .34, .5 + k * .62, base, 90):
                chair(m)
        if room:
            inner(m, *room, close, front - .2, base, low, [door, view], tinted('inside', 0xbfd6cf))
            fan(m, sum(room) / 2, .4, low)
            with m.at(0, 0, base):
                cot(m, room[0] + .52, -.45, 180, 0x5f8fc0)
                cot(m, room[1] - .52, -.45, 180, 0xd88a5a)
                c = sum(room) / 2
                m.box(c - .42, c + .42, close, close + .5, .004, 1.95, 'steel', .015, 'bd')  # The steel cupboard
                m.box(c - .008, c + .008, close + .5, close + .506, .1, 1.88, 'iron', skip='b')
                m.box(c + .04, c + .06, close + .5, close + .53, .95, 1.15, 'white metal', skip='b')
                u = room[1] - .42  # A study table under the window
                m.box(u - .38, u + .38, 1.35, 2.35, .7, .74, 'palewood', .01)
                for a in (-.34, .34):
                    for b in (1.4, 2.3):
                        m.box(u + a - .02, u + a + .02, b - .02, b + .02, .004, .7, 'iron', skip='td')
                for i, h in enumerate((.05, .035, .05, .04)):
                    m.box(u - .1, u + .14, 1.5 + (i % 2) * .02, 1.82, .74 + i * .045, .74 + i * .045 + h - .006, tinted('cream', CLOTHES[i * 3 % 10]), .004)
                with m.at(u - .62, 1.85, 0, 90):
                    chair(m)
                with m.at(room[0], 1.6, 0, 90):  # Clothes on hooks
                    m.box(-.5, .5, 0, .025, 1.6, 1.68, 'wood', skip='b')
                    for i in range(3):
                        m.box(-.36 + i * .34 - .13, -.36 + i * .34 + .13, .03, .09, .95 + i * .06, 1.62, tinted('cream', CLOTHES[(i * 3 + 1) % 10]), .03)
            for a, b, lo, hi in (view,):  # The grille
                for i in range(1, 6):
                    m.box(a, b, front - .11, front - .095, lo + (hi - lo) * i / 6 - .008, lo + (hi - lo) * i / 6 + .008, 'iron', skip='lr')
                for i in range(1, 9):
                    c = a + (b - a) * i / 9
                    m.box(c - .008, c + .008, front - .126, front - .111, lo, hi, 'iron', skip='td')
        with m.at(0, front):
            walllamp(m, gate[0] - .16, 2.3)
            walllamp(m, gate[1] + .16, 2.3)
        for i, color in enumerate((0x3a86c8, 0xc8402f)):
            bucket(m, hw - .35, front + .3 + i * .36, base, color)
    # What stops you. The hall and the room are open, everything behind them is not. Their floor is one step up.
    m.solid(-hw + .1, hw - .1, close if room else deep, front, base)
    m.solid(-hw, hw, back, close if room else deep)
    if room:
        m.solid(split - .1, hw, close, deep)
        m.solid(split - .1, split + .1, deep, front)
        m.solid(door[1], view[1] + .3, front - .2, front)
        m.solid(-hw, door[0], front - .2, front)
    for a, b in ((-hw, -hw + .2), (hw - .2, hw)):
        m.solid(a, b, close if room else deep, front)
    m.solid(hall[0] - .1, gate[0], front - .2, front)
    m.solid(gate[1], hw, front - .2, front)
    # Rooms along an open corridor on every floor
    height, step = floors * f, w / rooms
    up = range(floors)
    def doors(i):
        out = []
        for k in range(rooms):
            c = -hw + step * (k + .5)
            out += [(c - step * .24, .9, .02, 2.1, DOOR), (c + step * .2, min(1.15, step * .4), .85, 2.1, CASEW)]
        return out
    m.lite = True
    sides = lambda i: [(-2.2, 1.2, .9, 2.2, SLIDEW), (1.0, .6, 1.5, 2.2, VENT)]  # noqa: E731
    block(m, -hw, hw, back, front, f0, height, front=rows(up, doors, f), right=rows(up, sides, f), left=rows(up, sides, f), back=rows(up, lambda i: [(-hw + step * (k + .5), .6 if (i + k) % 2 else 1.2, 1.5 if (i + k) % 2 else .9, 2.2, VENT if (i + k) % 2 else SLIDEW) for k in range(rooms)], f))
    m.lite = False
    for i in up:
        z = f0 + i * f
        m.box(-hw, hw, front, edge, z - .16, z, 'trim', .02, 'b')
        m.box(-hw, hw, edge - .16, edge - .05, z, z + .32, 'accent' if i % 2 == 0 else 'trim', skip='lrd')
        m.lite = True
        railing(m, -hw + .1, hw - .1, edge - .1, z + .32, 'bars', 'iron', .72)
        m.lite = False
        for s in (-1, 1):
            with m.at(s * (hw - .06), (front + edge) / 2, 0, 90 * s):
                m.box(-(edge - front) / 2 + (.02 if s > 0 else .1), (edge - front) / 2 - (.1 if s > 0 else .02), -.05, .05, z, z + 1.0, 'wall', skip='d')
        for k in range(rooms + 1):
            u = min(max(-hw + step * k, -hw + .13), hw - .13)
            m.box(u - .1, u + .1, edge - .2, edge - .01, z, z + f - .16, 'trim', skip='td')
        for k in range(rooms):
            c = -hw + step * (k + .5)
            if (k * 2 + i) % 3 != 1:
                laundry(m, c - step / 2 + .18, c + step / 2 - .18, edge - .32, z + 2.45, k * 3 + i * 5)
            if (k + i) % 2 == 0:
                m.spot(c + step * .12, edge - .55, z, 'balcony')
            elif i:
                m.spot(c - step * .2, edge - .55, z, 'balcony')
    top = f0 + height
    m.box(-hw, hw, front, edge + .12, top - .16, top, 'trim', .02, 'b')
    parapet(m, -hw, hw, back, edge, top + .001, .95)
    roofroom(m, -hw + .7, -hw + 3.2, back + .6, back + 3.2, top + .03, 2.35)
    tank(m, hw - 1.2, back + 1.3, top + .03)
    tank(m, hw - 2.9, back + 1.3, top + .03, 'whitetank')
    solar(m, .5 if w > 9 else 1.4, -1.6, top + .03)
    for u in (-hw + 1.2, hw - .9):  # Washing lines on the roof
        m.stick((u, 1.5, top + .02), (u, 1.5, top + 1.9), .025, 'steel', 5)
        m.stick((u, 3.0, top + .02), (u, 3.0, top + 1.9), .025, 'steel', 5)
    laundry(m, -hw + 1.2, hw - .9, 1.5, top + 1.85, 2)
    laundry(m, -hw + 1.2, hw - .9, 3.0, top + 1.8, 7)
    with m.at(0, edge):
        signboard(m, max(-hw + .3, hall[0]), hw - .3, f0 + .1, f0 + 1.12, .0)
        if room:
            with m.at(0, front - edge):
                signboard(m, room[0] + .15, room[1] - .1, 2.42, 3.05, .0, 'info')
    with m.at(0, back, 0, 180):
        for u in (-hw + .4, .2):
            pipe(m, u, 0, top)
        for i in range(0, floors, 2):
            aircon(m, 2.6, f0 + i * f + .35)
    with m.at(hw, 0, 0, 90):
        pipe(m, 2.6, 0, top)
    planter(m, -hw + .2, -hw + 1.8, end - .7, end - .15, .02, .4, 'brick')


PG = [(0xf3d9a4, 0xfaf3e2, 0xb5432e), (0xbcd6d0, 0xf6f1e4, 0x2f5f6e), (0xf0b9a0, 0xfbf0df, 0x7a3b52), (0xcfd9a8, 0xf7f3e2, 0x8a5a24)]


@model('pg-house', 'PG with a hall, a sample room and three floors', 13.2, 12.4, 4, PG, limit=11000)
def pg_house(m):
    hostel(m, 12.8, 3, 4, -1.7)


@model('pg-slim', 'Narrow PG with four floors', 8.6, 12.4, 5, PG, limit=9000)
def pg_slim(m):
    hostel(m, 8.2, 4, 3, None)
