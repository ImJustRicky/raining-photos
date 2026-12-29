"""Turns looks.json into Blender materials, and studio.json into lights."""

import json

import numpy as np
from kit import *  # noqa: F403

STUDIO = json.load(open(os.path.join(ROOT, "src/machine/studio.json")))
FILES = os.path.join(ROOT, "public/player")


def linear(hex_):
    rgb = [int(hex_[i : i + 2], 16) / 255 for i in (1, 3, 5)]
    return [c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4 for c in rgb]


def picture(name, data=True, ending="webp"):
    key = f"{name}.{ending}"
    image = bpy.data.images.get(key) or bpy.data.images.load(os.path.join(FILES, key))
    if data:
        image.colorspace_settings.name = "Non-Color"
    return image


class Nodes:
    def __init__(self, tree):
        self.tree = tree
        tree.nodes.clear()

    def __call__(self, kind, **inputs):
        it = self.tree.nodes.new("ShaderNode" + kind)
        for name, value in inputs.items():
            if name.startswith("_"):
                setattr(it, name[1:], value)
                continue
            socket = it.inputs[int(name[1:])] if name[0] == "i" and name[1:].isdigit() else it.inputs[name.replace("__", " ")]
            if isinstance(value, bpy.types.NodeSocket):
                self.tree.links.new(value, socket)
            else:
                socket.default_value = value
        return it

    def math(self, op, a, b=0.0):
        return self("Math", _operation=op, i0=a, i1=b).outputs[0]


def paint():
    """Fills every material that is in use."""
    for mat in bpy.data.materials:
        look = LOOKS.get(mat.name)
        if look:
            fill(mat, look)


