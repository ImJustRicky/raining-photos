"""The oak rack for the tapes and its clear cases, as pictures for the page.
blender -b -P models/rack.py -- <folder for the raw pictures> [all | boards | cases] [samples]
Do `boards` and `cases`, then: node models/rack.mjs <folder>

A case is taken twice, with a white and with a black card in it. From those two
the page knows how much of any card is seen, and what the plastic adds. A third
picture without the case tells what shadow it throws on the wood."""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *  # noqa: F403
from looks import Nodes, develop, linear
import numpy as np

args = sys.argv[sys.argv.index("--") + 1 :]
OUT, TRY = args[0], "all" in args
CASES = "cases" in args
SAMPLES = next((int(a) for a in args[1:] if a.isdigit()), 160)
C = SIZE["cassette"]
WIDE, TALL = C["caseDepth"], C["caseWidth"]
DEEP = 46  # the rack is shallow: light still reaches its back
FINE = 8 if not CASES else 10  # points of the picture for a millimetre
TILT = math.radians(7)
BOARD, HEAD = 9, 17
ROW = TALL + HEAD + BOARD
BACK_ = 3  # so far a case stands behind the edge of its shelf
INNER = 420  # as wide as the rack ever gets, so no picture is stretched
LIGHT = 1.0
for name in ("oak", "oakUp", "oakSeen", "card", "other", "plastic", "frost"):
    LOOKS[name] = {}


def upright(mesh):
    """From (across, up, to the viewer) to the room's own axes."""
    mesh.transform(Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1))))
    return mesh


def slab(x0, y0, z0, x1, y1, z1):
    """A block by its corners: across, up, and towards the viewer."""
    return upright(prism(rect(x0, y0, x1, y1), z0, z1))


# ---- wood ----------------------------------------------------------------


