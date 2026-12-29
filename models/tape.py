"""A compact cassette, by its real measures: x right, y up, side A to +z.
`build(fine=False)` makes a light one for the heap on the floor."""

from kit import *  # noqa: F403

C = SIZE["cassette"]
W, H = C["width"] / 2, C["height"] / 2
T, DEEP = C["shell"] / 2, C["depth"] / 2
AXIS, SPOOL = C["axis"], C["spacing"] / 2
HOLES = [(s * x, C["holeY"]) for s in (-1, 1) for x in C["holes"]]
SCREWS = [(-46.6, 28.4), (46.6, 28.4), (-46.6, -28.2), (46.6, -28.2), (0, -21.4)]
WINDOW = (-11.6, AXIS - 5.4, 11.6, AXIS + 5.4)
LABEL = (-44, -15.2, 44, 27)


def half(root, side, fine):
    n = 8 if fine else 3
    ring = lambda x, y, r: circle(x, y, r, 40 if fine else 12)
    body = prism(rect(-W, -H, W, H, C["radius"], n), 0.03 if fine else -0.2, T)
    foot = prism([(-32.8, -31.6), (32.8, -31.6), (29.6, -18.4), (-29.6, -18.4)], T - 1, DEEP)
    body = join(body, foot)
    tools = [prism(ring(s * SPOOL, AXIS, 5.35), -1, 7) for s in (-1, 1)]
    tools.append(prism(rect(*WINDOW, 1.0, n), 1, 7))
    tools += [prism(ring(x, y, 2.5 if abs(x) < 20 else 1.9), -1, 7) for x, y in HOLES]
    tools.append(prism(rect(LABEL[0], LABEL[1], LABEL[2], LABEL[3], 2.2, n), T - 0.2, T + 0.05))
    # The open side: for the head, both pinch rollers and two feelers.
    for x0, x1 in ((-8.6, 8.6), (-31, -17), (17, 31), (-41.5, -36), (36, 41.5)):
        tools.append(box(x0, -H - 1, -1, x1, -27.4, 3.4))
    hollow = prism(rect(-W + 1.5, -27.6, W - 1.5, H - 1.4, 1, n), -1, 2.9)
    tools.append(hollow)
    body = cut(body, *tools)
    if fine:
        more = [prism(circle(x, y, 1.95, 24), (DEEP if x == 0 else T) - 0.9, 8) for x, y in SCREWS]
        # Ribs for the fingers, and the little tabs against wiping a tape.
        more += [box(s * 47.6 - 1.4, -9 + i * 1.15, T - 0.22, s * 47.6 + 1.4, -8.5 + i * 1.15, 7) for s in (-1, 1) for i in range(23)]
        more += [box(s * 43 - 3.1, H - 2.2, -1, s * 43 + 3.1, H + 1, 2.3) for s in (-1, 1)]
        body = cut(body, *more)
    turn = 0 if side > 0 else math.pi
    if turn:
        body.transform(Matrix.Rotation(turn, 4, "Y"))
    add(body, "shell", root, bevel=0.28 if fine else 0, steps=2, angle=40, name="half")

    label = plate(
        rect(LABEL[0] + 0.25, LABEL[1] + 0.25, LABEL[2] - 0.25, LABEL[3] - 0.25, 2, n),
        T - 0.19, T - 0.06, [rect(-31, AXIS - 9.6, 31, AXIS + 9.6, 9.5, 12 if fine else 4)], 0.03 if fine else 0, 1,
    )
    add(label, "label", root, name="label")
    layer = label.uv_layers.new(name="atlas")
    # Side A is the upper half of the picture, side B the lower one.
    for face in label.polygons:
        for i in face.loop_indices:
            p = label.vertices[label.loops[i].vertex_index].co
            u, v = (p.x - LABEL[0]) / (LABEL[2] - LABEL[0]), (p.y - LABEL[1]) / (LABEL[3] - LABEL[1])
            layer.data[i].uv = (u, v * 0.5 + (0.5 if side > 0 else 0))
    if turn:
        label.transform(Matrix.Rotation(turn, 4, "Y"))
    pane = plate(rect(WINDOW[0] + 0.06, WINDOW[1] + 0.06, WINDOW[2] - 0.06, WINDOW[3] - 0.06, 0.95, n), T - 1.25, T - 0.3, edge=0.12 if fine else 0, steps=1)
    if turn:
        pane.transform(Matrix.Rotation(turn, 4, "Y"))
    add(pane, "clear", root, name="pane")
    if not fine:
        return
    for i in range(9):
        x, long = -9.6 + i * 2.4, 2.6 if i % 4 == 0 else 1.5
        line = box(x - 0.09, AXIS - 5.2, T - 0.32, x + 0.09, AXIS - 5.2 + long, T - 0.28)
        if turn:
            line.transform(Matrix.Rotation(turn, 4, "Y"))
        add(line, "white", root, name="scale")
    for i, (x, y) in enumerate(SCREWS):
        screw(root, x * side, y, side * ((DEEP if x == 0 else T) - 0.92), 1.7, side, high=0.62, turn=i * 1.3 + side)


