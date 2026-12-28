"""The vehicles of the game, all of invented makes, modelled in Blender.

blender -b --factory-startup -P vehicles.py -- [names...]      then: node pack-vehicles.mjs
"""
import json
import math
import os
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import bpy  # noqa: E402
import numpy as np  # noqa: E402

from forge import LOOKS, NAMES, SHINES, Forge, curve  # noqa: E402

PI = math.pi


def grips(f, y, z, half=.27, mat='rubber'):
    """Where the hands of a rider are: both ends of the handlebar, with brake levers."""
    def one(s):
        f.lathe((s * half, y, z), [(0, -.055), (.017, -.055), (.019, -.045), (.017, 0), (.019, .045), (.021, .055), (0, .06)], mat, flip=s, sides=12)
        f.pipe([(s * (half - .07), y, z - .015), (s * (half - .04), y - .002, z - .055), (s * (half + .05), y - .006, z - .06)], .006, 'chrome', sides=6, little=True)
    f.pair(one)


def round_mirror(f, x, y, z, w=.13, h=.085):
    f.ball(x, y, z, w, h, .045, 'black', sides=16)
    f.ball(x, y, z + .017, w * .84, h * .8, .02, 'mirror', sides=14)


def lamp(f, x, y, z, r, ring='chrome', depth=.05, group='head'):
    """A round headlamp that looks to the front."""
    f.lathe((x, y, z), [(0, depth), (r * .7, depth), (r * 1.12, depth * .3), (r * 1.14, -.01), (r * 1.05, -.018), (r * .98, -.006), (r * .5, -.002), (0, -.002)], ring, axis='z', sides=26)
    f.lathe((x, y, z), [(r * .97, -.004), (r * .8, -.016), (r * .4, -.026), (0, -.029)], 'lamp', axis='z', sides=24, group=group, caps=False)


def auto(f):
    """A three-wheeler for hire. Wheels: front 0, -1.12, back .58, .88."""
    r = .25
    arch = [('drum', r, .88, .315, s * .40, s * .9) for s in (-1, 1)]
    # Lower back, floor and the low sides.
    f.hull([(.55, .60, .40, .82, 7), (.62, .655, .36, .92, 7), (.9, .672, .34, .95, 7), (1.18, .665, .35, .95, 6), (1.31, .63, .40, .93, 5), (1.36, .56, .48, .88, 4)], 'green', cuts=[*arch, ('box', -.60, .60, .46, 1.3, .3, 1.20, .03)], sides=44)
    f.box(0, .355, -.12, 1.2, .07, 1.62, 'plastic', r=.02)
    f.pair(lambda s: f.side([(-.90, .35), (.64, .35), (.64, .86), (.52, .84), (.40, .70), (.20, .625), (-.30, .60), (-.70, .62), (-.90, .72)], s * .605, s * .655, 'green', r=.018))
    f.pair(lambda s: f.pipe([(s * .655, .655, -.86), (s * .66, .612, -.3), (s * .66, .637, .2), (s * .66, .715, .41), (s * .66, .86, .535)], .014, 'chrome', sides=8, little=True))
    f.pair(lambda s: f.box(s * .661, .49, -.13, .012, .05, 1.46, 'yellow', r=.004))
    f.pair(lambda s: f.box(s * .63, .335, -.13, .07, .035, 1.5, 'rubber', r=.012))
    # The front: a curved shell with a lamp, over the wheel.
    f.hull([(.36, .33, -1.10, -.84, 4), (.46, .45, -1.20, -.84, 3.6), (.66, .54, -1.265, -.845, 3.2), (.86, .585, -1.245, -.86, 3.2), (1.0, .595, -1.15, -.87, 3.4), (1.055, .575, -1.06, -.89, 3.6)], 'green', along='y', sides=48,
           cuts=[('drum', r, -1.12, .32, -.17, .17)])
    f.lathe((0, .84, -1.262), [(0, .06), (.12, .05), (.135, .015), (.132, -.006), (.115, -.014)], 'chrome', axis='z', sides=30, caps=False)
    lamp(f, 0, .84, -1.262, .108)
    f.pair(lambda s: f.ball(s * .36, .84, -1.205, .1, .1, .06, 'chrome'))
    f.pair(lambda s: f.blinker(s, 'ball', .36, .84, -1.222, .078, .078, .05))
    for i in range(4):
        f.box(0, .60 + i * .03, -1.262 + abs(i - 1.5) * .001, .34 - i * .02, .012, .02, 'plastic', r=.004, little=True)
    f.pipe([(-.52, .99, -1.115), (0, .99, -1.175), (.52, .99, -1.115)], .012, 'yellow', sides=8, little=True)
    # Dashboard, fare meter and a small bright flower string.
    f.box(0, 1.05, -.92, 1.06, .05, .16, 'plastic', r=.02)
    f.box(.36, 1.14, -.9, .17, .13, .1, 'black', r=.015)
    f.box(.36, 1.155, -.848, .12, .045, .006, 'digits', r=.002, group='head', little=True)
    # Windscreen: bent glass in a frame, with a wiper.
    wide, bow = 7, .07
    low = [(-.56 + 1.12 * i / (wide - 1), 1.075, -1.02 - bow * (1 - (2 * i / (wide - 1) - 1) ** 2)) for i in range(wide)]
    high = [(-.575 + 1.15 * i / (wide - 1), 1.70, -.85 - bow * (1 - (2 * i / (wide - 1) - 1) ** 2)) for i in range(wide)]
    f.sheet([low, high], 'glass', group='glass')
    f.pipe([*low, ], .017, 'rubber', sides=8, steps=2)
    f.pipe([*high, ], .024, 'black', sides=8, steps=2)
    f.pair(lambda s: f.rod((s * .565, 1.04, -1.02), (s * .582, 1.72, -.845), .024, 'black', sides=10))
    f.pipe([(.10, 1.09, -1.10), (.0, 1.25, -1.055), (-.16, 1.46, -.985)], .008, 'black', sides=6, little=True)
    # Canvas roof over bows, with a green edge.
    def roof(z, half, y0, top, thin=.028):
        count = 9 if f.low else 21
        outer, inner = [], []
        for i in range(count):
            a = PI * i / (count - 1)
            c, s = math.cos(a), math.sin(a)
            u, v = math.copysign(abs(c) ** .55, c), abs(s) ** .62
            outer.append((u * half, y0 + (top - y0) * v, z))
            inner.append((u * (half - thin), y0 + (top - y0 - thin) * v, z))
        from forge import G
        return [G(p) for p in outer + inner[::-1]]
    rows = curve([(-1.0, .625, 1.645, 1.755), (-.93, .668, 1.625, 1.83), (-.72, .688, 1.60, 1.888), (-.45, .692, 1.59, 1.905), (0, .694, 1.585, 1.915), (.45, .694, 1.58, 1.912), (.85, .69, 1.575, 1.90), (1.12, .68, 1.57, 1.875), (1.25, .665, 1.57, 1.82), (1.30, .64, 1.58, 1.755)], 1 if f.low else 4)
    f.loft([roof(z, h, y, t + (.010 * max(0, 1 - min(abs(z - b) for b in (-.72, -.22, .28, .8)) / .06) if not f.low else 0)) for z, h, y, t in rows], 'canvas', sharp=50)
    edge = lambda z, half, y0, top: [(math.copysign(abs(math.cos(a)) ** .55, math.cos(a)) * half, y0 + (top - y0) * abs(math.sin(a)) ** .62, z) for a in (PI * i / 14 for i in range(15))]  # noqa: E731
    f.pipe(edge(-1.0, .625, 1.645, 1.748), .014, 'piping', sides=6, steps=2)
    f.pair(lambda s: f.pipe([(s * .655, 1.632, -.97), (s * .682, 1.592, -.6), (s * .686, 1.578, .2), (s * .684, 1.57, .9), (s * .665, 1.57, 1.26)], .013, 'piping', sides=6))
    # Canvas back and corners, with a window.
    f.side([(1.262, .90), (1.33, .90), (1.285, 1.70), (1.225, 1.70)], -.635, .635, 'canvas', r=.025)
    f.pair(lambda s: f.side([(.66, .90), (1.31, .90), (1.265, 1.60), (.785, 1.60), (.71, 1.40), (.665, 1.15)], s * .625, s * .672, 'canvas', r=.016))
    f.pair(lambda s: f.pipe([(s * .676, .92, .665), (s * .676, 1.15, .67), (s * .676, 1.40, .715), (s * .676, 1.62, .79)], .011, 'piping', sides=6, little=True))
    f.box(0, 1.42, 1.302, .62, .27, .03, 'piping', r=.05, rx=.055, seg=3)
    f.box(0, 1.42, 1.310, .56, .21, .03, 'tint', r=.04, rx=.055, seg=3)
    # Posts and grab bars.
    f.pair(lambda s: f.rod((s * .632, .62, .30), (s * .640, 1.62, .30), .017, 'black', sides=8))
    f.pipe([(-.50, .84, .22), (-.50, 1.03, .22), (-.42, 1.06, .22), (.42, 1.06, .22), (.50, 1.03, .22), (.50, .84, .22)], .013, 'chrome', sides=8)
    f.pair(lambda s: f.rod((s * .50, .39, .22), (s * .50, .86, .22), .013, 'chrome', sides=8))
    # Seats.
    f.box(0, .47, .80, 1.18, .2, .46, 'under', r=.02)
    f.box(0, .575, .74, 1.17, .13, .50, 'leather', r=.05, seg=3)
    f.box(0, .93, 1.12, 1.17, .56, .13, 'leather', r=.05, rx=-.13, seg=3)
    for x in (-.29, 0, .29):
        f.box(x, .641, .74, .008, .006, .42, 'seam', r=.002, little=True)
        f.box(x, .93, 1.052, .008, .46, .006, 'seam', r=.002, rx=-.13, little=True)
    f.box(0, .53, -.08, .34, .3, .28, 'plastic', r=.03)
    f.box(0, .715, -.10, .48, .12, .36, 'leather', r=.045, seg=3)
    # Behind: lamps, engine lid, bumper and plate.
    f.pair(lambda s: f.box(s * .50, .735, 1.352, .13, .2, .05, 'chrome', r=.02))
    f.pair(lambda s: f.box(s * .50, .775, 1.37, .1, .09, .04, 'redlens', r=.012))
    f.pair(lambda s: f.blinker(s, 'box', .50, .685, 1.37, .1, .06, .04, r=.012))
    f.pair(lambda s: f.box(s * .50, .775, 1.376, .094, .084, .036, 'stop', r=.012, group='brake'))
    f.pair(lambda s: f.reverse_lamp(s * .375, .60, 1.352, .07, .045, .04))
    for i in range(5):
        f.box(0, .54 + i * .028, 1.348 + i * .005, .5, .012, .03, 'under', r=.004, little=True)
    f.pipe([(-.60, .43, 1.24), (-.56, .43, 1.395), (-.3, .43, 1.415), (.3, .43, 1.415), (.56, .43, 1.395), (.60, .43, 1.24)], .022, 'chrome', sides=10)
    f.plate('KA 00 KL 2026', .765, 1.374, True, True, .38, .1)
    f.pipe([(.30, .30, .9), (.34, .27, 1.2), (.34, .28, 1.42)], .024, 'steel', sides=8)
    f.pair(lambda s: f.box(s * .56, .235, 1.23, .2, .2, .012, 'rubber', r=.005))
    # Mirrors.
    f.pair(lambda s: f.pipe([(s * .58, 1.20, -.985), (s * .70, 1.23, -1.02), (s * .77, 1.31, -1.02)], .009, 'black', sides=6))
    f.pair(lambda s: round_mirror(f, s * .79, 1.36, -1.02, .12, .17))
    # What turns with the handlebar.
    f.to = 'fork'
    f.fender(r, -1.12, .315, 6, 172, .105, 'green', drop=.05)
    f.plate('KA 00 KL 2026', .475, -1.375, False, True, .25, .07)
    f.rod((0, .52, -1.355), (0, .475, -1.365), .012, 'iron', little=True)
    f.pair(lambda s: f.pipe([(s * .088, r, -1.12), (s * .088, .42, -1.03), (s * .05, .60, -.95)], .022, 'steel', sides=8))
    f.rod((0, .52, -1.0), (0, 1.0, -.735), .026, 'iron')
    f.hull([(-.80, .05, 1.0, 1.06, 3), (-.77, .11, .965, 1.09, 3), (-.70, .12, .965, 1.085, 3), (-.655, .08, .985, 1.065, 3)], 'plastic', sides=20)
    f.pipe([(-.30, 1.02, -.69), (-.15, 1.03, -.71), (.15, 1.03, -.71), (.30, 1.02, -.69)], .013, 'chrome', sides=8)
    grips(f, 1.02, -.69, .29)
    f.to = 'wheel'
    f.wheel(r, .115, .145, 'steel', 4)