def oak(name, grain, glow=0.0):
    """Oak through and through: rings round the heart of a tree, and pores
    along it. A cut across shows end grain without any picture of it."""
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    mat.use_nodes = True
    n = Nodes(mat.node_tree)
    chance = n("ObjectInfo").outputs["Random"]
    lot = n.math("MULTIPLY", chance, 700.0)
    at = n("SeparateXYZ", Vector=n("TexCoord").outputs["Object"]).outputs
    along, u, v = {"x": (at[0], at[1], at[2]), "z": (at[2], at[0], at[1]), "y": (at[1], at[0], at[2])}[grain]
    along = n.math("ADD", along, lot)

    def noise(a, b, c, detail=2.0, rough=0.5):
        place = n("CombineXYZ", i0=n.math("DIVIDE", along, a), i1=n.math("DIVIDE", u, b), i2=n.math("DIVIDE", v, c)).outputs[0]
        return n("TexNoise", Vector=place, Scale=1.0, Detail=detail, Roughness=rough).outputs[0]

    # The heart lies well outside the board and wanders a little.
    du = n.math("ADD", n.math("ADD", u, 46.0), n.math("MULTIPLY", noise(150, 60, 60), 15.0))
    dv = n.math("ADD", n.math("ADD", v, n.math("ADD", 40.0, n.math("MULTIPLY", chance, 50.0))), n.math("MULTIPLY", noise(110, 50, 50), 12.0))
    far = n("VectorMath", _operation="LENGTH", i0=n("CombineXYZ", i0=du, i1=dv).outputs[0]).outputs[1]
    far = n.math("ADD", far, n.math("MULTIPLY", noise(40, 5, 5, 3), 1.3))
    ring = n.math("FRACT", n.math("DIVIDE", far, 1.9))
    # Early wood is open and dark, then it grows dense.
    early = n("MapRange", _interpolation_type="SMOOTHSTEP", Value=ring, i1=0.62, i2=0.0).outputs[0]
    fibre = noise(22, 0.32, 0.32, 3, 0.6)
    pores = n("MapRange", _interpolation_type="SMOOTHSTEP", Value=noise(4.2, 0.2, 0.2, 1), i1=0.56, i2=0.66).outputs[0]
    pores = n.math("MULTIPLY", pores, n.math("ADD", 0.22, n.math("MULTIPLY", early, 0.78)))
    cloud = noise(120, 26, 26, 2)
    tone = n.math("ADD", n.math("MULTIPLY", early, 0.3), n.math("MULTIPLY", n.math("SUBTRACT", fibre, 0.5), 1.1))
    tone = n.math("ADD", tone, n.math("MULTIPLY", n.math("SUBTRACT", cloud, 0.5), 0.9))
    color = n("ValToRGB", Fac=n.math("ADD", tone, 0.2))
    ramp = color.color_ramp
    ramp.elements[0].color = (*linear("#d3b48a"), 1)
    ramp.elements[1].color = (*linear("#94704a"), 1)
    mid = ramp.elements.new(0.45)
    mid.color = (*linear("#b9946a"), 1)
    dark = n("Mix", _data_type="RGBA", i0=n.math("MULTIPLY", pores, 0.62))
    n.tree.links.new(color.outputs[0], dark.inputs[6])
    dark.inputs[7].default_value = (*linear("#55391f"), 1)
    high = n.math("SUBTRACT", n.math("MULTIPLY", fibre, 0.25), pores)
    bump = n("Bump", Strength=0.3, Distance=0.12, Height=high).outputs[0]
    # Cut across, wood drinks the oil and is darker.
    way = n("SeparateXYZ", Vector=n("TexCoord").outputs["Normal"]).outputs["XYZ".index(grain.upper())]
    cut_ = n("MapRange", _interpolation_type="SMOOTHSTEP", Value=n.math("ABSOLUTE", way), i1=0.6, i2=0.95).outputs[0]
    final = n("Mix", _data_type="RGBA", _blend_type="MULTIPLY", i0=cut_)
    n.tree.links.new(dark.outputs[2], final.inputs[6])
    final.inputs[7].default_value = (0.66, 0.58, 0.5, 1)
    bsdf = n("BsdfPrincipled", Roughness=n.math("ADD", 0.44, n.math("MULTIPLY", fibre, 0.2)), Normal=bump, IOR=1.4)
    bsdf.inputs["Specular IOR Level"].default_value = 0.14
    n.tree.links.new(final.outputs[2], bsdf.inputs["Base Color"])
    if glow:
        n.tree.links.new(final.outputs[2], bsdf.inputs["Emission Color"])
        bsdf.inputs["Emission Strength"].default_value = glow
    n("OutputMaterial", Surface=bsdf.outputs[0])


def rack(wide, rows=1):
    """The sides run through from foot to top, so their end grain shows there.
    The boards sit between them."""
    z0, z1 = -DEEP - 4, 0
    top = rows * ROW
    add(slab(-BOARD, -BOARD, z0, 0, top, z1), "oakUp", None, bevel=0.7, steps=3, name="board.left")
    add(slab(wide, -BOARD, z0, wide + BOARD, top, z1), "oakUp", None, bevel=0.7, steps=3, name="board.right")
    for i in range(rows + 1):
        y = i * ROW
        add(slab(0.05, y - BOARD, z0, wide - 0.05, y, z1 - 0.35), "oak", None, bevel=0.6, steps=3, name=f"board.{i}")
    add(slab(-1, -BOARD + 1, z0 - 1, wide + 1, top - 1, z0 + 4), "oak", None, name="behind")


# ---- the case ------------------------------------------------------------


