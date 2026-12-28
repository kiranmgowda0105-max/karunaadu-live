"""Builds models, checks them, takes pictures and writes files for the game.

blender -b --factory-startup -P build.py -- [names...] [--no-pictures] [--save-blend] [--set landmarks]
"""
import json
import math
import os
import re
import sys
import time

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
import bpy  # noqa: E402
import numpy as np  # noqa: E402
from mathutils import Vector  # noqa: E402

import landmarks  # noqa: E402, F401
import hostels  # noqa: E402, F401
import vidhana  # noqa: E402, F401
import models  # noqa: E402
from shapes import Shape  # noqa: E402
from surfaces import PUBLIC, SIZE, SURFACES  # noqa: E402

ROOT = os.path.normpath(os.path.join(HERE, '../..'))
OUT = os.path.join(HERE, 'out')
LIMIT = {'building': 6000, 'landmark': 20000, 'street': 1500}
# How exactly places are kept: steps in one metre. Landmarks are too wide for small steps.
GRAIN = {'building': 500, 'landmark': 100, 'street': 500}
PLANTS = {'green': 0x567444, 'flower': 0xc8506a, 'yellow': 0xd9a83a, 'palm': 0x6b9a4d}


def linear(c):
    return np.where(c <= .04045, c / 12.92, ((c + .055) / 1.055) ** 2.4)


def rgb(color):
    return np.array([(color >> s & 255) / 255 for s in (16, 8, 0)])


def make(entry, far):
    m = Shape(entry['name'], far)
    entry['make'](m)
    start = time.time()
    m.shade(12 if far else 20)
    if time.time() - start > 5:
        print(f'shading took {time.time() - start:.0f} s')
    return m


# ---- pictures ----
def materials():
    """One Blender material for each shared surface."""
    strips = {}
    for name, space in (('city-surfaces', 'Non-Color'), ('city-dents', 'Non-Color')):
        image = bpy.data.images.load(os.path.join(PUBLIC, name + '.webp'))
        image.colorspace_settings.name = space
        w, h = image.size
        strips[name] = np.array(image.pixels[:], dtype=np.float32).reshape(h, w, -1)
    made = []
    for i, name in enumerate(SURFACES):
        material = bpy.data.materials.new(name)
        material.use_nodes = True
        nodes, links = material.node_tree.nodes, material.node_tree.links
        shader = next(n for n in nodes if n.type == 'BSDF_PRINCIPLED')
        pictures = []
        for strip in strips.values():
            top = strip.shape[0] - i * SIZE
            tile = bpy.data.images.new(name, SIZE, SIZE)
            tile.colorspace_settings.name = 'Non-Color'
            part = strip[top - SIZE:top]
            if part.shape[2] == 3:
                part = np.concatenate([part, np.ones((SIZE, SIZE, 1), np.float32)], 2)
            tile.pixels.foreach_set(part.ravel())
            node = nodes.new('ShaderNodeTexImage')
            node.image = tile
            pictures.append(node)
        color, glow = nodes.new('ShaderNodeVertexColor'), nodes.new('ShaderNodeAttribute')
        color.layer_name, glow.attribute_name = 'Col', 'glow'
        double = nodes.new('ShaderNodeMix')
        double.data_type, double.blend_type, double.inputs[0].default_value, double.clamp_result = 'RGBA', 'MULTIPLY', 1, False
        gain = nodes.new('ShaderNodeVectorMath')
        gain.operation = 'SCALE'
        gain.inputs[3].default_value = 2
        links.new(pictures[0].outputs[0], gain.inputs[0])
        links.new(color.outputs[0], double.inputs[6])
        links.new(gain.outputs[0], double.inputs[7])
        links.new(double.outputs[2], shader.inputs['Base Color'])
        links.new(double.outputs[2], shader.inputs['Emission Color'])
        links.new(glow.outputs['Fac'], shader.inputs['Emission Strength'])
        apart, bump = nodes.new('ShaderNodeSeparateColor'), nodes.new('ShaderNodeNormalMap')
        links.new(pictures[1].outputs[0], apart.inputs[0])
        links.new(apart.outputs[2], shader.inputs['Roughness'])
        flat = nodes.new('ShaderNodeCombineColor')
        flat.inputs[2].default_value = 1
        links.new(apart.outputs[0], flat.inputs[0])
        links.new(apart.outputs[1], flat.inputs[1])
        links.new(flat.outputs[0], bump.inputs['Color'])
        bump.inputs['Strength'].default_value = .7
        links.new(bump.outputs[0], shader.inputs['Normal'])
        shader.inputs['Metallic'].default_value = .5 if name == 'glass' else .25 if name == 'metal' else 0
        made.append(material)
    return made


