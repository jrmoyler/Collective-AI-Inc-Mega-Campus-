"""Generate the bentwood gallery banquette for the live Babylon floor kit.

blender-5.3.1 -b --factory-startup --python-exit-code 1 --python scripts/blender_interior_seating.py
Metres. Blender front -Y, exported front +Z. Tooling and the live viewer share
the same synchronous kit, so only indexed geometry ships, with no GLB parser.
"""
import bpy
import json
import math
from pathlib import Path

bpy.ops.object.select_all(action="SELECT")
bpy.ops.object.delete(use_global=False)
parts = []


def export(obj, label, finish):
    mesh = obj.data
    mesh.calc_loop_triangles()
    data = {"name": label, "finish": finish, "position": [], "normal": [], "index": []}
    seen = {}
    for tri in mesh.loop_triangles:
        for corner in tri.loops:
            loop = mesh.loops[corner]
            x, y, z = mesh.vertices[loop.vertex_index].co
            a, b, c = mesh.corner_normals[corner].vector
            point = tuple(round(v, 5) for v in (x, z, -y))
            normal = tuple(round(v, 4) for v in (a, c, -b))
            key = point + normal
            if key not in seen:
                seen[key] = len(seen)
                data["position"].extend(point)
                data["normal"].extend(normal)
            data["index"].append(seen[key])
    parts.append(data)


def profile(name, finish, xs, yz, radius):
    """Extrude the side section, keeping continuous rolled seat and back."""
    n = len(yz)
    vertices = [(x, y, z) for x in xs for y, z in yz]
    faces = [(i, (i+1) % n, (i+1) % n+n, i+n) for i in range(n)]
    faces += [list(reversed(range(n))), list(range(n, n*2))]
    mesh = bpy.data.meshes.new(name)
    mesh.from_pydata(vertices, [], faces)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    bpy.context.view_layer.objects.active = obj
    obj.select_set(True)
    bpy.ops.object.mode_set(mode="EDIT")
    bpy.ops.mesh.select_all(action="SELECT")
    bpy.ops.mesh.normals_make_consistent(inside=False)
    bpy.ops.object.mode_set(mode="OBJECT")
    bevel = obj.modifiers.new("Eased edges", "BEVEL")
    bevel.width = radius
    bevel.segments = 2
    bevel.angle_limit = math.radians(23)
    bpy.ops.object.modifier_apply(modifier=bevel.name)
    bpy.ops.object.shade_smooth()
    normals = obj.modifiers.new("Planar weighting", "WEIGHTED_NORMAL")
    normals.keep_sharp = True
    bpy.ops.object.modifier_apply(modifier=normals.name)
    export(obj, name, finish)
    obj.select_set(False)


def bend(radius):
    return [(.080 + radius * math.sin(a), .526 - radius * math.cos(a))
            for a in [i * math.radians(80) / 7 for i in range(8)]]


profile("Steam-bent timber shell", "oak", [-.8, .8],
        [(-.315,.333), *bend(.193), (.343,.900), (.311,.906),
         *reversed(bend(.161)), (-.315,.365)], .006)
profile("Upholstered seat", "fabric", [-.776,-.008],
        [(-.335,.367), (.08,.367), (.135,.383), (.15,.442),
         (.051,.465), (-.125,.469), (-.278,.477), (-.335,.456)], .023)
profile("Curved lumbar pad", "fabric", [-.776,-.008],
        [(.145,.446), (.216,.478), (.289,.865), (.265,.919),
         (.198,.919), (.119,.652), (.102,.545)], .021)
# The two pads share the same geometry at runtime.
path = Path(__file__).resolve().parents[1] / "viewer/campus/bentwood.json"
path.write_text(json.dumps(parts, separators=(",", ":")) + "\n")
print(path, [(p["name"], len(p["index"])//3) for p in parts])
