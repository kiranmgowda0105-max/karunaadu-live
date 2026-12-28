"""The one shared set of surfaces. Every building uses these layers.

Makes two pictures for the game, each a tall strip of square tiles that repeat without a seam:
  city-surfaces.webp  the look of each surface, as light and dark around one middle grey
  city-dents.webp     red and green: which way small dents lean. blue: how rough it is
Run: blender -b -P surfaces.py
"""
import os
import bpy
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
PUBLIC = os.path.normpath(os.path.join(HERE, '../../frontend/public/textures'))
SIZE = 512

# name: (metres that one tile covers, how rough, how deep the dents are)
SURFACES = {
    'plaster': (3.0, .92, .7), 'brick': (1.44, .9, 1.3), 'stone': (2.4, .85, 1.2), 'concrete': (3.0, .88, .7),
    'glass': (4.0, .08, .15), 'metal': (1.5, .42, .3), 'wood': (1.2, .62, .8), 'rooftile': (1.8, .85, 1.6),
    'floortile': (2.0, .5, .8), 'cloth': (1.0, .95, .5), 'shutter': (1.0, .5, 1.5), 'solid': (2.0, .55, .1),
}
LAYER = {name: i for i, name in enumerate(SURFACES)}
rng = np.random.default_rng(2026)


def noise(power, low=1, high=256, stretch=(1, 1)):
    """Cloudy noise that repeats without a seam. A bigger power makes softer clouds. Mean 0, spread 1."""
    fy, fx = np.meshgrid(np.fft.fftfreq(SIZE) * SIZE * stretch[1], np.fft.fftfreq(SIZE) * SIZE * stretch[0], indexing='ij')
    f = np.hypot(fx, fy)
    f[0, 0] = 1
    shape = np.where((f >= low) & (f <= high), f ** -power, 0)
    out = np.fft.ifft2(np.fft.fft2(rng.standard_normal((SIZE, SIZE))) * shape).real
    return out / out.std()


Y, X = np.mgrid[0:SIZE, 0:SIZE] / SIZE  # Y grows upwards, like a Blender picture.


def blocks(rows, cols, gap, shift=.5):
    """A wall of bricks: which brick each point is in, and how far it is from the edge of it (0 in the gap)."""
    r = np.floor(Y * rows).astype(int)
    x = X * cols + (r % 2) * shift
    c = np.floor(x).astype(int) % cols
    fy, fx = Y * rows % 1, x % 1
    edge = np.minimum(np.minimum(fx, 1 - fx) * rows / cols * 2, np.minimum(fy, 1 - fy)) if rows != cols else np.minimum(np.minimum(fx, 1 - fx), np.minimum(fy, 1 - fy))
    return r * cols + c, np.clip(edge / gap, 0, 1)


def surface(name):
    """(brightness or colour around 1, height)"""
    if name == 'plaster':
        cloud, grain = noise(1.6, 1, 40), noise(.3, 40, 256)
        return 1 + cloud * .022 + grain * .018, cloud * .25 + grain * .3
    if name == 'concrete':
        cloud, pit = noise(1.4, 1, 60), noise(.2, 60, 256)
        lines = np.minimum(np.abs(Y * 2 % 1 - .5) / .006, 1)
        return (1 + cloud * .045 + pit * .02) * (.86 + .14 * lines), cloud * .2 + pit * .25 + lines * .8
    if name in ('brick', 'stone'):
        rows, cols, gap = (16, 6, .11) if name == 'brick' else (6, 3, .035)
        which, edge = blocks(rows, cols, gap)
        tone = rng.normal(1, .11 if name == 'brick' else .055, rows * cols)[which]
        body = tone * (1 + noise(.5, 8, 256) * (.05 if name == 'brick' else .06))
        joint = 1.32 if name == 'brick' else .74
        soft = edge ** .7
        return body * soft + joint * (1 - soft), soft * 1.6 + noise(.4, 20, 256) * .18
    if name == 'metal':
        brushed = noise(.4, 4, 256, (.12, 1))
        return 1 + brushed * .02 + noise(1.5, 1, 20) * .02, brushed * .12
    if name == 'glass':
        return 1 + noise(2.2, 1, 6) * .05, noise(2.4, 1, 5) * .3
    if name == 'wood':
        plank = np.floor(X * 6).astype(int)
        edge = np.clip(np.minimum(X * 6 % 1, 1 - X * 6 % 1) / .035, 0, 1)
        grain = noise(.9, 2, 256, (1, .06))
        tone = rng.normal(1, .06, 6)[plank]
        return tone * (1 + grain * .085) * (.6 + .4 * edge), edge * 1.2 + grain * .22
    if name == 'floortile':
        which, edge = blocks(4, 4, .02, 0)
        return rng.normal(1, .02, 16)[which] * (.8 + .2 * edge) * (1 + noise(1, 4, 200) * .02), edge * 1.0
    if name == 'cloth':
        weave = np.sin(X * 2 * np.pi * 64) * np.sin(Y * 2 * np.pi * 64)
        return 1 + weave * .035 + noise(1.6, 1, 20) * .025, weave * .3 + noise(1.6, 1, 12) * .5
    if name == 'shutter':
        wave = np.sin(Y * 2 * np.pi * 10)
        return 1 + wave * .1 + noise(1.2, 1, 60) * .025, wave * 2.2
    if name == 'rooftile':
        # Rows of curved clay tiles, each row lying over the next.
        rows, cols = 6, 8
        r, c = np.floor(Y * rows).astype(int), np.floor(X * cols).astype(int)
        fy, bend = Y * rows % 1, np.abs(np.sin(X * np.pi * cols))
        tone = rng.normal(1, .13, rows * cols)[r * cols + c]
        shade = (.55 + .45 * bend ** .6) * (1 - .4 * np.clip((fy - .86) / .14, 0, 1))
        return tone * shade * 1.18 * (1 + noise(.6, 6, 256) * .06), bend * 2.2 + (1 - fy) * 1.8
    return np.ones((SIZE, SIZE)) + noise(1.2, 2, 80) * .012, noise(1.2, 2, 80) * .1


def save(pixels, name, quality):
    h, w, _ = pixels.shape
    image = bpy.data.images.new(name, w, h, alpha=False)
    image.colorspace_settings.name = 'Non-Color'
    image.pixels.foreach_set(np.concatenate([pixels, np.ones((h, w, 1))], 2).astype(np.float32).ravel())
    scene = bpy.context.scene
    scene.view_settings.view_transform = 'Raw'
    scene.render.image_settings.file_format = 'WEBP'
    scene.render.image_settings.quality = quality
    scene.render.image_settings.color_mode = 'RGB'
    path = os.path.join(PUBLIC, name + '.webp')
    image.save_render(path, scene=scene)
    print('saved', path, os.path.getsize(path) // 1024, 'KB')


def main():
    look, dents = [], []
    for name, (metres, rough, depth) in SURFACES.items():
        tone, height = surface(name)
        look.append(np.clip(tone / tone.mean() * .5, 0, 1)[..., None].repeat(3, 2))
        dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) * depth
        dy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) * depth
        size = np.sqrt(dx * dx + dy * dy + 1)
        rough_map = np.clip(rough + (tone / tone.mean() - 1) * -.25, .04, 1)
        dents.append(np.stack([-dx / size * .5 + .5, -dy / size * .5 + .5, rough_map], 2))
    # The first surface is at the top of the picture, and a Blender picture starts at the bottom.
    save(np.concatenate(look[::-1], 0), 'city-surfaces', 86)
    save(np.concatenate(dents[::-1], 0), 'city-dents', 82)


if __name__ == '__main__':
    main()