def to_blender(m, look, paints):
    """Our faces as a normal Blender object, in the colours of one version."""
    mesh = bpy.data.meshes.new(m.name + ('-far' if m.far else ''))
    mesh.from_pydata(m.points, [], m.index)
    for paint in paints:
        mesh.materials.append(paint)
    kinds = np.array(m.kinds)
    corner = np.array(m.index).ravel()
    mesh.polygons.foreach_set('material_index', kinds[corner[::3], 0])
    slots = np.array([[1, 1, 1], *(rgb(c) for c in look)])
    colors = linear(np.array(m.colors) * slots[kinds[:, 1]]) * np.array(m.seen)[:, None]
    layer = mesh.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT')
    layer.data.foreach_set('color', np.concatenate([colors, np.ones((len(colors), 1))], 1).astype(np.float32).ravel())
    mesh.attributes.new('glow', 'FLOAT', 'POINT').data.foreach_set('value', (kinds[:, 2] / 255 * 2.2).astype(np.float32))
    mesh.uv_layers.new(name='UV').data.foreach_set('uv', np.array(m.uvs, dtype=np.float32)[corner].ravel())
    mesh.polygons.foreach_set('use_smooth', [True] * len(m.index))
    mesh.normals_split_custom_set_from_vertices(m.normals)
    thing = bpy.data.objects.new(mesh.name, mesh)
    bpy.context.collection.objects.link(thing)
    return thing


def plain(name, color, emit=0.0):
    material = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    material.use_nodes = True
    shader = next(n for n in material.node_tree.nodes if n.type == 'BSDF_PRINCIPLED')
    shader.inputs['Base Color'].default_value = (*linear(rgb(color)), 1)
    shader.inputs['Roughness'].default_value = .9
    return material


def stage():
    scene = bpy.context.scene
    scene.render.engine = 'BLENDER_EEVEE'
    scene.eevee.taa_render_samples = 24
    scene.render.resolution_x, scene.render.resolution_y = 800, 560
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'
    scene.view_settings.exposure = .1
    sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN'))
    sun.data.energy, sun.data.angle, sun.data.color = 4.2, .012, (1, .94, .84)
    sun.rotation_euler = (math.radians(48), 0, math.radians(38))
    world = bpy.data.worlds.new('sky')
    scene.world = world
    world.use_nodes = True
    nodes, links = world.node_tree.nodes, world.node_tree.links
    back = next(n for n in nodes if n.type == 'BACKGROUND')
    where, ramp, split = nodes.new('ShaderNodeTexCoord'), nodes.new('ShaderNodeValToRGB'), nodes.new('ShaderNodeSeparateXYZ')
    links.new(where.outputs['Generated'], split.inputs[0])
    links.new(split.outputs[2], ramp.inputs[0])
    links.new(ramp.outputs[0], back.inputs[0])
    ramp.color_ramp.elements[0].position, ramp.color_ramp.elements[0].color = .0, (.75, .78, .78, 1)
    ramp.color_ramp.elements[1].position, ramp.color_ramp.elements[1].color = .55, (.22, .42, .75, 1)
    back.inputs[1].default_value = .85
    camera = bpy.data.objects.new('camera', bpy.data.cameras.new('camera'))
    scene.camera = camera
    ground = bpy.data.objects.new('ground', bpy.data.meshes.new('ground'))
    ground.data.from_pydata([(-300, -300, 0), (300, -300, 0), (300, 300, 0), (-300, 300, 0)], [], [(0, 1, 2, 3)])
    ground.data.materials.append(plain('ground', 0xa39a8c))
    for thing in (sun, camera, ground):
        bpy.context.collection.objects.link(thing)
    return camera


def look(camera, at, to, lens):
    camera.location = at
    camera.rotation_euler = (Vector(to) - Vector(at)).to_track_quat('-Z', 'Y').to_euler()
    camera.data.lens = lens