def clear_look(name, haze):
    """Polystyrene: clear, a little milky where it is moulded thick."""
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    mat.use_nodes = True
    n = Nodes(mat.node_tree)
    glass = n("BsdfGlass", Color=(0.985, 0.99, 0.99, 1), Roughness=0.03, IOR=1.55)
    if haze:
        milk = n("MixShader", i0=0.45, i1=n("BsdfTranslucent", Color=(0.97, 0.98, 0.98, 1)).outputs[0], i2=n("BsdfDiffuse", Color=(0.95, 0.96, 0.96, 1)).outputs[0]).outputs[0]
        # Seen from the front one looks through it. Its sides and round edges
        # hold the light: that is what makes the edge of a clear case bright.
        front = n.math("ABSOLUTE", n("SeparateXYZ", Vector=n("NewGeometry").outputs["Normal"]).outputs[1])
        much = n("MapRange", _interpolation_type="SMOOTHSTEP", Value=front, i1=0.995, i2=0.75, i3=0.015, i4=haze).outputs[0]
        glass = n("MixShader", i0=much, i1=glass.outputs[0], i2=milk)
    ray = n("LightPath")
    # Its shadow is pale. Cycles would need ages to find the light through it.
    through = n("BsdfTransparent", Color=(0.93, 0.94, 0.94, 1))
    soft = n.math("MAXIMUM", ray.outputs["Is Shadow Ray"], ray.outputs["Is Diffuse Ray"])
    whole = n("MixShader", i0=soft, i1=glass.outputs[0], i2=through.outputs[0])
    # The way through a wall from edge to edge is long, and on it the plastic
    # scatters some light: a little for every millimetre, more near the top.
    inside = n("NewGeometry").outputs["Backfacing"]
    up = n("SeparateXYZ", Vector=n("NewGeometry").outputs["Position"]).outputs[2]
    lit = n("MapRange", Value=up, i1=0.0, i2=TALL, i3=0.75, i4=1.15).outputs[0]
    way = n.math("MAXIMUM", n.math("SUBTRACT", n.math("MINIMUM", ray.outputs["Ray Length"], 50.0), 3.0), 0.0)
    glow = n.math("MULTIPLY", n.math("MULTIPLY", inside, lit), n.math("MULTIPLY", way, 0.0095 * LIGHT))
    glow = n.math("MULTIPLY", glow, n.math("SUBTRACT", 1.0, soft))
    glow = n("Emission", Color=(0.95, 0.985, 1, 1), Strength=glow)
    n("OutputMaterial", Surface=n("AddShader", i0=whole.outputs[0], i1=glow.outputs[0]).outputs[0])


def flat(name, rgb):
    mat = bpy.data.materials.get(name) or bpy.data.materials.new(name)
    mat.use_nodes = True
    n = Nodes(mat.node_tree)
    n("OutputMaterial", Surface=n("BsdfDiffuse", Color=(*rgb, 1)).outputs[0])


CARD = 4.2  # the card ends so far from the ends of the case


