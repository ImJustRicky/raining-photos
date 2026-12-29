"""Bakes how much of the room each spot of the works sees, straight from the
back. The page uses it for mirrors in deep corners, and for dust.
blender -b -P models/shade.py"""

import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *  # noqa: F403
import player

clear()
root = player.build()
for it in list(bpy.data.objects):
    if it.name == "cover" or it.name.startswith("screw.") and it.type == "EMPTY":
        for c in it.children_recursive:
            c.hide_render = True
mat = bpy.data.materials.new("shade")
mat.use_nodes = True
nodes, links = mat.node_tree.nodes, mat.node_tree.links
nodes.clear()
near = nodes.new("ShaderNodeAmbientOcclusion")
near.inputs["Distance"].default_value = 12
near.samples = 16
glow = nodes.new("ShaderNodeEmission")
out = nodes.new("ShaderNodeOutputMaterial")
links.new(near.outputs["AO"], glow.inputs["Strength"])
links.new(glow.outputs[0], out.inputs[0])
for it in bpy.data.objects:
    if it.type == "MESH":
        it.data.materials[0] = mat
scene = bpy.context.scene
eye = bpy.data.cameras.new("eye")
eye.type = "ORTHO"
eye.ortho_scale = 128
at = bpy.data.objects.new("eye", eye)
scene.collection.objects.link(at)
at.location = (0, 0, -200)
at.rotation_euler = (math.pi, 0, 0)
scene.camera = at
scene.render.engine = "CYCLES"
scene.cycles.samples = 64
scene.cycles.use_denoising = False
scene.view_settings.view_transform = "Raw"
r = scene.render
r.resolution_x, r.resolution_y, r.resolution_percentage = 768, 576, 100
r.image_settings.file_format = "PNG"
r.image_settings.color_mode = "RGB"


def seen(name):
    """The shade as a sheet of numbers, by way of a picture on disk."""
    r.filepath = os.path.join(bpy.app.tempdir, name + ".png")
    bpy.ops.render.render(write_still=True)
    it = bpy.data.images.load(r.filepath)
    it.colorspace_settings.name = "Non-Color"
    return np.array(it.pixels[:], np.float32).reshape(r.resolution_y, r.resolution_x, 4)


# Red: whatever is seen first. Green: the steel plate alone. What stands on
# it still takes its light, but doesn't hide it.
both = seen("all")
for it in bpy.data.objects:
    if it.type == "MESH" and it.name != "chassis":
        it.visible_camera = False
plate = seen("plate")
both[..., 1] = np.where(plate[..., 3] > 0, plate[..., 0], 1)
out = bpy.data.images.new("shade", r.resolution_x, r.resolution_y)
out.colorspace_settings.name = "Non-Color"
out.pixels[:] = both.ravel()
r.image_settings.file_format = "WEBP"
r.image_settings.quality = 90
out.filepath_raw = os.path.join(ROOT, "public/player/shade.webp")
out.file_format = "WEBP"
out.save()