def extras(m):
    """Stand-ins for the plants and the words, which the game adds."""
    things = []
    for plant in m.plants:
        bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=2, radius=.5, location=(plant['x'], -plant['z'], plant['y'] + plant['h'] * .4))
        thing = bpy.context.object
        thing.scale = (plant['w'], plant['w'], plant['h'])
        thing.data.materials.append(plain('plant-' + plant['color'], PLANTS[plant['color']]))
        things.append(thing)
    return things


def pictures(m, entry, camera, paints, folder):
    things = [to_blender(m, entry['looks'][0], paints), *extras(m)]
    for s in m.signs:
        c, d = math.cos(s['turn']) * s['w'] / 2, math.sin(s['turn']) * s['w'] / 2
        mesh = bpy.data.meshes.new('sign')
        x, y, z, h = s['x'], -s['z'], s['y'], s['h'] / 2
        mesh.from_pydata([(x - c, y - d, z - h), (x + c, y + d, z - h), (x + c, y + d, z + h), (x - c, y - d, z + h)], [], [(0, 1, 2, 3)])
        mesh.materials.append(plain('sign', 0x1f6a4a))
        thing = bpy.data.objects.new('sign', mesh)
        bpy.context.collection.objects.link(thing)
        things.append(thing)
    p = np.array(m.points)
    low, high = p.min(0), p.max(0)
    size = high - low
    c = (low + high) / 2
    far = max(size[2] * 1.45, max(size[0], size[1]) * 1.05, 6) * 1.42
    w = max(size[0], size[1])
    views = {
        'front': ((c[0] - size[0] * .12, low[1] - far, c[2] + 1), (c[0], low[1], c[2]), 50),
        'side': ((high[0] + far, c[1] - size[1] * .3, c[2] + 2), (c[0], c[1], c[2]), 50),
        'back': ((c[0] + w * .8, high[1] + far * .8, high[2] + 3), (c[0], c[1], c[2]), 50),
        'walk': ((c[0] - w * .6, low[1] - max(8.5, w * .6), 1.65), (c[0] + w * .06, low[1], min(size[2] * .36, 5)), 21),
        **entry.get('views', {}),
    }
    scene = bpy.context.scene
    shots = []
    for name, view in views.items():
        look(camera, *view)
        path = os.path.join(folder, f'_{os.getpid()}_{name}.png')
        scene.render.image_settings.file_format = 'PNG'
        scene.render.filepath = path
        bpy.ops.render.render(write_still=True)
        image = bpy.data.images.load(path)
        shots.append(np.array(image.pixels[:], dtype=np.float32).reshape(560, 800, 4))
        bpy.data.images.remove(image)
        os.remove(path)
    lines = [np.concatenate(shots[i:i + 2], 1) for i in range(0, len(shots) - 1, 2)]
    sheet = np.concatenate(lines[::-1], 0)
    image = bpy.data.images.new('sheet', sheet.shape[1], sheet.shape[0])
    image.pixels.foreach_set(sheet.ravel())
    image.filepath_raw, image.file_format = os.path.join(folder, m.name + '.png'), 'PNG'
    image.save()
    for thing in things:
        bpy.data.objects.remove(thing)


# ---- files for the game ----
def pack(m, grain):
    """Numbers as small as they can be. In the game y is up and the front looks to +z."""
    p, n = np.array(m.points), np.array(m.normals)
    uv = np.array(m.uvs)
    return {
        'position': np.round(np.stack([p[:, 0], p[:, 2], -p[:, 1]], 1) * grain).astype('<i2'),
        'normal': np.round(np.stack([n[:, 0], n[:, 2], -n[:, 1]], 1) * 127).astype('i1'),
        'uv': np.round(uv * 256).astype('<i2'),
        'color': np.round(np.concatenate([np.array(m.colors), np.array(m.seen)[:, None]], 1) * 255).astype('u1'),
        'kind': np.array(m.kinds).astype('u1'),
        'index': np.array(m.index).astype('<u4').ravel(),
    }


