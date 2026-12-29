"""Light headphones: a steel band, two cups with foam, and the plug.
They lie flat: x right, y to the back, z up. Both halves of the band turn at
its top, the cups turn round the ends of it."""

import random

from kit import *  # noqa: F403

P = SIZE["phones"]
SPAN, TALL = P["span"] / 2, P["tall"]
LOW = -TALL * 0.62  # where the cups are
TOP = LOW + TALL


def pillow(r):
    """The foam: a soft cushion, no two spots of it quite the same."""
    rnd = random.Random(7)
    waves = [(rnd.randint(1, 9), rnd.uniform(0.05, 0.5), rnd.uniform(0, TAU), rnd.uniform(0.03, 0.09)) for _ in range(16)]
    line = [(0, -11.6), (5, -11.7), (10, -12.2), (14, -12.5), (17.5, -12.3), (20.2, -11.4), (22.4, -9.8), (24.0, -7.6), (24.7, -5.2), (24.5, -3.0), (23.6, -1.5), (22.2, -0.8), (0, -0.8)]
    fine = curved([Vector((a * r / 24, b, 0)) for a, b in line], 3)
    mesh = turned([(max(0, p.x), p.y) for p in fine], n=110, axis="x")
    for v in mesh.vertices:
        y, z = v.co.y, v.co.z
        far, turn = math.hypot(y, z), math.atan2(z, y)
        lump = sum(d * math.sin(k * turn + far * f + a) for k, f, a, d in waves) * min(1, far / 8)
        if v.co.x < -1.2:
            v.co.x += lump
            if far > 1:
                v.co.y += y / far * lump
                v.co.z += z / far * lump
    # Its pores are laid flat, not round the lathe.
    if mesh.get("round"):
        del mesh["round"]
    return mesh


def half(root, side):
    it = node(f"half.{0 if side < 0 else 1}", (0, TOP, 0), root)
    line = []
    for i in range(29):
        a = math.pi / 2 * i / 28
        line.append((side * SPAN * math.sin(a) ** 0.92, TOP - 62 * (1 - math.cos(a)) ** 1.0))
    for i in range(1, 7):
        line.append((side * SPAN, TOP - 62 - (TALL - 62 - 14) * i / 6))
    wide, thick = P["band"], 0.7
    # A flat strip of spring steel that stands on its edge.
    outer, inner = [], []
    for i, (x, y) in enumerate(line):
        ax, ay = line[max(0, i - 1)]
        bx, by = line[min(len(line) - 1, i + 1)]
        d = math.hypot(bx - ax, by - ay)
        nx, ny = -(by - ay) / d, (bx - ax) / d
        outer.append((x + nx * thick / 2, y + ny * thick / 2))
        inner.append((x - nx * thick / 2, y - ny * thick / 2))
    ring = outer + inner[::-1]
    z = 5.6
    add(plate(ring, z - wide / 2, z + wide / 2, edge=0.16, steps=2), "aluEdge", it, name="strip")
    # A soft sleeve over the top, half of it on each side.
    pad = []
    for i in range(12):
        x, y = line[i]
        pad.append((x, y, z))
    pad[0] = (-side * 0.6, TOP, z)
    sleeve = tube(curved(pad, 3), 2.0, 14)
    sleeve.transform(Matrix.Translation((0, 0, z)) @ Matrix.Diagonal((1, 1, 1.95, 1)) @ Matrix.Translation((0, 0, -z)))
    add(sleeve, "rubber", it, name="sleeve")
    # The slider that makes the band longer.
    x = side * SPAN
    add(box(x - 2.3, LOW + 22, z - 4.6, x + 2.3, LOW + 38, z + 4.6), "inside", it, bevel=1.1, name="slider")
    for i in range(5):
        add(box(x - 2.42, LOW + 26 + i * 1.8, z - 2.6, x + 2.42, LOW + 26.7 + i * 1.8, z + 2.6), "acetal", it, bevel=0.15, name="grip")
    add(tube([(x, LOW + 24, z), (x, LOW + 10, z), (x, LOW - 0.5, z)], 1.15, 14), "polished", it, name="rod")

    cup = node(f"cup.{0 if side < 0 else 1}", (x, LOW, z), it)
    r = P["cup"]
    # Drawn with its axis along x, the foam towards the head.
    # A moulded cup with a step and a rim that stands out round the foam.
    back = turned([(0, 9.2), (7, 9.1), (r - 9, 8.3), (r - 8.4, 7.9), (r - 8.2, 7.2), (r - 6.8, 6.9), (r - 3.2, 5.0), (r - 1.4, 2.4), (r - 0.5, 0.9), (r - 0.3, -0.2), (r - 0.8, -0.9), (r - 2, -1), (0, -1)], n=120, axis="x")
    plate_ = turned([(0, 9.5), (9.4, 9.36), (9.9, 9.1), (9.9, 8.4), (0, 8.4)], n=80, axis="x")
    ring_ = turned([(r - 8.05, 7.0), (r - 7.0, 6.8), (r - 7.0, 7.02), (r - 7.9, 7.22), (r - 8.05, 7.0)], n=120, axis="x")
    foam = pillow(r)
    for mesh, look, name in ((back, "shell", "shell"), (plate_, "alu", "cap"), (ring_, "aluEdge", "ring"), (foam, "foam", "foam")):
        if side < 0:
            mesh.transform(Matrix.Rotation(math.pi, 4, "Z"))
        add(moved(mesh, x, LOW, z), look, cup, name=name, bevel=0, angle=70 if look == "foam" else 38)
    # The holder that turns on the rod, and where the cord comes out.
    add(box(x + side * 7.4 - 2.6, LOW + 9, z - 3.4, x + side * 7.4 + 2.6, LOW + 22, z + 3.4), "inside", cup, bevel=0.9, name="holder")
    add(tube([(x + side * 4.2, LOW - r + 4, z), (x + side * 4.2, LOW - r - 4.6, z)], 1.75, 16), "rubber", cup, name="relief")
    return it