def scooter(f):
    """Wheels: front -.64, back .56."""
    r = .24
    # Rear body: two smooth cheeks under a long seat.
    f.hull([(.02, .12, .40, .62, 3), (.10, .165, .36, .735, 3.2), (.26, .195, .35, .775, 3), (.48, .20, .385, .785, 2.8), (.70, .165, .46, .775, 2.6), (.86, .10, .56, .745, 2.4), (.925, .05, .62, .70, 2.2)], 'paint', sides=40,
           cuts=[('drum', r, .56, .275, -.085, .085)])
    f.pair(lambda s: f.pipe([(s * .176, .50, .10), (s * .203, .53, .32), (s * .196, .57, .58), (s * .125, .64, .82)], .008, 'chrome', sides=6, little=True))
    f.pair(lambda s: [f.box(s * .197, .46 + i * .025, .24, .02, .010, .15, 'under', r=.003, little=True) for i in range(4)])
    f.hull([(-.03, .10, .755, .80, 3), (.03, .145, .765, .845, 3), (.22, .155, .77, .845, 3), (.38, .15, .78, .862, 3), (.60, .135, .775, .885, 3), (.78, .095, .775, .87, 2.6), (.82, .06, .785, .85, 2.4)], 'saddle', sides=26)
    f.pipe([(-.155, .80, .56), (-.15, .845, .74), (-.10, .86, .92), (0, .865, .95), (.10, .86, .92), (.15, .845, .74), (.155, .80, .56)], .012, 'chrome', sides=8)
    # Floor and the shield in front of the legs.
    f.hull([(-.44, .13, .30, .37, 4), (-.36, .17, .285, .365, 5), (-.1, .175, .28, .36, 5), (.08, .165, .28, .37, 5), (.14, .13, .30, .40, 4)], 'paint', sides=28)
    f.box(0, .366, -.14, .27, .012, .40, 'rubber', r=.005)
    for i in range(5):
        f.box(-.1 + i * .05, .374, -.14, .012, .008, .36, 'plastic', r=.003, little=True)
    rows = []
    for y, half, z, bend in curve([(.31, .13, -.41, .02), (.42, .185, -.435, .05), (.62, .215, -.475, .075), (.82, .20, -.47, .075), (.96, .135, -.435, .055), (1.0, .08, -.42, .04)], 1 if f.low else 4):
        rows.append([(u * half, y, z + bend * abs(u) ** 2.2) for u in (-1 + i / (4 if f.low else 8) for i in range(9 if f.low else 17))])
    f.sheet(rows, 'paint', thick=.018)
    f.pipe([rows[k][0] for k in range(0, len(rows), 2)] , .009, 'chrome', sides=6, little=True)
    f.pipe([rows[k][-1] for k in range(0, len(rows), 2)], .009, 'chrome', sides=6, little=True)
    f.hull([(.40, .055, -.56, -.44, 3), (.62, .06, -.545, -.45, 3), (.85, .05, -.51, -.44, 3), (.94, .035, -.475, -.43, 3)], 'paint', along='y', sides=22)
    f.pair(lambda s: f.blinker(s, 'ball', .135, .74, -.475, .07, .05, .035))
    f.box(0, .66, -.392, .2, .17, .03, 'plastic', r=.012, little=True)
    # Engine, exhaust, stand, back mudguard and lamp.
    f.hull([(.24, .05, .19, .33, 3), (.32, .075, .15, .37, 3), (.5, .075, .15, .34, 3), (.62, .05, .18, .30, 3)], 'engine', sides=18)
    f.rod((.10, .24, .30), (.17, .25, .36), .02, 'steel', sides=8, little=True)
    f.lathe((.17, .245, .42), [(0, -.03), (.03, -.03), (.05, .02), (.05, .36), (.036, .40), (.0, .40)], 'steel', axis='z', sides=18)
    f.box(.222, .25, .60, .008, .05, .22, 'chrome', r=.003, little=True)
    f.fender(r, .56, .285, 118, 200, .07, 'plastic')
    f.pipe([(-.10, .28, .06), (-.13, .17, .11), (-.16, .02, .15)], .010, 'iron', sides=6, group='stand')
    f.box(0, .665, .918, .16, .075, .05, 'chrome', r=.02, rx=.25)
    f.box(0, .665, .935, .14, .058, .04, 'redlens', r=.018, rx=.25)
    f.box(0, .665, .941, .134, .052, .034, 'stop', r=.018, rx=.25, group='brake')
    f.pair(lambda s: f.blinker(s, 'ball', .115, .635, .885, .05, .04, .05))
    f.box(0, .53, .885, .2, .13, .012, 'plastic', r=.005)
    f.plate('KA 00 SK 0712', .52, .894, True, False, .2, .07)
    f.to = 'fork'
    f.fender(r, -.64, .29, 12, 176, .075, 'paint', drop=.045)
    f.pair(lambda s: f.pipe([(s * .068, r, -.64), (s * .07, .40, -.585), (s * .03, .52, -.55)], .015, 'steel', sides=8))
    f.rod((0, .48, -.56), (0, 1.04, -.42), .022, 'iron')
    f.hull([(-.555, .06, 1.03, 1.12, 2.4), (-.52, .115, .985, 1.155, 2.6), (-.44, .15, .985, 1.165, 2.8), (-.36, .11, 1.02, 1.145, 2.6), (-.325, .06, 1.05, 1.12, 2.4)], 'paint', sides=30)
    lamp(f, 0, 1.075, -.553, .062)
    f.box(0, 1.15, -.385, .13, .02, .07, 'black', r=.008, rx=.4, little=True)
    f.pipe([(-.31, 1.095, -.39), (-.12, 1.09, -.41), (.12, 1.09, -.41), (.31, 1.095, -.39)], .012, 'chrome', sides=8)
    grips(f, 1.095, -.39, .28)
    f.pair(lambda s: f.pipe([(s * .17, 1.10, -.42), (s * .21, 1.20, -.44), (s * .25, 1.28, -.44)], .006, 'chrome', sides=6))
    f.pair(lambda s: round_mirror(f, s * .27, 1.31, -.44, .12, .085))
    f.to = 'wheel'
    f.wheel(r, .095, .15, 'cast', 5)


