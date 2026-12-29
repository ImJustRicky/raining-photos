"""The pocket player, part by part. See sizes.json for all measures."""

import math
import random

from kit import *  # noqa: F403

S = SIZE
B, C, G = S["body"], S["cassette"], S["gears"]
CAP, FLY, MOT = S["capstan"], S["flywheel"], S["motor"]
HALF = B["width"] / 2
LOW, HIGH = B["low"], B["high"]
SPLIT = S["back"]["split"]
CHZ = S["chassis"]["z"]
SPIN_Y = C["y"] + C["axis"]
SUP = (-C["spacing"] / 2, SPIN_Y)
TAKE = (C["spacing"] / 2, SPIN_Y)


def reach(a, far, b, near, side):
    dx, dy = b[0] - a[0], b[1] - a[1]
    d = math.hypot(dx, dy)
    along = (far * far - near * near + d * d) / (2 * d)
    off = side * math.sqrt(max(0, far * far - along * along))
    return (a[0] + (dx * along - dy * off) / d, a[1] + (dy * along + dx * off) / d)


FLYAT = (CAP["x"], CAP["y"])
SWING = G["windPinion"] + G["wind"]
IDLER = reach(FLYAT, G["pinion"] + G["idlerBig"], TAKE, G["idlerSmall"] + G["take"], -1)
FORWARD = reach(FLYAT, SWING, TAKE, G["wind"] + G["reel"], 1)
BACKAT = reach(FLYAT, SWING, SUP, G["transfer"] * 2 + G["wind"] + G["reel"], 1)
TRANSFER = reach(BACKAT, G["wind"] + G["transfer"], SUP, G["transfer"] + G["reel"], 1)
ARM = (
    math.atan2(FORWARD[1] - FLYAT[1], FORWARD[0] - FLYAT[0])
    + math.atan2(BACKAT[1] - FLYAT[1], BACKAT[0] - FLYAT[0])
) / 2


def outline(shrink=0.0):
    return rect(
        -HALF + shrink, LOW + shrink, HALF - shrink, HIGH - shrink, B["radius"] - shrink * 0.8, 10
    )


def key_left(i):
    return S["keys"]["left"] + i * S["keys"]["pitch"]


KEYS_RIGHT = key_left(4) + S["keys"]["wide"]


def frame(root):
    """The moulded ring round everything, open to the front and the back."""
    top = 29.5
    base = prism(outline(), SPLIT + 0.16, top)
    hollow = prism(outline(B["wall"]), SPLIT - 1, top + 1)
    base = cut(base, hollow)
    # The lower right corner is solid in front, next to the keys.
    foot = prism(rect(KEYS_RIGHT + 0.4, LOW, HALF, -35.6, (0, 4.2, 0, 0)), 14, top)
    base = join(base, foot)
    k = S["keys"]
    base = cut(
        base,
        box(k["left"] - 0.35, LOW - 3, k["zLow"] - 0.3, KEYS_RIGHT + 0.3, LOW + 5, top + 2),
        box(48, S["volume"]["y"] - 9.4, S["volume"]["z"] - 1.65, 60, S["volume"]["y"] + 9.4, S["volume"]["z"] + 1.65),
        moved(turned([(0, 48), (3.4, 48), (3.4, 60), (0, 60)], axis="x"), 0, S["jack"]["y"], S["jack"]["z"]),
    )
    add(base, "frame", root, bevel=B["edge"], steps=3, name="frame")
    # Ribs on the left side for the fingers.
    for i in range(14):
        y = 24 - i * 1.7
        add(box(-HALF - 0.32, y, 13.5, -HALF + 0.4, y + 0.8, 24), "frame", root, bevel=0.22, steps=2, name="grip")
    # The ring of the socket, and the socket behind it.
    j = S["jack"]
    ring = turned(rim_x(3.3, 1.9, 54.6, 56.3), axis="x")
    add(moved(ring, 0, j["y"], j["z"]), "polished", root, name="jackRing")
    hole = turned([(1.95, 55.9), (1.95, 43), (0, 43)], axis="x")
    add(moved(hole, 0, j["y"], j["z"]), "ink", root, name="jackHole")
    add(box(42.4, j["y"] - 4.6, 5.2, 54, j["y"] + 4.6, 12.6), "acetal", root, bevel=0.35, name="jackBody")


def rim_x(r, inner, a, b):
    return [(inner, a), (inner, b - 0.25), (inner + 0.25, b), (r - 0.4, b), (r, b - 0.35), (r, a)]


def front(root):
    """The metal strip above the keys, with the counter and the lamp in it."""
    s, c, l = S["strip"], S["counter"], S["light"]
    w = 53.9
    holes = [
        rect(c["x"] - 6.6, c["y"] - 2.9, c["x"] + 6.6, c["y"] + 2.9, 0.7, 5),
        circle(l["x"], l["y"], l["r"] + 0.25, 32),
        circle(c["reset"]["x"], c["y"], c["reset"]["r"] + 0.25, 40),
    ]
    add(
        plate(rect(-w, s["low"], w, s["high"], 0.5, 4), B["depth"] - 1.5, B["depth"], holes, 0.22, 3),
        "alu", root, name="strip",
    )
    # A dark bed under the strip closes all gaps.
    bed = plate(
        rect(-54.1, s["low"] - 0.05, 54.1, s["high"] + 0.1), 27.7, B["depth"] - 1.45,
        [rect(c["x"] - 6.2, c["y"] - 2.6, c["x"] + 6.2, c["y"] + 2.6), circle(l["x"], l["y"], 1.3, 24), circle(c["reset"]["x"], c["y"], 1.95, 32)],
    )
    add(bed, "inside", root, name="stripBed")
    lamp = turned([(0, 27.2), (l["r"], 27.2), (l["r"], 29.6), (l["r"] * 0.86, 30.05), (l["r"] * 0.5, 30.35), (0, 30.45)], l["x"], l["y"], 28)
    add(lamp, "lampOff", root, name="lamp")
    # The counter: three drums on a shaft, behind a small clear window.
    pane = plate(rect(c["x"] - 6.45, c["y"] - 2.75, c["x"] + 6.45, c["y"] + 2.75, 0.6, 5), B["depth"] - 1.1, B["depth"] - 0.35, edge=0.1, steps=1)
    add(pane, "clear", root, name="counterPane")
    well = cut(box(c["x"] - 7.4, c["y"] - 5, 19.5, c["x"] + 7.4, c["y"] + 5, 28.6), box(c["x"] - 6.5, c["y"] - 4.5, 20, c["x"] + 6.5, c["y"] + 4.5, 29))
    add(well, "inside", root, name="counterWell")
    z = 24.4
    for i in range(3):
        x = c["x"] + 4.05 - i * 4.05
        drum = node(f"drum.{i}", (x, c["y"], z), root)
        r = c["drum"]
        body = turned([(0, -1.9), (r - 0.15, -1.9), (r, -1.75), (r, 1.75), (r - 0.15, 1.9), (0, 1.9)], n=60, axis="x")
        add(moved(body, x, c["y"], z), "drum", drum, name="drumBody")
    add(moved(turned([(0, -7.2), (0.8, -7.2), (0.8, 7.2), (0, 7.2)], n=16, axis="x"), c["x"], c["y"], z), "steel", root)
    reset = node("reset", (c["reset"]["x"], c["y"], 27), root)
    r = c["reset"]["r"]
    add(turned([(0, 26), (r, 26), (r, 30.9), (r - 0.12, 31.2), (r - 0.4, 31.35), (r * 0.5, 31.22), (0, 31.15)], c["reset"]["x"], c["y"], 40), "key", reset, name="resetCap")