def case(x, card="card", lean=0.0):
    """A hinged case, its spine to the front. The tray holds the spine, the
    lid lies on its right side and turns on two pins near the ends."""
    before = set(bpy.data.objects)
    a, b, f, r = x, x + WIDE, -BACK_, -DEEP
    wall, split = 1.1, b - 2.7
    # The tray: floor on the left, the spine in front, and two short ends.
    outer = prism(rect(a, 0, split, TALL, 0.5, 4), r, f)
    inner = prism(rect(a + wall, wall, split + 5, TALL - wall, 0.2, 3), r - 1, f - 1.2)
    add(upright(cut(outer, inner)), "plastic", None, bevel=0.42, steps=4, name="tray")
    # The lid: a wall on the right, and ears round both ends.
    lid = prism(rect(split + 0.16, 0, b, TALL, 0.5, 4), r, f)
    hollow = prism(rect(split - 5, wall, b - wall, TALL - wall, 0.2, 3), r - 1, f - 1.2)
    add(upright(cut(lid, hollow)), "plastic", None, bevel=0.42, steps=4, name="lid")
    for y0, y1, y in ((1.15, 3.5, 2.3), (TALL - 3.5, TALL - 1.15, TALL - 2.3)):
        # A rib across, and the pin the lid turns on.
        add(slab(a + 1.3, y0, f - 5.2, split - 0.4, y0 + 0.7, f - 1.4), "frost", None, bevel=0.15, name="rib")
        add(upright(prism(circle(a + WIDE * 0.5, y + 0.25, 1.25, 32), f - 7, f - 1.3)), "frost", None, bevel=0.2, name="pin")
    # Through its floor one sees the shelf it stands on. Looked at so flat, the
    # inside of the plastic would only mirror the dark behind the card, so this
    # strip has the light of the shelf in front of it.
    add(slab(a + wall + 0.1, wall + 0.02, r + 2, b - wall - 0.1, wall + 0.1, f - 1.4), "oakSeen", None, name="seen")
    # The folded card: round where it turns to the back, on both sides.
    x0, x1, q, z = a + wall + 0.15, b - wall - 0.15, 0.9, f - 1.3
    line = [(x0, r + 4)] + [(x0 + q - q * math.cos(t), z - q + q * math.sin(t)) for t in [math.pi / 2 * i / 6 for i in range(7)]]
    line += [(x1 - q + q * math.sin(t), z - q + q * math.cos(t)) for t in [math.pi / 2 * i / 6 for i in range(7)]] + [(x1, z - 14)]
    bm = bmesh.new()
    rows = [[bm.verts.new((px, y, pz)) for px, pz in line] for y in (CARD, TALL - CARD)]
    for i in range(len(line) - 1):
        bm.faces.new((rows[0][i], rows[0][i + 1], rows[1][i + 1], rows[1][i]))
    mesh = bpy.data.meshes.new("card")
    bm.to_mesh(mesh)
    bm.free()
    add(upright(mesh), card, None, name="paper")
    made = [it for it in bpy.data.objects if it not in before]
    for it in made:
        if lean:
            foot = Matrix.Translation((b if lean > 0 else a, 0, 0))
            it.matrix_world = foot @ Matrix.Rotation(lean, 4, "Y") @ foot.inverted()
    return made


# ---- light, camera -------------------------------------------------------