def fill(mat, look):
    mat.use_nodes = True
    n = Nodes(mat.node_tree)
    tile = n("UVMap", _uv_map="tile").outputs[0]
    color = (*linear(look["color"]), 1)
    rough = look["rough"]
    bsdf = n("BsdfPrincipled")
    n("OutputMaterial", Surface=bsdf.outputs[0])
    link = mat.node_tree.links.new
    set_ = lambda name, v: setattr(bsdf.inputs[name], "default_value", v)
    set_("Metallic", look.get("metal", 0))
    set_("IOR", 1.46)
    if look.get("soft"):
        set_("Subsurface Weight", look["soft"])
        set_("Subsurface Radius", (1.6, 1.2, 0.9))
        set_("Subsurface Scale", 1.0)
    if look.get("coat"):
        set_("Coat Weight", look["coat"])
        set_("Coat Roughness", 0.12)
    if look.get("stretch"):
        set_("Anisotropic", look["stretch"])
        link(n("Tangent", _direction_type="UV_MAP", _uv_map="tile").outputs[0], bsdf.inputs["Tangent"])
    worn = look.get("worn", 0)
    wide = n("Mapping", Vector=tile, Scale=(0.83, 0.83, 0.83), Location=(0.13, 0.37, 0)).outputs[0]
    marks = n("SeparateColor", Color=n("TexImage", _image=picture("marks"), Vector=wide).outputs[0])
    grease, scratch, dust = marks.outputs[:3]
    value = n.math("ADD", rough, n.math("MULTIPLY", n.math("SUBTRACT", grease, 0.42), 0.34 * worn))
    normal = None
    if look.get("fine"):
        often = n("Mapping", Vector=tile, Scale=(look.get("size", 1),) * 3).outputs[0]
        fine = n("TexImage", _image=picture(look["fine"]), Vector=often)
        normal = n("NormalMap", _uv_map="tile", Strength=look["bump"], Color=flat_blue(n, fine.outputs[0])).outputs[0]
        height = n("SeparateColor", Color=fine.outputs[0]).outputs[2]
        value = n.math("ADD", value, n.math("MULTIPLY", n.math("SUBTRACT", height, 0.5), 0.16))
        link(normal, bsdf.inputs["Normal"])
    # Scratches catch the light on metal, and on plastic they look pale.
    base = n("Mix", _data_type="RGBA", i0=n.math("MULTIPLY", scratch, (0.2 if look.get("metal", 0) else 0.13) * worn))
    base.inputs[6].default_value = color
    metal = look.get("metal", 0)
    base.inputs[7].default_value = (0.95, 0.95, 0.95, 1) if metal else (0.5, 0.5, 0.5, 1)
    specks = n("Mix", _data_type="RGBA", i0=n.math("MULTIPLY", dust, 0.1 * worn))
    link(base.outputs[2], specks.inputs[6])
    specks.inputs[7].default_value = (0.55, 0.53, 0.5, 1)
    # Edges that hands reach are rubbed. An edge is where the surface looks
    # along none of the three axes, and that is so in the page as well.
    ways = n("SeparateXYZ", Vector=n("TexCoord").outputs["Normal"]).outputs
    straight = n.math("MAXIMUM", n.math("ABSOLUTE", ways[0]), n.math("MAXIMUM", n.math("ABSOLUTE", ways[1]), n.math("ABSOLUTE", ways[2])))
    if look.get("edge"):
        round_ = n("MapRange", _interpolation_type="SMOOTHSTEP", Value=straight, i1=0.985, i2=0.8).outputs[0]
        uneven = n("MapRange", _interpolation_type="SMOOTHSTEP", Value=grease, i1=0.3, i2=0.5).outputs[0]
        rub = n("Mix", _data_type="RGBA", i0=n.math("MULTIPLY", n.math("MULTIPLY", round_, uneven), look["edge"]))
        link(specks.outputs[2], rub.inputs[6])
        rub.inputs[7].default_value = (0.86, 0.85, 0.83, 1) if metal else (0.3, 0.3, 0.3, 1)
        specks = rub
    # Dust gathers in the corners of what looks up.
    if look.get("dust") and BACK["it"]:
        near = n("AmbientOcclusion", _samples=8, Distance=5.0).outputs["AO"]
        up = n("SeparateXYZ", Vector=n("NewGeometry").outputs["Normal"]).outputs[2]
        lies = n.math("MULTIPLY", n("MapRange", Value=near, i1=0.75, i2=0.25).outputs[0], n.math("MAXIMUM", up, 0.0))
        fluff = n("MapRange", Value=grease, i1=0.25, i2=0.5).outputs[0]
        amount = n.math("MULTIPLY", n.math("MULTIPLY", lies, fluff), look["dust"])
        grey = n("Mix", _data_type="RGBA", i0=amount)
        link(specks.outputs[2], grey.inputs[6])
        grey.inputs[7].default_value = (0.36, 0.33, 0.28, 1)
        specks = grey
    top = specks.outputs[2]
    if mat.name in PRINTED:
        at = n("UVMap", _uv_map="atlas").outputs[0]
        ink = n("TexImage", _image=(bpy.data.images.get("label") if mat.name == "label" else None) or picture("prints", False), _extension="EXTEND", Vector=at)
        over = n("Mix", _data_type="RGBA", i0=ink.outputs[1])
        link(top, over.inputs[6])
        link(ink.outputs[0], over.inputs[7])
        top = over.outputs[2]
        # Ink on metal is no metal any more.
        link(n.math("MULTIPLY", n.math("SUBTRACT", 1.0, ink.outputs[1]), look.get("metal", 0)), bsdf.inputs["Metallic"])
    link(top, bsdf.inputs["Base Color"])
    link(n.math("MINIMUM", n.math("MAXIMUM", value, 0.03), 1.0), bsdf.inputs["Roughness"])
    if look.get("through"):
        # Thin plastic: light that falls on its back comes through, warmer.
        thin = n("BsdfTranslucent", Color=(*linear(look["through"]), 1))
        both = n("MixShader", i0=0.26, i1=bsdf.outputs[0], i2=thin.outputs[0])
        link(both.outputs[0], mat.node_tree.nodes["Material Output"].inputs[0])
    if look.get("glass"):
        set_("Transmission Weight", 1.0)
        set_("IOR", 1.47)
        clear = n.math("ADD", look["rough"], n.math("ADD", n.math("MULTIPLY", grease, 0.05), n.math("MULTIPLY", scratch, 0.25)))
        link(clear, bsdf.inputs["Roughness"])
        through = n("BsdfTransparent", Color=color if look["glass"] < 1 else (0.94, 0.95, 0.95, 1))
        ray = n("LightPath")
        mix = n("MixShader", i0=ray.outputs["Is Shadow Ray"], i1=bsdf.outputs[0], i2=through.outputs[0])
        link(mix.outputs[0], mat.node_tree.nodes["Material Output"].inputs[0])


