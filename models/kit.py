"""Small tools to build hard, machined and moulded parts. Millimetres."""

import json
import math
import os

import bmesh
import bpy
from mathutils import Matrix, Vector

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.dirname(HERE)
SIZE = json.load(open(os.path.join(ROOT, "src/machine/sizes.json")))
LOOKS = json.load(open(os.path.join(ROOT, "src/machine/looks.json")))
TAU = 2 * math.pi
# One tile of the fine surface textures covers so many millimetres.
TILE = 64.0


def clear():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def material(name):
    found = bpy.data.materials.get(name)
    if found:
        return found
    if name not in LOOKS:
        raise KeyError(f"no look called {name}")
    return bpy.data.materials.new(name)


def node(name, at=(0, 0, 0), parent=None):
    """Something that moves as one: its place is what it turns about."""
    it = bpy.data.objects.new(name, None)
    it.empty_display_size = 2
    bpy.context.scene.collection.objects.link(it)
    if parent:
        it.parent = parent
        it.location = Vector(at) - world(parent)
    else:
        it.location = at
    return it


def world(it):
    at = Vector(it.location)
    while it.parent:
        it = it.parent
        at += Vector(it.location)
    return at


def add(mesh, look, parent=None, bevel=0.0, steps=2, angle=38, name=None):
    """Puts a mesh, in the player's own measures, under a moving node."""
    name = name or look
    it = bpy.data.objects.new(name, mesh)
    bpy.context.scene.collection.objects.link(it)
    if parent:
        mesh.transform(Matrix.Translation(-world(parent)))
        it.parent = parent
    outward(mesh)
    mesh.materials.clear()
    mesh.materials.append(material(look))
    if bevel:
        cut = it.modifiers.new("bevel", "BEVEL")
        cut.width = bevel
        cut.segments = steps
        cut.limit_method = "ANGLE"
        cut.angle_limit = math.radians(angle)
        cut.use_clamp_overlap = True
        cut.miter_outer = "MITER_ARC"
    smooth(it, angle)
    return it


def outward(mesh):
    """Turns a closed skin that looks inwards: the page only draws outsides."""
    bm = bmesh.new()
    bm.from_mesh(mesh)
    if bm.faces and bm.calc_volume(signed=True) < 0:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
        bm.to_mesh(mesh)
    bm.free()


def smooth(it, angle=38):
    for face in it.data.polygons:
        face.use_smooth = True
    if hasattr(it.data, "set_sharp_from_angle"):
        it.data.set_sharp_from_angle(angle=math.radians(angle))
    even = it.modifiers.new("normals", "WEIGHTED_NORMAL")
    even.keep_sharp = True
    even.weight = 80


# ---- flat outlines -------------------------------------------------------


def circle(x, y, r, n=0):
    n = n or max(12, min(96, int(10 + r * 5)))
    return [
        (x + r * math.cos(TAU * i / n), y + r * math.sin(TAU * i / n)) for i in range(n)
    ]


def rect(x0, y0, x1, y1, r=0.0, n=8):
    """`r` is one radius, or four: from the lower left, against the clock."""
    if not r:
        return [(x0, y0), (x1, y0), (x1, y1), (x0, y1)]
    radii = r if isinstance(r, (tuple, list)) else (r,) * 4
    points = []
    for (cx, cy, sx, sy, start), q in zip(
        ((x0, y0, 1, 1, 180), (x1, y0, -1, 1, 270), (x1, y1, -1, -1, 0), (x0, y1, 1, -1, 90)),
        radii,
    ):
        if q <= 0:
            points.append((cx, cy))
            continue
        for i in range(n + 1):
            a = math.radians(start + 90 * i / n)
            points.append((cx + sx * q + q * math.cos(a), cy + sy * q + q * math.sin(a)))
    return points


def slot(x0, y0, x1, y1, r, n=8):
    """A long hole, or a bar with round ends."""
    a = math.atan2(y1 - y0, x1 - x0)
    points = []
    for (x, y), start in (((x1, y1), a - math.pi / 2), ((x0, y0), a + math.pi / 2)):
        for i in range(n + 1):
            t = start + math.pi * i / n
            points.append((x + r * math.cos(t), y + r * math.sin(t)))
    return points


