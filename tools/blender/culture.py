"""Kannada culture, modelled in Blender: the Rajyotsava rally truck, a dollu drum, flagpoles, and flags whose cloth is
really simulated in the wind.

blender -b --factory-startup -P culture.py -- [truck drum poles cloths]      then: node pack-vehicles.mjs culture
"""
import json
import math
import os
import random
import sys

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import bmesh  # noqa: E402
import bpy  # noqa: E402
import numpy as np  # noqa: E402
from mathutils import Matrix, Vector  # noqa: E402

from forge import LOOKS, NAMES, Forge, G, write  # noqa: E402

OUT = os.path.join(HERE, 'out', 'culture')
BED, HALF = 1.06, 1.14  # How high the floor of the truck is, and half its width
WHEEL = .43


def garland(f, a, b, drops, sag, size=.062, step=.085):
    """A string of marigolds that hangs down between two places in a few bows."""
    a, b = np.array(a, float), np.array(b, float)
    flowers = {'marigold': bmesh.new(), 'marigold yellow': bmesh.new()}
    count = max(3, round(np.linalg.norm(b - a) * (1.18 if sag > .1 else 1.02) / (step * (2.2 if f.low else 1))))
    for i in range(count + 1):
        t = i / count
        p = a + (b - a) * t
        p[1] -= sag * abs(math.sin(t * drops * math.pi))
        place = Matrix.Translation(G(p)) @ Matrix.Rotation(i * 1.3, 4, 'Z')
        bmesh.ops.create_icosphere(flowers['marigold' if i % 5 < 3 else 'marigold yellow'], subdivisions=1, radius=size * (1.8 if f.low else 1), matrix=place)
    for color, bm in flowers.items():
        f.put(bm, color, sharp=80)


def banana(f, x, z, lean):
    """A young banana plant, tied to every gate and truck on a feast day."""
    top = 2.72
    f.rod((x, BED, z), (x + lean * .06, top - .15, z), .055, 'stem', r2=.035, sides=10)
    for i in range(5):
        a = i * 2.4 + z
        out, up = .62 + .1 * math.sin(i * 3), .34 - .06 * i
        rows = []
        for k in range(6 if not f.low else 4):
            t = k / (5 if not f.low else 3)
            d, h = out * t, top - .2 - i * .07 + math.sin(t * 2.2) * up - t * t * .22
            w = .115 * math.sin(min(1, t * 1.15 + .12) * math.pi) ** .6 + .004
            c, s = math.cos(a), math.sin(a)
            rows.append([(x + lean * .06 + c * d - s * u * w, h - abs(u) * .035, z + s * d + c * u * w) for u in (-1, 0, 1)])
        f.sheet(rows, 'leaf', thick=.006)