def flat_blue(n, color):
    parts = n("SeparateColor", Color=color)
    return n("CombineColor", i0=parts.outputs[0], i1=parts.outputs[1], i2=1.0).outputs[0]


BACK = {"it": False}
PRINTED = ("alu", "frame", "cellWrap", "board", "paper", "label")
FIELD = 3000


def field(n=96):
    """How bright the floor must be in each place to look equally white."""
    axis = (np.arange(n) + 0.5) / n * FIELD - FIELD / 2
    x, y = np.meshgrid(axis, axis)
    w = STUDIO["world"]
    ups = (np.arange(400) + 0.5) / 400
    t = np.clip(ups / 0.9, 0, 1)
    sky = w["side"] + (w["top"] - w["side"]) * t * t * (3 - 2 * t)
    sky = sky + w["band"] * 0.55 * np.exp(-(((ups - w["at"]) / w["wide"]) ** 2))
    sum_ = np.full((n, n), 2 * math.pi * float((sky * ups).mean()))
    for it in STUDIO["lights"]:
        at, way = Vector(it["at"]), (Vector(it["to"]) - Vector(it["at"])).normalized()
        turn = way.to_track_quat("-Z", "Y").to_matrix()
        a, b = turn @ Vector((1, 0, 0)), turn @ Vector((0, 1, 0))
        k = 14
        for i in range(k):
            for j in range(k):
                u, v = (i + 0.5) / k - 0.5, (j + 0.5) / k - 0.5
                q = at + a * u * it["size"][0] + b * v * it["size"][1]
                s = min(1, max(0, (math.hypot(u, v) - 0.12) / 0.5))
                power = it["power"] * (1 - it["fade"] * s * s * (3 - 2 * s))
                dx, dy, dz = x - q.x, y - q.y, -q.z
                d2 = dx * dx + dy * dy + dz * dz
                out = np.maximum(0, (dx * way.x + dy * way.y + dz * way.z) / np.sqrt(d2))
                area = it["size"][0] * it["size"][1] / k / k
                # The lamp hides a piece of the pale room behind it.
                sum_ += (power - 0.4) * area * out * q.z / np.sqrt(d2) / d2
    gain = STUDIO["white"] * math.pi / sum_
    image = bpy.data.images.new("field", n, n, float_buffer=True)
    image.colorspace_settings.name = "Non-Color"
    px = np.ones((n, n, 4), np.float32)
    px[..., :3] = gain[..., None]
    image.pixels.foreach_set(px.ravel())
    image.pack()
    return image