def symbol(name):
    """What is stamped into a key, as flat shapes round the middle."""
    tri = lambda x, d, s=1.7: [(x - d * s * 0.62, -s), (x + d * s * 0.95, 0), (x - d * s * 0.62, s)]
    if name == "play":
        return [tri(0, 1, 1.9)]
    if name == "forward":
        return [tri(-1.45, 1), tri(1.25, 1)]
    if name == "rewind":
        return [tri(1.45, -1), tri(-1.25, -1)]
    if name == "stop":
        return [rect(-1.55, -1.55, 1.55, 1.55)]
    return [[(-1.9, -0.35), (1.9, -0.35), (0, 1.9)], rect(-1.9, -1.55, 1.9, -0.85)]


def keys(root):
    k = S["keys"]
    for i, name in enumerate(k["names"]):
        it = node(f"key.{name}", (key_left(i) + k["wide"] / 2, 0, 0), root)
        x0, x1 = key_left(i), key_left(i) + k["wide"]
        mid = (x0 + x1) / 2
        # A shallow hollow for the finger runs along the front of each key.
        side = []
        zl, zh, yl, yh = k["zLow"], k["zHigh"], k["low"], k["high"] + 5.4
        side = [(yh, zl), (yl, zl)]
        for t in range(9):
            z = zl + (zh - zl) * (t + 0.0) / 8
            side.append((yl + 0.55 * math.sin(math.pi * t / 8), z))
        side += [(yh, zh)]
        side = side[:1] + side[2:]
        body = prism([(y, z) for y, z in side], x0, x1)
        body.transform(Matrix(((0, 0, 1, 0), (1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 0, 1))))
        at = (mid, -41.4)
        shapes = [[(x + at[0], y + at[1]) for x, y in shape] for shape in symbol(name)]
        body = cut(body, *[prism(shape, zh - 0.28, zh + 1) for shape in shapes])
        add(body, "key", it, bevel=0.42, steps=3, angle=30, name="keyCap")
        for shape in shapes:
            add(prism([(at[0] + (x - at[0]) * 1.03, at[1] + (y - at[1]) * 1.03) for x, y in shape], zh - 0.5, zh - 0.2), "accent" if name == "play" else "ink", it, name="symbol")
        # The steel slide behind it, which the locking bar holds.
        lever = plate(
            [(mid - 3, LOW + 1.4), (mid + 3, LOW + 1.4), (mid + 3, -37.6), (mid + 1.2, -36.2), (mid + 1.2, -31.6), (mid - 1.2, -31.6), (mid - 1.2, -36.2), (mid - 3, -37.6)],
            12.0, 12.7, [circle(mid, -33.2, 0.6, 12)], 0.08, 1,
        )
        add(lever, "steel", it, name="lever")
        add(turned([(0, 10.6), (0.7, 10.6), (0.7, 12.4), (0, 12.4)], mid, -38.4, 16), "polished", it, name="pin")
        spring = helix(1.1, 6.5, 8, 0.14)
        spring.transform(Matrix.Rotation(-math.pi / 2, 4, "X"))
        add(moved(spring, mid + 4.6, -43 + 1.6, 11.6), "polished", root, name="spring")
    bar = node("bar", (0, -39.6, 11), root)
    notches = []
    for i in range(5):
        mid = key_left(i) + k["wide"] / 2
        notches.append([(mid - 1.1, -41.0), (mid + 2.6, -38.6), (mid + 2.6, -37.0), (mid - 1.1, -37.0)])
    add(plate(rect(-50.4, -41.6, 33.6, -36.6, 0.6, 4), 10.9, 11.5, notches, 0.08, 1), "zinc", bar, name="barPlate")
    end = helix(1.0, 7, 7, 0.15)
    end.transform(Matrix.Rotation(math.pi / 2, 4, "Y"))
    add(moved(end, 33.8, -39.2, 11.2), "polished", root, name="spring")


def lid(root):
    d, w = S["lid"], S["lid"]["window"]
    it = node("lid", (0, d["hinge"]["y"], d["hinge"]["z"]), root)
    x = 53.9
    face = rect(-x, d["low"], x, d["high"], (0.5, 0.5, 3.0, 3.0), 8)
    glass = rect(-w["wide"] / 2, w["y"] - w["high"] / 2, w["wide"] / 2, w["y"] + w["high"] / 2, w["radius"], 10)
    add(plate(face, 28.7, B["depth"], [glass], 0.22, 3), "alu", it, name="lidFace")
    def grown(by):
        return rect(-w["wide"] / 2 - by, w["y"] - w["high"] / 2 - by, w["wide"] / 2 + by, w["y"] + w["high"] / 2 + by, w["radius"] + by, 10)
    # A black gasket holds the pane, set back a little.
    add(plate(grown(-0.12), 28.2, 29.75, [grown(-1.0)], 0.12, 1), "inside", it, name="gasket")
    add(plate(grown(-0.95), 28.35, 29.55, edge=0.16, steps=2), "clear", it, name="pane")
    # The holder: a tray behind the metal, with rails for the cassette.
    tray = prism(rect(-53.4, d["low"] + 0.4, 53.4, d["high"] - 0.5, (0.5, 0.5, 2.6, 2.6), 6), 27.5, 28.72)
    tray = cut(tray, prism(grown(0.6), 27, 29))
    rails = []
    for side in (-1, 1):
        a, b = sorted((side * 50.6, side * 52.6))
        rails.append(box(a, d["low"] + 1.4, 17.2, b, d["high"] - 6, 28))
        c, e = sorted((side * 47.4, side * 52.6))
        rails.append(box(c, d["low"] + 1.4, 15.9, e, d["high"] - 14, 16.9))
        # Two pegs that only fit into the open edge of a cassette.
        m, n = sorted((side * 27.5, side * 30.5))
        # Ribs outside keep the thin walls straight.
        for k in range(5):
            y = -12 + k * 9.5
            p, q = sorted((side * 52.4, side * 53.1))
            rails.append(box(p, y, 17.6, q, y + 1.1, 28))
        # A mouth that opens to the top leads the cassette in.
        rails.append(prism([(side * 50.6, d["high"] - 6.2), (side * 52.6, d["high"] - 6.2), (side * 52.6, d["high"] - 2.4), (side * 51.9, d["high"] - 2.4)][:: side], 17.2, 28))
    for y in (d["low"] + 5.5, d["high"] - 6.5):
        rails.append(box(-44, y - 0.6, 27.0 + 0.35, 44, y + 0.6, 28))
    tray = join(tray, *rails)
    add(tray, "tray", it, bevel=0.25, steps=2, name="holder")
    for side in (-1, 1):
        # Bowed leaves press the cassette on its spindles, two rivets hold each.
        bow = []
        for k in range(15):
            t = k / 14
            bow.append((-13 + 31 * t, 27.42 - 0.62 * math.sin(math.pi * t) ** 0.8))
        band = prism(bow + [(y, z + 0.16) for y, z in bow[::-1]], side * 44 - 2.6, side * 44 + 2.6)
        band.transform(Matrix(((0, 0, 1, 0), (1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 0, 1))))
        add(band, "polished", it, name="leaf")
        for y in (-12.0, 17.0):
            add(turned([(0, 27.0), (0.7, 27.05), (1.05, 27.35), (1.05, 27.6), (0, 27.6)], side * 44, y, 20), "steel", it, name="rivet")
        # It opens by this spring, wound round the hinge.
        coil = helix(2.0, 9.5, 8, 0.3)
        coil.transform(Matrix.Rotation(math.pi / 2, 4, "Y"))
        add(moved(coil, side * 42 - 4.75, d["hinge"]["y"], d["hinge"]["z"]), "polished", it, name="lidSpring")
        add(tube([(side * 42 + side * 4.75, d["hinge"]["y"] + 1.9, d["hinge"]["z"]), (side * 47, d["hinge"]["y"] + 4, 27.0), (side * 47, d["low"] + 9, 27.1)], 0.3, 8), "polished", it, name="springEnd")
        ear = turned([(0, -2.6), (1.5, -2.6), (1.5, 2.6), (0, 2.6)], n=24, axis="x")
        add(moved(ear, side * 49.5, d["hinge"]["y"], d["hinge"]["z"]), "steel", it, name="hinge")
    add(box(-4, d["high"] - 1.2, 25.6, 4, d["high"] - 0.6, 28), "steel", it, bevel=0.12, name="hook")