def truck(f):
    """The decorated truck. The game puts the figure of Bhuvaneshwari under the canopy, the words on the boards and the flags on the poles."""
    front, back = -3.45, 3.55
    # Cab: a rounded nose, a big windscreen.
    cab = [(y, w, z0, z1, n) for y, w, z0, z1, n in (
        (.50, .94, front + .07, front + 1.52, 6), (.72, 1.02, front + .01, front + 1.56, 6), (1.18, 1.05, front, front + 1.56, 6), (1.42, 1.05, front + .05, front + 1.56, 6),
        (1.85, 1.02, front + .22, front + 1.56, 6), (2.18, .985, front + .36, front + 1.55, 6), (2.32, .95, front + .46, front + 1.52, 5.5), (2.38, .84, front + .6, front + 1.42, 5))]
    f.hull(cab, 'flag yellow', along='y', sides=52, sharp=42, cuts=[('drum', WHEEL, -2.55, .53, s * .56, s * 1.3) for s in (-1, 1)])
    glass = (1.44, 1.54, 1.66, 1.78, 1.9, 2.02, 2.12)
    f.sheet([[f.on_hull(cab, y, a, .012) for a in (-49, -52, -56, -62, -70, -80, -90, -100, -110, -118, -124, -128, -131)] for y in glass], 'tint')
    f.pipe([f.on_hull(cab, 2.13, a, .006) for a in (-131, -118, -90, -62, -49)], .016, 'rubber', sides=6, little=True)
    f.pipe([f.on_hull(cab, 1.42, a, .006) for a in (-131, -118, -90, -62, -49)], .02, 'rubber', sides=6, little=True)
    f.sheet([[f.on_hull(cab, y, a, .006) for a in (22, 12, 0, -12, -22, -29)] for y in (1.44, 1.6, 1.8, 1.96, 2.1)], 'tint')
    f.sheet([[f.on_hull(cab, y, a, .006) for a in (209, 202, 192, 180, 168, 158)] for y in (1.44, 1.6, 1.8, 1.96, 2.1)], 'tint')
    f.pair(lambda s: f.box(s * 1.045, 1.36, front + .86, .03, .05, 1.36, 'flag red', r=.01))
    f.pair(lambda s: f.box(s * 1.056, 1.16, front + 1.28, .025, .04, .16, 'chrome', r=.01))
    f.pair(lambda s: f.pipe([(s * 1.0, 1.55, front + .12), (s * 1.2, 1.62, front + .02), (s * 1.25, 1.78, front + .02)], .014, 'black', sides=6))
    f.pair(lambda s: f.box(s * 1.26, 1.92, front + .02, .17, .36, .06, 'black', r=.025))
    f.pair(lambda s: f.box(s * 1.26, 1.92, front + .056, .14, .32, .012, 'mirror', r=.006))
    # Face: a dark grille with chrome lines, lamps, a steel bumper.
    f.box(0, .98, front - .005, 1.28, .32, .06, 'black', r=.03)
    for i in range(4):
        f.box(0, .87 + i * .073, front - .038, 1.2, .016, .014, 'chrome', r=.004, little=True)
    f.pair(lambda s: f.lathe((s * .79, .98, front + .0), [(0, .05), (.11, .04), (.125, .01), (.12, -.02), (.105, -.03)], 'chrome', axis='z', sides=26, caps=False))
    f.pair(lambda s: f.lathe((s * .79, .98, front - .015), [(0, .03), (.1, .02), (.1, -.005), (0, -.028)], 'lamp', axis='z', sides=22))
    f.pair(lambda s: f.box(s * .965, .98, front + .035, .08, .2, .1, 'amber', r=.03))
    f.hull([(front - .06, .92, .50, .72, 5), (front - .02, 1.05, .47, .75, 6), (front + .16, 1.07, .47, .75, 6), (front + .3, 1.06, .48, .74, 6)], 'iron', sides=30)
    f.plate('KA 00 NR 1956', .61, front - .067, False, True, .5, .12)
    garland(f, (-.98, 1.36, front - .05), (.98, 1.36, front - .05), 3, .2, .05)
    # Frame, bed and wheels.
    f.box(0, .72, .62, .9, .2, 5.7, 'under', r=.03)
    f.box(0, BED - .06, .85, HALF * 2, .12, 5.42, 'wood', r=.015)
    f.box(0, BED + .008, .85, HALF * 2 - .12, .02, 5.3, 'carpet', r=.004)
    f.rod((-.95, WHEEL, 2.1), (.95, WHEEL, 2.1), .07, 'iron')
    f.rod((-.9, WHEEL, -2.55), (.9, WHEEL, -2.55), .05, 'iron')
    # Pleated cloth all around, in yellow and red.
    def skirt(points):
        rows = []
        for k, y in enumerate((BED + .02, BED - .2, BED - .44, BED - .66)):
            rows.append([(x + nx * w * (.35 + .3 * k), y, z + nz * w * (.35 + .3 * k)) for x, z, nx, nz, w in points])
        f.sheet(rows, colour, thick=.008)
    colour = lambda x, y, z: 'flag yellow' if math.floor((z + 20) / .54) % 2 else 'flag red'  # noqa: E731
    n = 40 if f.low else 130
    for s in (-1, 1):
        skirt([(s * (HALF + .015), -1.84 + 5.38 * i / n, s, 0, .045 * (1 + math.sin(i * 1.45))) for i in range(n + 1)])
    colour = lambda x, y, z: 'flag yellow' if math.floor((x + 20.0) / .46) % 2 else 'flag red'  # noqa: E731
    n = 16 if f.low else 56
    skirt([(-HALF + 2 * HALF * i / n, back + .015, 0, 1, .045 * (1 + math.sin(i * 1.45))) for i in range(n + 1)])
    for s in (-1, 1):
        garland(f, (s * (HALF + .11), BED + .03, -1.8), (s * (HALF + .11), BED + .03, back), 8, .24)
        f.box(s * (HALF + .01), BED + .03, .85, .07, .07, 5.42, 'gold', r=.02)
        # The board for the words, on both sides
        f.box(s * (HALF - .01), BED + .40, -.45, .05, .62, 2.62, 'gold', r=.02)
        f.box(s * (HALF + .016), BED + .40, -.45, .012, .54, 2.54, 'flag red', r=.004)
    f.box(0, BED + .03, back - .02, HALF * 2, .07, .07, 'gold', r=.02)
    garland(f, (-HALF, BED + .03, back + .1), (HALF, BED + .03, back + .1), 4, .22)
    # The canopy: four carved pillars, a stepped roof and a dome with a pot on top.
    z0, z1, high = 1.15, 3.32, 3.42
    f.box(0, BED + .11, (z0 + z1) / 2, 2.06, .2, z1 - z0 + .3, 'flag red', r=.02)
    f.box(0, BED + .245, (z0 + z1) / 2 + .02, 1.7, .11, z1 - z0 - .06, 'gold', r=.02)
    for s in (-1, 1):
        for z in (z0, z1):
            f.lathe((s * .9, 0, z), [(0, BED + .2), (.13, BED + .2), (.13, BED + .3), (.075, BED + .38), (.062, BED + .5), (.09, BED + .62), (.062, BED + .74), (.055, high - .55), (.085, high - .42), (.06, high - .34), (.12, high - .18), (.13, high - .1), (0, high - .1)], 'gold', axis='y', sides=18)
            garland(f, (s * .9, high - .5, z - .075 * (1 if z == z0 else -1)), (s * .9, BED + .7, z - .09 * (1 if z == z0 else -1)), 1, 0, .04, .09)
    f.box(0, high - .04, (z0 + z1) / 2, 2.12, .14, z1 - z0 + .34, 'flag yellow', r=.03)
    f.box(0, high + .06, (z0 + z1) / 2, 2.2, .07, z1 - z0 + .42, 'gold', r=.02)
    f.box(0, high + .15, (z0 + z1) / 2, 1.7, .13, z1 - z0 - .1, 'flag red', r=.03)
    f.box(0, high + .24, (z0 + z1) / 2, 1.76, .05, z1 - z0 - .04, 'gold', r=.015)
    mid = (z0 + z1) / 2
    f.lathe((0, 0, mid), [(0, high + .25), (.74, high + .25), (.8, high + .34), (.76, high + .46), (.58, high + .6), (.3, high + .7), (.12, high + .74), (.1, high + .78), (.17, high + .85), (.17, high + .92), (.07, high + .98), (.05, high + 1.03), (.075, high + 1.07), (0, high + 1.17)], 'gold', axis='y', sides=28)
    for i in range(0 if f.low else 16):  # Lotus leaves around the dome
        a = i / 16 * math.tau
        f.ball(math.cos(a) * .76, high + .38, mid + math.sin(a) * .76, .2, .24, .2, 'flag yellow' if i % 2 else 'marigold', sides=8)
    for s in (-1, 1):
        garland(f, (s * 1.08, high - .1, z0 - .16), (s * 1.08, high - .1, z1 + .16), 3, .24)
        for i in range(0 if f.low else 11):  # Small bulbs
            f.ball(s * 1.115, high + .06, z0 - .1 + i * (z1 - z0 + .2) / 10, .05, .05, .05, 'lamp', sides=6)
    for z in (z0 - .2, z1 + .2):
        garland(f, (-1.06, high - .1, z), (1.06, high - .1, z), 3, .26)
        for i in range(0 if f.low else 9):
            f.ball(-1.0 + i * .25, high + .06, z + (.0 if z > 2 else 0), .05, .05, .05, 'lamp', sides=6)
    # Behind the figure: a round shield like the ones behind temple figures, with small flames.
    arc = [(math.cos(a) * .66, BED + 1.42 + math.sin(a) * .78, z1 - .22) for a in np.linspace(0, math.pi, 25 if not f.low else 11)]
    f.pipe([(.66, BED + .3, z1 - .22), (.66, BED + .9, z1 - .22), *arc, (-.66, BED + .9, z1 - .22), (-.66, BED + .3, z1 - .22)], .05, 'gold', sides=10, steps=2)
    f.pipe([(math.cos(a) * .53, BED + 1.42 + math.sin(a) * .65, z1 - .22) for a in np.linspace(0, math.pi, 21 if not f.low else 9)], .022, 'gold', sides=8, steps=2, little=True)
    rows = []
    for t in np.linspace(0, 1, 5 if f.low else 12):  # Straight at the sides, round on top
        y = BED + .3 + t * 1.86
        up = max(0, (y - BED - 1.42) / .74)
        half = .56 * math.sqrt(max(0, 1 - up * up)) if up else .56
        rows.append([(half * k, y, z1 - .19) for k in (-1, -.6, 0, .6, 1)])
    f.sheet(rows, 'carpet', thick=.02)
    for i, (x, y, z) in enumerate(arc[1:-1]):
        if not f.low:
            f.ball(x * 1.12, BED + 1.42 + (y - BED - 1.42) * 1.12, z, .085, .12, .05, 'gold' if i % 2 else 'flag red', sides=7)
    # In front: a big arch board over the cab, two loudspeakers, plants and brass lamps.
    f.pair(lambda s: f.rod((s * .94, BED, -1.7), (s * .94, 3.5, -1.7), .045, 'gold', sides=10))
    f.box(0, 3.05, -1.7, 2.26, .82, .06, 'gold', r=.03)
    f.box(0, 3.05, -1.738, 2.14, .70, .012, 'flag red', r=.004)
    f.box(0, 3.05, -1.662, 2.14, .70, .012, 'flag yellow', r=.004)
    garland(f, (-1.1, 3.5, -1.72), (1.1, 3.5, -1.72), 1, -.18, .06)
    garland(f, (-1.08, 2.64, -1.74), (1.08, 2.64, -1.74), 4, .16, .045)
    for s in (-1, 1):
        f.lathe((s * .72, 2.46, front + .62), [(.05, .34), (.05, .1), (.1, -.05), (.2, -.2), (.24, -.23), (.23, -.24), (.18, -.19), (.03, .02), (0, .02)], 'steel', axis='z', sides=24, caps=False)
        f.box(s * .72, 2.46, front + 1.02, .14, .14, .16, 'plastic', r=.03)
        f.box(s * .72, 2.36, front + .92, .08, .16, .08, 'iron', r=.01)
        banana(f, s * .98, .55, s)
        banana(f, s * .98, back - .2, s) if not f.low else None
        for z in (-1.45, back - .06):  # Poles for the flags
            f.rod((s * 1.07, BED, z), (s * 1.07, 3.75 if z < 0 else 4.3, z), .02, 'gold', sides=8)
        # A tall brass lamp
        f.lathe((s * .62, 0, .72), [(0, BED), (.16, BED), (.15, BED + .05), (.05, BED + .1), (.03, BED + .3), (.05, BED + .36), (.028, BED + .42), (.028, BED + .74), (.13, BED + .8), (.14, BED + .84), (.03, BED + .84), (.03, BED + .95), (0, BED + 1.0)], 'gold', axis='y', sides=18)
        for i in range(0 if f.low else 5):
            a = i / 5 * math.tau
            f.ball(s * .62 + math.cos(a) * .13, BED + .87, .72 + math.sin(a) * .13, .03, .055, .03, 'lamp', sides=6)
        f.lathe((s * .3, 0, -1.2), [(0, BED), (.13, BED), (.17, BED + .22), (.15, BED + .24), (0, BED + .22)], 'drumwood', axis='y', sides=16)
        for i in range(9 if not f.low else 4):
            a = i * 2.4
            f.ball(s * .3 + math.cos(a) * .1, BED + .32 + .05 * (i % 3), -1.2 + math.sin(a) * .1, .14, .13, .14, ('marigold', 'marigold yellow', 'leaf')[i % 3], sides=8)
    f.pair(lambda s: f.box(s * .8, .72, back + .03, .22, .12, .05, 'redlens', r=.02))
    f.pair(lambda s: f.box(s * .8, .6, back + .03, .22, .08, .05, 'amber', r=.02))
    f.to = 'wheel'
    f.wheel(WHEEL, .27, .26, 'bus', 8)