def studio(scene):
    """An endless white floor, a pale room and soft boxes with a fall-off."""
    world_ = bpy.data.worlds.new("room")
    scene.world = world_
    world_.use_nodes = True
    n = Nodes(world_.node_tree)
    # Page: x, y up, z to the camera. Here: x, z up, -y to the camera.
    ways = n("SeparateXYZ", Vector=n("TexCoord").outputs["Generated"]).outputs
    x, z, up = ways[0], n.math("MULTIPLY", ways[1], -1.0), ways[2]
    w = STUDIO["world"]
    ramp = n("MapRange", _interpolation_type="SMOOTHSTEP", Value=up, i1=0.0, i2=0.9, i3=w["side"], i4=w["top"])
    far = n.math("DIVIDE", n.math("SUBTRACT", up, w["at"]), w["wide"])
    band = n.math("EXPONENT", n.math("MULTIPLY", n.math("MULTIPLY", far, far), -1.0))
    xx, zz, xz = n.math("MULTIPLY", x, x), n.math("MULTIPLY", z, z), n.math("MULTIPLY", x, z)
    flat = n.math("MAXIMUM", n.math("ADD", xx, zz), 1e-4)
    turn = n.math("ADD", n.math("MULTIPLY", n.math("SUBTRACT", xx, zz), math.cos(w["turn"])), n.math("MULTIPLY", xz, 2 * math.sin(w["turn"])))
    share = n.math("ADD", n.math("MULTIPLY", n.math("DIVIDE", turn, flat), 0.45), 0.55)
    glow = n.math("ADD", ramp.outputs[0], n.math("MULTIPLY", n.math("MULTIPLY", band, share), w["band"]))
    n("OutputWorld", Surface=n("Background", Color=(1, 1, 1, 1), Strength=glow).outputs[0])

    size = 6000
    ground = bpy.data.objects.new("floor", box(-size, -size, -5, size, size, 0))
    scene.collection.objects.link(ground)
    mat = bpy.data.materials.new("ground")
    mat.use_nodes = True
    n = Nodes(mat.node_tree)
    g = STUDIO["floor"]
    # Lit from below in the studio, so the camera sees a floor that is white
    # all over. The things on it only see its own soft light.
    place = n("Mapping", Vector=n("NewGeometry").outputs["Position"], Scale=(1 / FIELD, 1 / FIELD, 1), Location=(0.5, 0.5, 0)).outputs[0]
    lift = n("TexImage", _image=field(), _extension="EXTEND", Vector=place).outputs[0]
    color = n("Mix", _data_type="RGBA", i0=n("LightPath").outputs["Is Camera Ray"])
    # A pool of light: away from its middle the table is darker.
    pool = STUDIO["pool"]
    far = n("VectorMath", _operation="LENGTH", i0=n("NewGeometry").outputs["Position"]).outputs[1]
    fall = n.math("EXPONENT", n.math("MULTIPLY", n.math("POWER", n.math("DIVIDE", far, pool["wide"]), 2.0), -1.0))
    bright = n.math("ADD", pool["dark"], n.math("MULTIPLY", fall, pool["bright"] - pool["dark"]))
    lit = n.math("MULTIPLY", g, bright)
    n.tree.links.new(n("CombineColor", i0=lit, i1=lit, i2=lit).outputs[0], color.inputs[6])
    n.tree.links.new(lift, color.inputs[7])
    n("OutputMaterial", Surface=n("BsdfDiffuse", Color=color.outputs[2]).outputs[0])
    ground.data.materials.append(mat)

    for it in STUDIO["lights"]:
        w_, h = it["size"]
        mesh = bpy.data.meshes.new(it["name"])
        mesh.from_pydata([(-w_ / 2, -h / 2, 0), (w_ / 2, -h / 2, 0), (w_ / 2, h / 2, 0), (-w_ / 2, h / 2, 0)], [], [(0, 1, 2, 3)])
        uv = mesh.uv_layers.new(name="UVMap")
        for i, p in enumerate(((0, 0), (1, 0), (1, 1), (0, 1))):
            uv.data[i].uv = p
        lamp = bpy.data.objects.new("light." + it["name"], mesh)
        scene.collection.objects.link(lamp)
        lamp.location = it["at"]
        way = Vector(it["to"]) - Vector(it["at"])
        lamp.rotation_euler = way.to_track_quat("-Z", "Y").to_euler()
        lamp.visible_camera = False
        mat = bpy.data.materials.new("light." + it["name"])
        mat.use_nodes = True
        n = Nodes(mat.node_tree)
        at = n("VectorMath", _operation="SUBTRACT", i0=n("UVMap").outputs[0], i1=(0.5, 0.5, 0)).outputs[0]
        far = n("VectorMath", _operation="LENGTH", i0=at).outputs[1]
        soft = n("MapRange", _interpolation_type="SMOOTHSTEP", Value=far, i1=0.12, i2=0.62, i3=1.0, i4=1 - it["fade"]).outputs[0]
        front = n.math("SUBTRACT", 1.0, n("NewGeometry").outputs["Backfacing"])
        n("OutputMaterial", Surface=n("Emission", Color=(*linear(it["color"]), 1), Strength=n.math("MULTIPLY", n.math("MULTIPLY", soft, front), it["power"])).outputs[0])
        # The plane looks along +z, so its bright side has to be turned round.
        mesh.flip_normals()
        mesh.materials.append(mat)


