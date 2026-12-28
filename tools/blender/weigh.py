"""Shows which parts of a model are heavy. blender -b -P weigh.py -- flats-5"""
import collections
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import parts  # noqa: E402

count, stack = collections.Counter(), []


def watch(name, work):
    def inner(m, *a, **k):
        before = len(m.index)
        stack.append(0)
        out = work(m, *a, **k)
        inside = stack.pop()
        made = len(m.index) - before
        count[name] += made - inside
        if stack:
            stack[-1] += made
        return out
    return inner


for name, work in list(vars(parts).items()):
    if callable(work) and getattr(work, '__module__', '') == 'parts' and name not in ('rows',):
        setattr(parts, name, watch(name, work))
import models  # noqa: E402
from shapes import Shape  # noqa: E402

for entry in models.ALL:
    if entry['name'] in sys.argv:
        for far in (False, True):
            count.clear()
            m = Shape(entry['name'], far)
            entry['make'](m)
            print('WEIGHT', entry['name'], 'far' if far else 'near', len(m.index), dict(count.most_common(14)))
            out = [p for p in m.points if abs(p[0]) > entry['w'] / 2 + .01 or abs(p[1]) > entry['d'] / 2 + .01]
            print('WEIGHT outside', len(out), out[:3])