def gear(teeth, module, x=0, y=0, turn=0.0):
    """Teeth with sloping sides and a round tip, close to the real curve."""
    pitch = teeth * module / 2
    top, foot = pitch + 0.9 * module, pitch - 1.15 * module
    step = TAU / teeth
    points = []
    for i in range(teeth):
        a = i * step + turn
        for part, r in (
            (-0.36, foot),
            (-0.235, pitch),
            (-0.13, top - 0.1 * module),
            (-0.07, top),
            (0.07, top),
            (0.13, top - 0.1 * module),
            (0.235, pitch),
            (0.36, foot),
        ):
            points.append((x + r * math.cos(a + part * step), y + r * math.sin(a + part * step)))
    return points


# ---- solids --------------------------------------------------------------


def plate(outline, z0, z1, holes=(), edge=0.0, steps=2):
    """A flat part with holes. `edge` rounds all rims, those of the holes too."""
    curve = bpy.data.curves.new("plate", "CURVE")
    curve.dimensions = "2D"
    curve.fill_mode = "BOTH"
    for ring in (outline, *holes):
        spline = curve.splines.new("POLY")
        spline.points.add(len(ring) - 1)
        for point, (x, y) in zip(spline.points, ring):
            point.co = (x, y, 0, 1)
        spline.use_cyclic_u = True
    half = (z1 - z0) / 2
    edge = min(edge, half * 0.98)
    curve.extrude = half - edge
    if edge:
        curve.bevel_depth = edge
        curve.bevel_resolution = steps
        curve.offset = -edge
    it = bpy.data.objects.new("plate", curve)
    bpy.context.scene.collection.objects.link(it)
    mesh = bpy.data.meshes.new_from_object(it)
    bpy.data.objects.remove(it)
    bpy.data.curves.remove(curve)
    mesh.transform(Matrix.Translation((0, 0, (z0 + z1) / 2)))
    weld(mesh)
    return mesh


def weld(mesh, far=0.0008):
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=far)
    bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=0.0005)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(mesh)
    bm.free()
    return mesh