def reel(root, name, x, fine):
    it = node(name, (x, AXIS, 0), root)
    n = 56 if fine else 14
    inner, outer = C["hubInner"], C["hub"]
    wide = C["tapeWide"] / 2
    ring = [(inner, -3.3), (inner + 1.0, -3.3), (inner + 1.2, -3.1), (inner + 1.2, -wide - 0.3), (outer + 0.6, -wide - 0.3), (outer + 0.6, wide + 0.3), (inner + 1.2, wide + 0.3), (inner + 1.2, 3.1), (inner + 1.0, 3.3), (inner, 3.3), (inner, -3.3)]
    add(turned(ring, x, AXIS, n), "hub", it, name="ring")
    for i in range(6):
        a = TAU * i / 6
        tooth = prism([(3.75, -0.42), (inner + 0.4, -0.75), (inner + 0.4, 0.75), (3.75, 0.42)], -2.9, 2.9)
        tooth.transform(Matrix.Translation((x, AXIS, 0)) @ Matrix.Rotation(a, 4, "Z"))
        add(tooth, "hub", it, bevel=0.16 if fine else 0, steps=2, name="tooth")
    # One turn of tape and nothing else: the page makes it as large as it is.
    pack = node(name + ".pack", (x, AXIS, 0), it)
    n = 96 if fine else 20
    add(turned([(0.48, -wide), (0.985, -wide), (1, -wide + 0.05), (1, wide - 0.05), (0.985, wide), (0.48, wide), (0.48, -wide)], x, AXIS, n), "tape", pack, name="wound")
    return it, pack


def build(fine=True):
    root = node("tape")
    for side in (1, -1):
        half(root, side, fine)
    supply = reel(root, "left", -SPOOL, fine)
    take = reel(root, "right", SPOOL, fine)
    r = C["roller"]
    line = r["y"] - r["r"]
    strip = node("strip", (0, 0, 0), root)
    add(box(-r["x"], line - 0.05, -C["tapeWide"] / 2, r["x"], line + 0.05, C["tapeWide"] / 2), "tape", strip, name="strip")
    if fine:
        for s in (-1, 1):
            add(turned([(0.8, -2.4), (r["r"], -2.4), (r["r"], -2.1), (r["r"] - 0.15, -2), (r["r"] - 0.15, 2), (r["r"], 2.1), (r["r"], 2.4), (0.8, 2.4), (0.8, -2.4)], s * r["x"], r["y"], 32), "hub", root, name="roller")
            add(turned([(0, -4), (0.75, -4), (0.75, 4), (0, 4)], s * r["x"], r["y"], 12), "polished", root, name="pin")
        add(box(-3.2, line + 0.1, -1.9, 3.2, line + 1.7, 1.9), "felt", root, bevel=0.3, name="pad")
        add(box(-13, line + 1.7, -1.6, 13, line + 1.9, 1.6), "copper", root, name="leaf")
        add(box(-14, line + 3.2, -2.7, 14, line + 3.6, 2.7), "steel", root, name="shield")
    return root, supply, take


def fill(reels, part):
    """How thick both reels are after a part of the recording."""
    hub, full = C["hub"], C["full"] - 0.6
    for (_, pack), k in zip(reels, (1 - part, part)):
        r = math.sqrt(hub**2 + (full**2 - hub**2) * k)
        for it in pack.children:
            it.scale = (r, r, 1)