def well(root):
    """What one sees with the lid open: a dark floor with the two spindles."""
    holes = [circle(*SUP, 6.4, 40), circle(*TAKE, 6.4, 40), circle(CAP["x"], CAP["y"], 2.2, 24), circle(-CAP["x"], CAP["y"], 1.4, 20)]
    # A sheet of satin steel, stamped to keep it flat, in a moulded rim.
    floor = plate(rect(-52.6, -21.2, 52.6, 41.6, (0.4, 0.4, 2, 2), 8), 14.25, 15.0, holes, 0.12, 1)
    add(floor, "deck", root, name="well")
    rim = plate(rect(-54, -21.4, 54, 42.4, (0.4, 0.4, 3, 3), 8), 14.2, 16.0, [rect(-52.2, -20.9, 52.2, 41.3, (0.3, 0.3, 1.8, 1.8), 8)], 0.3, 2)
    add(rim, "tray", root, name="wellRim")
    for at in (SUP, TAKE):
        collar = [(6.5, 14.9), (6.5, 15.35), (6.75, 15.6), (8.3, 15.6), (8.9, 15.35), (9.4, 14.95), (6.5, 14.9)]
        add(turned(collar, *at, 72), "deck", root, name="collar")
    for x0, y0, x1, y1 in ((-11, 31.5, 11, 31.5), (-34, -3.4, -16, -3.4), (34, -3.4, 38, -3.4), (-44, 12, -44, 22), (44, 12, 44, 22)):
        add(plate(slot(x0, y0, x1, y1, 1.1, 10), 14.8, 15.42, edge=0.36, steps=3), "deck", root, name="deckBead")
    for x, y in ((-48.6, 24.5), (48.6, 24.5), (0, 37.0), (-48.6, -15.5), (48.6, -15.5)):
        screw(root, x, y, 15.0, 1.7, 1, high=0.6, turn=x * 0.7 + y)
    # Which way round, stamped and filled with ink.
    for outline, hole in ((rect(-8.6, 17.6, 8.6, 27.8, 1.1, 5), rect(-8.1, 18.1, 8.1, 27.3, 0.8, 5)), (circle(-3.6, 23.4, 1.5, 24), circle(-3.6, 23.4, 1.05, 24)), (circle(3.6, 23.4, 1.5, 24), circle(3.6, 23.4, 1.05, 24)), ([(-5.6, 18.0), (5.6, 18.0), (4.6, 20.2), (-4.6, 20.2)], [(-4.8, 18.45), (4.8, 18.45), (4.2, 19.75), (-4.2, 19.75)])):
        add(plate(outline, 14.97, 15.03, [hole]), "ink", root, name="mark")
    add(prism([(-1.5, 13.2), (1.5, 13.2), (0, 15.6)][::-1], 14.97, 15.03), "accent", root, name="mark")
    # A leaf that keeps the far edge of the cassette from rattling.
    leaf = [(27.0, 15.05), (30.0, 15.2), (34.0, 16.35), (36.4, 16.95), (37.6, 16.8), (38.4, 16.3)]
    for side in (-1, 1):
        strip = prism(leaf + [(y, z + 0.18) for y, z in leaf[::-1]], side * 20 - 2.2, side * 20 + 2.2)
        strip.transform(Matrix(((0, 0, 1, 0), (1, 0, 0, 0), (0, 1, 0, 0), (0, 0, 0, 1))))
        add(strip, "polished", root, bevel=0.04, steps=1, name="deckLeaf")
        add(turned([(0, 15.0), (1.0, 15.1), (0.95, 15.45), (0.5, 15.7), (0, 15.75)], side * 20, 28.6, 20), "steel", root, name="rivet")
    for side in (-1, 1):
        add(plate(rect(side * 46 - 3.4, 30, side * 46 + 3.4, 38, 0.6, 4), 14.9, 16.9, edge=0.2), "tray", root, name="rest")
        peg = turned([(0, 14.6), (1.9, 14.6), (1.9, 22.5), (1.2, 25), (0.5, 25.6), (0, 25.7)], side * C["holes"][0], C["y"] + C["holeY"], 24)
        add(peg, "polished", root, name="peg")
    hook = node("catch", (0, 42.6, 24), root)
    add(box(-3.4, 41.4, 24.6, 3.4, 42.0, 27.2), "steel", hook, bevel=0.1, name="catchHook")


def spindle(it, x, y, look="nylon"):
    s = S["spindle"]
    top, r, core = s["top"], s["r"], s["core"]
    add(turned([(0, 14), (5.7, 14), (5.7, 15.8), (5.3, 16.3), (core, 16.4), (core, top - 1.6), (core * 0.72, top - 0.35), (core * 0.4, top), (0, top)], x, y, 40), look, it, name="spindleCore")
    for i in range(s["ribs"]):
        a = TAU * i / s["ribs"]
        rib = prism([(core - 0.4, 16.2), (r, 16.2), (r, top - 4.4), (r - 0.5, top - 3.2), (core - 0.2, top - 1.5), (core - 0.4, top - 1.5)], -0.55, 0.55)
        rib.transform(Matrix(((1, 0, 0, 0), (0, 0, 1, 0), (0, 1, 0, 0), (0, 0, 0, 1))))
        add(turn_at(rib, a, x, y), look, it, bevel=0.14, steps=2, name="rib")


def turn_at(mesh, a, x, y):
    mesh.transform(Matrix.Translation((x, y, 0)) @ Matrix.Rotation(a, 4, "Z"))
    return mesh