def bike(f):
    """A simple classic motorbike. Wheels: front -.70, back .62, radius .30."""
    r = .30
    # Tank, side covers, seat.
    tank = [(-.44, .05, .84, .90, 2.4), (-.38, .10, .77, .95, 2.4), (-.24, .15, .745, .985, 2.4), (-.08, .15, .745, .975, 2.4), (.06, .11, .755, .92, 2.4), (.12, .07, .77, .875, 2.4)]
    f.hull(tank, 'paint', sides=36)
    f.pair(lambda s: f.patch(tank, [(-.21 + .095 * math.cos(i / 24 * math.tau), .865 + .042 * math.sin(i / 24 * math.tau)) for i in range(24)], 'chrome', 'right' if s > 0 else 'left', out=.004, little=True))
    f.pair(lambda s: f.box(s * .108, .845, .0, .02, .11, .13, 'rubber', r=.008, little=True))
    f.lathe((0, .975, -.20), [(.032, 0), (.032, .018), (.02, .026), (0, .026)], 'chrome', axis='y', sides=16)
    f.hull([(.08, .10, .80, .86, 3), (.14, .125, .79, .885, 3.2), (.30, .135, .785, .885, 3.2), (.46, .13, .79, .91, 3.2), (.70, .115, .80, .93, 3), (.84, .08, .81, .915, 2.6), (.87, .05, .825, .895, 2.4)], 'saddle', sides=26)
    f.pair(lambda s: f.pipe([(s * .13, .81, .12), (s * .138, .81, .32), (s * .13, .825, .58), (s * .10, .84, .82)], .006, 'chrome', sides=6, little=True))
    f.pair(lambda s: f.side([(.12, .74), (.38, .75), (.40, .62), (.30, .52), (.14, .54)], s * .085, s * .115, 'paint', r=.012, smooth=4))
    f.pipe([(-.12, .82, .60), (-.115, .87, .84), (0, .885, .93), (.115, .87, .84), (.12, .82, .60)], .011, 'chrome', sides=8)
    # Frame.
    f.pipe([(0, .90, -.46), (0, .74, -.42), (0, .46, -.34), (0, .22, -.24), (0, .19, .06), (0, .24, .18)], .02, 'black', sides=8)
    f.pipe([(0, .86, -.42), (0, .75, -.10), (0, .75, .2)], .018, 'black', sides=8)
    f.pair(lambda s: f.pipe([(s * .06, .76, .06), (s * .08, .52, .14), (s * .07, .28, .16)], .014, 'black', sides=8))
    f.pair(lambda s: f.pipe([(s * .085, .76, .10), (s * .095, .77, .45), (s * .085, .775, .80)], .013, 'black', sides=8))
    f.pair(lambda s: f.pipe([(s * .085, .30, .14), (s * .092, .30, .40), (s * .092, .30, .64)], .016, 'black', sides=8))
    f.lathe((0, .82, -.445), [(.03, -.07), (.036, -.05), (.036, .05), (.03, .07)], 'black', axis='y', sides=14)
    # Engine: cylinder with fins, round covers, exhaust.
    f.hull([(-.20, .08, .26, .40, 3), (-.14, .115, .22, .45, 3), (.02, .12, .21, .46, 3), (.12, .09, .25, .43, 3)], 'engine', sides=24)
    f.pair(lambda s: f.lathe((s * .10, .325, -.03), [(.10, 0), (.10, .035), (.085, .05), (0, .055)], 'chrome', flip=s, sides=24))
    f.pair(lambda s: f.lathe((s * .10, .355, .09), [(.055, 0), (.055, .03), (.04, .04), (0, .045)], 'steel', flip=s, sides=18, little=True))
    for i in range(3 if f.low else 8):
        k = i * (8 / 3 if f.low else 1)
        f.box(0, .475 + k * .027, -.115 - k * .008, .175 - k * .003, .011 if not f.low else .03, .175 - k * .003, 'engine' if i % 2 or f.low else 'steel', r=.004, rx=.28)
    f.rod((0, .43, -.10), (0, .68, -.175), .058, 'iron')
    f.box(0, .70, -.18, .14, .045, .15, 'engine', r=.015, rx=.28)
    f.pipe([(.05, .63, -.26), (.08, .60, -.35), (.10, .45, -.37), (.115, .28, -.27), (.12, .22, -.08), (.125, .225, .12), (.13, .25, .26)], .021, 'chrome', sides=12)
    f.rod((.13, .245, .24), (.14, .325, .86), .038, 'chrome', r2=.044, sides=18, bevel=.008)
    f.rod((0, .60, -.02), (0, .62, .10), .04, 'steel', little=True)
    f.box(0, .63, .12, .1, .11, .09, 'black', r=.02, little=True)
    f.pair(lambda s: f.rod((s * .10, .27, .03), (s * .235, .27, .03), .014, 'rubber', sides=10))
    f.pipe([(-.10, .25, .10), (-.14, .13, .14), (-.18, .02, .17)], .010, 'iron', sides=6, group='stand')
    # Back: mudguard, springs, chain guard, lamp, plate.
    f.fender(r, .62, .355, 62, 196, .075, 'paint')
    def spring(s):
        a, b = np.array((s * .115, .32, .60)), np.array((s * .115, .745, .48))
        f.rod(a, b, .011, 'chrome', sides=8)
        f.rod(a + (b - a) * .55, b, .021, 'black', sides=10)
        for i in range(0 if f.low else 9):
            c = a + (b - a) * (.14 + i * .055)
            f.lathe(c, [(.017, -.006), (.024, 0), (.017, .006)], 'chrome', axis='y', sides=12, caps=False)
    f.pair(spring)
    f.side([(.12, .37), (.60, .37), (.70, .32), (.60, .27), (.12, .27)], -.125, -.105, 'black', r=.006)
    f.pair(lambda s: f.pipe([(s * .085, .775, .78), (s * .06, .765, .88), (0, .725, .925)], .012, 'black', sides=8))
    f.box(0, .72, .945, .12, .075, .06, 'chrome', r=.022)
    f.box(0, .72, .965, .1, .056, .045, 'redlens', r=.018)
    f.box(0, .72, .97, .096, .052, .042, 'stop', r=.018, group='brake')
    f.pair(lambda s: f.rod((0, .71, .90), (s * .13, .71, .90), .007, 'chrome', sides=6, little=True))
    f.pair(lambda s: f.blinker(s, 'ball', .15, .71, .905, .055, .055, .07))
    f.plate('KA 00 BK 0404', .60, .977, True, False, .2, .075)
    f.box(0, .625, .955, .06, .1, .03, 'black', r=.008)
    # What turns: fork, front mudguard, lamp, handlebar.
    f.to = 'fork'
    f.fender(r, -.70, .345, 28, 168, .065, 'paint', drop=.03)
    f.pair(lambda s: f.rod((s * .085, r, -.70), (s * .085, .60, -.585), .023, 'steel'))
    f.pair(lambda s: f.rod((s * .085, .58, -.592), (s * .085, 1.0, -.425), .016, 'chrome'))
    f.pair(lambda s: f.pipe([(s * .085, r, -.70), (s * .075, .56, -.77)], .006, 'chrome', sides=6, little=True))
    f.box(0, .97, -.437, .23, .03, .06, 'black', r=.01, rx=-.38)
    f.box(0, .74, -.527, .22, .03, .06, 'black', r=.01, rx=-.38)
    f.lathe((0, .885, -.60), [(0, .13), (.05, .12), (.085, .06), (.095, 0)], 'black', axis='z', sides=26, caps=False)
    lamp(f, 0, .885, -.605, .085, depth=.02)
    f.pair(lambda s: f.lathe((s * .05, 1.02, -.47), [(.036, .04), (.04, 0), (.036, -.012), (0, -.012)], 'chrome', axis='y', sides=16, little=True))
    f.pair(lambda s: f.blinker(s, 'ball', .15, .87, -.56, .055, .055, .07))
    f.pair(lambda s: f.rod((s * .08, .87, -.545), (s * .15, .87, -.55), .007, 'chrome', sides=6, little=True))
    f.pipe([(-.31, 1.085, -.375), (-.20, 1.09, -.41), (-.07, 1.0, -.435), (.07, 1.0, -.435), (.20, 1.09, -.41), (.31, 1.085, -.375)], .012, 'chrome', sides=8)
    grips(f, 1.085, -.378, .285)
    f.pair(lambda s: f.pipe([(s * .20, 1.09, -.41), (s * .235, 1.19, -.42), (s * .27, 1.25, -.42)], .006, 'chrome', sides=6))
    f.pair(lambda s: f.lathe((s * .285, 1.285, -.42), [(0, -.022), (.03, -.02), (.052, -.006), (.054, .004), (.048, .008)], 'black', axis='z', sides=20, caps=False))
    f.pair(lambda s: f.lathe((s * .285, 1.285, -.42), [(.05, .005), (0, .005)], 'mirror', axis='z', sides=20, caps=False))
    f.to = 'wheel'
    f.wheel(r, .085, .225, 'spokes')
    f.lathe((0, 0, 0), [(0, -.03), (.075, -.03), (.08, -.01), (.08, .01), (.075, .03), (0, .03)], 'steel', sides=20)


