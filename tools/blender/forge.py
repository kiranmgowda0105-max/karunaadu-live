"""Tools to model vehicles in Blender: smooth bodies, pipes, wheels and rounded boxes.

All places are written as in the game: x to the right, y up, z to the back (the front looks to -z), in metres.
Each part goes into a group ('body', 'fork', 'wheel', 'glass', 'head', 'brake'), because groups move or shine on their own.
"""
import json
import math
import os
import time

import bmesh
import bpy
import numpy as np
from mathutils import Matrix, Vector
from mathutils.bvhtree import BVHTree

# name: colour (None is the paint that every vehicle chooses for itself), roughness, metal
LOOKS = {
    'paint': (None, .26, .0), 'green': (0x14693a, .28, .0), 'yellow': (0xf0b41c, .30, .0), 'canvas': (0xf2b920, .78, .0), 'piping': (0x1d5c38, .7, .0),
    'blue': (0x1f5f9e, .28, .0), 'cream': (0xf0e4c8, .32, .0), 'white': (0xf1efe8, .35, .0), 'black': (0x17181b, .32, .0), 'plastic': (0x25262a, .62, .0),
    'rubber': (0x1a1a1c, .88, .0), 'tyre': (0x1b1b1d, .92, .0), 'chrome': (0xdfe2e6, .16, .9), 'steel': (0xa9adb2, .36, .75), 'iron': (0x55585d, .5, .6), 'engine': (0x8b8f94, .45, .6),
    'leather': (0x6b2a25, .58, .0), 'seam': (0x3e1714, .8, .0), 'saddle': (0x201d1e, .6, .0), 'tan': (0x8a5430, .6, .0), 'tint': (0x16222b, .07, .35), 'mirror': (0xb9c8d4, .05, .9),
    'under': (0x101113, .95, .0), 'crate': (0x3f7fae, .6, .0), 'wood': (0xa9743f, .8, .0), 'plate': (0xf4f2ea, .5, .0), 'plateyellow': (0xf4c21f, .5, .0), 'ink': (0x15151a, .7, .0),
    'glass': (0x9fc0cc, .05, .2), 'lens': (0xf3efe2, .08, .1), 'amber': (0xf08a1c, .15, .0), 'redlens': (0x9c1712, .15, .0), 'reflector': (0xc8281c, .25, .0),
    'lamp': (0xfff2cc, .3, .0), 'stop': (0xff2a18, .3, .0), 'digits': (0xff5a2a, .3, .0), 'greenlamp': (0x7dffb0, .3, .0), 'blink': (0xffa21e, .3, .0),
    'tomato': (0xc8372a, .4, .0), 'orange': (0xe47a26, .5, .0), 'lime': (0x6fa03e, .5, .0), 'onion': (0x9a4a68, .5, .0), 'bus seat': (0x2f6f8f, .7, .0),
    'flag yellow': (0xf9c21a, .62, .0), 'flag red': (0xc8202b, .62, .0), 'gold': (0xd9a03a, .3, .8), 'marigold': (0xf07f16, .85, .0), 'marigold yellow': (0xf8c02c, .85, .0),
    'leaf': (0x4d8a37, .7, .0), 'stem': (0x9dbb62, .7, .0), 'carpet': (0xa31c2e, .9, .0), 'silk': (0xf4e6c4, .55, .0), 'skin': (0xe9d6ae, .7, .0), 'drumwood': (0x7d3f1f, .5, .0), 'rope': (0xe6dcc0, .9, .0),
}
NAMES = list(LOOKS)
SHINES = ('lamp', 'digits', 'greenlamp')  # These give light
MOVABLE = ('head', 'left', 'right')  # Lamps that turn with the fork when they are on it
FLAT = ('glass', 'brake', 'reverse', *MOVABLE, *('fork' + name for name in MOVABLE))  # No shade is measured on these


def G(p):
    return Vector((p[0], -p[2], p[1]))


def curve(points, steps):
    """A smooth line through all points (Catmull-Rom)."""
    p = np.array(points, float)
    if steps < 2 or len(p) < 3:
        return p
    p = np.concatenate([[2 * p[0] - p[1]], p, [2 * p[-1] - p[-2]]])
    out = []
    for i in range(1, len(p) - 2):
        a, b, c, d = p[i - 1:i + 3]
        for k in range(steps):
            t = k / steps
            out.append(.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t ** 3))
    return np.array(out + [p[-2]])


