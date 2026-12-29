"""Fine surfaces as small tiles: red and green hold the slope, blue the height.
Everything here is made from random numbers. Run with Blender's Python."""

import os
import sys

import bpy
import numpy as np

OUT = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "public/player")
rng = np.random.default_rng(1983)


def waves(n):
    f = np.fft.fftfreq(n) * n
    return np.meshgrid(f, f)


def shaped(n, weight):
    """Noise whose waves have these strengths. It repeats without a seam."""
    out = np.fft.ifft2(np.fft.fft2(rng.normal(size=(n, n))) * weight).real
    out -= out.mean()
    return out / out.std()


def save(name, red, green, blue, quality=88):
    n = red.shape[0]
    image = bpy.data.images.new(name, n, n, alpha=False)
    image.colorspace_settings.name = "Non-Color"
    px = np.ones((n, n, 4), np.float32)
    for i, c in enumerate((red, green, blue)):
        px[..., i] = np.clip(c, 0, 1)
    image.pixels.foreach_set(px.ravel())
    image.file_format = "WEBP"
    scene = bpy.context.scene
    scene.render.image_settings.file_format = "WEBP"
    scene.render.image_settings.quality = quality
    scene.view_settings.view_transform = "Raw"
    image.filepath_raw = os.path.join(OUT, name + ".webp")
    image.save(quality=quality)


def relief(name, height, steep, quality=88):
    dx = (np.roll(height, -1, 1) - np.roll(height, 1, 1)) / 2
    dy = (np.roll(height, -1, 0) - np.roll(height, 1, 0)) / 2
    save(name, 0.5 - dx * steep, 0.5 - dy * steep, 0.5 + height * 0.16, quality)


os.makedirs(OUT, exist_ok=True)
n = 1024
fx, fy = waves(n)
f = np.hypot(fx, fy)

# Brushed: long along x, as fine as the grit across it.
lines = shaped(n, np.exp(-((fx / 5) ** 2)) * np.exp(-((fy / 330) ** 2)) * (np.abs(fy) > 6))
short = shaped(n, np.exp(-((fx / 26) ** 2)) * np.exp(-((fy / 420) ** 2)) * (np.abs(fy) > 30))
relief("brushed", lines * 0.7 + short * 0.45, 0.1, 82)

# Rolled sheet steel: nearly smooth, faint lines from the rolls, tiny pits.
roll = shaped(n, np.exp(-((fx / 9) ** 2)) * np.exp(-((fy / 380) ** 2)) * (np.abs(fy) > 24))
pits = shaped(n, np.exp(-((f / 300) ** 2)) * (f > 90))
relief("rolled", roll * 0.6 + pits * 0.35, 0.09, 82)

m = 512
gx, gy = waves(m)
g = np.hypot(gx, gy)
relief("blasted", shaped(m, np.exp(-((g / 150) ** 2)) * (g > 14)), 0.13, 84)
# Moulded plastic takes its grain from a spark-eroded steel mould.
bumps = shaped(m, np.exp(-(((g - 95) / 45) ** 2)))
relief("grain", np.tanh(bumps * 0.9) + 0.25 * shaped(m, np.exp(-((g / 200) ** 2)) * (g > 60)), 0.16, 84)
fibre = sum(
    shaped(m, np.exp(-(((gx * np.cos(a) + gy * np.sin(a)) / 14) ** 2)) * np.exp(-(((gy * np.cos(a) - gx * np.sin(a)) / 140) ** 2)) * (g > 8))
    for a in (0.2, 0.95, 1.7, 2.6)
)
relief("fibre", fibre / 2, 0.17, 80)
# Open foam: cells of several sizes. Threads stay where two of them meet,
# and here and there one looks through into the next layer.
yy, xx = np.mgrid[0:m, 0:m].astype(np.float32)
height = np.zeros((m, m), np.float32)
for layer, count in ((1.0, 2600), (0.62, 2600)):
    first, second = np.full((m, m), 99.0), np.full((m, m), 99.0)
    for x, y in rng.uniform(0, m, (count, 2)):
        k = 26
        ys, xs = np.arange(int(y) - k, int(y) + k), np.arange(int(x) - k, int(x) + k)
        gxs, gys = np.meshgrid(xs, ys)
        d = np.hypot(gxs - x, gys - y)
        ix = np.ix_(ys % m, xs % m)
        a, b = first[ix], second[ix]
        second[ix] = np.minimum(b, np.maximum(a, d))
        first[ix] = np.minimum(a, d)
    wall = np.exp(-(((second - first) / 1.7) ** 2)) * layer
    height = np.maximum(height, wall)
height += 0.12 * shaped(m, np.exp(-((g / 60) ** 2)) * (g > 4))
relief("foam", (height - height.mean()) / height.std(), 0.22, 82)

# Marks of use: red is grease from fingers, green fine scratches, blue dust.
grease = shaped(n, 1 / (1 + (f / 7) ** 2.4)) * 0.5 + shaped(n, 1 / (1 + (f / 30) ** 2)) * 0.22
red = np.clip(0.36 + grease * 0.2, 0, 1)
yy, xx = np.mgrid[0:n, 0:n].astype(float)
for _ in range(7):
    cx, cy, a = rng.uniform(0, n), rng.uniform(0, n), rng.uniform(0, 3.1)
    dx = (xx - cx + n / 2) % n - n / 2
    dy = (yy - cy + n / 2) % n - n / 2
    u, v = dx * np.cos(a) + dy * np.sin(a), dy * np.cos(a) - dx * np.sin(a)
    # The lines of a finger: bent rings, pressed harder in the middle.
    d = np.hypot(u * 1.0, v * 0.72 + 0.0016 * u * u)
    ring = 0.5 + 0.5 * np.sin(d * 0.92 + 1.6 * np.sin(u * 0.03) + 0.9 * np.sin(v * 0.041))
    press = np.clip(1 - np.hypot(u / 125, v / 165) ** 2.2, 0, 1) * rng.uniform(0.2, 0.45)
    red = np.clip(red + press * (ring - 0.35) * 0.3, 0, 1)
green = np.zeros((n, n))
for _ in range(420):
    x, y, a = rng.uniform(0, n), rng.uniform(0, n), rng.normal(0.3, 0.9)
    long, deep = rng.exponential(70) + 8, rng.uniform(0.15, 1) ** 2
    bend = rng.normal(0, 0.004)
    for t in np.arange(0, long, 0.5):
        fade = np.sin(np.pi * t / long) ** 0.5
        ix, iy = int(x) % n, int(y) % n
        green[iy, ix] = max(green[iy, ix], deep * fade)
        a += bend
        x += np.cos(a) * 0.5
        y += np.sin(a) * 0.5
blue = np.zeros((n, n))
for x, y, r in zip(rng.integers(0, n, 900), rng.integers(0, n, 900), rng.exponential(0.7, 900) + 0.6):
    k = int(r + 2)
    for dy_ in range(-k, k + 1):
        for dx_ in range(-k, k + 1):
            v = np.clip(r - np.hypot(dx_, dy_ * rng.uniform(0.7, 1.4)) + 0.5, 0, 1)
            i, j = (y + dy_) % n, (x + dx_) % n
            blue[i, j] = max(blue[i, j], v)
save("marks", red, green, blue, 86)
print("saved", os.listdir(OUT))