def cycle(f):
    """An upright city bicycle. Wheels: front -.55, back .53, radius .33."""
    r = .33
    # Frame: the crank is at .30 high, .06 back.
    head, foot, seat, crank, axle = (0, .84, -.46), (0, .66, -.505), (0, .76, .19), (0, .30, .075), .53
    f.rod(head, seat, .0155, 'paint', sides=10)
    f.rod(foot, crank, .018, 'paint', sides=10)
    f.rod((0, .80, .205), crank, .016, 'paint', sides=10)
    f.rod((0, .74, .185), (0, .87, .235), .012, 'chrome', sides=8)
    f.pair(lambda s: f.pipe([(0, .74, .195), (s * .045, .70, .235), (s * .05, r, axle)], .0085, 'paint', sides=6))
    f.pair(lambda s: f.pipe([(0, .30, .09), (s * .045, .305, .16), (s * .05, r, axle)], .0095, 'paint', sides=6))
    f.rod((0, .87, -.45), (0, .63, -.515), .022, 'paint', sides=12)
    # Saddle with springs, carrier, chain and pedals.
    f.hull([(.03, .018, .87, .895, 2.4), (.11, .035, .86, .90, 2.4), (.21, .08, .855, .905, 2.4), (.31, .10, .855, .91, 2.6), (.355, .075, .865, .905, 2.4)], 'tan', sides=20)
    f.pair(lambda s: f.rod((s * .055, .80, .28), (s * .055, .87, .28), .014, 'chrome', sides=8, little=True))
    f.pair(lambda s: f.pipe([(s * .06, .72, .30), (s * .065, .73, .50), (s * .065, .73, .80)], .006, 'black', sides=6))
    f.pair(lambda s: f.rod((s * .065, .73, .76), (s * .052, r + .01, axle), .005, 'black', sides=6))
    for i in range(4):
        f.rod((-.065, .732, .42 + i * .11), (.065, .732, .42 + i * .11), .005, 'black', sides=6, little=True)
    f.rod((0, .732, .30), (0, .732, .80), .005, 'black', sides=6, little=True)
    f.side([(.02, .395), (.16, .40), (.52, .375), (.58, .33), (.52, .29), (.16, .20), (.02, .205), (-.03, .30)], .05, .066, 'black', r=.004, smooth=3)
    f.lathe((.05, r, axle), [(0, 0), (.035, 0), (.035, .008), (0, .008)], 'steel', sides=16, little=True)
    f.fender(r, axle, .355, 55, 190, .03, 'paint', thick=.005, drop=.012)
    f.box(0, .50, .875, .05, .05, .02, 'reflector', r=.01)
    f.box(0, .50, .878, .046, .046, .02, 'stop', r=.01, group='brake')
    f.pipe([(-.04, .30, .12), (-.09, .15, .17), (-.14, .02, .19)], .007, 'steel', sides=6, group='stand')
    f.to = 'fork'
    f.pair(lambda s: f.pipe([(s * .045, r, -.55), (s * .045, .48, -.545), (s * .042, .64, -.52), (0, .66, -.508)], .010, 'paint', sides=8))
    f.rod((0, .64, -.512), (0, 1.03, -.40), .0125, 'chrome', sides=10)
    f.pipe([(-.275, 1.085, -.34), (-.25, 1.09, -.42), (-.12, 1.06, -.43), (0, 1.035, -.42), (.12, 1.06, -.43), (.25, 1.09, -.42), (.275, 1.085, -.34)], .0105, 'chrome', sides=8)
    f.pair(lambda s: f.rod((s * .27, 1.087, -.41), (s * .276, 1.085, -.30), .016, 'rubber', sides=10))
    f.pair(lambda s: f.pipe([(s * .24, 1.075, -.40), (s * .235, 1.055, -.34), (s * .235, 1.05, -.28)], .004, 'chrome', sides=5, little=True))
    f.ball(-.15, 1.09, -.42, .05, .04, .05, 'chrome', little=True)
    f.fender(r, -.55, .355, 35, 160, .03, 'paint', thick=.005, drop=.012)
    lamp(f, 0, .92, -.545, .038, depth=.05)
    # A basket made of wire
    if not f.low:
        for i in range(5):
            y = .70 + i * .045
            k = .9 + i * .025
            f.pipe([(-.15 * k, y, -.56), (-.15 * k, y, -.76 - .01 * i), (.15 * k, y, -.76 - .01 * i), (.15 * k, y, -.56), (-.15 * k, y, -.56)], .0035, 'black', sides=4, steps=1)
        for x in (-.13, -.065, 0, .065, .13):
            f.rod((x * .9, .70, -.76), (x, .88, -.80), .0035, 'black', sides=4)
            f.rod((x * .9, .70, -.56), (x, .88, -.56), .0035, 'black', sides=4)
            f.rod((x * .9, .70, -.56), (x * .9, .70, -.76), .0035, 'black', sides=4)
    # The crank turns around 0, 0, 0. The pedals are round, so they look right in every position.
    f.to = 'crank'
    f.rod((-.05, 0, 0), (.05, 0, 0), .014, 'chrome', sides=10)
    f.lathe((.045, 0, 0), [(.0, 0), (.085, 0), (.09, .003), (.085, .006), (.0, .006)], 'chrome', sides=30)
    f.pair(lambda s: f.rod((s * .058, 0, 0), (s * .085, -s * .10, -s * .125), .009, 'chrome', sides=8))
    f.pair(lambda s: f.rod((s * .085, -s * .10, -s * .125), (s * .185, -s * .10, -s * .125), .022, 'rubber', sides=12, bevel=.005))
    f.to = 'wheel'
    f.lathe((0, 0, 0), [(r - .026, -.012), (r - .008, -.016), (r, -.006), (r, .006), (r - .008, .016), (r - .026, .012), (r - .026, -.012)], 'tyre', sides=48, caps=False)
    f.lathe((0, 0, 0), [(r - .03, -.012), (r - .022, -.012), (r - .022, .012), (r - .03, .012), (r - .038, 0), (r - .03, -.012)], 'chrome', sides=48, caps=False)
    for i in range(12 if f.low else 28):
        a, s = i * math.tau / (12 if f.low else 28), 1 if i % 2 else -1
        b = a + (.7 if i % 4 < 2 else -.7)
        f.rod((s * .028, math.cos(b) * .02, math.sin(b) * .02), (0, math.cos(a) * (r - .034), math.sin(a) * (r - .034)), .0016, 'chrome', sides=4)
    f.lathe((0, 0, 0), [(0, -.045), (.012, -.045), (.012, -.034), (.024, -.03), (.014, -.015), (.014, .015), (.024, .03), (.012, .034), (.012, .045), (0, .045)], 'chrome', sides=14)