def wheel(teeth, module, x, y, z0, z1, bore, hollow=0, spokes=0, turn=0.0):
    holes = [circle(x, y, bore, 24)]
    r = teeth * module / 2
    if spokes:
        a, b = hollow, r - 2.0
        for i in range(spokes):
            s0, s1 = TAU * i / spokes + 0.24, TAU * (i + 1) / spokes - 0.24
            ring = [(x + b * math.cos(s0 + (s1 - s0) * k / 9), y + b * math.sin(s0 + (s1 - s0) * k / 9)) for k in range(10)]
            ring += [(x + a * math.cos(s1 - (s1 - s0) * k / 9), y + a * math.sin(s1 - (s1 - s0) * k / 9)) for k in range(10)]
            holes.append(ring)
    return plate(gear(teeth, module, x, y, turn), z0, z1, holes, 0.07, 1)


def moulded(parent, look, x, y, z, r, hub):
    """What the mould leaves on a gear: a rim round the bore, the round spots
    of the pins that push it out, and one spot where the plastic came in."""
    add(turned([(hub - 0.55, z + 0.1), (hub - 0.55, z - 0.22), (hub - 0.45, z - 0.3), (hub - 0.15, z - 0.3), (hub, z - 0.2), (hub, z + 0.1)], x, y, 40), look, parent, name="rim")
    for i in range(3):
        a = TAU * i / 3 + 0.35
        add(turned([(0, z - 0.035), (0.42, z - 0.035), (0.5, z + 0.05)], x + r * math.cos(a), y + r * math.sin(a), 18), look, parent, name="pinMark")
    a = 1.4
    add(turned([(0, z - 0.16), (0.16, z - 0.13), (0.24, z + 0.05)], x + r * math.cos(a), y + r * math.sin(a), 12), look, parent, name="gate")


def grease(parent, x, y, z, r, seed):
    """A little grease that has crept out round a shaft."""
    rnd = random.Random(seed)
    waves = [(k, rnd.uniform(0, TAU), rnd.uniform(0.05, 0.16)) for k in (1, 2, 3, 5)]
    n = 44
    rings = []
    for part, high in ((0.0, -0.02), (0.0, 0.3), (0.35, 0.36), (0.7, 0.2), (1.0, -0.02)):
        ring = []
        for i in range(n):
            a = TAU * i / n
            wide = 0.75 * (1 + sum(w * math.sin(k * a + b) for k, b, w in waves) * 2)
            q = r + part * wide
            ring.append((x + q * math.cos(a), y + q * math.sin(a), z - high))
        rings.append(ring)
    mesh = bpy.data.meshes.new("grease")
    points = [p for ring in rings for p in ring]
    # From ring to ring and back to the first: only a closed skin has an outside.
    faces = [(a * n + i, a * n + (i + 1) % n, b * n + (i + 1) % n, b * n + i) for a, b in ((0, 1), (1, 2), (2, 3), (3, 4), (4, 0)) for i in range(n)]
    mesh.from_pydata(points, [], faces)
    weld(mesh)
    add(mesh, "grease", parent, name="grease")


def teeth(r):
    return round(2 * r / G["module"])


PUNCHED = ((-8, 20, 3), (6, 25, 2.2), (-48, 26, 1.6), (40, 22, 2.4), (-50, -10, 1.8), (2, -24, 2.2))