def drum(f):
    """A dollu: the big barrel drum of Dollu Kunitha, worn across the belly. 0, 0, 0 is its middle, and its two skins look left and right."""
    body = [(-.26, .205), (-.24, .222), (-.14, .262), (0, .278), (.14, .262), (.24, .222), (.26, .205)]
    f.lathe((0, 0, 0), [(0, -.258), *[(r, x) for x, r in body], (0, .258)], 'drumwood', sides=30)
    for s in (-1, 1):
        f.lathe((0, 0, 0), [(0, .2635 * s), (.196, .2635 * s), (.214, .25 * s), (.226, .232 * s), (.216, .228 * s), (0, .228 * s)], 'skin', sides=30)
        f.lathe((0, 0, 0), [(0, .266 * s), (.075, .266 * s), (.075, .262 * s), (0, .262 * s)], 'under', sides=18, little=True)
        ring = [(s * .222, math.cos(a) * .243, math.sin(a) * .243) for a in np.linspace(0, math.tau, 25)[:-1]]
        f.pipe(ring, .013, 'flag red' if s > 0 else 'flag yellow', sides=6, closed=True)
    for i in range(0 if f.low else 12):  # The rope that keeps the skins tight
        a, b, c = (i / 12 * math.tau, (i + .5) / 12 * math.tau, (i + 1) / 12 * math.tau)
        for p, q in ((a, b), (c, b)):
            f.pipe([(-.222, math.cos(p) * .246, math.sin(p) * .246), (0, math.cos((p + q) / 2) * .286, math.sin((p + q) / 2) * .286), (.222, math.cos(q) * .246, math.sin(q) * .246)], .0055, 'rope', sides=4, steps=4)
    # The cloth belt that goes over the shoulders
    for s in (-1, 1):
        f.pipe([(s * .15, .2, .16), (s * .165, .4, .235), (s * .16, .5, .33)], .02, 'flag red', sides=6)
    f.to = 'stick'
    f.rod((0, 0, 0), (0, 0, -.36), .011, 'wood', r2=.009, sides=8)
    f.ball(0, 0, -.37, .035, .035, .05, 'wood', sides=8)