def car(f):
    """A small hatchback. Wheels at .70, -1.12 and 1.14, radius .29."""
    r = .29
    arch = [('drum', r, z, .345, s * .44, s * 1.0) for s in (-1, 1) for z in (-1.12, 1.14)]
    body = [(-1.85, .50, .34, .62, 3.4), (-1.80, .64, .27, .70, 4), (-1.66, .74, .22, .775, 5), (-1.35, .785, .20, .84, 5.5), (-1.0, .797, .19, .905, 6), (-.6, .80, .19, .945, 6), (.2, .80, .19, .955, 6), (.9, .80, .19, .965, 6), (1.4, .785, .21, .965, 5.5), (1.68, .75, .25, .95, 5), (1.79, .68, .30, .90, 4.4), (1.83, .56, .37, .82, 3.6)]
    f.hull(body, 'paint', sides=56, cuts=arch, sharp=42)
    # The cabin: dark glass, a painted roof and painted posts.
    cabin = [(.90, .715, -1.02, 1.70, 5), (1.0, .712, -.90, 1.66, 5), (1.15, .675, -.68, 1.55, 5), (1.30, .625, -.46, 1.41, 5), (1.39, .585, -.31, 1.30, 5), (1.425, .53, -.20, 1.20, 4.6)]
    f.hull(cabin, 'tint', along='y', sides=52)
    f.hull([(1.372, .585, -.30, 1.32, 5), (1.40, .598, -.33, 1.36, 5), (1.43, .575, -.27, 1.30, 5), (1.458, .50, -.13, 1.16, 4.4), (1.468, .36, .1, .95, 3.6)], 'paint', along='y', sides=52)
    mirrored = lambda p, s: (p[0] * s, p[1], p[2])  # noqa: E731
    f.pair(lambda s: f.pipe([mirrored(f.on_hull(cabin, y, -52), s) for y in (.93, 1.08, 1.22, 1.33, 1.40)], .022, 'paint', sides=8))
    f.pair(lambda s: f.pipe([mirrored(f.on_hull(cabin, y, 0, -.008), s) for y in (.93, 1.08, 1.22, 1.33, 1.40)], .022, 'black', sides=8))
    f.pair(lambda s: f.pipe([mirrored(f.on_hull(cabin, y, 50, -.018), s) for y in (.93, 1.08, 1.22, 1.33, 1.40)], .046, 'paint', sides=10))
    f.pair(lambda s: f.pipe([(s * .69, .945, -.90), (s * .728, .95, -.3), (s * .728, .955, .7), (s * .69, .958, 1.45)], .010, 'chrome', sides=6, little=True))
    # Lines of the doors, handles, mirrors, black sills.
    for z in (-.80, .34, 1.12):
        f.pair(lambda s, z=z: f.box(s * .795, .62 if z < 1 else .76, z, .014, .58 if z < 1 else .3, .007, 'under', r=.002, little=True))
    f.pair(lambda s: f.box(s * .795, .335, -.23, .014, .007, 1.12, 'under', r=.002, little=True))
    f.pair(lambda s: [f.box(s * .806, .80, z, .022, .026, .13, 'chrome', r=.009) for z in (.20, .98)])
    f.pair(lambda s: f.box(s * .782, .235, .01, .07, .07, 1.56, 'plastic', r=.02))
    f.pair(lambda s: f.box(s * .80, .55, -.02, .018, .045, 1.5, 'plastic', r=.007))
    f.pair(lambda s: f.rod((s * .70, .97, -.66), (s * .80, .995, -.68), .02, 'plastic', sides=8))
    f.pair(lambda s: car_mirror(f, s))
    # Face: grille, lamps, bumper, plate.
    f.box(0, .60, -1.815, .74, .11, .07, 'plastic', r=.03)
    for i in range(3):
        f.box(0, .57 + i * .03, -1.853, .68, .008, .012, 'chrome', r=.003, little=True)
    f.box(0, .60, -1.858, .09, .07, .012, 'chrome', r=.03)
    # Lamps that follow the shape of the body, with rounded corners.
    def shape(s, x0, x1, y0, y1, r=.025, slope=0):
        # slope makes the outer end lower or higher
        n = 1 if f.low else 4
        spots = [(x + r * math.cos(a), y + r * math.sin(a)) for x, y, first in ((x1 - r, y1 - r, 0), (x0 + r, y1 - r, 1), (x0 + r, y0 + r, 2), (x1 - r, y0 + r, 3)) for a in (PI / 2 * (first + i / n) for i in range(n + 1))]
        edge = [(x, y + slope * (x - x0) / (x1 - x0) * (y > (y0 + y1) / 2)) for x, y in spots]
        return [(s * x, y) for x, y in edge]
    round_ = lambda s, x, y, r: [(s * x + r * math.cos(a), y + r * math.sin(a)) for a in (i / (8 if f.low else 20) * math.tau for i in range(8 if f.low else 20))]  # noqa: E731
    f.pair(lambda s: f.patch(body, shape(s, .405, .752, .535, .690, .04, -.02), 'black', out=.004))
    f.pair(lambda s: f.patch(body, shape(s, .418, .655, .548, .678, .034, -.012), 'lens', out=.011))
    f.pair(lambda s: f.patch(body, shape(s, .665, .742, .550, .660, .02, -.006), 'amber', out=.011))
    f.pair(lambda s: f.patch(body, shape(s, .662, .744, .547, .663, .02, -.006), 'blink', out=.017, group='left' if s < 0 else 'right'))
    f.pair(lambda s: f.patch(body, round_(s, .482, .612, .046), 'lamp', out=.018, group='head'))
    f.pair(lambda s: f.patch(body, round_(s, .592, .610, .040), 'lamp', out=.018, group='head'))
    f.hull([(-1.905, .44, .30, .43, 4), (-1.88, .60, .265, .455, 5), (-1.78, .70, .25, .47, 5), (-1.64, .74, .25, .46, 5)], 'plastic', sides=30)
    f.box(0, .335, -1.905, .62, .07, .02, 'under', r=.01, little=True)
    f.pair(lambda s: f.ball(s * .52, .355, -1.885, .09, .07, .05, 'lens', little=True))
    f.pipe([(-.42, .912, -1.0), (-.12, .955, -.955), (.02, 1.10, -.775)], .006, 'black', sides=5, little=True)
    f.pipe([(.12, .912, -1.0), (.36, .96, -.94), (.44, 1.10, -.755)], .006, 'black', sides=5, little=True)
    # Back.
    f.hull([(1.60, .745, .27, .48, 5), (1.76, .71, .27, .485, 5), (1.86, .61, .285, .47, 5), (1.885, .45, .31, .44, 4)], 'plastic', sides=30)
    f.pair(lambda s: f.patch(body, shape(s, .465, .684, .530, .794, .05), 'black', 'back', out=.004))
    f.pair(lambda s: f.patch(body, shape(s, .475, .674, .668, .784, .045), 'redlens', 'back', out=.011))
    f.pair(lambda s: f.patch(body, shape(s, .472, .676, .665, .786, .045), 'stop', 'back', out=.026, group='brake'))
    f.pair(lambda s: f.patch(body, shape(s, .475, .680, .602, .660, .02), 'amber', 'back', out=.011))
    f.pair(lambda s: f.patch(body, shape(s, .472, .683, .599, .663, .02), 'blink', 'back', out=.017, group='left' if s < 0 else 'right'))
    f.pair(lambda s: f.patch(body, shape(s, .475, .680, .540, .594, .02), 'lens', 'back', out=.011))
    f.pair(lambda s: f.patch(body, shape(s, .472, .683, .537, .597, .02), 'lamp', 'back', out=.017, group='reverse'))
    f.box(0, .945, 1.655, .5, .025, .05, 'chrome', r=.008, little=True)
    f.pipe([(-.1, .99, 1.70), (-.2, 1.08, 1.635), (-.32, 1.12, 1.60)], .007, 'black', sides=5, little=True)
    f.pipe([(-.38, .27, 1.5), (-.38, .25, 1.88)], .022, 'steel', sides=10)
    f.pipe([(-.40, 1.42, 1.1), (-.42, 1.56, 1.22), (-.43, 1.70, 1.34)], .004, 'black', sides=5, little=True)
    f.box(0, .24, 0, 1.2, .1, 3.0, 'under', r=.02)
    f.to = 'whiteplates'
    f.plate('KA 00 CR 1956', .49, -1.875, False, False, .4, .095)
    f.plate('KA 00 CR 1956', .665, 1.838, True, False, .4, .095)
    f.to = 'taxiplates'
    f.plate('KA 00 TX 1956', .49, -1.875, False, True, .4, .095)
    f.plate('KA 00 TX 1956', .665, 1.838, True, True, .4, .095)
    f.box(0, 1.52, .36, .42, .13, .15, 'plateyellow', r=.03)
    f.words('TAXI', 0, 1.52, .284, .095, back=False)
    f.words('TAXI', 0, 1.52, .436, .095)
    f.to = 'wheel'
    f.wheel(r, .175, .19, 'cast', 5)