def drive(root):
    """Everything behind the steel plate."""
    m = G["module"]
    holes = [circle(*SUP, 3.4, 24), circle(*TAKE, 3.4, 24), circle(*FLYAT, 2.6, 24), rect(-14, -36.6, 14, -30, 1, 4)]
    holes += [circle(x, y, r, 20) for x, y, r in PUNCHED]
    add(plate(rect(-53.9, -36.2, 53.9, 42, 2, 6), CHZ, CHZ + S["chassis"]["thick"], holes, 0.1, 1), "zinc", root, name="chassis")
    # Stamped from sheet: two edges are bent back, beads make it stiff, and
    # the punch has left a small burr round every hole.
    add(box(-46, 41.0, CHZ - 3.6, 50, 42, CHZ + 0.6), "zinc", root, bevel=0.55, steps=3, name="bend")
    add(box(-53.9, -12, CHZ - 3, -53.0, 20, CHZ + 0.6), "zinc", root, bevel=0.5, steps=3, name="bend")
    for x0, y0, x1, y1 in ((-41, 25, -13, 25), (13, 26, 32, 26), (-29, -9, -29, 2), (-40, -8.6, -40, -4.6), (9, -20, 9, -8)):
        add(plate(slot(x0, y0, x1, y1, 1.15, 10), CHZ - 0.42, CHZ + 0.4, edge=0.4, steps=3), "zinc", root, name="bead")
    for x, y, r in PUNCHED:
        add(turned([(r - 0.03, CHZ - 0.13), (r + 0.1, CHZ - 0.15), (r + 0.42, CHZ - 0.01), (r + 0.42, CHZ + 0.1), (r - 0.03, CHZ + 0.1), (r - 0.03, CHZ - 0.13)], x, y, 36), "zinc", root, name="burr")

    fly = node("flywheel", (*FLYAT, 0), root)
    r, a, b = FLY["r"], FLY["low"], FLY["high"]
    groove = FLY["groove"]
    profile = [(0, a), (3.4, a), (3.6, a + 0.2), (3.6, a + 1.3), (4.2, a + 1.5), (12.2, a + 1.5), (12.7, a + 1.2), (12.7, a + 0.25), (12.95, a),
               (r - 0.25, a), (r, a + 0.2), (r, 3.75), (groove, 3.95), (groove, 4.85), (r, 5.05), (r, b - 0.25), (r - 0.25, b), (12.9, b), (12.7, b - 0.2), (12.7, b - 1), (12.2, b - 1.3), (0, b - 1.3)]
    add(turned(profile, *FLYAT, 128), "brass", fly, name="flywheelDisc")
    for i in range(3):
        t = TAU * i / 3 + 0.5
        add(turned([(0, a + 1.42), (1.35, a + 1.42), (1.35, a + 1.52), (0, a + 1.52)], FLYAT[0] + 8.2 * math.cos(t), FLYAT[1] + 8.2 * math.sin(t), 24), "ink", fly, name="balance")
    add(wheel(teeth(G["pinion"]), m, *FLYAT, *G["bigZ"], 0.9), "nylon", fly, name="pinion")
    add(wheel(teeth(G["windPinion"]), m, *FLYAT, *G["windZ"], 0.9), "nylon", fly, name="windPinion")
    add(turned([(0, 2.4), (CAP["r"], 2.5), (CAP["r"], CAP["top"] - 0.3), (CAP["r"] - 0.3, CAP["top"]), (0, CAP["top"])], *FLYAT, 28), "polished", fly, name="capstan")
    add(turned([(1.05, 11.4), (2.4, 11.4), (2.4, 14.9), (1.7, 15.6), (1.05, 15.6)], *FLYAT, 28), "brass", root, name="bearing")

    # A steel bridge carries the far end of its shaft.
    ang = math.radians(39)
    ends = [(FLYAT[0] + 20.2 * math.cos(t), FLYAT[1] + 20.2 * math.sin(t)) for t in (ang, ang + math.pi)]
    bridge = plate(slot(*ends[0], *ends[1], 2.9, 10), 1.75, 2.45, [circle(*FLYAT, 1.5, 24)], 0.1, 1)
    add(bridge, "steel", root, name="bridge")
    add(turned([(0, 1.35), (1.4, 1.35), (1.4, 2.5), (0, 2.5)], *FLYAT, 24), "nylon", root, name="thrust")
    for x, y in ends:
        add(turned([(1.6, 2.45), (1.6, CHZ), (0, CHZ), (0, 2.45)], x, y, 24), "zinc", root, name="post")
        screw(root, x, y, 1.75, 1.6, -1, high=0.8, turn=x)

    # The motor and its pulley.
    r, x, y = MOT["r"], MOT["x"], MOT["y"]
    can = [(0, 5.6), (2.9, 5.6), (3.1, 5.5), (3.1, 6.2), (r - 1.1, 6.2), (r - 0.35, 6.45), (r, 7.1), (r, 11.6), (r + 0.35, 11.75), (r + 0.35, 12.4), (r, 12.5), (r, MOT["high"]), (0, MOT["high"])]
    add(turned(can, x, y, 72), "steel", root, name="motorCan")
    for i in range(2):
        t = math.pi * i + 0.9
        screw(root, x + 6.8 * math.cos(t), y + 6.8 * math.sin(t), 6.2, 1.05, -1, high=0.55, turn=i)
        t += 1.2
        add(plate(circle(x + 7 * math.cos(t), y + 7 * math.sin(t), 1.2, 20), 6.1, 6.24), "ink", root, name="vent")
    rotor = node("rotor", (x, y, 0), root)
    p = MOT["pulley"]
    add(turned([(0, 2.7), (p + 0.65, 2.7), (p + 0.8, 2.85), (p + 0.8, 3.75), (p, 3.95), (p, 4.85), (p + 0.8, 5.05), (p + 0.8, 5.2), (p + 0.6, 5.35), (0, 5.35)], x, y, 40), "brass", rotor, name="pulley")
    add(turned([(0, 2.2), (0.72, 2.3), (0.72, 6), (0, 6)], x, y, 16), "polished", rotor, name="shaft")
    add(turned([(0, 2.64), (0.55, 2.64), (0.55, 2.75), (0, 2.75)], x + 2.2, y, 16), "ink", rotor, name="dot")
    add(loop([(x, y, p), (*FLYAT, groove)], S["belt"]["thick"], 3.95, 4.85), "belt", root, name="belt")

    # The way of play: idler, and the clutch under the right reel.
    idler = node("idler", (*IDLER, 0), root)
    add(wheel(teeth(G["idlerBig"]), m, *IDLER, *G["bigZ"], 0.8, 4.2, 5), "nylon", idler, name="idlerBig")
    add(wheel(teeth(G["idlerSmall"]), m, *IDLER, G["bigZ"][1], G["takeZ"][1], 0.8), "nylon", idler, name="idlerSmall")
    add(turned([(0, 7), (0.8, 7), (0.8, CHZ), (0, CHZ)], *IDLER, 16), "polished", root, name="axle")
    clip(root, *IDLER, 7.2)
    clutch = node("clutch", (*TAKE, 0), root)
    add(wheel(teeth(G["take"]), m, *TAKE, *G["takeZ"], 1.6, 5.0, 3), "acetal", clutch, name="clutchGear")
    take = node("take", (*TAKE, 0), root)
    add(turned([(0, 7.6), (1.5, 7.6), (1.5, 14.2), (0, 14.2)], *TAKE, 20), "polished", take, name="axle")
    add(turned([(1.6, 7.9), (4.6, 7.9), (4.6, 8.35), (1.6, 8.35)], *TAKE, 40), "steel", take, name="clutchPlate")
    add(turned([(1.7, 8.34), (4.5, 8.34), (4.5, 8.62), (1.7, 8.62)], *TAKE, 40), "felt", take, name="felt")
    add(wheel(teeth(G["reel"]), m, *TAKE, *G["windZ"], 1.5, 3.2, 4), "nylon", take, name="reelGear")
    add(turned([(1.5, 11.25), (4.5, 11.25), (4.6, 11.7), (4.6, 11.85), (3.2, 11.98), (3.2, 12.62), (4.6, 12.75), (4.6, 12.9), (1.5, 12.9)], *TAKE, 48), "acetal", take, name="counterGroove")
    spindle(take, *TAKE)
    spr = helix(2.3, 1.0, 3, 0.16)
    add(moved(spr, *TAKE, 6.7), "polished", take, name="spring")
    clip(take, *TAKE, 6.6)

    # Winding: a gear on an arm that swings round the flywheel's axle.
    arm = node("arm", (*FLYAT, 0), root)
    wx, wy = FLYAT[0] + SWING, FLYAT[1]
    lever = plate(slot(*FLYAT, wx, wy, 2.6, 10), 11.2, 11.65, [circle(*FLYAT, 2.5, 24)], 0.08, 1)
    add(lever, "steel", arm, name="armPlate")
    wind = node("wind", (wx, wy, 0), arm)
    add(wheel(teeth(G["wind"]), m, wx, wy, *G["windZ"], 0.9, 3.0, 4), "acetal", wind, name="windGear")
    add(turned([(0, 9.1), (0.85, 9.1), (0.85, 11.68), (0, 11.68)], wx, wy, 16), "polished", arm, name="axle")
    clip(arm, wx, wy, 9.25)
    for it in (arm,):
        it.rotation_euler = (0, 0, ARM)
    transfer = node("transfer", (*TRANSFER, 0), root)
    add(wheel(teeth(G["transfer"]), m, *TRANSFER, *G["windZ"], 0.9, 4.0, 5), "nylon", transfer, name="transferGear")
    add(turned([(0, 9.1), (0.85, 9.1), (0.85, CHZ), (0, CHZ)], *TRANSFER, 16), "polished", root, name="axle")
    clip(root, *TRANSFER, 9.25)
    supply = node("supply", (*SUP, 0), root)
    add(turned([(0, 9), (1.5, 9), (1.5, 14.2), (0, 14.2)], *SUP, 20), "polished", supply, name="axle")
    add(wheel(teeth(G["reel"]), m, *SUP, *G["windZ"], 1.5, 3.2, 4), "nylon", supply, name="reelGear")
    add(turned([(1.5, 11.25), (6, 11.25), (6.2, 11.4), (6.2, 12.4), (6, 12.6), (1.5, 12.6)], *SUP, 48), "acetal", supply, name="table")
    spindle(supply, *SUP)
    clip(supply, *SUP, 9.15)
    # A felt pad on a leaf spring rubs on the left table.
    add(plate(slot(SUP[0] - 7.6, SUP[1] - 7, SUP[0] - 7.6, SUP[1] + 9, 1, 6), 11.2, 11.5, edge=0.05, steps=1), "polished", root, name="brakeLeaf")
    add(box(SUP[0] - 7.4, SUP[1] - 1.8, 11.3, SUP[0] - 6.2, SUP[1] + 1.8, 12.5), "felt", root, bevel=0.2, name="brakePad")
    screw(root, SUP[0] - 7.6, SUP[1] + 8.4, 11.2, 1.1, -1, high=0.6)

    big, small, low = G["bigZ"][0], G["takeZ"][0], G["windZ"][0]
    moulded(idler, "nylon", *IDLER, big, G["idlerBig"] - 1.55, 4.0)
    moulded(transfer, "nylon", *TRANSFER, low, G["transfer"] - 1.45, 3.6)
    moulded(supply, "nylon", *SUP, low, G["reel"] - 1.4, 3.1)
    moulded(wind, "acetal", wx, wy, low, G["wind"] - 1.4, 2.9)
    moulded(clutch, "acetal", *TAKE, small, G["take"] - 1.4, 5.0)
    for i, (it, at, z, r) in enumerate(((idler, IDLER, big, 0.85), (transfer, TRANSFER, low, 0.9), (supply, SUP, low, 1.5), (wind, (wx, wy), low, 0.9))):
        grease(it, *at, z, r, i)
    grease(root, *FLYAT, 1.78, 1.45, 9)

    # The counter's belt and the pulley with the worm.
    p = S["counter"]["pulley"]
    pulley = node("counterPulley", (p["x"], p["y"], 0), root)
    q = p["r"]
    add(turned([(0, 11), (q + 1.4, 11), (q + 1.4, 11.85), (q - 0.2, 11.98), (q - 0.2, 12.62), (q + 1.4, 12.75), (q + 1.4, 12.9), (0, 12.9)], p["x"], p["y"], 40), "nylon", pulley, name="pulley")
    for i in range(3):
        t = TAU * i / 3
        add(turned([(0, 10.93), (0.9, 10.93), (0.9, 11.02), (0, 11.02)], p["x"] + 3 * math.cos(t), p["y"] + 3 * math.sin(t), 16), "ink", pulley, name="dot")
    add(turned([(0, 10.3), (0.8, 10.3), (0.8, 20), (0, 20)], p["x"], p["y"], 16), "polished", pulley, name="axle")
    add(loop([(p["x"], p["y"], q - 0.2), (*TAKE, 3.2)], 0.6, 12.0, 12.6), "belt", root, name="counterBelt")