def plug(root):
    """The end of the cord. Its metal part points to -x."""
    it = node("plug", (0, 0, 0), root)
    r = SIZE["jack"]["r"]
    steel = [(0, -14), (0.55, -13.7), (1.5, -12.6), (1.62, -12.2), (1.1, -11.2), (1.15, -10.9), (r, -10.6), (r, -0.6), (0, -0.6)]
    add(turned(steel, n=36, axis="x"), "polished", it, name="pin")
    for x in (-10.0, -7.2):
        add(turned([(1.0, x - 0.28), (r + 0.015, x - 0.28), (r + 0.015, x + 0.28), (1.0, x + 0.28)], n=36, axis="x"), "ink", it, name="ring")
    add(turned([(0, -0.6), (3.1, -0.6), (3.1, 0.2), (3.7, 0.5), (3.9, 1.1), (3.9, 9.4), (3.6, 10.4), (2.6, 11), (1.6, 11.2), (0, 11.2)], n=48, axis="x"), "acetal", it, name="grip")
    for i in range(9):
        a = TAU * i / 9
        bar = box(1.6, -0.35, 3.72, 8.6, 0.35, 4.05)
        bar.transform(Matrix.Rotation(a, 4, "X"))
        add(bar, "acetal", it, bevel=0.12, steps=1, name="rib")
    for i in range(5):
        add(turned([(0, 11 + i * 1.25), (1.65 - i * 0.12, 11 + i * 1.25), (1.65 - i * 0.12, 11.8 + i * 1.25), (1.0, 11.95 + i * 1.25), (1.0, 12.3 + i * 1.25), (0, 12.3 + i * 1.25)], n=24, axis="x"), "rubber", it, name="relief")


def split(root):
    it = node("split", (0, 0, 0), root)
    add(turned([(0, -6), (1.4, -6), (1.9, -5), (2.6, -1), (2.8, 3), (2.4, 5.2), (1.6, 6), (0, 6)], n=28, axis="x"), "acetal", it, name="split")


def build():
    root = node("phones")
    for side in (-1, 1):
        half(root, side)
    return root


def build_ends():
    root = node("ends")
    plug(root)
    split(root)
    return root