def car_mirror(f, s):
    f.ball(s * .875, 1.01, -.70, .19, .13, .12, 'paint', sides=18)
    f.ball(s * .875, 1.01, -.662, .155, .1, .06, 'mirror', sides=14)


def van(f):
    """A small goods carrier with vegetables. Wheels at .64, -1.34 and .66, 1.22, radius .31."""
    r = .31
    # Cab: a rounded nose with a big windscreen.
    cab = [(.40, .72, -2.03, -.60, 6), (.56, .755, -2.085, -.58, 6), (.92, .765, -2.075, -.58, 6), (1.10, .76, -2.0, -.58, 6), (1.45, .735, -1.80, -.58, 6), (1.72, .70, -1.63, -.59, 6), (1.84, .67, -1.52, -.62, 5.6), (1.885, .58, -1.38, -.70, 5)]
    f.hull(cab, 'paint', along='y', sides=52, sharp=42,
           cuts=[('drum', r, -1.34, .375, s * .42, s * 1.0) for s in (-1, 1)])
    # The windows follow the shape of the cab.
    f.sheet([[f.on_hull(cab, y, a, .012) for a in (-49, -52, -56, -62, -70, -80, -90, -100, -110, -118, -124, -128, -131)] for y in (1.08, 1.14, 1.2, 1.26, 1.32, 1.38, 1.45, 1.5, 1.56, 1.62, 1.67)], 'tint')
    f.pipe([f.on_hull(cab, 1.67, a, .004) for a in (-131, -118, -90, -62, -49)], .010, 'rubber', sides=6, little=True)
    f.pipe([f.on_hull(cab, 1.07, a, .004) for a in (-131, -118, -90, -62, -49)], .014, 'rubber', sides=6, little=True)
    f.sheet([[f.on_hull(cab, y, a, .006) for a in (24, 12, 0, -12, -22, -29)] for y in (1.08, 1.2, 1.32, 1.45, 1.56, 1.64)], 'tint')
    f.sheet([[f.on_hull(cab, y, a, .006) for a in (209, 202, 192, 180, 168, 156)] for y in (1.08, 1.2, 1.32, 1.45, 1.56, 1.64)], 'tint')
    f.pair(lambda s: f.box(s * .757, 1.045, -1.2, .03, .03, 1.0, 'plastic', r=.008))
    f.pair(lambda s: f.box(s * .7645, .80, -.70, .01, .44, .007, 'under', r=.002, little=True))
    f.pair(lambda s: f.box(s * .7645, .90, -1.74, .01, .26, .007, 'under', r=.002, little=True))
    f.pair(lambda s: f.box(s * .772, .93, -.82, .02, .028, .13, 'chrome', r=.008))
    f.pipe([(-.35, 1.07, -2.05), (-.1, 1.16, -1.99), (.1, 1.34, -1.89)], .008, 'black', sides=5, little=True)
    f.pipe([(-.05, 1.07, -2.055), (.2, 1.16, -1.985), (.38, 1.34, -1.88)], .008, 'black', sides=5, little=True)
    f.pair(lambda s: f.pipe([(s * .74, 1.12, -1.80), (s * .86, 1.18, -1.88), (s * .885, 1.30, -1.88)], .010, 'black', sides=6))
    f.pair(lambda s: f.box(s * .90, 1.40, -1.88, .13, .22, .045, 'black', r=.02))
    f.pair(lambda s: f.box(s * .90, 1.40, -1.855, .105, .19, .012, 'mirror', r=.005))
    # Face.
    f.box(0, .80, -2.09, 1.04, .14, .05, 'black', r=.02)
    f.box(0, .80, -2.115, .98, .010, .012, 'chrome', r=.003, little=True)
    f.pair(lambda s: lamp(f, s * .55, .80, -2.105, .082, depth=.05))
    f.pair(lambda s: f.blinker(s, 'ball', .705, .80, -2.03, .07, .1, .12))
    f.hull([(-2.135, .60, .42, .52, 5), (-2.10, .74, .385, .555, 6), (-1.98, .77, .38, .56, 6), (-1.80, .765, .39, .55, 6)], 'plastic', sides=30)
    f.plate('KA 00 VN 1973', .47, -2.142, False, True, .38, .09)
    # Open back: ribs on the sides, a wooden floor and the load.
    f.box(0, .52, .74, .72, .12, 2.7, 'under', r=.02)
    f.box(0, .66, .74, 1.60, .07, 2.64, 'wood', r=.01)
    f.pair(lambda s: f.box(s * .80, .92, .74, .045, .50, 2.70, 'paint', r=.012))
    f.box(0, .92, -.585, 1.60, .50, .045, 'paint', r=.012)
    f.box(0, .92, 2.065, 1.60, .50, .045, 'paint', r=.012)
    f.pair(lambda s: [f.box(s * .828, .92, -.52 + i * .42, .03, .46, .06, 'paint', r=.012) for i in range(7)])
    f.pair(lambda s: f.box(s * .81, 1.175, .74, .07, .035, 2.74, 'steel', r=.012))
    f.box(0, 1.175, 2.07, 1.66, .035, .07, 'steel', r=.012)
    f.pipe([(-.72, 1.17, -.57), (-.72, 1.80, -.57), (-.60, 1.90, -.57), (.60, 1.90, -.57), (.72, 1.80, -.57), (.72, 1.17, -.57)], .02, 'black', sides=8)
    for y in (1.40, 1.62):
        f.rod((-.72, y, -.57), (.72, y, -.57), .012, 'black', sides=6, little=True)
    goods = ['tomato', 'lime', 'orange', 'onion', 'lime', 'tomato']
    for i, name in enumerate(goods):
        x, z = (-.385, .385)[i % 2], -.13 + i // 2 * .86
        f.box(x, .82, z, .70, .25, .78, 'crate' if i % 3 else 'wood', r=.02, cuts=[('box', x - .32, x + .32, .74, 1.2, z - .36, z + .36)])
        for a in range(4):
            for b in range(4):
                wob = math.sin(i * 7.1 + a * 3.3 + b * 5.7)
                f.ball(x - .235 + a * .157, .94 + .03 * wob, z - .265 + b * .177, .165, .15 + .02 * wob, .17, name, sides=12)
        for a in range(0 if f.low else 3):
            for b in range(3):
                f.ball(x - .155 + a * .157, 1.045 + .02 * math.sin(i + a * 2 + b * 4), z - .177 + b * .177, .165, .15, .17, name, sides=12)
    f.pair(lambda s: f.fender(r, 1.22, .39, 20, 160, .11, 'plastic', x=s * .68, drop=.01))
    f.pair(lambda s: f.box(s * .66, .29, 1.72, .22, .26, .014, 'rubber', r=.005, little=True))
    f.pair(lambda s: f.box(s * .66, .56, 2.095, .22, .1, .04, 'plastic', r=.012))
    f.pair(lambda s: f.box(s * .70, .56, 2.11, .12, .075, .03, 'redlens', r=.01))
    f.pair(lambda s: f.blinker(s, 'box', .605, .56, 2.11, .06, .075, .03, r=.01))
    f.pair(lambda s: f.box(s * .70, .56, 2.116, .112, .068, .026, 'stop', r=.01, group='brake'))
    f.pair(lambda s: f.reverse_lamp(s * .50, .56, 2.095, .09, .06, .05))
    f.box(0, .47, 2.05, 1.5, .07, .07, 'black', r=.015)
    f.plate('KA 00 VN 1973', .57, 2.10, True, True, .38, .09)
    f.rod((-.66, r, 1.22), (.66, r, 1.22), .045, 'iron')
    f.lathe((.42, .45, .2), [(0, -.28), (.12, -.28), (.13, -.25), (.13, .25), (.12, .28), (0, .28)], 'steel', axis='z', sides=20)
    f.to = 'wheel'
    f.wheel(r, .185, .19, 'steel', 5)