def clip(parent, x, y, z):
    """A small washer that keeps a wheel on its axle."""
    ring = [(x + 1.75 * math.cos(t), y + 1.75 * math.sin(t)) for t in [math.radians(40 + 280 * i / 20) for i in range(21)]]
    ring += [(x + 0.75 * math.cos(t), y + 0.75 * math.sin(t)) for t in [math.radians(320 - 280 * i / 16) for i in range(17)]]
    add(plate(ring, z, z + 0.25), "screw", parent, name="clip")


def headplate(root):
    it = node("plate", (0, 0, 0), root)
    holes = [slot(-24, -28.2, -24, -33.4, 1.3), slot(34.5, -28.2, 34.5, -33.4, 1.3)]
    base = [(-31, -35), (39, -35), (39, -26), (31.5, -25.4), (-10, -24), (-27, -24), (-31, -27)]
    add(plate(base, 15.2, 16.0, holes, 0.1, 1), "zinc", it, name="headPlate")
    # At rest the head is so far in front of the line of the tape.
    line = C["y"] + C["roller"]["y"] - C["roller"]["r"]
    tip = line - (S["plate"]["travel"] - S["head"]["reach"]) - 0.35
    w = S["head"]["wide"] / 2
    side = [(-w, tip - 9)] + [(w, tip - 9)]
    for i in range(13):
        x = w - 2 * w * i / 12
        side.append((x, tip - 9 + math.sqrt(81 - x * x)))
    head = plate(side, 16.8, 25.8, edge=0.25, steps=2)
    add(head, "polished", it, name="head")
    for z in (19.6, 22.0):
        add(plate([(x * 0.34, y + 0.012) for x, y in side[2:]] + [(-w * 0.3, tip - 1), (w * 0.3, tip - 1)], z, z + 0.75), "ink", it, name="gapLine")
    add(box(-w - 3.4, tip - 8, 16, w + 3.4, tip - 1.6, 16.8), "steel", it, bevel=0.1, name="headFoot")
    for x in (-w - 2, w + 2):
        screw(it, x, tip - 4.6, 16.8, 1.15, 1, "brass", high=0.7)
    # The pinch roller sits loose on an arm, so that it finds the capstan.
    pr = S["pinch"]["r"]
    py = CAP["y"] - CAP["r"] - pr - (S["plate"]["travel"] - S["pinch"]["press"])
    roller = node("pinch", (CAP["x"], py, 0), it)
    add(turned([(1.1, 17.7), (pr - 0.35, 17.7), (pr, 18.05), (pr, 24.55), (pr - 0.35, 24.9), (1.1, 24.9)], CAP["x"], py, 64), "rubber", roller, name="pinchRubber")
    add(turned([(0, 17.2), (1.1, 17.2), (1.1, 25.5), (0, 25.5)], CAP["x"], py, 20), "polished", it, name="axle")
    for z in (16.6, 25.1):
        add(plate(slot(CAP["x"], py, CAP["x"] + 9, py - 3, 2.6, 8), z, z + 0.7, edge=0.08, steps=1), "steel", it, name="pinchArm")
    add(turned([(0, 15.6), (1.4, 15.6), (1.4, 26.4), (0, 26.4)], CAP["x"] + 9, py - 3, 20), "zinc", it, name="pinchPost")