def poles(f):
    """One pole for a roof, 3 metres high, and one for the hand."""
    f.to = 'roof'
    f.box(0, .12, 0, .36, .24, .36, 'flag red', r=.02)
    f.box(0, .27, 0, .24, .1, .24, 'flag yellow', r=.02)
    f.rod((0, .3, 0), (0, 3.1, 0), .026, 'cream', r2=.02, sides=8)
    f.ball(0, 3.13, 0, .08, .08, .08, 'gold', sides=10)
    f.to = 'hand'
    f.rod((0, -.35, 0), (0, 1.25, 0), .013, 'wood', sides=8)
    f.ball(0, 1.27, 0, .035, .05, .035, 'gold', sides=8)
    f.to = 'street'  # Bamboo that holds a string of small flags over a street
    f.rod((0, 0, 0), (0, 6.5, 0), .045, 'tan', r2=.03, sides=8)
    for i in range(0 if f.low else 8):
        f.rod((0, .5 + i * .8, 0), (0, .53 + i * .8, 0), .05 - i * .0014, 'wood', sides=8)


# ---- cloth in the wind ----
W, N, M = (float(v) for v in os.environ.get('WIND', '190,20,.006').split(','))
LOOP, FADE, WARM, RATE = 48, 14, 70, 16  # Pictures in the loop, how many of them blend into the start, the time to settle, pictures a second