def lamp(name, at, to, size, power, only=False, color=(1, 1, 1)):
    """A soft box. With `only`, nothing but the plastic mirrors it."""
    data = bpy.data.lights.new(name, "AREA")
    data.shape, data.size, data.size_y = "RECTANGLE", *size
    data.energy, data.color = power * size[0] * size[1] * math.pi * LIGHT, color
    it = bpy.data.objects.new(name, data)
    bpy.context.scene.collection.objects.link(it)
    it.location = at
    it.rotation_euler = (Vector(to) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
    it.visible_camera = False
    if only:
        it.visible_diffuse = False
    return it


def room(wide, middle=60):
    scene = bpy.context.scene
    scene.world = bpy.data.worlds.new("room")
    scene.world.use_nodes = True
    n = Nodes(scene.world.node_tree)
    n("OutputWorld", Surface=n("Background", Color=(0.97, 0.985, 1, 1), Strength=0.55 * LIGHT).outputs[0])
    x = wide / 2
    # Daylight from the upper left. It is as long as the rack, so that every
    # place in it is lit alike.
    lamp("day", (x - 260, -620, 560), (x, 0, middle), (wide + 500, 260), 1.5, color=(1, 0.975, 0.94))
    # Two narrow ones far out at the sides: only round edges draw them.
    for side, power in ((-1, 46.0), (1, 30.0)):
        lamp("edge", (x + side * (wide / 2 + 560), -300, middle), (x, 0, middle), (120, 420), power, only=True)


def glint(x):
    """A small lamp in front of one case. Its front mirrors it, but only on the
    strip beside the card's writing, so that every name stays easy to read."""
    far = 400
    y = TALL * 0.72 - 2 * far * math.sin(TILT) * 0.5
    lamp("glint", (x + 15.1, -far, y), (x + 15.1, 0, y), (0.75, 46), 11.0, only=True)


def masked(made):
    """Only the outline of the case: white on black."""
    white, black = (bpy.data.materials.new(k) for k in ("white", "none"))
    for mat, v in ((white, 1.0), (black, 0.0)):
        mat.use_nodes = True
        n = Nodes(mat.node_tree)
        n("OutputMaterial", Surface=n("Emission", Color=(v, v, v, 1)).outputs[0])
    for it in bpy.data.objects:
        if it.type == "MESH":
            it.data.materials.clear()
            it.data.materials.append(white if it in made else black)


def view(x0, y0, x1, y1):
    """Straight from the front, a little from above: a cut-out in millimetres."""
    scene = bpy.context.scene
    data = bpy.data.cameras.new("camera")
    it = bpy.data.objects.new("camera", data)
    scene.collection.objects.link(it)
    data.type = "ORTHO"
    wide, high = x1 - x0, y1 - y0
    data.ortho_scale = max(wide, high)
    data.clip_end = 5000
    it.rotation_euler = (math.pi / 2 - TILT, 0, 0)
    look = Vector((0, math.cos(TILT), -math.sin(TILT)))
    up = Vector((0, math.sin(TILT), math.cos(TILT)))
    it.location = Vector(((x0 + x1) / 2, 0, 0)) + up * ((y0 + y1) / 2) - look * 900
    scene.camera = it
    r = scene.render
    r.resolution_x, r.resolution_y, r.resolution_percentage = round(wide * FINE), round(high * FINE), 100


def take(name, light=1.08):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = "METAL"
    prefs.get_devices()
    for d in prefs.devices:
        d.use = d.type == "METAL"
    c = scene.cycles
    c.device, c.samples, c.use_denoising = "GPU", SAMPLES, True
    c.max_bounces = c.transmission_bounces = c.transparent_max_bounces = 24
    c.sample_clamp_indirect = 8
    r = scene.render
    r.film_transparent = False
    scene.view_settings.view_transform = "Raw"
    r.image_settings.file_format = "OPEN_EXR"
    r.image_settings.color_mode = "RGB"
    r.image_settings.color_depth = "16"
    r.filepath = os.path.join(OUT, name + ".exr")
    bpy.ops.render.render(write_still=True)
    develop(r.filepath, os.path.join(OUT, name + ".png"), light)


def looks_():
    oak("oak", "x")
    oak("oakUp", "z")
    oak("oakSeen", "x", 0.52 * LIGHT)
    clear_look("plastic", 0.3)
    clear_look("frost", 0.5)


if __name__ == "__main__":
    if TRY:
        clear()
        colors = ("#e8553a", "#e8553a", "#f4a3c4", "#f5b92e", "#6f3a68", "#3c5cd0")
        x = 3.0
        rack(125)
        for i, c in enumerate(colors):
            LOOKS[f"c{i}"] = {}
            lean = {3: -0.034}.get(i, 0)
            case(x, f"c{i}", lean)
            flat(f"c{i}", linear("#f4efe2") if i % 2 else linear(c))
            x += WIDE + (5.0 if i == 2 else 1.4)
        room(125)
        looks_()
        view(-BOARD - 1, -BOARD - 1, 125 + BOARD + 1, ROW + 8)
        take("all")

    if "boards" in args:
        clear()
        rack(INNER, 3)
        room(INNER, ROW * 1.5)
        looks_()
        view(-BOARD, -BOARD, INNER + BOARD, 3 * ROW + 7)
        take("boards")
    if CASES:
        # Three places in the rack, so that no two neighbours look the same.
        for i, x in enumerate((40.0, 96.5, 151.0)):
            for name in ("white", "black", "alone", "empty", "mask"):
                clear()
                rack(210)
                if name in ("white", "black"):
                    case(x - WIDE - 1.4, "other")
                    case(x + WIDE + 1.4, "other")
                made = [] if name == "empty" else case(x)
                room(210)
                # Light from below as well, off the table the rack stands on.
                lamp("table", (x, -420, -140), (x, 0, 20), (420, 160), 1.5)
                if name in ("white", "black"):
                    glint(x)
                looks_()
                flat("card", (0.0,) * 3 if name == "black" else (0.86,) * 3)
                flat("other", (0.5, 0.47, 0.42))
                view(x - 20, -4, x + WIDE + 20, 116)
                if name == "mask":
                    masked(made)
                take(f"{i}-{name}")
