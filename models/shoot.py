"""Pictures with a path tracer: the target that the page is measured by.
blender -b -P models/shoot.py -- <front|back|open|close> out.png [samples] [width]"""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *  # noqa: F403
from looks import camera, paint, shoot, studio
import looks
import phones
import player
import tape

args = sys.argv[sys.argv.index("--") + 1 :]
view, out = args[0], args[1]
samples = int(args[2]) if len(args) > 2 else 64
width = int(args[3]) if len(args) > 3 else 1440
clear()
root = player.build()
scene = bpy.context.scene
label = os.path.join(ROOT, "models/label.png")
if os.path.exists(label):
    bpy.data.images.load(label).name = "label"
by = lambda name: bpy.data.objects[name]


def lay(piece, at=(0, 0, 0), turn=(0, 0, 0), parent=None):
    if parent:
        piece.parent = parent
    piece.location, piece.rotation_euler = at, turn


# A cassette in the holder, a third of it played.
cassette, *reels = tape.build()
tape.fill(reels, 0.3)
C = SIZE["cassette"]
hinge = SIZE["lid"]["hinge"]
lay(cassette, (0, C["y"] - hinge["y"], C["z"] - hinge["z"]), parent=by("lid"))
for (it, _), a in zip(reels, (0.35, 0.9)):
    it.rotation_euler.z = a
if view.startswith("back"):
    cassette.location.z += 0
head = phones.build()
ends = phones.build_ends()
P = SIZE["phones"]
back = view.startswith("back")
FOOT = SIZE["body"]["feet"]
lay(root, (0, 0, SIZE["body"]["depth"] if back else FOOT), (math.pi, 0, 0) if back else (0, 0, 0))
MID = (SIZE["body"]["high"] + SIZE["keys"]["low"]) / 2
root.location.y = MID if back else -MID
POSE = json.load(open(os.path.join(ROOT, "models/pose.json")))
pose = POSE["phones"]
head.rotation_mode = "ZYX"
lay(head, pose["at"], (math.radians(-4.2), 0, pose["turn"]))
for i, side in enumerate((-1, 1)):
    by(f"cup.{i}").rotation_euler = (0, side * pose["cups"][i], 0)
lay(by("plug"), POSE["plug"])
lines = [[Vector(p) for p in line] for line in POSE["cord"]]
way = lines[1][2] - lines[0][-3]
knot = lines[0][-1].copy()
knot.z = max(2.9, knot.z)
lay(by("split"), knot, (0, 0, math.atan2(way.y, way.x)))
R = P["cord"]
cords = [tube(curved(line, 4), R * (0.82 if i else 1), 10) for i, line in enumerate(lines)]
for mesh in cords:
    add(mesh, "cord", None, name="cord")
if back:
    for it in (head, ends):
        for c in it.children_recursive:
            c.hide_render = True
    for o in bpy.data.objects:
        if o.name.startswith("cord"):
            o.hide_render = True
    if view != "backShut":
        for o in list(bpy.data.objects):
            if o.name == "cover" or o.name.startswith("screw.") and o.type == "EMPTY":
                for c in o.children_recursive:
                    c.hide_render = True
for it in list(bpy.data.objects):
    if it.type == "MESH":
        tiles(it)
studio(scene)
looks.BACK["it"] = back
paint()
shots = {
    "front": ((20, -330, 390), (0, -4, 8), 80),
    "set": ((40, -520, 470), (52, -14, 6), 62),
    "low": ((-190, -300, 190), (4, -6, 10), 85),
    "close": ((70, -190, 150), (22, -24, 22), 85),
    "back": ((-30, -300, 430), (0, 2, 8), 85),
    "backShut": ((-30, -300, 430), (0, 2, 8), 85),
    "backClose": ((60, -130, 190), (6, 10, 14), 85),
}
at, to, lens = shots[view]
camera(scene, at, to, lens, 11)
shoot(out, width, width * 5 // 8, samples)