def prism(outline, z0, z1):
    """The same without holes and round rims, clean enough for cutting."""
    bm = bmesh.new()
    low = [bm.verts.new((x, y, z0)) for x, y in outline]
    high = [bm.verts.new((x, y, z1)) for x, y in outline]
    bm.faces.new(list(reversed(low)))
    bm.faces.new(high)
    n = len(outline)
    for i in range(n):
        j = (i + 1) % n
        bm.faces.new((low[i], low[j], high[j], high[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new("prism")
    bm.to_mesh(mesh)
    bm.free()
    return mesh


def box(x0, y0, z0, x1, y1, z1):
    return prism(rect(x0, y0, x1, y1), z0, z1)


def turned(profile, x=0, y=0, n=0, axis="z"):
    """Turned on a lathe: `profile` is a list of (radius, height)."""
    widest = max(r for r, _ in profile)
    n = n or max(16, min(96, int(16 + widest * 4)))
    bm = bmesh.new()
    rings = []
    for r, z in profile:
        if r < 1e-6:
            rings.append([bm.verts.new((0, 0, z))])
        else:
            rings.append(
                [
                    bm.verts.new((r * math.cos(TAU * i / n), r * math.sin(TAU * i / n), z))
                    for i in range(n)
                ]
            )
    for a, b in zip(rings, rings[1:]):
        for i in range(n):
            j = (i + 1) % n
            if len(a) == 1 and len(b) == 1:
                continue
            if len(a) == 1:
                bm.faces.new((a[0], b[j], b[i]))
            elif len(b) == 1:
                bm.faces.new((a[i], a[j], b[0]))
            else:
                bm.faces.new((a[i], a[j], b[j], b[i]))
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new("turned")
    bm.to_mesh(mesh)
    bm.free()
    if axis == "x":
        mesh.transform(Matrix.Rotation(math.pi / 2, 4, "Y"))
    if axis == "y":
        mesh.transform(Matrix.Rotation(-math.pi / 2, 4, "X"))
    mesh.transform(Matrix.Translation((x, y, 0)))
    if axis == "z":
        mesh["round"] = [x, y, max(2.0, widest * 0.7)]
    return mesh


def rim(r, z0, z1, edge, inner=0.0, steps=3):
    """The profile of a disc or a ring with round rims."""
    out = [(inner, z0)] if inner else [(0, z0)]
    for i in range(steps + 1):
        a = math.pi / 2 * i / steps
        out.append((r - edge + edge * math.sin(a), z0 + edge - edge * math.cos(a)))
    for i in range(steps + 1):
        a = math.pi / 2 * i / steps
        out.append((r - edge + edge * math.cos(a), z1 - edge + edge * math.sin(a)))
    out.append((inner, z1) if inner else (0, z1))
    if inner:
        out.append((inner, z0))
    return out


def tube(points, r, n=8, closed=False, caps=True):
    """A wire or a hose along points."""
    points = [Vector(p) for p in points]
    bm = bmesh.new()
    count = len(points)
    rings = []
    normal = None
    for i, p in enumerate(points):
        before = points[(i - 1) % count] if closed or i else p
        after = points[(i + 1) % count] if closed or i + 1 < count else p
        way = (after - before).normalized()
        if normal is None:
            normal = way.orthogonal().normalized()
        normal = (normal - way * normal.dot(way)).normalized()
        side = way.cross(normal)
        rings.append(
            [
                bm.verts.new(p + r * (normal * math.cos(TAU * k / n) + side * math.sin(TAU * k / n)))
                for k in range(n)
            ]
        )
    pairs = list(zip(rings, rings[1:] + rings[:1])) if closed else list(zip(rings, rings[1:]))
    for a, b in pairs:
        for k in range(n):
            j = (k + 1) % n
            bm.faces.new((a[k], a[j], b[j], b[k]))
    if caps and not closed:
        bm.faces.new(list(reversed(rings[0])))
        bm.faces.new(rings[-1])
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    mesh = bpy.data.meshes.new("tube")
    bm.to_mesh(mesh)
    bm.free()
    return mesh


def curved(points, steps=8):
    """A smooth line through a few points."""
    points = [Vector(p) for p in points]
    ends = [2 * points[0] - points[1], *points, 2 * points[-1] - points[-2]]
    line = []
    for i in range(1, len(ends) - 2):
        a, b, c, d = ends[i - 1 : i + 3]
        for k in range(steps):
            t = k / steps
            line.append(
                0.5
                * (
                    2 * b
                    + (c - a) * t
                    + (2 * a - 5 * b + 4 * c - d) * t * t
                    + (3 * b - a - 3 * c + d) * t**3
                )
            )
    line.append(points[-1])
    return line


def helix(r, long, turns, wire, n=14, ends=True):
    """A spring that stands on z, its last turns close together."""
    points = []
    total = int(turns * n)
    for i in range(total + 1):
        t = i / total
        a = turns * TAU * t
        z = long * t
        if ends:
            flat = min(1.0, 1.2 / turns)
            z = long * min(1, max(0, (t - flat) / (1 - 2 * flat))) + wire * 2 * (
                min(t, flat) + max(0, t - 1 + flat)
            ) * turns
        points.append((r * math.cos(a), r * math.sin(a), z))
    return tube(points, wire, 6)


def loop(wheels, thick, z0, z1):
    """A belt round some wheels, all on its inner side: (x, y, radius)."""
    rings = [[], []]
    count = len(wheels)
    for i, (x, y, r) in enumerate(wheels):
        px, py, pr = wheels[i - 1]
        nx, ny, nr = wheels[(i + 1) % count]

        def lean(ax, ay, ar, bx, by, br):
            d = math.hypot(bx - ax, by - ay)
            return math.atan2(by - ay, bx - ax) - math.pi / 2 + math.asin((br - ar) / d) * -1

        a = lean(px, py, pr, x, y, r)
        b = lean(x, y, r, nx, ny, nr)
        while b < a:
            b += TAU
        steps = max(4, int((b - a) * 9))
        for k in range(steps + 1):
            t = a + (b - a) * k / steps
            for ring, extra in zip(rings, (0, thick)):
                ring.append((x + (r + extra) * math.cos(t), y + (r + extra) * math.sin(t)))
    return plate(rings[1], z0, z1, [rings[0]], edge=min(thick, z1 - z0) * 0.18, steps=1)


# ---- cutting and joining -------------------------------------------------


def solid(mesh, others, how):
    it = bpy.data.objects.new("solid", mesh)
    bpy.context.scene.collection.objects.link(it)
    made = []
    for other in others:
        tool = bpy.data.objects.new("tool", other)
        bpy.context.scene.collection.objects.link(tool)
        made.append(tool)
        cut = it.modifiers.new("cut", "BOOLEAN")
        cut.operation = how
        cut.object = tool
        cut.solver = "MANIFOLD"
    graph = bpy.context.evaluated_depsgraph_get()
    result = bpy.data.meshes.new_from_object(it.evaluated_get(graph))
    for tool in (*made, it):
        bpy.data.objects.remove(tool)
    clean(result)
    return result


def clean(mesh):
    """Takes out the needless points that cutting leaves on straight edges."""
    bm = bmesh.new()
    bm.from_mesh(mesh)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.001)
    bmesh.ops.dissolve_limit(
        bm,
        angle_limit=math.radians(0.5),
        verts=bm.verts,
        edges=bm.edges,
    )
    bm.to_mesh(mesh)
    bm.free()


def cut(mesh, *others):
    return solid(mesh, others, "DIFFERENCE")


def join(mesh, *others):
    return solid(mesh, others, "UNION")


def merged(*meshes):
    """Several loose pieces in one mesh, without joining their skins."""
    bm = bmesh.new()
    for mesh in meshes:
        bm.from_mesh(mesh)
    out = bpy.data.meshes.new("merged")
    bm.to_mesh(out)
    bm.free()
    return out


def moved(mesh, x=0, y=0, z=0, turn=None, about="z"):
    if turn:
        mesh.transform(Matrix.Rotation(turn, 4, about.upper()))
    mesh.transform(Matrix.Translation((x, y, z)))
    return mesh


# ---- small things that are used often -------------------------------------


def screw(parent, x, y, z, r=1.7, up=1, look="screw", turn=0.4, high=0.9):
    """A pan head with a cross. `up` is 1 to the front and -1 to the back."""
    dome = [(0, 0)]
    dome = [(r, 0), (r, high * 0.35)]
    for i in range(1, 6):
        a = math.pi / 2 * i / 5
        dome.append((r * (0.62 + 0.38 * math.cos(a)), high * (0.35 + 0.65 * math.sin(a))))
    dome.append((0, high))
    head = turned([(0, 0), *dome], n=32)
    long, wide = r * 0.62, r * 0.17
    cross = [
        (-long, -wide), (-wide, -wide), (-wide, -long), (wide, -long), (wide, -wide),
        (long, -wide), (long, wide), (wide, wide), (wide, long), (-wide, long),
        (-wide, wide), (-long, wide),
    ]
    head = cut(head, prism(cross, high * 0.28, high + 1))
    head.transform(Matrix.Rotation(turn, 4, "Z"))
    if up < 0:
        head.transform(Matrix.Rotation(math.pi, 4, "X"))
    head.transform(Matrix.Translation((x, y, z)))
    return add(head, look, parent, bevel=r * 0.045, steps=1, angle=50, name="screw")


# ---- surfaces -------------------------------------------------------------


def tiles(it, along="x"):
    """Lays the fine textures on every side in true size, lines along x."""
    mesh = it.data
    layer = mesh.uv_layers.get("tile") or mesh.uv_layers.new(name="tile")
    at = world(it)
    # Far from the middle it begins anew, as the page keeps no large numbers.
    if len(mesh.vertices) and not mesh.get("round"):
        for k in range(3):
            line = [v.co[k] + at[k] for v in mesh.vertices]
            middle = (min(line) + max(line)) / 2
            if abs(middle) > TILE * 0.9:
                at[k] -= round(middle / TILE) * TILE
    # What was turned on a lathe has its lines round its middle.
    lathe = mesh.get("round")
    if lathe:
        cx, cy, wide = lathe[0], lathe[1], lathe[2]
    for face in mesh.polygons:
        n = face.normal
        if lathe:
            c = face.center + at
            first = math.atan2(c.y - cy, c.x - cx) if math.hypot(c.x - cx, c.y - cy) > 0.01 else 0
            for i in face.loop_indices:
                p = mesh.vertices[mesh.loops[i].vertex_index].co + at
                x, y = p.x - cx, p.y - cy
                turn = (math.atan2(y, x) - first + math.pi) % TAU - math.pi + first if math.hypot(x, y) > 0.01 else first
                layer.data[i].uv = (turn * wide / TILE, (math.hypot(x, y) + p.z) / TILE)
            continue
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for i in face.loop_indices:
            p = mesh.vertices[mesh.loops[i].vertex_index].co + at
            if az >= ax and az >= ay:
                u, v = p.x, p.y
            elif ay >= ax:
                u, v = p.x, p.z
            else:
                u, v = p.y, p.z
            if along == "y":
                u, v = v, u
            layer.data[i].uv = (u / TILE, v / TILE)


PRINTS = json.load(open(os.path.join(ROOT, "src/machine/prints.json")))


def printed(it, area, flip=False):
    """Lays a piece of the printed sheet on all sides that look that way."""
    mesh = it.data
    layer = mesh.uv_layers.get("atlas") or mesh.uv_layers.new(name="atlas")
    blank = PRINTS["blank"]
    p = PRINTS[area]
    (x0, y0, x1, y1), (u0, v0, u1, v1) = p["from"], p["to"]
    at = world(it)
    side = p["side"]
    for face in mesh.polygons:
        n = face.normal
        good = {"front": n.z, "back": -n.z, "right": n.x}[side] > 0.9
        spots = []
        for i in face.loop_indices:
            q = mesh.vertices[mesh.loops[i].vertex_index].co + at
            a, b = (q.x, -q.y) if side == "back" else (q.y, q.z) if side == "right" else (q.x, q.y)
            spots.append((i, (a - x0) / (x1 - x0), (b - y0) / (y1 - y0)))
        # A surface that only touches the print has none of it.
        good = good and all(-0.001 <= t <= 1.001 for _, u, v in spots for t in (u, v))
        for i, u, v in spots:
            if good:
                layer.data[i].uv = (u0 + (u1 - u0) * u, v0 + (v1 - v0) * v)
            elif not it.get("printed"):
                layer.data[i].uv = blank
    it["printed"] = True


def wrapped(it, cell):
    """The print of a battery runs once round it, its text towards the back."""
    mesh = it.data
    layer = mesh.uv_layers.get("atlas") or mesh.uv_layers.new(name="atlas")
    u0, v0, u1, v1 = PRINTS["cell"]["to"]
    at = world(it)
    ends = [[f(v.co[k] for v in mesh.vertices) for k in range(3)] for f in (min, max)]
    middle = (Vector(ends[0]) + Vector(ends[1])) / 2
    long = cell["long"]
    for face in mesh.polygons:
        c = face.center - middle
        first = math.atan2(c.y, -c.z)
        for i in face.loop_indices:
            p = mesh.vertices[mesh.loops[i].vertex_index].co - middle
            turn = (math.atan2(p.y, -p.z) - first + math.pi) % TAU - math.pi + first
            # Seen from the back the player is upside down.
            v = 0.5 - turn / TAU
            layer.data[i].uv = (u0 + (u1 - u0) * min(1, max(0, p.x / long + 0.5)), v0 + (v1 - v0) * v)