def bus(f):
    """A city bus. Wheels at 1.08, -2.90 and 2.70, radius .48. The door is on the left, by the footpath."""
    r = .48
    low, high = 1.66, 2.66  # The windows
    pillars = [-3.35, -2.05, -.75, .55, 1.85, 3.15, 4.35]
    holes = [('box', -2, 2, low, high, a + .055, b - .055, .05) for a, b in zip(pillars, pillars[1:])]
    holes += [('box', 0, 2, low - .1, high, -4.42, pillars[0] - .055, .05), ('box', -2, 0, .62, high + .02, -4.30, pillars[0] - .055, .05)]
    holes += [('box', -1.06, 1.06, 1.52, 2.60, -5.2, -4.45, .08), ('box', -.95, .95, 1.78, 2.60, 4.45, 5.2, .08)]
    holes += [('drum', r, z, .575, s * .72, s * 1.6) for s in (-1, 1) for z in (-2.90, 2.70)]
    def coat(x, y, z):
        return 'cream' if y > high + .02 or 1.36 < y < 1.50 else 'blue'
    from forge import G
    import bmesh
    turns = [i / (3 if f.low else 6) * PI / 2 for i in range(4 if f.low else 7)]
    end = [(4.74 - .2 * (1 - math.cos(a)), .2 * (1 - math.sin(a))) for a in turns]  # A round edge: how far along, and how much smaller
    rows = [(z, 1.25 - less, .40 + less * .5, 3.15 - less, 9) for z, less in [(-z, less) for z, less in end] + [(0, 0)] + end[::-1]]
    bm = bmesh.new()
    sides, rings = 24 if f.low else 48, []
    for at, half, y0, y1, e in rows:
        rings.append([bm.verts.new(G((half * math.copysign(abs(math.cos(a)) ** (2 / e), math.cos(a)), (y0 + y1) / 2 + (y1 - y0) / 2 * math.copysign(abs(math.sin(a)) ** (2 / e), math.sin(a)), at))) for a in ((i + .5) * math.tau / sides for i in range(sides))])
    for a, b in zip(rings, rings[1:]):
        for i in range(sides):
            bm.faces.new((a[i], a[(i + 1) % sides], b[(i + 1) % sides], b[i]))
    bm.faces.new(rings[0])
    bm.faces.new(rings[-1])
    for y in (1.36, 1.50, high + .02):  # Edges where the colours meet
        bmesh.ops.bisect_plane(bm, geom=[*bm.verts, *bm.edges, *bm.faces], plane_co=(0, 0, y), plane_no=(0, 0, 1), dist=1e-5)
    f.put(bm, coat, thick=.06, cuts=holes, sharp=72)
    # Glass.
    for a, b in zip(pillars, pillars[1:]):
        f.pair(lambda s, a=a, b=b: f.sheet([[(s * 1.222, y, a), (s * 1.222, y, b)] for y in (low - .04, high + .04)], 'glass', group='glass'))
        f.pair(lambda s, a=a, b=b: f.box(s * 1.232, 2.30, (a + b) / 2, .02, .025, b - a - .1, 'black', r=.005, little=True))
        f.pair(lambda s, a=a, b=b: f.box(s * 1.232, (low + 2.3) / 2, (a + b) / 2, .02, 2.3 - low, .025, 'black', r=.005, little=True))
    f.sheet([[(1.222, y, -4.5), (1.222, y, -3.35)] for y in (1.52, high + .04)], 'glass', group='glass')
    f.sheet([[(-1.1, y, -4.715), (0, y, -4.735), (1.1, y, -4.715)] for y in (1.48, 2.64)], 'glass', group='glass')
    f.sheet([[(-1.0, y, 4.72), (1.0, y, 4.72)] for y in (1.74, 2.64)], 'glass', group='glass')
    f.box(0, 2.06, -4.725, .03, 1.1, .03, 'black', r=.008)
    # Door with two leaves.
    for z in (-4.08, -3.64):
        f.box(-1.215, 1.66, z, .035, 2.0, .40, 'cream', r=.03, cuts=[('box', -2, 0, .95, 2.52, z - .15, z + .15, .04)])
        f.sheet([[(-1.215, y, z - .16), (-1.215, y, z + .16)] for y in (.93, 2.54)], 'glass', group='glass')
        f.rod((-1.245, 1.25, z + (.13 if z < -4 else -.13)), (-1.245, 1.75, z + (.13 if z < -4 else -.13)), .012, 'chrome', sides=8, little=True)
    # Inside: floor, wheel boxes, seats, poles.
    f.box(0, .82, .1, 2.36, .08, 9.1, 'plastic', r=.01)
    f.pair(lambda s: [f.box(s * .93, 1.0, z, .5, .34, 1.16, 'plastic', r=.03) for z in (-2.90, 2.70)])
    for i in range(7):
        z = -2.0 + i * .98
        if 2.0 < z < 3.0:
            continue
        for x in (-.76, .76):
            f.box(x, 1.24, z, .82, .11, .42, 'bus seat', r=.035)
            f.box(x, 1.60, z + .22, .82, .66, .08, 'bus seat', r=.035, rx=-.12)
            f.pipe([(x - .36, 1.80, z + .25), (x - .33, 1.99, z + .27), (x + .33, 1.99, z + .27), (x + .36, 1.80, z + .25)], .014, 'yellow', sides=6, little=True)
            f.box(x, 1.02, z, .5, .34, .3, 'plastic', r=.02)
    f.pair(lambda s: f.rod((s * .34, 2.58, -3.2), (s * .34, 2.58, 4.2), .016, 'yellow', sides=8, little=True))
    for z in (-3.1, -.6, 1.9):
        f.pair(lambda s, z=z: f.rod((s * .34, .86, z), (s * .34, 3.0, z), .017, 'yellow', sides=8))
    f.box(.62, 1.20, -3.58, .52, .12, .48, 'saddle', r=.04)
    f.box(.62, 1.58, -3.32, .50, .70, .1, 'saddle', r=.04, rx=-.1)
    f.box(.62, 1.02, -3.55, .3, .3, .3, 'plastic', r=.02)
    f.box(.35, 1.28, -4.42, 1.5, .3, .4, 'plastic', r=.05)
    f.lathe((.65, 1.56, -4.18), [(.0, 0), (.03, 0), (.03, .02), (0, .02)], 'plastic', axis='z', sides=12)
    f.pipe([(.65 + .21 * math.cos(a), 1.56 + .19 * math.sin(a), -4.16 - .09 * math.sin(a)) for a in (i * math.tau / 16 for i in range(17))], .014, 'black', sides=6, steps=1)
    # Face: destination board, lamps, bumper, mirrors, wipers.
    f.box(0, 2.84, -4.71, 2.0, .34, .09, 'black', r=.03)
    f.box(0, 1.14, -4.75, 1.2, .2, .03, 'black', r=.02)
    for i in range(3):
        f.box(0, 1.09 + i * .05, -4.768, 1.1, .012, .012, 'chrome', r=.004, little=True)
    f.pair(lambda s: f.box(s * .86, 1.02, -4.735, .42, .24, .05, 'black', r=.04))
    f.pair(lambda s: lamp(f, s * .95, 1.02, -4.765, .085, depth=.03))
    f.pair(lambda s: lamp(f, s * .75, 1.02, -4.765, .07, depth=.03))
    f.pair(lambda s: f.blinker(s, 'box', .93, 1.25, -4.735, .22, .07, .04, r=.015))
    f.hull([(-4.86, 1.02, .46, .68, 6), (-4.83, 1.17, .42, .72, 7), (-4.70, 1.25, .40, .74, 8), (-4.45, 1.265, .40, .74, 8)], 'black', sides=36)
    f.hull([(4.45, 1.265, .40, .74, 8), (4.70, 1.25, .40, .74, 8), (4.83, 1.17, .42, .72, 7), (4.86, 1.02, .46, .68, 6)], 'black', sides=36)
    f.pair(lambda s: f.pipe([(s * 1.16, 2.86, -4.66), (s * 1.34, 2.84, -4.92), (s * 1.42, 2.62, -4.96)], .017, 'black', sides=8))
    f.pair(lambda s: f.box(s * 1.42, 2.40, -4.95, .2, .40, .09, 'black', r=.04))
    f.pair(lambda s: f.box(s * 1.42, 2.40, -4.898, .165, .35, .012, 'mirror', r=.005))
    f.pair(lambda s: f.pipe([(s * .12, 1.52, -4.76), (s * .45, 1.62, -4.755), (s * .88, 1.80, -4.75)], .010, 'black', sides=6, little=True))
    f.plate('KA 00 NB 0080', .57, -4.868, False, True, .5, .12)
    # Sides and roof.
    f.pair(lambda s: f.box(s * 1.252, .80, .25, .02, .035, 3.9, 'steel', r=.006, little=True))
    f.pair(lambda s: [f.box(s * 1.252, .62, z, .012, .30, .008, 'under', r=.002, little=True) for z in (-1.9, -.7, .5, 1.7, 3.8)])
    f.pair(lambda s: [f.ball(s * 1.255, 1.02, z, .02, .06, .1, 'amber', little=True) for z in (1.6, 3.9)])
    f.pair(lambda s: f.blinker(s, 'ball', 1.255, 1.02, -2.05, .03, .08, .13))
    f.box(0, 3.2, 1.6, 1.4, .18, 2.2, 'cream', r=.07, seg=3)
    f.box(0, 3.17, -2.2, .8, .08, .8, 'cream', r=.03)
    for i in range(5):
        f.box(0, 3.292, .9 + i * .35, 1.0, .012, .12, 'plastic', r=.004, little=True)
    # Back.
    f.pair(lambda s: f.box(s * 1.0, 1.18, 4.74, .2, .52, .05, 'black', r=.03))
    f.pair(lambda s: f.box(s * 1.0, 1.31, 4.758, .15, .2, .035, 'redlens', r=.02))
    f.pair(lambda s: f.blinker(s, 'box', 1.0, 1.115, 4.758, .15, .11, .035, r=.02))
    f.pair(lambda s: f.box(s * 1.0, 1.31, 4.764, .144, .194, .032, 'stop', r=.02, group='brake'))
    f.pair(lambda s: f.reverse_lamp(s * 1.0, .985, 4.758, .15, .08, .035))
    for i in range(7):
        f.box(0, .90 + i * .055, 4.745, 1.3, .022, .03, 'under', r=.006, little=True)
    f.plate('KA 00 NB 0080', .57, 4.868, True, True, .5, .12)
    f.box(0, .42, 0, 1.6, .16, 8.4, 'under', r=.03)
    f.to = 'wheel'
    f.wheel(r, .27, .30, 'bus', 8)