class Forge:
    """version: 'near', 'far', or 'tiny' for the many that stand at the kerb. little=True marks small things that only 'near' has."""

    def __init__(self, version='near'):
        self.low, self.tiny, self.parts, self.to = version != 'near', version == 'tiny', [], 'body'
        self.mats = []
        for name in NAMES:
            self.mats.append(bpy.data.materials.get(name) or bpy.data.materials.new(name))

    def n(self, sides):
        return max(4, round(sides * .3)) if self.tiny else max(6, round(sides * .5)) if self.low else sides

    # ---- turning a shape into finished triangles ----
    def put(self, bm, mat, bevel=0, seg=2, cuts=(), sharp=38, thick=0, group=None, clean=True):
        if group in MOVABLE and self.to == 'fork':
            group = 'fork' + group
        """mat is a name, or a function that chooses one from the middle of a face."""
        if clean:
            bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
        mesh = bpy.data.meshes.new('part')
        bm.to_mesh(mesh)
        bm.free()
        for m in self.mats:
            mesh.materials.append(m)
        base = NAMES.index(mat) if isinstance(mat, str) else 0
        mesh.polygons.foreach_set('material_index', [base] * len(mesh.polygons))
        thing = bpy.data.objects.new('part', mesh)
        bpy.context.collection.objects.link(thing)
        gone = [thing]
        if thick:
            m = thing.modifiers.new('thick', 'SOLIDIFY')
            m.thickness, m.offset = thick, -1
        for cut in cuts:
            tool = self.cutter(cut)
            gone.append(tool)
            m = thing.modifiers.new('cut', 'BOOLEAN')
            m.operation, m.object, m.solver, m.material_mode = 'DIFFERENCE', tool, 'EXACT', 'TRANSFER'
        if bevel and not self.tiny:
            m = thing.modifiers.new('bevel', 'BEVEL')
            m.width, m.segments, m.limit_method, m.angle_limit, m.use_clamp_overlap = bevel, 1 if self.low else seg, 'ANGLE', math.radians(32), True
        done = self.baked(thing)
        done.shade_smooth()
        done.set_sharp_from_angle(angle=math.radians(sharp if not self.low else sharp + 8))
        second = bpy.data.objects.new('done', done)
        bpy.context.collection.objects.link(second)
        gone.append(second)
        m = second.modifiers.new('weight', 'WEIGHTED_NORMAL')
        m.keep_sharp = True
        last = self.baked(second)
        last.calc_loop_triangles()
        count = len(last.loop_triangles)
        loops, at, kind = np.empty(count * 3, int), np.empty(len(last.loops), int), np.empty(count, int)
        last.loop_triangles.foreach_get('loops', loops)
        last.loop_triangles.foreach_get('material_index', kind)
        last.loops.foreach_get('vertex_index', at)
        co, no = np.empty(len(last.vertices) * 3), np.empty(len(last.loops) * 3)
        last.vertices.foreach_get('co', co)
        last.corner_normals.foreach_get('vector', no)
        points, normals = co.reshape(-1, 3)[at[loops]], no.reshape(-1, 3)[loops]
        if not isinstance(mat, str):
            middle = points.reshape(-1, 3, 3).mean(1)
            kind = np.array([NAMES.index(mat(c[0], c[2], -c[1])) if k == 0 else k for k, c in zip(kind, middle)])
        self.parts.append((group or self.to, points, normals, np.repeat(kind, 3)))
        for thing in gone:
            data = thing.data
            bpy.data.objects.remove(thing)
            bpy.data.meshes.remove(data)
        bpy.data.meshes.remove(last)

    def baked(self, thing):
        graph = bpy.context.evaluated_depsgraph_get()
        graph.update()
        return bpy.data.meshes.new_from_object(thing.evaluated_get(graph), preserve_all_data_layers=True, depsgraph=graph)

    def cutter(self, cut):
        """('drum', y, z, r, x0, x1) or ('box', x0, x1, y0, y1, z0, z1[, rounding])"""
        bm = bmesh.new()
        if cut[0] == 'drum':
            _, y, z, r, x0, x1 = cut
            place = Matrix.Translation(G(((x0 + x1) / 2, y, z))) @ Matrix.Rotation(math.pi / 2, 4, 'Y')
            bmesh.ops.create_cone(bm, cap_ends=True, segments=self.n(36), radius1=r, radius2=r, depth=abs(x1 - x0), matrix=place)
        else:
            _, x0, x1, y0, y1, z0, z1, *r = cut
            size = Matrix.Diagonal((x1 - x0, z1 - z0, y1 - y0, 1))
            bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Translation(G(((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2))) @ size)
            if r and not self.low:
                bmesh.ops.bevel(bm, geom=bm.edges[:], offset=r[0], segments=3, profile=.5, affect='EDGES')
        mesh = bpy.data.meshes.new('cut')
        bm.to_mesh(mesh)
        bm.free()
        for m in self.mats:
            mesh.materials.append(m)
        mesh.polygons.foreach_set('material_index', [NAMES.index('under')] * len(mesh.polygons))
        thing = bpy.data.objects.new('cut', mesh)
        bpy.context.collection.objects.link(thing)
        thing.hide_render = True
        return thing

    # ---- shapes ----
    def box(self, x, y, z, w, h, d, mat, r=.02, rx=0, ry=0, rz=0, seg=2, little=False, cuts=(), **k):
        """Rounded box. Turns are in radians, in the directions of the game."""
        if little and self.low:
            return
        bm = bmesh.new()
        turn = Matrix.Rotation(-rz, 4, 'Y') @ Matrix.Rotation(ry, 4, 'Z') @ Matrix.Rotation(rx, 4, 'X')
        bmesh.ops.create_cube(bm, size=1, matrix=Matrix.Translation(G((x, y, z))) @ turn @ Matrix.Diagonal((w, d, h, 1)))
        self.put(bm, mat, bevel=min(r, min(w, h, d) * .49), seg=seg, cuts=cuts, **k)

    def pair(self, make):
        """The same on both sides: make(-1) and make(1)."""
        for side in (-1, 1):
            make(side)

    def rod(self, a, b, r, mat, r2=None, sides=14, bevel=0, little=False, **k):
        if little and self.low:
            return
        a, b = G(a), G(b)
        place = Matrix.Translation((a + b) / 2) @ (b - a).to_track_quat('Z', 'Y').to_matrix().to_4x4()
        bm = bmesh.new()
        bmesh.ops.create_cone(bm, cap_ends=True, segments=self.n(sides), radius1=r, radius2=r if r2 is None else r2, depth=(b - a).length, matrix=place)
        self.put(bm, mat, bevel=bevel, **k)

    def pipe(self, points, r, mat, sides=10, steps=5, little=False, closed=False, **k):
        """A bent tube."""
        if little and self.low:
            return
        line = [G(p) for p in curve(points, 2 if self.low else steps)]
        if self.tiny:
            line = [line[0], line[len(line) // 2], line[-1]]
        sides = 3 if self.tiny else max(5, sides // 2) if self.low else sides
        rings, over = [], None
        for i, p in enumerate(line):
            d = (line[min(i + 1, len(line) - 1)] - line[max(i - 1, 0)]).normalized()
            if over is None:
                over = d.orthogonal().normalized()
            over = (over - d * over.dot(d)).normalized()
            side = d.cross(over)
            rings.append([p + (over * math.cos(a) + side * math.sin(a)) * r for a in (i * math.tau / sides for i in range(sides))])
        self.loft(rings, mat, **k)

    def loft(self, rings, mat, caps=True, **k):
        """A skin over rings of points, in Blender's directions."""
        bm = bmesh.new()
        rows = [[bm.verts.new(p) for p in ring] for ring in rings]
        for a, b in zip(rows, rows[1:]):
            for i in range(len(a)):
                j = (i + 1) % len(a)
                bm.faces.new((a[i], a[j], b[j], b[i]))
        if caps:
            bm.faces.new(rows[0])
            bm.faces.new(rows[-1])
        self.put(bm, mat, **k)

    def hull(self, stations, mat, along='z', sides=36, steps=4, **k):
        """A smooth body. Each station: place along the length, half width, low, high, how square it is (2 round, 8 square).
        along 'z': low and high are heights. along 'y': low and high are front and back."""
        rows = curve(stations, 1 if self.low else steps)
        sides = self.n(sides)
        rings = []
        for at, half, low, high, square in rows:
            ring = []
            for i in range(sides):
                a = (i + .5) * math.tau / sides
                c, s = math.cos(a), math.sin(a)
                u = half * math.copysign(abs(c) ** (2 / square), c)
                v = (low + high) / 2 + (high - low) / 2 * math.copysign(abs(s) ** (2 / square), s)
                ring.append(G((u, v, at) if along == 'z' else (u, at, v)))
            rings.append(ring)
        self.loft(rings, mat, **k)

    def on_hull(self, stations, at, a, out=0.0):
        """A point on a hull that was made along 'y': at a height, and an angle in degrees (0 is the right side, -90 the front, 90 the back)."""
        rows = np.array(curve(stations, 8))
        half, low, high, square = (np.interp(at, rows[:, 0], rows[:, i]) for i in (1, 2, 3, 4))
        c, s = math.cos(math.radians(a)), math.sin(math.radians(a))
        return (half * math.copysign(abs(c) ** (2 / square), c) + out * c, at, (low + high) / 2 + (high - low) / 2 * math.copysign(abs(s) ** (2 / square), s) + out * s)

    def patch(self, stations, outline, mat, look='front', out=.006, steps=4, little=False, **k):
        """A thin piece that follows the skin of a hull made along 'z', such as a lamp or a badge.
        The outline is seen from the 'front' or 'back' as (x, y), or from the 'left' or 'right' side as (z, y)."""
        if little and self.low:
            return
        rows = np.array(curve(stations, 1 if self.low else steps))
        rows = np.column_stack([np.interp(np.linspace(0, 1, 1200), (rows[:, 0] - rows[0, 0]) / (rows[-1, 0] - rows[0, 0]), rows[:, i]) for i in range(5)])
        at, half, low, high, square = rows.T
        middle, tall = (low + high) / 2, (high - low) / 2

        def skin(a, b, out):
            if look in ('front', 'back'):
                inside = np.nonzero(np.abs(a / half) ** square + np.abs((b - middle) / tall) ** square <= 1)[0]
                assert len(inside), ('This point is beside the hull', a, b)
                return (a, b, at[inside[0]] - out) if look == 'front' else (a, b, at[inside[-1]] + out)
            i = int(np.argmin(np.abs(at - a)))
            x = half[i] * max(0, 1 - abs((b - middle[i]) / tall[i]) ** square[i]) ** (1 / square[i]) + out
            return (x if look == 'right' else -x, b, a)

        outline = np.array(outline, float)
        centre = outline.mean(axis=0)
        bm = bmesh.new()
        rings = [[bm.verts.new(G(skin(*(centre + (p - centre) * t), o))) for p in outline] for t, o in ((.02, out), (.35, out), (.7, out), (.94, out), (1, out - .003), (1.01, -.03))]
        for one, two in zip(rings, rings[1:]):
            for i in range(len(one)):
                bm.faces.new((one[i], one[(i + 1) % len(one)], two[(i + 1) % len(one)], two[i]))
        bm.faces.new(rings[0])
        self.put(bm, mat, sharp=60, **k)

    def side(self, outline, x0, x1, mat, r=.02, smooth=0, **k):
        """An outline of (z, y) points seen from the side, as thick as x0 to x1."""
        if smooth and not self.low:
            outline = curve([*outline, outline[0]], smooth)[:-1]
        bm = bmesh.new()
        one = [bm.verts.new(G((x0, y, z))) for z, y in outline]
        two = [bm.verts.new(G((x1, y, z))) for z, y in outline]
        bm.faces.new(one)
        bm.faces.new(two)
        for i in range(len(one)):
            j = (i + 1) % len(one)
            bm.faces.new((one[i], one[j], two[j], two[i]))
        self.put(bm, mat, bevel=r, **k)

    def lathe(self, at, profile, mat, axis='x', sides=28, flip=1, little=False, **k):
        """Turned on a wheel: profile is (distance from the middle, place along the axis)."""
        if little and self.low:
            return
        sides = self.n(sides)
        x, y, z = at
        rings = []
        for r, a in profile:
            ring = []
            for i in range(sides):
                c, s = max(r, .0004) * math.cos(i * math.tau / sides), max(r, .0004) * math.sin(i * math.tau / sides)
                ring.append(G((x + a * flip, y + c, z + s) if axis == 'x' else (x + c, y + s, z + a * flip) if axis == 'z' else (x + c, y + a * flip, z + s)))
            rings.append(ring)
        self.loft(rings, mat, **k)

    def ball(self, x, y, z, w, h, d, mat, rx=0, sides=16, little=False, **k):
        if little and self.low:
            return
        bm = bmesh.new()
        place = Matrix.Translation(G((x, y, z))) @ Matrix.Rotation(rx, 4, 'X') @ Matrix.Diagonal((w / 2, d / 2, h / 2, 1))
        bmesh.ops.create_uvsphere(bm, u_segments=self.n(sides), v_segments=max(4, self.n(sides) // 2), radius=1, matrix=place)
        self.put(bm, mat, sharp=80, **k)

    def sheet(self, rows, mat, thick=0, **k):
        """A bent surface through rows of points."""
        bm = bmesh.new()
        grid = [[bm.verts.new(G(p)) for p in row] for row in rows]
        for a, b in zip(grid, grid[1:]):
            for i in range(len(a) - 1):
                bm.faces.new((a[i], a[i + 1], b[i + 1], b[i]))
        self.put(bm, mat, thick=thick, clean=False, sharp=60, **k)

    def fender(self, y, z, r, start, end, half, mat, thick=.012, drop=.03, x=0, **k):
        """A mudguard around a wheel. Angles in degrees: 0 is the front, 90 the top, 180 the back."""
        count = 3 if self.tiny else 5 if self.low else 11
        across = [-1 + 2 * i / (count - 1) for i in range(count)]
        rings = []
        steps = 4 if self.tiny else 7 if self.low else 18
        for i in range(steps + 1):
            a = math.radians(start + (end - start) * i / steps)
            narrow = 1 - .35 * abs(2 * i / steps - 1) ** 4
            spot = lambda u, inner: G((x + u * half * narrow, y + math.sin(a) * (r - drop * abs(u) ** 3 - inner), z - math.cos(a) * (r - drop * abs(u) ** 3 - inner)))  # noqa: E731, B023
            rings.append([spot(u, 0) for u in across] + [spot(u, thick) for u in reversed(across)])
        self.loft(rings, mat, **k)

    def words(self, text, x, y, z, size, mat='ink', back=True, **k):
        """Letters as flat shapes, for number plates. back: read from behind the vehicle."""
        if self.low:
            return
        data = bpy.data.curves.new('words', 'FONT')
        data.body, data.size, data.align_x, data.align_y, data.resolution_u = text, size, 'CENTER', 'CENTER', 1
        thing = bpy.data.objects.new('words', data)
        bpy.context.collection.objects.link(thing)
        mesh = self.baked(thing)
        bm = bmesh.new()
        bm.from_mesh(mesh)
        turn = Matrix.Rotation(math.pi if not back else 0, 4, 'Z') @ Matrix.Rotation(math.pi / 2, 4, 'X')
        bm.transform(Matrix.Translation(G((x, y, z))) @ turn)
        # Text faces -Y in Blender, which is the back in the game.
        self.put(bm, mat, clean=False, **k)
        bpy.data.objects.remove(thing)

    # ---- things that every vehicle has ----
    def plate(self, text, y, z, back, yellow, wide=.34, tall=.1, x=0):
        out = 1 if back else -1
        self.box(x, y, z, wide, tall, .012, 'plateyellow' if yellow else 'plate', r=.008)
        self.words(text, x, y, z + out * .0075, min(tall * .68, wide * .138), back=back)

    def wheel(self, r, wide, rim, style, bolts=5):
        """One wheel around 0, 0, 0. Its outside looks to +x."""
        h = wide / 2
        tyre = [(rim, -h * .72), (rim + .012, -h * .92), ((r + rim) / 2, -h), (r - .025, -h * .9), (r - .006, -h * .6), (r, -h * .25), (r, h * .25), (r - .006, h * .6), (r - .025, h * .9), ((r + rim) / 2, h), (rim + .012, h * .92), (rim, h * .72)]
        self.lathe((0, 0, 0), [*tyre, (rim - .012, h * .5), (rim - .012, -h * .5), tyre[0]], 'tyre', sides=40, caps=False, sharp=50)
        if not self.low:  # Grooves across the tyre
            for i in range(28 if r < .4 else 36):
                a = i * math.tau / (28 if r < .4 else 36)
                for s in (-1, 1):
                    b = a + s * .05
                    self.rod((s * h * .15, math.cos(b) * (r - .0035), math.sin(b) * (r - .0035)), (s * h * .62, math.cos(b + s * .06) * (r - .0085), math.sin(b + s * .06) * (r - .0085)), .004, 'under', sides=4)
        if style == 'spokes':
            self.lathe((0, 0, 0), [(rim - .004, -h * .7), (rim + .004, -h * .7), (rim - .012, 0), (rim + .004, h * .7), (rim - .004, h * .7), (rim - .024, 0), (rim - .004, -h * .7)], 'chrome', sides=40, caps=False)
            for i in range(10 if self.low else 20):
                a, s = i * math.tau / (10 if self.low else 20), 1 if i % 2 else -1
                b = a + (.5 if i % 4 < 2 else -.5)
                self.rod((s * h * .55, math.cos(b) * .035, math.sin(b) * .035), (0, math.cos(a) * (rim - .014), math.sin(a) * (rim - .014)), .0035 if r > .29 and wide > .05 else .0022, 'steel', sides=5)
            self.lathe((0, 0, 0), [(0, -h), (.02, -h), (.045, -h * .7), (.028, -h * .3), (.028, h * .3), (.045, h * .7), (.02, h), (0, h)], 'steel', sides=16)
            return
        # A pressed steel or cast wheel: dish, holes or arms, cap and nuts.
        self.lathe((0, 0, 0), [(rim + .002, -h * .75), (rim + .006, h * .86), (rim - .008, h * .9), (rim - .02, h * .55), (rim - .026, -h * .6), (rim + .002, -h * .75)], 'steel' if style != 'bus' else 'cream', sides=40, caps=False)
        if style == 'cast':
            self.lathe((0, 0, 0), [(rim - .02, -h * .1), (rim - .022, h * .05), (0, h * .05), (0, -h * .1)], 'under', sides=28)
            for i in range(bolts):
                a = i * math.tau / bolts
                for lean in (-.13, .13):
                    c, s = math.cos(a), math.sin(a)
                    far, near = rim - .012, .03
                    self.rod((h * .62, c * near, s * near), (h * .74, math.cos(a + lean) * far, math.sin(a + lean) * far), .017 * r / .29, 'steel', r2=.013 * r / .29, sides=8)
            self.lathe((0, 0, 0), [(.0, h * .4), (.058, h * .4), (.06, h * .72), (.05, h * .84), (.0, h * .88)], 'steel', sides=20)
        else:
            dish = 'steel' if style == 'steel' else 'cream'
            self.lathe((0, 0, 0), [(rim - .015, h * .1), (rim * .84, h * .42), (rim * .6, h * .3), (rim * .42, h * .55), (0, h * .55), (0, 0), (rim - .015, 0)], dish, sides=32)
            for i in range(8 if style == 'bus' else 6):
                a = i * math.tau / (8 if style == 'bus' else 6)
                self.lathe((h * .37, math.cos(a) * rim * .71, math.sin(a) * rim * .71), [(rim * .1, -.02), (rim * .1, h * .1), (0, h * .1)], 'under', sides=12, little=True)
            self.lathe((0, 0, 0), [(rim * .27, h * .4), (rim * .26, h * .8), (rim * .18, h * .95), (0, h)], 'chrome' if style != 'bus' else 'iron', sides=20)
            for i in range(bolts):
                a = (i + .5) * math.tau / bolts
                self.rod((h * .5, math.cos(a) * rim * .36, math.sin(a) * rim * .36), (h * .68, math.cos(a) * rim * .36, math.sin(a) * rim * .36), rim * .035, 'iron', sides=6, little=True)

    def blinker(self, s, shape, x, y, z, w, h, d, **k):
        """An indicator, and the bright version that is only shown while it blinks. s is -1 for left and 1 for right."""
        make = getattr(self, shape)
        make(s * x, y, z, w, h, d, 'amber', **k)
        more = 1.16 if shape == 'ball' else 1.05
        make(s * x, y, z, w * more + .003, h * more + .003, d * more + .003, 'blink', group='left' if s < 0 else 'right', **k)

    def reverse_lamp(self, x, y, z, w, h, d):
        self.box(x, y, z, w, h, d, 'lens', r=.01)
        self.box(x, y, z, w * .94, h * .92, d + .008, 'lamp', r=.01, group='reverse')

    # ---- finishing ----
    def finish(self, moving, rays=22, reach=.9):
        """Joins the parts of each group, and measures how much sky every corner sees: gaps and undersides get dark.
        moving maps a group to where it stands, so that wheels are shaded in their place."""
        solid = [p for p in self.parts if p[0] not in FLAT]
        points = np.concatenate([p + np.array(G(moving.get(g, (0, 0, 0)))) for g, p, _, _ in solid])
        ground = [(-20, -20, 0), (20, -20, 0), (20, 20, 0), (-20, 20, 0)]
        faces = [(i, i + 1, i + 2) for i in range(0, len(points), 3)]
        n = len(points)
        tree = BVHTree.FromPolygons([*points.tolist(), *ground], [*faces, (n, n + 1, n + 2), (n, n + 2, n + 3)])
        rays = 12 if self.low else rays
        ways = []
        for i in range(rays):
            z = 1 - (i + .5) / rays
            r, a = math.sqrt(1 - z * z), i * 2.39996
            ways.append(Vector((math.cos(a) * r, math.sin(a) * r, z)))
        out = {}
        for group in dict.fromkeys(p[0] for p in self.parts):
            mine = [p for p in self.parts if p[0] == group]
            p, no, kind = (np.concatenate([part[i] for part in mine]) for i in (1, 2, 3))
            # Corners that are equal in every way are kept once.
            rows = np.concatenate([np.round(p * 1000), np.round(no * 127), kind[:, None]], 1).astype(np.int32)
            keep, index = np.unique(rows, axis=0, return_inverse=True)
            index = index.ravel().reshape(-1, 3)
            good = (index[:, 0] != index[:, 1]) & (index[:, 1] != index[:, 2]) & (index[:, 0] != index[:, 2])
            index = index[good]
            seen = np.ones(len(keep))
            if group not in FLAT:
                off = np.array(G(moving.get(group, (0, 0, 0))))
                memory = {}
                for i, row in enumerate(keep):
                    key = (*(row[:3] // 4), *(row[3:6] // 24))
                    if key not in memory:
                        normal = Vector(row[3:6] / 127).normalized()
                        start, turn, hidden = Vector(row[:3] / 1000 + off) + normal * .006, Vector((0, 0, 1)).rotation_difference(normal), 0
                        for way in ways:
                            hit = tree.ray_cast(start, turn @ way, reach)[3]
                            if hit is not None:
                                hidden += (1 - hit / reach) ** .7
                        memory[key] = max(.2, 1 - hidden / rays * .95)
                    seen[i] = memory[key]
            out[group] = keep, seen, index
        return out


def write(folder, name, make, moving, versions=('near', 'far', 'tiny')):
    """Builds one model in all its versions, and writes the numbers for pack-vehicles.mjs."""
    start = time.time()
    bpy.ops.wm.read_factory_settings(use_empty=True)
    blob, info, counts = b'', {'looks': [[c, r, m, look in SHINES] for look, (c, r, m) in LOOKS.items()], 'groups': {}}, []
    for version in versions:
        f = Forge(version)
        make(f)
        total = 0
        for group, (keep, seen, index) in f.finish(moving).items():
            kind = keep[:, 6]
            lanes = {
                'position': np.stack([keep[:, 0], keep[:, 2], -keep[:, 1]], 1).astype('<i2'), 'normal': np.stack([keep[:, 3], keep[:, 5], -keep[:, 4]], 1).astype('i1'),
                'kind': np.stack([kind, np.round(seen * 255)], 1).astype('u1'), 'index': index.astype('<u4').ravel(),
            }
            where = {}
            for lane, values in lanes.items():
                where[lane] = [len(blob), len(values)]
                data = values.tobytes()
                blob += data + b'\0' * (-len(data) % 4)
            info['groups'][f"{group}:{version}"] = where
            total += len(index)
        counts.append(total)
    with open(os.path.join(folder, name + '.bin'), 'wb') as out:
        out.write(blob)
    with open(os.path.join(folder, name + '.json'), 'w') as out:
        json.dump(info, out)
    print(f"VEHICLE {name}: {', '.join(f'{v} {c}' for v, c in zip(versions, counts))} triangles, {time.time() - start:.0f} s")