def electric(root):
    """The board, the cells, the speaker and the wires."""
    rnd = random.Random(7)
    z = 10.2
    add(plate([(-25.8, -35.6), (4.6, -35.6), (4.6, -30.6), (0.6, -26.6), (0.6, -14.6), (-25.8, -14.6)], z, z + 1.1, [circle(-23.8, -33.6, 1.1, 16), circle(-1.6, -17, 1.1, 16)], 0.05, 1), "board", root, name="board")
    screw(root, -23.8, -33.6, z, 1.5, -1, high=0.7)
    screw(root, -1.6, -17, z, 1.5, -1, high=0.7, turn=1)
    # An amplifier, its capacitors, a trimmer.
    add(box(-19.4, -28.4, z - 2.4, -9.8, -22.6, z - 0.5), "chip", root, bevel=0.18, name="chip")
    add(turned([(0, z - 2.45), (0.45, z - 2.45), (0.45, z - 2.38), (0, z - 2.38)], -18.4, -23.6, 12), "ink", root, name="dot")
    for i in range(7):
        for side, y in ((-1, -28.4), (1, -22.6)):
            x = -18.4 + i * 1.27 * 0.99
            add(merged(box(x - 0.23, min(y, y + side * 0.9), z - 1.5, x + 0.23, max(y, y + side * 0.9), z - 1.28), box(x - 0.23, y + side * 0.9 - 0.12, z - 1.5, x + 0.23, y + side * 0.9 + 0.12, z)), "tin", root, name="leg")
    for x, y, r, h in ((-22.6, -18.4, 2.0, 6.2), (-17.6, -18.2, 2.0, 6.2), (-5.4, -31.4, 2.5, 7.2), (0.9, -32.6, 1.7, 5.2)):
        top = z - h
        add(turned([(0, top), (r - 0.4, top), (r - 0.1, top + 0.15), (r, top + 0.4), (r, z - 1.0), (r - 0.25, z - 0.8), (r - 0.25, z - 0.6), (r, z - 0.4), (r, z), (0, z)], x, y, 32), "canBlue", root, name="can")
        # The top is scored, so that it opens there and nowhere else.
        for turn in (0.5, 0.5 + math.pi / 2):
            line = box(-r + 0.9, -0.09, top - 0.03, r - 0.9, 0.09, top + 0.01)
            add(moved(line, x, y, 0, turn), "ink", root, name="score")
        add(turned([(0, top - 0.02), (r - 0.55, top - 0.02), (r - 0.55, top + 0.1), (0, top + 0.1)], x, y, 28), "tin", root, name="canTop")
    for x, y, turn in ((-12.4, -18.2, 0.0), (-12.4, -20.4, 0.0), (-13.6, -31.4, 0.0), (-13.6, -33.6, 0.0), (-4.6, -24.2, math.pi / 2), (-7.0, -24.2, math.pi / 2)):
        resistor(root, x, y, z - 1.0, turn, rnd)
    add(plate(rect(-3.6, -22.6, 0.0, -19, 0.5, 4), z - 2, z, edge=0.15), "ceramic", root, name="trimmer")
    add(turned([(0, z - 2.4), (1.2, z - 2.4), (1.2, z - 1.8), (0, z - 1.8)], -1.8, -20.8, 24), "tin", root, name="trimmerTop")
    for i in range(26):
        x, y = rnd.uniform(-25, 0), rnd.uniform(-35, -15.2)
        # Done by hand: no two are alike, and two have too much.
        big = 1.7 if i in (4, 17) else rnd.uniform(0.8, 1.15)
        blob = turned([(0, -0.36 * big), (0.2 * big, -0.3 * big), (0.42 * big, -0.1), (0.58 * big, 0), (0, 0)], n=12)
        blob.transform(Matrix.Diagonal((rnd.uniform(0.8, 1.35), 1, 1, 1)))
        add(moved(blob, x, y, z, rnd.uniform(0, 3)), "tin", root, name="solder")

    # Cloth tape over the wires, a sticker of the works, three small discs.
    add(plate(rect(-54 + 0.9, -27, -51.6, -19, 0.3, 3), 10.5, 10.8, edge=0.1, steps=1), "cloth", root, name="cloth")
    strap = plate(rect(6, 28.4 - 3.2, 14, 28.4 - 0.2, 0.2, 2), CHZ - 0.75, CHZ - 0.6, edge=0.05, steps=1)
    add(strap, "cloth", root, name="cloth")
    add(plate(rect(-46, 18.4, -34.6, 22.6, 0.25, 3), CHZ - 0.1, CHZ - 0.02, edge=0.02, steps=1), "paper", root, name="sticker")
    for x, y, turn in ((-24.4, -23.4, 0.2), (-24.0, -26.6, -0.1), (2.4, -27.8, 1.2)):
        disc = turned([(0, -0.8), (1.2, -0.75), (1.6, -0.45), (1.7, 0), (1.6, 0.45), (1.2, 0.75), (0, 0.8)], n=28, axis="x")
        add(moved(disc, x, y, z - 2.3, turn), "discGreen", root, name="disc")
        for side in (-0.9, 0.9):
            a = turn + math.pi / 2
            add(tube([(x + side * math.cos(a), y + side * math.sin(a), z - 1.4), (x + side * math.cos(a), y + side * math.sin(a), z)], 0.2, 6), "tin", root, name="wire")

    # Two small cells, end to end, between springs.
    cell = S["cell"]
    y, cz, r = cell["y"], cell["z"], cell["r"]
    long = cell["long"]
    for i, x in enumerate((-long / 2 - 0.9, long / 2 + 0.7)):
        body = turned([(0, -long / 2), (r - 0.6, -long / 2), (r - 0.45, -long / 2 + 0.25), (r - 0.05, -long / 2 + 0.35), (r, -long / 2 + 0.6), (r, long / 2 - 1.5), (r - 0.1, long / 2 - 1.25), (0, long / 2 - 1.25)], n=48, axis="x")
        add(moved(body, x, y, cz), "cellWrap", root, name="cell")
        # The wrap is glued along one line, and shrunk over both ends.
        seam = box(-long / 2 + 0.7, -0.75, r - 0.06, long / 2 - 1.6, 0.75, r + 0.05)
        seam.transform(Matrix.Rotation(math.radians(128), 4, "X"))
        add(moved(seam, x, y, cz), "cellWrap", root, bevel=0.03, steps=1, name="seam")
        lip = turned([(r - 0.95, long / 2 - 1.18), (r - 0.9, long / 2 - 1.02), (r - 0.3, long / 2 - 1.0), (r - 0.02, long / 2 - 1.2), (r - 0.02, long / 2 - 1.5)], n=48, axis="x")
        add(moved(lip, x, y, cz), "cellWrap", root, name="lip")
        cap = turned([(0, long / 2 - 1.2), (r - 0.5, long / 2 - 1.2), (r - 0.7, long / 2 - 1.0), (2.0, long / 2 - 1.0), (1.8, long / 2 - 0.05), (0, long / 2)], n=32, axis="x")
        add(moved(cap, x, y, cz), "tin", root, name="cellCap")
        base = turned([(0, -long / 2 - 0.03), (r - 0.8, -long / 2 - 0.03), (r - 0.8, -long / 2 + 0.1), (0, -long / 2 + 0.1)], n=32, axis="x")
        add(moved(base, x, y, cz), "tin", root, name="cellFoot")
    spr = helix(3.2, 4.6, 5, 0.32)
    spr.transform(Matrix.Rotation(math.pi / 2, 4, "Y"))
    add(moved(spr, -50.4, y, cz), "tin", root, name="spring")
    for x in (-50.7, 46.0):
        add(box(x, y - 4, 3, x + 0.4, y + 4, CHZ), "tin", root, bevel=0.1, name="contact")
    for yy in (y - r - 1.4, y + r + 0.6):
        add(box(-52.6, yy, 8, 47.6, yy + 0.9, CHZ), "inside", root, bevel=0.15, name="cellWall")

    # The small speaker, which plays when nothing is plugged in.
    s = S["speaker"]
    x, y, r = s["x"], s["y"], s["r"]
    add(turned([(r, 5.6), (r, 6.3), (r - 1.6, 6.3), (r - 1.6, 9.4), (5, 9.6), (5, 12.9), (0, 12.9)], x, y, 64), "steel", root, name="basket")
    add(turned([(0, 7.0), (2.4, 6.7), (3.6, 7.2), (r - 2.6, 5.9), (r - 1.9, 5.5), (r - 1.2, 5.55), (r - 0.4, 5.75), (r - 0.4, 6.0), (0, 7.6)], x, y, 64), "chip", root, name="cone")

    v = S["volume"]
    knob = node("volume", (v["x"], v["y"], v["z"]), root)
    n, r = 60, v["r"]
    ribs = [(v["x"] + (r - 0.32 * (i % 2)) * math.cos(TAU * i / (2 * n) * 1.0), v["y"] + (r - 0.32 * (i % 2)) * math.sin(TAU * i / (2 * n))) for i in range(2 * n)]
    add(plate(ribs, v["z"] - v["thick"] / 2, v["z"] + v["thick"] / 2, edge=0.22, steps=2), "acetal", knob, name="volumeWheel")
    add(turned([(0, v["z"] - 2.4), (2.6, v["z"] - 2.4), (2.6, v["z"]), (0, v["z"])], v["x"], v["y"], 28), "brass", knob, name="hub")
    add(plate(rect(v["x"] + 5.4, v["y"] - 0.35, v["x"] + 8.4, v["y"] + 0.35), v["z"] - v["thick"] / 2 - 0.03, v["z"]), "white", knob, name="mark")
    add(box(v["x"] - 6, v["y"] - 6.5, v["z"] + 1.6, 53.8, v["y"] + 6.5, CHZ), "board", root, bevel=0.1, name="volumeBoard")

    def wire(points, look, r=0.42):
        # A hand has bent it, so it never runs quite as it should.
        line = [Vector(p) for p in points]
        full = [line[0]]
        for a, b in zip(line, line[1:]):
            if (b - a).length > 7:
                full.append((a + b) / 2 + Vector((rnd.uniform(-0.55, 0.55), rnd.uniform(-0.55, 0.55), rnd.uniform(-0.25, 0.1))))
            full.append(b)
        add(tube(curved(full, 6), r, 8), look, root, name="wire")

    mx, my = MOT["x"], MOT["y"]
    wire([(mx - 4, my + 8.4, 7.4), (mx - 3, my + 11.4, 7), (mx + 9, my + 11.2, 7.8), (-24.8, -15.6, 9), (-24.4, -15.9, 10)], "wireRed")
    wire([(mx + 2, my + 9, 7.4), (mx + 4, my + 12.6, 6.8), (mx + 12, my + 10, 8.2), (-22.4, -15.8, 9.2), (-22, -16, 10)], "wireBlack")
    wire([(-34, 2, 9.4), (-30, -4, 8.6), (-24, -10, 8.8), (-19.2, -15.4, 9.4), (-19, -15.6, 10)], "wireBlue")
    wire([(-35, -0.4, 9.4), (-31, -6.4, 8.2), (-24, -11.6, 8.4), (-16.8, -15.2, 9.2), (-16.6, -15.4, 10)], "wireWhite")
    wire([(-50.4, 28, 11.6), (-52.4, 24, 11), (-52.6, 4, 11.2), (-52.2, -12, 11.4), (-49.6, -33, 11.8), (-40, -35, 11.4), (-30, -34.6, 10.6), (-24.6, -30, 9.4), (-24.6, -29.8, 10)], "wireBlack", 0.5)
    wire([(46.2, 28.8, 11.8), (43.4, 26.4, 12), (36, 26.6, 12.2), (8, 27, 12.3), (-10, 26.6, 12.3), (-12, 22, 12.2), (-13.4, 3, 12.2), (-12, -10, 11.4), (-9, -15.2, 9.6), (-9, -15.6, 10)], "wireRed", 0.5)
    wire([(43, -29, 9), (40.6, -33.6, 9.4), (30, -34.8, 9.6), (14, -34.6, 9.8), (5.6, -33.8, 9.2), (3.6, -33.6, 10)], "wireWhite")
    wire([(43, -27, 8), (39.6, -34.2, 8.2), (30, -35.4, 8.8), (14, -35.2, 9), (5.2, -32.2, 8.6), (3.4, -32, 10)], "wireBlue")


