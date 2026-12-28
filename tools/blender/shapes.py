"""Collects the faces of one model, then turns them into a Blender mesh and a file for the game.

Directions inside a model, seen by someone standing in front of it:
  u  to the right      o  out, towards the viewer      z  up      (metres)
The front of every model faces -Y in Blender, which is south (+z) in the game.
"""
import math
import random
from contextlib import contextmanager

import numpy as np
from mathutils import Vector
from mathutils.bvhtree import BVHTree

from surfaces import LAYER, SURFACES

# Which colour a face takes: its own, or one that each building in the city chooses for itself.
OWN, WALL, TRIM, ACCENT = 0, 1, 2, 3


class Paint:
    """A surface with a colour. glow is 0 to 1, for lamps and lit rooms."""

    def __init__(self, layer, color=0xffffff, slot=OWN, glow=0.0):
        self.layer, self.color, self.slot, self.glow = LAYER[layer], tuple((color >> s & 255) / 255 for s in (16, 8, 0)), slot, glow
        self.metres = SURFACES[layer][0]


P = {
    'wall': Paint('plaster', 0xffffff, WALL), 'trim': Paint('plaster', 0xffffff, TRIM), 'accent': Paint('plaster', 0xffffff, ACCENT),
    'accentwood': Paint('wood', 0xffffff, ACCENT), 'accentmetal': Paint('metal', 0xffffff, ACCENT), 'cloth': Paint('cloth', 0xffffff, ACCENT),
    'accentshutter': Paint('shutter', 0xffffff, ACCENT), 'cream': Paint('cloth', 0xf3ead8), 'white': Paint('plaster', 0xf2eee6), 'offwhite': Paint('solid', 0xe9e5db),
    'inside': Paint('plaster', 0xe6d3b4, glow=.10), 'dark': Paint('plaster', 0x4a413b), 'brick': Paint('brick', 0xb5644a), 'stone': Paint('stone', 0xb9aa96), 'granite': Paint('stone', 0x8f8a86),
    'concrete': Paint('concrete', 0xb4aea5), 'roof': Paint('concrete', 0xb9ab99), 'slab': Paint('concrete', 0xd3cabc),
    'glass': Paint('glass', 0x5b717b), 'glassblue': Paint('glass', 0x6f8c92), 'glasswarm': Paint('glass', 0x8a7350, glow=.16), 'curtain': Paint('glass', 0xa79f90),
    'steel': Paint('metal', 0x8d9296), 'iron': Paint('metal', 0x34363a), 'white metal': Paint('metal', 0xe8e6e0), 'copper': Paint('metal', 0xb0703f),
    'frame': Paint('metal', 0xe6e2da), 'darkframe': Paint('metal', 0x2f3135), 'wood': Paint('wood', 0x8a5a38), 'darkwood': Paint('wood', 0x5e3a26), 'palewood': Paint('wood', 0xb98a5c),
    'rooftile': Paint('rooftile', 0xb4573a), 'floor': Paint('floortile', 0xc9bba6), 'darkfloor': Paint('floortile', 0x8b7f74), 'path': Paint('stone', 0xa89c8c),
    'tank': Paint('solid', 0x24262b), 'whitetank': Paint('solid', 0xe6e3dc), 'pot': Paint('solid', 0xa9593b), 'soil': Paint('concrete', 0x5a4433), 'grass': Paint('concrete', 0x6f8748),
    'lamp': Paint('solid', 0xffe3b0, glow=1.0), 'panel': Paint('glass', 0x2c4468), 'pipe': Paint('solid', 0xcfc9be), 'red': Paint('solid', 0xb93a2c), 'green': Paint('solid', 0x3f7a4c), 'yellow': Paint('solid', 0xe0b040),
    'blue': Paint('solid', 0x35608f), 'greenmark': Paint('solid', 0x2f9e5b, glow=.4), 'shutter': Paint('shutter', 0x9ba3a6),
}