def simulate(name, points, faces, pins, wind, noise, stiff, mass, bend):
    """Lets Blender blow the cloth about, and returns a loop: (pictures, points, 3) for places and directions, in the axes of the game."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene
    scene.render.fps, scene.frame_start, scene.frame_end = RATE, 1, WARM + LOOP + FADE + 2
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata([(x, -z, y) for x, y, z in points], [], faces)
    thing = bpy.data.objects.new(name, mesh)
    scene.collection.objects.link(thing)
    group = thing.vertex_groups.new(name='pins')
    group.add(pins, 1, 'REPLACE')
    cloth = thing.modifiers.new('cloth', 'CLOTH')
    s = cloth.settings
    s.quality, s.mass, s.air_damping, s.vertex_group_mass = 8, mass, 1.0, 'pins'
    s.tension_stiffness = s.compression_stiffness = s.shear_stiffness = stiff
    s.bending_stiffness = bend
    cloth.point_cache.frame_start, cloth.point_cache.frame_end = 1, scene.frame_end
    for kind, strength, turn, more in (('WIND', *wind, {}), ('TURBULENCE', noise, (0, 0, 0), {'size': .9, 'flow': .4})):
        blow = bpy.data.objects.new(kind, None)
        scene.collection.objects.link(blow)
        bpy.context.view_layer.objects.active = blow
        blow.select_set(True)
        bpy.ops.object.forcefield_toggle()
        blow.field.type, blow.field.strength = kind, strength
        for key, value in more.items():
            setattr(blow.field, key, value)
        blow.rotation_euler, blow.location = turn, (-1.5, .6, .4)
        blow.select_set(False)
    places, ways = [], []
    for frame in range(1, scene.frame_end + 1):
        scene.frame_set(frame)
        blow = scene.collection.objects['WIND']
        blow.field.strength = wind[0] * (1 + .35 * math.sin(frame * math.tau / 24) + .2 * math.sin(frame * math.tau / 16))
        blow.rotation_euler = (wind[1][0], wind[1][1], wind[1][2] + .3 * math.sin(frame * math.tau / 24 + 1))
        if frame <= WARM:
            continue
        done = thing.evaluated_get(bpy.context.evaluated_depsgraph_get()).to_mesh()
        co, no = np.empty(len(points) * 3), np.empty(len(points) * 3)
        done.vertices.foreach_get('co', co)
        done.vertex_normals.foreach_get('vector', no)
        co, no = co.reshape(-1, 3), no.reshape(-1, 3)
        places.append(np.stack([co[:, 0], co[:, 2], -co[:, 1]], 1))
        ways.append(np.stack([no[:, 0], no[:, 2], -no[:, 1]], 1))
    def loop(list_):
        out = np.array(list_[:LOOP])
        for i in range(FADE):  # The end blends into what came before the start, so nothing jumps.
            t = (i + .5) / FADE
            t = t * t * (3 - 2 * t)
            out[i] = list_[LOOP + i] * (1 - t) + list_[i] * t
        return out
    places, ways = loop(places), loop(ways)
    ways /= np.maximum(1e-6, np.linalg.norm(ways, axis=2, keepdims=True))
    still = np.abs(np.diff(places, axis=0)).max()
    print(f'CLOTH {name}: {len(points)} points, {len(faces)} faces, moves {still * 100:.1f} cm a picture, from {np.round(places.min((0, 1)), 2)} to {np.round(places.max((0, 1)), 2)}')
    return places, ways


def flag_cloth():
    """1.5 by 1 metre, held at x = 0."""
    across, down = 18, 12
    points = [(1.5 * i / across, j / down, 0) for j in range(down + 1) for i in range(across + 1)]
    at = lambda i, j: j * (across + 1) + i  # noqa: E731
    faces = [(at(i, j), at(i + 1, j), at(i + 1, j + 1), at(i, j + 1)) for j in range(down) for i in range(across)]
    pins = [at(0, j) for j in range(down + 1) if j in (0, 1, down // 2, down - 1, down)]
    colors = [0 if y > .5 else 1 for _, y, _ in points]
    places, ways = simulate('flag', points, faces, pins, (W, (0, math.pi / 2 - .1, .15)), N, 14, M, .5)
    return points, faces, colors, places, ways


def bunting_cloth():
    """A string of 24 small flags, one metre long here. The game stretches it over the street, so every small flag is simulated 10 times as wide."""
    points, faces, colors, pins = [], [], [], []
    count, rows, length, tall = 24, 4, 10, .56
    rope = lambda x: -.55 * (1 - (2 * x / length) ** 2)  # noqa: E731
    for n in range(count):
        a, w = -length / 2 + length * (n + .12) / count, length / count * .76
        ids = []
        for j in range(rows + 1):
            k = rows - j
            row = []
            for i in range(k + 1):
                x = a + w * (j / rows / 2 + (i / k if k else 0) * (1 - j / rows))
                row.append(len(points))
                points.append((x, rope(x) - tall * j / rows, 0))
                colors.append(n % 2)
            ids.append(row)
        pins += ids[0]
        for j in range(rows):
            for i in range(len(ids[j]) - 1):
                faces.append((ids[j][i], ids[j + 1][i], ids[j][i + 1]))
                if i < len(ids[j + 1]) - 1:
                    faces.append((ids[j][i + 1], ids[j + 1][i], ids[j + 1][i + 1]))
    places, ways = simulate('bunting', points, faces, pins, (W * .3, (math.pi / 2, 0, .3)), N, 12, M, .06)
    # The rope itself, as a thin flat band
    base, steps = len(points), 16
    for i in range(steps + 1):
        x = -length / 2 + length * i / steps
        for d in (.012, -.012):
            points.append((x, rope(x) + d, 0))
            colors.append(2)
    for i in range(steps):
        b = base + i * 2
        faces.append((b, b + 1, b + 3, b + 2))
    rest = np.array(points[base:])
    places = np.concatenate([places, np.repeat(rest[None], LOOP, 0)], 1)
    ways = np.concatenate([ways, np.repeat(np.array([[0, 0, 1.0]] * len(rest))[None], LOOP, 0)], 1)
    places[:, :, 0] /= length
    return points, faces, colors, places, ways


def cloths():
    """One file: the length of the header, the header, and then places (1/4000 m) and directions of every picture."""
    head, blob = {'rate': RATE, 'cloths': {}}, b''
    for name, made in (('flag', flag_cloth()), ('bunting', bunting_cloth())):
        points, faces, colors, places, ways = made
        index = [i for f in faces for i in ((f[0], f[1], f[2]) if len(f) == 3 else (f[0], f[1], f[2], f[0], f[2], f[3]))]
        head['cloths'][name] = {'points': len(points), 'pictures': LOOP, 'index': index, 'colors': colors, 'at': len(blob)}
        blob += np.round(places * 4000).astype('<i2').tobytes()
        blob += np.round(ways * 127).astype('i1').tobytes()
        blob += b'\0' * (-len(blob) % 4)
    text = json.dumps(head, separators=(',', ':')).encode()
    text += b' ' * (-len(text) % 4)
    path = os.path.join(HERE, '../../frontend/public/models/cloths.bin')
    with open(path, 'wb') as out:
        out.write(len(text).to_bytes(4, 'little') + text + blob)
    print('cloths.bin', (len(text) + len(blob)) // 1024, 'KB')


def picture(name):
    """Two views in out/pictures, to look at while modelling."""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    f = Forge('near')
    globals()[name](f)
    scene, parts = bpy.context.scene, f.parts
    mesh = bpy.data.meshes.new(name)
    points = np.concatenate([p + (np.array(G((.86, WHEEL, 2.1))) if g == 'wheel' else 0) for g, p, _, _ in parts])
    mesh.from_pydata(points.tolist(), [], [(i, i + 1, i + 2) for i in range(0, len(points), 3)])
    for look in NAMES:
        color, rough, metal = LOOKS[look]
        m = bpy.data.materials.new(look)
        m.use_nodes = True
        shader = next(n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
        rgb = [((color or 0xffffff) >> k & 255) / 255 for k in (16, 8, 0)]
        shader.inputs['Base Color'].default_value = (*[c ** 2.2 for c in rgb], 1)
        shader.inputs['Roughness'].default_value, shader.inputs['Metallic'].default_value = rough, metal
        mesh.materials.append(m)
    mesh.polygons.foreach_set('material_index', np.concatenate([k for _, _, _, k in parts])[::3])
    mesh.polygons.foreach_set('use_smooth', [True] * (len(points) // 3))
    mesh.normals_split_custom_set(np.concatenate([n for _, _, n, _ in parts]).tolist())
    scene.collection.objects.link(bpy.data.objects.new(name, mesh))
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy, sun.rotation_euler = 4, (.8, .1, .7)
    scene.collection.objects.link(sun)
    world = bpy.data.worlds.new('sky')
    world.use_nodes = True
    next(n for n in world.node_tree.nodes if n.type == 'BACKGROUND').inputs[0].default_value = (.55, .65, .8, 1)
    scene.world = world
    camera = bpy.data.objects.new('camera', bpy.data.cameras.new('camera'))
    scene.collection.objects.link(camera)
    scene.camera = camera
    scene.render.engine, scene.render.resolution_x, scene.render.resolution_y = 'BLENDER_EEVEE', 1100, 760
    middle, size = Vector((points.min(0) + points.max(0)) / 2), float((points.max(0) - points.min(0)).max())
    for view, way in (('front', (-.75, 1.0, .28)), ('back', (.9, -.8, .35))):
        camera.location = middle + Vector(way).normalized() * size * 1.75
        camera.rotation_euler = (middle - camera.location).to_track_quat('-Z', 'Y').to_euler()
        scene.render.filepath = os.path.join(HERE, 'out', 'pictures', f'{name}-{view}.png')
        bpy.ops.render.render(write_still=True)


def main():
    names = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    random.seed(1)
    os.makedirs(OUT, exist_ok=True)
    for name in [n for n in names if n != '--pictures'] or ['truck', 'drum', 'poles', 'cloths']:
        if name == 'cloths':
            cloths()
        elif '--pictures' in sys.argv:
            picture(name)
        else:
            write(OUT, name, globals()[name], {'wheel': (.86, WHEEL, 2.1)} if name == 'truck' else {}, ('near', 'far'))


main()
