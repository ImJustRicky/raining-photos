"""Writes compact models: small whole numbers instead of long ones, and one
mesh for each material of each moving part."""

import json
import struct

import numpy as np
from kit import *  # noqa: F403


def corners(it, graph, home):
    """All corners of its triangles: place, normal and both ways to lay a map."""
    ev = it.evaluated_get(graph)
    mesh = ev.to_mesh()
    mesh.calc_loop_triangles()
    n = len(mesh.loop_triangles)
    loops = np.empty(n * 3, np.int32)
    mesh.loop_triangles.foreach_get("loops", loops)
    verts = np.empty(n * 3, np.int32)
    mesh.loop_triangles.foreach_get("vertices", verts)
    co = np.empty(len(mesh.vertices) * 3, np.float32)
    mesh.vertices.foreach_get("co", co)
    normals = np.empty(len(mesh.loops) * 3, np.float32)
    mesh.corner_normals.foreach_get("vector", normals)
    out = [co.reshape(-1, 3)[verts] + np.array(world(it) - home, np.float32), normals.reshape(-1, 3)[loops]]
    for name in ("tile", "atlas"):
        layer = mesh.uv_layers.get(name)
        uv = np.zeros(len(mesh.loops) * 2, np.float32)
        if layer:
            layer.uv.foreach_get("vector", uv)
        out.append(uv.reshape(-1, 2)[loops])
    ev.to_mesh_clear()
    return np.concatenate(out, 1)


def write(path, root):
    graph = bpy.context.evaluated_depsgraph_get()
    nodes, meshes, looks, views, accessors = [], [], [], [], []
    blob = bytearray()

    def put(array, target):
        while len(blob) % 4:
            blob.append(0)
        views.append({"buffer": 0, "byteOffset": len(blob), "byteLength": array.nbytes, "target": target})
        blob.extend(array.tobytes())
        return len(views) - 1

    def accessor(view, kind, count, type_, **more):
        accessors.append({"bufferView": view, "componentType": kind, "count": count, "type": type_, **more})
        return len(accessors) - 1

    def visit(it, home):
        at = world(it)
        entry = {"name": it.name.replace(".", "_"), "translation": [round(v, 5) for v in at - home]}
        index = len(nodes)
        nodes.append(entry)
        kids = []
        groups = {}
        for child in it.children:
            if child.type == "MESH":
                groups.setdefault(child.data.materials[0].name, []).append(child)
            elif child.type == "EMPTY":
                kids.append(visit(child, at))
        for look, parts in groups.items():
            data = np.concatenate([corners(p, graph, at) for p in parts])
            p = data[:, :3]
            low, high = p.min(0), p.max(0)
            middle, half = (low + high) / 2, max((high - low).max() / 2, 1e-3)
            place = np.round((p - middle) / half * 32767).astype(np.int16)
            normal = np.round(data[:, 3:6] * 127).astype(np.int8)
            tile = np.round(np.clip(data[:, 6:8], -1, 1) * 32767).astype(np.int16)
            atlas = np.round(np.clip(data[:, 8:10], 0, 1) * 65535).astype(np.uint16)
            rows = np.zeros(len(p), np.dtype([("p", "<i2", 4), ("n", "i1", 4), ("t", "<i2", 2), ("a", "<u2", 2)]))
            rows["p"][:, :3], rows["n"][:, :3], rows["t"], rows["a"] = place, normal, tile, atlas
            only, back = np.unique(rows, return_inverse=True)
            tri = back.reshape(-1, 3)
            tri = tri[(tri[:, 0] != tri[:, 1]) & (tri[:, 1] != tri[:, 2]) & (tri[:, 0] != tri[:, 2])]
            order = tri.ravel()
            # Points in the order of their use are read quicker.
            first = np.full(len(only), -1, np.int64)
            seen, where = np.unique(order, return_index=True)
            first[seen[np.argsort(where)]] = np.arange(len(seen))
            only = only[seen[np.argsort(where)]]
            order = first[order]
            wide = len(only) > 65535
            view = put(only, 34962)
            views[view]["byteStride"] = 20
            count = len(only)
            if look not in looks:
                looks.append(look)
            got = {
                "POSITION": accessor(view, 5122, count, "VEC3", normalized=True, min=only["p"][:, :3].min(0).tolist(), max=only["p"][:, :3].max(0).tolist()),
                "NORMAL": accessor(view, 5120, count, "VEC3", normalized=True, byteOffset=8),
                "TEXCOORD_0": accessor(view, 5122, count, "VEC2", normalized=True, byteOffset=12),
                "TEXCOORD_1": accessor(view, 5123, count, "VEC2", normalized=True, byteOffset=16),
            }
            order = order.astype(np.uint32 if wide else np.uint16)
            index_ = accessor(put(order, 34963), 5125 if wide else 5123, len(order), "SCALAR")
            meshes.append({"primitives": [{"attributes": got, "indices": index_, "material": looks.index(look)}]})
            kids.append(len(nodes))
            nodes.append({"name": f"{entry['name']}-{look}", "mesh": len(meshes) - 1, "translation": middle.round(5).tolist(), "scale": [float(half)] * 3})
        if kids:
            entry["children"] = kids
        angle = it.rotation_euler.z
        if angle:
            entry["extras"] = {"turn": angle}
        return index

    top = visit(root, Vector())
    doc = {
        "asset": {"version": "2.0", "generator": "Raining Photos, models/glb.py"},
        "extensionsUsed": ["KHR_mesh_quantization"],
        "extensionsRequired": ["KHR_mesh_quantization"],
        "scene": 0,
        "scenes": [{"nodes": [top]}],
        "nodes": nodes,
        "meshes": meshes,
        "materials": [{"name": name} for name in looks],
        "accessors": accessors,
        "bufferViews": views,
        "buffers": [{"byteLength": len(blob) + (-len(blob) % 4)}],
    }
    text = json.dumps(doc, separators=(",", ":")).encode()
    text += b" " * (-len(text) % 4)
    blob.extend(b"\0" * (-len(blob) % 4))
    with open(path, "wb") as file:
        file.write(struct.pack("<4sII", b"glTF", 2, 28 + len(text) + len(blob)))
        file.write(struct.pack("<I4s", len(text), b"JSON") + text)
        file.write(struct.pack("<I4s", len(blob), b"BIN\0") + blob)
    print(path, "nodes", len(nodes), "meshes", len(meshes), "KB", (len(text) + len(blob)) // 1024)
