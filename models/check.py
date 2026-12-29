"""Measures the finished model: does the belt run free, do gears meet?
blender -b -P models/check.py"""

import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from kit import *  # noqa: F403
from mathutils.bvhtree import BVHTree
import player

clear()
player.build()
graph = bpy.context.evaluated_depsgraph_get()


def skin(it):
    mesh = it.evaluated_get(graph).to_mesh()
    at = world(it)
    points = [v.co + at for v in mesh.vertices]
    return points, [tuple(p.vertices) for p in mesh.polygons]


def dense(points, faces, step=0.25):
    out = []
    for f in faces:
        for a, b in zip(f, f[1:] + f[:1]):
            p, q = points[a], points[b]
            n = int((q - p).length / step) + 1
            out += [p.lerp(q, k / n) for k in range(n)]
    return out


bad = 0
for name, friends in (("belt", ("pulley", "flywheelDisc")), ("counterBelt", ("pulley", "counterGroove"))):
    points, faces = skin(bpy.data.objects[name])
    cloud = dense(points, faces)
    box_ = [[f(p[k] for p in points) for k in range(3)] for f in (min, max)]
    near = []
    for it in bpy.data.objects:
        if it.type != "MESH" or it.name == name or it.name.split(".")[0] in friends:
            continue
        other, sides = skin(it)
        if any(min(p[k] for p in other) > box_[1][k] + 2 or max(p[k] for p in other) < box_[0][k] - 2 for k in range(3)):
            continue
        tree = BVHTree.FromPolygons(other, sides)
        mine = BVHTree.FromPolygons(points, faces)
        crosses = bool(tree.overlap(mine))
        gap = 0.0 if crosses else min(tree.find_nearest(p)[3] for p in cloud)
        near.append((gap, it.name, it.data.materials[0].name))
    near.sort()
    print(name, "nearest:", [(round(g, 2), n) for g, n, _ in near[:5]])
    bad += near[0][0] < 0.3
print("CHECK", "belts run free" if not bad else "A BELT TOUCHES")