def resistor(root, x, y, z, turn, rnd):
    body = [(0, -2.0), (0.62, -2.0), (0.85, -1.75), (0.85, -1.15), (0.7, -0.95), (0.7, 0.95), (0.85, 1.15), (0.85, 1.75), (0.62, 2.0), (0, 2.0)]
    parts = [(turned(body, n=16, axis="x"), "ceramic")]
    for at in (-1.45, -0.6, 0.0, 0.6):
        r = 0.87 if abs(at) > 1 else 0.72
        parts.append((turned([(0.3, at - 0.16), (r, at - 0.16), (r, at + 0.16), (0.3, at + 0.16)], n=16, axis="x"), rnd.choice(("bandRed", "bandDark", "bandDark", "wireBlue"))))
    parts.append((tube([(-3.1, 0, 1.0), (-3.0, 0, 0.1), (-2.8, 0, 0), (2.8, 0, 0), (3.0, 0, 0.1), (3.1, 0, 1.0)], 0.2, 6), "tin"))
    for mesh, look in parts:
        add(moved(mesh, x, y, z, turn or None), look, root, name="resistor")


def cover(root):
    """The moulded back with its screws, feet, door and holes."""
    it = node("cover", (0, 0, 0), root)
    t = S["back"]["thick"]
    shell = prism(outline(), 0, SPLIT - 0.16)
    inner = prism(outline(B["wall"]), t, SPLIT + 1)
    shell = cut(shell, inner)
    posts, bores, seats = [], [], []
    for x, y in S["screws"]["at"]:
        posts.append(prism(circle(x, y, 2.9, 28), 0.5, SPLIT + 3.6))
        bores.append(prism(circle(x, y, 1.15, 20), -1, SPLIT + 6))
        seats.append(prism(circle(x, y, 2.25, 28), -1, 1.15))
    shell = cut(join(shell, *posts), *bores, *seats)
    holes = []
    s = S["speaker"]
    for ring, n in ((0, 1), (2.6, 6), (5.2, 12), (7.8, 18)):
        for i in range(n):
            a = TAU * i / n
            holes.append(prism(circle(s["x"] + ring * math.cos(a), s["y"] + ring * math.sin(a), 0.72, 12), -1, 3))
    v = S["volume"]
    # The door over the cells is only a line, with a grip to push it.
    door = rect(-48, 26.2, 44, 41.2, 1.2, 5)
    line = cut(prism(door, -1, 0.45), prism(rect(-47.7, 26.5, 43.7, 40.9, 1.0, 5), -2, 1))
    grip = [box(35 + i * 1.3, 30.2, -1, 35.6 + i * 1.3, 37.2, 0.4) for i in range(5)]
    label = prism(rect(-24, -28, 36, 0, 0.8, 5), -1, 0.22)
    shell = cut(shell, *holes, line, *grip, label)
    add(shell, "frame", it, bevel=0.4, steps=3, angle=42, name="coverShell")
    for x, y in ((-46, -31), (46, -31), (-46, 21), (46, 18)):
        add(turned([(0, -0.55), (2.6, -0.55), (2.9, -0.3), (3, 0.2), (0, 0.2)], x, y, 32), "rubber", it, name="foot")
    for i, (x, y) in enumerate(S["screws"]["at"]):
        s_ = node(f"screw.{i}", (x, y, 0), root)
        screw(s_, x, y, 1.15, S["screws"]["r"], -1, high=0.95, turn=0.3 + i * 1.7)
        add(turned([(0, 1.1), (0.95, 1.1), (0.95, 1.1 + S["screws"]["long"]), (0, 1.6 + S["screws"]["long"])], x, y, 16), "screw", s_, name="shaft")


def prints():
    """Finds the place on the printed sheet for all that carries print."""
    cell = S["cell"]
    for it in bpy.data.objects:
        if it.type != "MESH":
            continue
        kind = it.name.split(".")[0]
        if kind in ("strip", "lidFace"):
            printed(it, "front")
        elif kind == "coverShell":
            printed(it, "back")
        elif kind == "board":
            printed(it, "board")
        elif kind == "frame":
            printed(it, "right")
        elif kind == "sticker":
            printed(it, "sticker")
        elif kind == "cell":
            wrapped(it, cell)


def build():
    root = node("player")
    frame(root)
    front(root)
    keys(root)
    lid(root)
    well(root)
    drive(root)
    headplate(root)
    electric(root)
    cover(root)
    prints()
    return root