# Where the moving groups stand, only to shade them there.
PLACES = {'auto': (.58, .25, .88), 'scooter': (0, .24, .56), 'bike': (0, .30, .62), 'cycle': (0, .33, .53), 'car': (.70, .29, 1.14), 'van': (.66, .31, 1.22), 'bus': (1.08, .48, 2.70)}


def main():
    names = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    folder = os.path.join(HERE, 'out', 'vehicles')
    os.makedirs(folder, exist_ok=True)
    for name in names or PLACES:
        start = time.time()
        bpy.ops.wm.read_factory_settings(use_empty=True)
        blob, info, counts = b'', {'looks': [[c, r, m, name in SHINES] for name, (c, r, m) in LOOKS.items()], 'groups': {}}, []
        for version in ('near', 'far', 'tiny'):
            f = Forge(version)
            globals()[name](f)
            made = f.finish({'wheel': PLACES[name], 'crank': (0, .30, .075)})
            total = 0
            for group, (keep, seen, index) in made.items():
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
        open(os.path.join(folder, name + '.bin'), 'wb').write(blob)
        json.dump(info, open(os.path.join(folder, name + '.json'), 'w'))
        print(f'VEHICLE {name}: {counts[0]} triangles, far {counts[1]}, tiny {counts[2]}, {time.time() - start:.0f} s')


main()