def tinted(name, color):
    base = P[name]
    paint = Paint('solid', color, base.slot, base.glow)
    paint.layer, paint.metres = base.layer, base.metres
    return paint


class Shape:
    """far=True leaves out small things and bevels, for the version that is seen from a distance."""

    def __init__(self, name, far=False):
        self.name, self.far = name, far
        self.lite = False  # For tall buildings with very many windows.
        self.ultra = False  # For towers: only the glass, its depth and one bar.
        self.random = random.Random(name)
        self.points, self.normals, self.uvs, self.kinds, self.colors, self.index = [], [], [], [], [], []
        self.frames = [(0.0, 0.0, 0.0, 1.0, 0.0)]
        self.signs, self.shops, self.plants, self.solids = [], [], [], []
        self.spots = []  # Where someone may stand on a balcony or a roof, and where a flag may fly.
        self.walls = []  # Solid lines, for buildings that are not boxes.
        self.parts = []  # Every box and pillar, so that what you see is also what you bump into.

    # ---- where we are building ----
    @contextmanager
    def at(self, u=0, o=0, z=0, turn=0):
        """Everything inside is placed from here. turn 90 looks to the right side of the building."""
        x, y, h, c, s = self.frames[-1]
        a = math.radians(turn)
        self.frames.append((*self.place((u, o, z))[:2], h + z, c * math.cos(a) - s * math.sin(a), s * math.cos(a) + c * math.sin(a)))
        yield self
        self.frames.pop()

    def place(self, p):
        x, y, h, c, s = self.frames[-1]
        u, o, z = p
        return (x + u * c + o * s, y + u * s - o * c, h + z)

    def lean(self, n):
        _, _, _, c, s = self.frames[-1]
        u, o, z = n
        return (u * c + o * s, u * s - o * c, z)

    def heading(self):
        """The turn of the game (0 looks south) for something that faces out from here."""
        _, _, _, c, s = self.frames[-1]
        return math.atan2(s, c)

    # ---- faces ----
    def face(self, corners, paint, normal=None, normals=None, uvs=None):
        """Three or four corners. normal says which side is the outside. normals makes it look rounded."""
        paint = P[paint] if isinstance(paint, str) else paint
        world = [self.place(p) for p in corners]
        a, b, c = (Vector(world[i]) for i in (0, 1, 2))
        real = (b - a).cross(c - a)
        if len(world) == 4:
            real += (c - a).cross(Vector(world[3]) - a)
        if real.length < 1e-9:
            return
        real.normalize()
        want = Vector(self.lean(normal)) if normal else Vector(self.lean(tuple(sum(n[i] for n in normals) for i in range(3)))) if normals else real
        order = list(range(len(world)))
        if want.dot(real) < 0:
            order.reverse()
            real = -real
        start = len(self.points)
        flat = tuple(real)
        up = abs(flat[2]) > .75
        side = Vector((1, 0, 0)) if up else Vector((-flat[1], flat[0], 0)).normalized()
        over = Vector((0, 1, 0)) if up else Vector((0, 0, 1))
        if not up and abs(flat[2]) > .05:  # Sloping roofs: measured along the slope.
            over = Vector(flat).cross(side)
        for i in order:
            p = Vector(world[i])
            self.points.append(world[i])
            self.normals.append(tuple(Vector(self.lean(normals[i])).normalized()) if normals else flat)
            self.uvs.append((uvs[i][0], uvs[i][1]) if uvs else (p.dot(side) / paint.metres, p.dot(over) / paint.metres))
            self.kinds.append((paint.layer, paint.slot, round(paint.glow * 255)))
            self.colors.append(paint.color)
        self.index.append((start, start + 1, start + 2))
        if len(order) == 4:
            self.index.append((start, start + 2, start + 3))

    def panel(self, u0, u1, z0, z1, o, paint):
        """An upright flat face that looks out."""
        self.face([(u0, o, z0), (u1, o, z0), (u1, o, z1), (u0, o, z1)], paint, (0, 1, 0))

    def floor(self, u0, u1, o0, o1, z, paint, up=1):
        self.face([(u0, o0, z), (u1, o0, z), (u1, o1, z), (u0, o1, z)], paint, (0, 0, up))

    def box(self, u0, u1, o0, o1, z0, z1, paint, bevel=0.0, skip=''):
        """skip leaves out hidden sides: f front, b back, l left, r right, t top, d down."""
        low, high = (u0, o0, z0), (u1, o1, z1)
        self.part((u0 + u1) / 2, (o0 + o1) / 2, abs(u1 - u0), abs(o1 - o0), z0, z1)
        bevel = 0 if self.far or self.lite else min(bevel, *(abs(high[i] - low[i]) * .45 for i in range(3)))
        names = {'l': (0, 0), 'r': (0, 1), 'b': (1, 0), 'f': (1, 1), 'd': (2, 0), 't': (2, 1)}
        gone = {names[c] for c in skip}
        if not bevel:
            for axis in range(3):
                for end in (0, 1):
                    if (axis, end) in gone:
                        continue
                    a, b = [i for i in range(3) if i != axis]
                    corners = []
                    for ea, eb in ((0, 0), (1, 0), (1, 1), (0, 1)):
                        p = [0, 0, 0]
                        p[axis], p[a], p[b] = (low, high)[end][axis], (low, high)[ea][a], (low, high)[eb][b]
                        corners.append(tuple(p))
                    n = [0, 0, 0]
                    n[axis] = end * 2 - 1
                    self.face(corners, paint, tuple(n))
            return

        def point(axis, ends):
            p = [(low, high)[ends[i]][i] - (ends[i] * 2 - 1) * (0 if i == axis else bevel) for i in range(3)]
            # A side that is left out has nothing to round off towards.
            for i in range(3):
                if i != axis and (i, ends[i]) in gone:
                    p[i] = (low, high)[ends[i]][i]
            return tuple(p)

        def out(axis, end):
            n = [0, 0, 0]
            n[axis] = end * 2 - 1
            return tuple(n)
        for axis in range(3):
            a, b = [i for i in range(3) if i != axis]
            for end in (0, 1):
                if (axis, end) in gone:
                    continue
                ends = []
                for ea, eb in ((0, 0), (1, 0), (1, 1), (0, 1)):
                    e = [0, 0, 0]
                    e[axis], e[a], e[b] = end, ea, eb
                    ends.append(e)
                self.face([point(axis, e) for e in ends], paint, out(axis, end))
            # The narrow rounded edges that run along this axis.
            for ea in (0, 1):
                for eb in (0, 1):
                    if (a, ea) in gone or (b, eb) in gone:
                        continue
                    ends = [[0, 0, 0], [0, 0, 0]]
                    for i in (0, 1):
                        ends[i][axis], ends[i][a], ends[i][b] = i, ea, eb
                    na, nb = out(a, ea), out(b, eb)
                    self.face([point(a, ends[0]), point(a, ends[1]), point(b, ends[1]), point(b, ends[0])], paint, normals=[na, na, nb, nb])
        for e in ((x, y, z) for x in (0, 1) for y in (0, 1) for z in (0, 1)):
            if not any((i, e[i]) in gone for i in range(3)):
                self.face([point(i, e) for i in range(3)], paint, normals=[out(i, e[i]) for i in range(3)])

    def round(self, u, o, z0, z1, r, paint, sides=10, top=True, r2=None, bottom=False):
        """An upright cylinder, or a cone when r2 is different."""
        sides = max(5, sides // 2) if self.far else sides
        r2 = r if r2 is None else r2
        self.part(u, o, max(r, r2) * 1.8, max(r, r2) * 1.8, z0, z1)
        ring = [(math.cos(i / sides * math.tau), math.sin(i / sides * math.tau)) for i in range(sides + 1)]
        slope = (r - r2) / max(.001, z1 - z0)
        paint = P[paint] if isinstance(paint, str) else paint
        around = max(1, round(math.tau * max(r, r2) / paint.metres))
        for i in range(sides):
            (c0, s0), (c1, s1) = ring[i], ring[i + 1]
            t0, t1 = i / sides * around, (i + 1) / sides * around
            self.face([(u + c0 * r, o + s0 * r, z0), (u + c1 * r, o + s1 * r, z0), (u + c1 * r2, o + s1 * r2, z1), (u + c0 * r2, o + s0 * r2, z1)], paint,
                      normals=[(c0, s0, slope), (c1, s1, slope), (c1, s1, slope), (c0, s0, slope)],
                      uvs=[(t0, z0 / paint.metres), (t1, z0 / paint.metres), (t1, z1 / paint.metres), (t0, z1 / paint.metres)])
            if top and r2 > .001:
                self.face([(u, o, z1), (u + c0 * r2, o + s0 * r2, z1), (u + c1 * r2, o + s1 * r2, z1)], paint, (0, 0, 1))
            if bottom:
                self.face([(u, o, z0), (u + c0 * r, o + s0 * r, z0), (u + c1 * r, o + s1 * r, z0)], paint, (0, 0, -1))

    def dome(self, u, o, z, r, h, paint, sides=12, rings=4):
        sides, rings = (max(6, sides // 2), 2) if self.far else (sides, rings)
        def spot(i, j):
            a, b = i / sides * math.tau, j / rings * math.pi / 2
            n = (math.cos(a) * math.cos(b), math.sin(a) * math.cos(b), math.sin(b))
            return (u + n[0] * r, o + n[1] * r, z + n[2] * h), (n[0] / r, n[1] / r, n[2] / h)
        for j in range(rings):
            for i in range(sides):
                four = [spot(i, j), spot(i + 1, j), spot(i + 1, j + 1), spot(i, j + 1)]
                if j == rings - 1:
                    four = four[:3]
                self.face([p for p, _ in four], paint, normals=[n for _, n in four])

    def stick(self, a, b, r, paint, sides=4):
        """A straight pipe or bar between two points."""
        a, b = Vector(a), Vector(b)
        d = (b - a).normalized()
        side = d.cross(Vector((0, 0, 1)) if abs(d.z) < .9 else Vector((1, 0, 0))).normalized()
        over = d.cross(side)
        ring = [side * math.cos(i / sides * math.tau) + over * math.sin(i / sides * math.tau) for i in range(sides + 1)]
        for i in range(sides):
            m, n = ring[i], ring[i + 1]
            self.face([tuple(a + m * r), tuple(a + n * r), tuple(b + n * r), tuple(b + m * r)], paint, normals=[tuple(m), tuple(n), tuple(n), tuple(m)])

    # ---- places the game fills in ----
    def sign(self, u, z, o, w, h, kind='name'):
        """A board whose words the game writes. The middle of it is at u, z."""
        x, y, up = self.place((u, o, z))
        self.signs.append({'x': x, 'y': up, 'z': -y, 'w': w, 'h': h, 'turn': self.heading(), 'kind': kind})

    def plant(self, u, o, z, w, h, color='green'):
        x, y, up = self.place((u, o, z))
        self.plants.append({'x': x, 'y': up, 'z': -y, 'w': w, 'h': h, 'color': color})

    def shop(self, u, o, w, trade='any'):
        """Where a shopkeeper stands."""
        x, y, _ = self.place((u, o, 0))
        self.shops.append({'x': x, 'z': -y, 'turn': self.heading(), 'w': w, 'trade': trade})

    def spot(self, u, o, z, kind):
        """kind: balcony or roof for a person, flag for a flagpole."""
        x, y, up = self.place((u, o, z))
        if not self.far:
            self.spots.append({'x': x, 'y': up, 'z': -y, 'turn': self.heading(), 'kind': kind})

    def solid(self, u0, u1, o0, o1, height=20.0):
        """A box you can't walk or drive through."""
        corners = [self.place(p) for p in ((u0, o0, 0), (u1, o0, 0), (u1, o1, 0), (u0, o1, 0))]
        xs, zs = [c[0] for c in corners], [-c[1] for c in corners]
        self.solids.append({'x0': min(xs), 'x1': max(xs), 'z0': min(zs), 'z1': max(zs), 'height': height})

    def part(self, u, o, w, d, z0, z1):
        """Remembers a box as something solid: its middle, size, heights and turn, as in the game."""
        x, y, low = self.place((u, o, z0))
        if not self.far:
            self.parts.append((x, -y, w, d, low, low + z1 - z0, self.heading()))

    def shapes(self):
        """The collision shapes: the ones written by hand, and every part that a person could touch and that is not inside another."""
        kept = [((s['x0'] + s['x1']) / 2, (s['z0'] + s['z1']) / 2, s['x1'] - s['x0'], s['z1'] - s['z0'], -9, s['height'], 0) for s in self.solids]
        count = len(kept)
        for x, z, w, d, low, top, turn in sorted(self.parts, key=lambda p: -p[2] * p[3] * (p[5] - p[4])):
            wide, thin = max(w, d), min(w, d)
            if low > 2.1 or top < .05 or (top < .35 and thin < .3) or (wide < .3 and top - low < .5) or thin < .02 or (top - low < .1 and thin < .3):
                continue
            c, s = math.cos(turn), math.sin(turn)
            corners = [(x + a * w / 2 * c + b * d / 2 * s, z - a * w / 2 * s + b * d / 2 * c) for a, b in ((-1, -1), (1, -1), (1, 1), (-1, 1))]

            def holds(k):
                kx, kz, kw, kd, k0, k1, kt = k
                kc, ks = math.cos(kt), math.sin(kt)
                return k0 <= low + .3 and k1 >= top - .03 and all(
                    abs((px - kx) * kc - (pz - kz) * ks) < kw / 2 + .13 and abs((px - kx) * ks + (pz - kz) * kc) < kd / 2 + .13 for px, pz in corners)
            if not any(holds(k) for k in kept):
                kept.append((x, z, w, d, low, top, turn))
        out = list(self.solids)
        for x, z, w, d, low, top, turn in kept[count:]:
            quarter = round(turn / (math.pi / 2))
            if abs(turn - quarter * math.pi / 2) < .001:
                w, d, turn = (d, w, 0) if quarter % 2 else (w, d, 0)
            out.append({'x0': x - w / 2, 'x1': x + w / 2, 'z0': z - d / 2, 'z1': z + d / 2, 'height': top, **({'from': low} if low > .05 else {}), **({'turn': turn} if turn else {})})
        return out

    # ---- finishing ----
    @property
    def triangles(self):
        return len(self.index)

    def shade(self, rays=20, reach=2.6):
        """How much sky each corner sees. Corners under balconies and behind frames become darker."""
        ground = len(self.points)
        points = self.points + [(-300, -300, -.02), (300, -300, -.02), (300, 300, -.02), (-300, 300, -.02)]
        tree = BVHTree.FromPolygons(points, self.index + [(ground, ground + 1, ground + 2), (ground, ground + 2, ground + 3)])
        middle = {}
        for tri in self.index:
            m = sum((Vector(self.points[i]) for i in tri), Vector()) / 3
            for i in tri:
                middle.setdefault(i, m)
        directions = []
        for i in range(rays):
            z = 1 - (i + .5) / rays
            r, a = math.sqrt(1 - z * z), i * 2.39996
            directions.append(Vector((math.cos(a) * r, math.sin(a) * r, z)))
        seen = []
        memory = {}
        for i, (p, n) in enumerate(zip(self.points, self.normals)):
            p, n = Vector(p), Vector(n)
            key = (round(p.x, 2), round(p.y, 2), round(p.z, 2), round(n.x, 1), round(n.y, 1), round(n.z, 1), round(middle[i].x - p.x, 0), round(middle[i].z - p.z, 0))
            if key not in memory:
                start = p + (middle[i] - p) * .04 + n * .03
                turn = Vector((0, 0, 1)).rotation_difference(n)
                hidden = 0
                wide = self.kinds[i][1] == WALL  # Big walls have few corners, so small ledges must not darken all of it.
                for d in directions:
                    hit = tree.ray_cast(start, turn @ d, reach)[3]
                    if hit is not None and not (wide and hit < .75):
                        hidden += (1 - hit / reach) ** .5
                memory[key] = max(.22, 1 - hidden / rays * (.6 if wide else .95))
            seen.append(memory[key])
        self.seen = seen

    def problems(self):
        """Things that would look wrong: faces in the same place (flicker), and bad numbers."""
        found = []
        p = np.array(self.points)
        if not np.isfinite(p).all():
            found.append('broken numbers')
        # Two faces in one plane, facing the same way, with the middle of one inside the other, fight for the same pixels.
        planes = {}
        tri = np.array(self.index)
        a, b, c = p[tri[:, 0]], p[tri[:, 1]], p[tri[:, 2]]
        n = np.cross(b - a, c - a)
        area = np.linalg.norm(n, axis=1)
        n = n / area[:, None]
        d = (n * a).sum(1)
        for i in range(len(tri)):
            planes.setdefault((*np.round(n[i], 2) + 0.0, round(d[i], 3)), []).append(i)
        clash = 0
        first = None
        for group in planes.values():
            if len(group) < 2:
                continue
            g = np.array(group)
            m = (a[g] + b[g] + c[g]) / 3
            for k, i in enumerate(g):
                q = m - a[i]
                e0, e1 = b[i] - a[i], c[i] - a[i]
                d00, d01, d11 = e0 @ e0, e0 @ e1, e1 @ e1
                d20, d21 = q @ e0, q @ e1
                low = d00 * d11 - d01 * d01
                v, w = (d11 * d20 - d01 * d21) / low, (d00 * d21 - d01 * d20) / low
                hits = (v > .02) & (w > .02) & (v + w < .98)
                hits[k] = False
                if hits.any():
                    clash += int(hits.sum())
                    first = first or tuple(round(float(t), 2) for t in m[np.argmax(hits)])
        if clash:
            found.append(f'{clash} faces lie on top of each other, for example at {first}')
        found += self.floating(p, tri)
        return found

    def floating(self, p, tri, touch=.12):
        """Parts that nothing holds up. Faces that touch belong together, and every group must reach the ground."""
        low, high = p[tri].min(1) - touch / 2, p[tri].max(1) + touch / 2
        left = np.ones(len(tri), bool)
        # Faces sorted into cubes of 2 metres, so that each one is only compared with its neighbours.
        cubes, places = {}, []
        for i, (a, b) in enumerate(zip(np.floor(low / 2).astype(int).tolist(), np.floor(high / 2).astype(int).tolist())):
            mine = [(x, y, z) for x in range(a[0], b[0] + 1) for y in range(a[1], b[1] + 1) for z in range(a[2], b[2] + 1)]
            places.append(mine)
            for cube in mine:
                cubes.setdefault(cube, []).append(i)
        cubes = {k: np.array(v) for k, v in cubes.items()}

        def spread(work):
            group = list(work)
            left[work] = False
            while work:
                i = work.pop()
                for cube in places[i]:
                    near = cubes[cube][left[cubes[cube]]]
                    if not len(near):
                        continue
                    near = near[((low[near] <= high[i]) & (high[near] >= low[i])).all(1)]
                    left[near] = False
                    work.extend(near.tolist())
                    group.extend(near.tolist())
            return group

        # The platforms and bridges of the metro stand on the pillars that the game adds.
        spread(list(np.where(low[:, 2] < (10 if self.name in ('metro-station', 'metro-bridge') else .1))[0]))
        found = []
        while left.any():
            group = spread([int(np.argmax(left))])
            a, b = low[group].min(0), high[group].max(0)
            found.append(f'floating: {np.round(b - a, 1)} at {np.round((a + b) / 2, 1)}')
        return found