def write(entry, near, far):
    folder = os.path.join(OUT, 'raw')
    os.makedirs(folder, exist_ok=True)
    info = {'name': entry['name'], 'set': entry['set'], 'parts': {}}
    blob = b''
    for key, m in (('near', near), ('far', far)):
        lanes = {}
        for lane, values in pack(m, GRAIN[entry['set']]).items():
            lanes[lane] = [len(blob), len(values)]
            data = values.tobytes()
            blob += data + b'\0' * (-len(data) % 4)
        info['parts'][key] = lanes
    p = np.array(near.points)
    q = np.array(far.points)
    low, high = np.minimum(p.min(0), q.min(0)), np.maximum(p.max(0), q.max(0))
    tidy = lambda o: {k: round(v, 2) if isinstance(v, float) else v for k, v in o.items()}  # noqa: E731
    info['card'] = {
        'w': entry['w'], 'd': entry['d'], 'h': round(float(high[2]), 2), 'floors': entry['floors'], 'triangles': [near.triangles, far.triangles],
        'looks': [[f'#{c:06x}' for c in look] for look in entry['looks']],
        'signs': [tidy(s) for s in near.signs], 'shops': [tidy(s) for s in near.shops], 'plants': [tidy(s) for s in near.plants], 'solids': [tidy(s) for s in near.shapes()], 'grain': GRAIN[entry['set']], **({'set': entry['set']} if entry['set'] != 'building' else {}),
        **({'spots': [tidy(s) for s in near.spots]} if near.spots else {}), **({'walls': [[round(v, 1) for v in (a, -b, c, -d)] for a, b, c, d in near.walls]} if near.walls else {}), **({'at': [round(v, 2) for v in entry['at']]} if 'at' in entry else {}),
    }
    with open(os.path.join(folder, entry['name'] + '.bin'), 'wb') as f:
        f.write(blob)
    with open(os.path.join(folder, entry['name'] + '.json'), 'w') as f:
        json.dump(info, f)


def note(entry, near, far, problems):
    """One line for each model in PROGRESS.md, so a new session knows where to go on."""
    path = os.path.join(ROOT, 'PROGRESS.md')
    text = open(path, encoding='utf8').read()
    start, end = '<!-- models -->', '<!-- /models -->'
    if start not in text:
        return
    head, rest = text.split(start)
    body, tail = rest.split(end)
    lines = dict(re.findall(r'^(\| `([^`]+)`.*)$', body, re.M) and [(n, l) for l, n in re.findall(r'^(\| `([^`]+)`.*)$', body, re.M)])
    lines[entry['name']] = f"| `{entry['name']}` | {entry['title']} | {near.triangles} | {far.triangles} | {'; '.join(problems) or 'built and checked'} |"
    order = [e['name'] for e in models.ALL]
    body = '\n| File | Model | Triangles | Far away | State |\n|---|---|---|---|---|\n' + '\n'.join(lines[n] for n in order if n in lines) + '\n'
    open(path, 'w', encoding='utf8', newline='\n').write(head + start + body + end + tail)


def main():
    args = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    names = [a for a in args if not a.startswith('--')]
    chosen = [e for e in models.ALL if not names or e['name'] in names or e['set'] in names]
    bpy.ops.wm.read_factory_settings(use_empty=True)
    show = '--no-pictures' not in args
    folder = os.path.join(OUT, 'pictures')
    os.makedirs(folder, exist_ok=True)
    if show or '--save-blend' in args:
        camera, paints = stage(), materials()
    bad = 0
    for i, entry in enumerate(chosen):
        near, far = make(entry, False), make(entry, True)
        p = np.array(near.points)
        problems = near.problems()
        if near.triangles > entry.get('limit', LIMIT[entry['set']]):
            problems.append(f'too heavy: {near.triangles}')
        low, high = p.min(0), p.max(0)
        if low[0] < -entry['w'] / 2 - .01 or high[0] > entry['w'] / 2 + .01 or low[1] < -entry['d'] / 2 - .01 or high[1] > entry['d'] / 2 + .01:
            problems.append(f'sticks out of its plot: {np.round(low, 2)} to {np.round(high, 2)}')
        if low[2] < -.01:
            problems.append('goes below the ground')
        bad += len(problems)
        print(f"MODEL {entry['name']}: {near.triangles} triangles, far {far.triangles}, {len(near.points)} points, {', '.join(problems) or 'no problems'}")
        write(entry, near, far)
        note(entry, near, far, problems)
        if show:
            pictures(far if '--far' in args else near, entry, camera, paints, folder)
        if '--save-blend' in args:
            to_blender(near, entry['looks'][0], paints).location = (i % 6 * 26, i // 6 * 30, 0)
    if '--save-blend' in args:
        bpy.ops.wm.save_as_mainfile(filepath=os.path.join(OUT, 'city-kit.blend'), compress=True)
    print('PROBLEMS', bad)


main()
