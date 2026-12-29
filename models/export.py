"""blender -b -P models/export.py : writes all models for the page."""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *  # noqa: F403
import glb
import phones
import player
import tape

OUT = os.path.join(ROOT, "public/player")


def save(name, build):
    clear()
    root = build()
    arm = bpy.data.objects.get("arm")
    if arm:
        # The page turns it, so it leaves here straight.
        arm.rotation_euler = (0, 0, 0)
    for it in bpy.data.objects:
        if it.type == "MESH":
            tiles(it)
    glb.write(os.path.join(OUT, name + ".glb"), root)


save("player", player.build)
save("tape", lambda: tape.build()[0])
save("tape-small", lambda: tape.build(False)[0])
save("phones", phones.build)
save("ends", phones.build_ends)