def camera(scene, at, to, lens=70, stop=None):
    data = bpy.data.cameras.new("camera")
    it = bpy.data.objects.new("camera", data)
    scene.collection.objects.link(it)
    it.location = at
    it.rotation_euler = (Vector(to) - Vector(at)).to_track_quat("-Z", "Y").to_euler()
    data.lens = lens
    data.clip_end = 20000
    if stop:
        data.dof.use_dof = True
        data.dof.focus_distance = (Vector(to) - Vector(at)).length
        data.dof.aperture_fstop = stop
    scene.camera = it
    return it


def shoot(path, width=1440, height=900, samples=96):
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    prefs.compute_device_type = "METAL"
    prefs.get_devices()
    for d in prefs.devices:
        d.use = d.type == "METAL"
    c = scene.cycles
    c.device = "GPU"
    c.samples = samples
    c.use_denoising = True
    c.max_bounces = 10
    c.transmission_bounces = 10
    c.transparent_max_bounces = 12
    c.sample_clamp_indirect = 6
    r = scene.render
    r.resolution_x, r.resolution_y, r.resolution_percentage = width, height, 100
    r.film_transparent = False
    scene.view_settings.view_transform = "Raw"
    r.image_settings.file_format = "OPEN_EXR"
    r.image_settings.color_depth = "16"
    raw = path.rsplit(".", 1)[0] + ".exr"
    r.filepath = raw
    bpy.ops.render.render(write_still=True)
    develop(raw, path)


def develop(raw, path, light=None):
    """The same film as in the page: exposure, then the filmic curve."""
    light = light or STUDIO.get("exposure", 1.0)
    image = bpy.data.images.load(raw, check_existing=False)
    image.colorspace_settings.name = "Non-Color"
    w, h = image.size
    px = np.empty(w * h * 4, np.float32)
    image.pixels.foreach_get(px)
    px = px.reshape(h, w, 4)
    a = np.array([[0.59719, 0.35458, 0.04823], [0.076, 0.90834, 0.01566], [0.0284, 0.13383, 0.83777]])
    b = np.array([[1.60475, -0.53108, -0.07367], [-0.10208, 1.10813, -0.00605], [-0.00327, -0.07276, 1.07602]])

    def film(v):
        v = v * light / 0.6 @ a.T
        v = (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.432951) + 0.238081)
        return v @ b.T

    # The white of the floor is the white of the page.
    v = np.clip(film(px[..., :3]) / film(np.full(3, STUDIO["white"])), 0, 1)
    v = np.where(v <= 0.0031308, v * 12.92, 1.055 * v ** (1 / 2.4) - 0.055)
    out = bpy.data.images.new("film", w, h, alpha=False)
    out.colorspace_settings.name = "Non-Color"
    px[..., :3] = v
    px[..., 3] = 1
    out.pixels.foreach_set(px.ravel().astype(np.float32))
    out.filepath_raw = path
    out.file_format = "PNG"
    out.save()
    mid = px[int(h * 0.05), int(w * 0.5), :3]
    print("floor far", mid, "near", px[int(h * 0.9), int(w * 0.5), :3])
