"""Regenerate the ten spires' shared synergy node, in metres, centred at grade.

blender-5.3.1 -b --factory-startup --python-exit-code 1 --python scripts/blender_reference_node.py
"""
import math
from pathlib import Path

import bpy

bpy.ops.object.select_all(action='SELECT')
bpy.ops.object.delete(use_global=False)


class Batch:
    """A single draw per finish. Keep part names in glTF extras for inspection."""

    def __init__(self, name, finish, color, metallic, roughness, emission=0):
        self.name = name
        self.vertices, self.faces, self.parts = [], [], []
        self.turned_faces = []
        self.material = bpy.data.materials.new(finish)
        if bpy.app.version < (5, 0, 0):
            self.material.use_nodes = True
        self.material.use_backface_culling = True
        shader = self.material.node_tree.nodes.get('Principled BSDF')
        shader.inputs['Base Color'].default_value = (*color, 1)
        shader.inputs['Metallic'].default_value = metallic
        shader.inputs['Roughness'].default_value = roughness
        if emission:
            shader.inputs['Emission Color'].default_value = (*color, 1)
            shader.inputs['Emission Strength'].default_value = emission

    def add(self, name, vertices, faces):
        offset = len(self.vertices)
        self.vertices.extend(vertices)
        self.faces.extend(tuple(i + offset for i in face) for face in faces)
        self.parts.append(name)

    def build(self):
        mesh = bpy.data.meshes.new(self.name)
        mesh.from_pydata(self.vertices, [], self.faces)
        mesh.materials.append(self.material)
        if mesh.validate() or any(face.area < 1e-7 for face in mesh.polygons):
            raise ValueError(f'Invalid mesh: {self.name}')
        # Smooth around the circumference but retain each machined profile break.
        for i in self.turned_faces:
            mesh.polygons[i].use_smooth = True
        for edge in mesh.edges:
            a, b = edge.vertices
            if self.vertices[a][2] == self.vertices[b][2]:
                edge.use_edge_sharp = True
        obj = bpy.data.objects.new(self.name, mesh)
        obj['components'] = self.parts
        bpy.context.collection.objects.link(obj)


steel = Batch('Structural petals', 'Brushed titanium', (.36, .45, .49), .72, .34)
dark = Batch('Service enclosure', 'Graphite composite', (.028, .045, .065), .32, .43)
gold = Batch('Contact rails', 'Anodized champagne', (.76, .49, .18), .76, .27)
cyan = Batch('Optical core', 'Cyan optical interface', (.015, .68, .72), .08, .24, .85)


def lathe(batch, name, profile, steps=48):
    """Turn the exposed radius/height profile from bottom to top. No hidden caps."""
    vertices = []
    for radius, z in profile:
        for i in range(steps):
            a = math.tau * i / steps
            vertices.append((radius * math.cos(a), radius * math.sin(a), z))
    faces = []
    for row in range(len(profile) - 1):
        for i in range(steps):
            left = row * steps + i
            right = row * steps + (i+1) % steps
            faces.append((left, right, right + steps, left + steps))
    batch.turned_faces.extend(range(len(batch.faces), len(batch.faces) + len(faces)))
    if profile[-1][0] < .1:
        faces.append(tuple(range(len(vertices)-steps, len(vertices))))
    batch.add(name, vertices, faces)


def rib(batch, name, angle, sections):
    """Loft a chamfered rail along a radial section (height, inner/outer radii, half width)."""
    vertices, faces = [], []
    c, s = math.cos(angle), math.sin(angle)
    for z, inner, outer, w in sections:
        cut = min(.055, w*.4, (outer-inner)*.25)
        for r, y in [(inner, -w), (outer-cut, -w), (outer, -w+cut),
                     (outer, w-cut), (outer-cut, w), (inner, w)]:
            vertices.append((c*r - s*y, s*r + c*y, z))
    for row in range(len(sections)-1):
        for i in range(6):
            a, b = row*6 + i, row*6 + (i+1) % 6
            faces.append((a, b, b+6, a+6))
    faces.extend([tuple(reversed(range(6))), tuple(range(len(vertices)-6, len(vertices)))])
    batch.add(name, vertices, faces)


# A stepped plinth with recessed reveal and a continuous optical gasket.
lathe(dark, 'Footing', [(3.48, 0), (3.48, .1)])
lathe(steel, 'Foundation plinth', [(3.48, .1), (3.6, .16), (3.6, .32), (3.52, .4), (3.26, .4)])
lathe(cyan, 'Base gasket', [(3.26, .4), (3.26, .54)])
lathe(dark, 'Service drum', [(3.26, .54), (3.42, .54), (3.42, .61),
                             (3.26, .76), (2.86, .76), (2.86, 1.24)])
lathe(gold, 'Drum trim', [(2.86, 1.24), (2.91, 1.26), (2.91, 1.32), (2.86, 1.34)])
lathe(steel, 'Shoulder', [(2.86, 1.34), (2.73, 1.45), (1.4, 1.45)])
lathe(dark, 'Lower collar', [(1.4, 1.45), (1.4, 1.6), (1.14, 1.78)])
lathe(cyan, 'Light column', [(1.14, 1.78), (1.14, 5.63)])

# Tapered ribs flare out to eight grounded docking shoes. The amber strip
# follows the outside of each rib, leaving a brushed reveal at either edge.
for i in range(8):
    a = math.tau * i / 8
    rib(steel, f'Petal {i}', a, [
        (1.42, 1.34, 2.47, .28), (2.2, 1.52, 2.21, .21), (3.3, 1.58, 1.9, .13),
        (4.4, 1.57, 1.89, .13), (5.3, 1.37, 2.01, .19), (5.89, 1.27, 1.67, .25)])
    rib(gold, f'Inlay {i}', a, [
        (2.2, 2.16, 2.24, .068), (3.3, 1.87, 1.93, .045),
        (4.4, 1.86, 1.92, .045), (5.3, 1.97, 2.04, .068)])
    rib(dark, f'Docking shoe {i}', a, [
        (1.39, 2.19, 2.69, .36), (1.65, 2.11, 2.69, .36), (2.22, 1.98, 2.31, .23)])
    rib(cyan, f'Port {i}', a, [(1.52, 2.65, 2.71, .23), (1.6, 2.65, 2.71, .23)])
    for j in range(3):
        z = .82 + j*.14
        rib(steel, f'Cooling louvre {i}.{j}', a+math.pi/8,
            [(z, 2.77, 2.95, .55), (z+.06, 2.77, 2.89, .55)])

for z in (2.48, 3.85, 5.06):
    lathe(gold, f'Bus rail {z}', [(1.16, z-.07), (1.69, z-.07),
                                 (1.69, z+.07), (1.16, z+.07), (1.16, z-.07)])
    lathe(cyan, f'Optical ring {z}', [(1.69, z-.04), (1.73, z-.04),
                                     (1.73, z+.04), (1.69, z+.04)])

# Recessed bullseye on the crown stays readable from the aerial camera.
lathe(dark, 'Upper collar', [(1.14, 5.63), (1.78, 5.85), (1.78, 6.04)])
lathe(steel, 'Crown housing', [(1.78, 6.04), (1.97, 6.13), (1.97, 6.26),
                               (1.88, 6.35), (1.66, 6.35)])
lathe(gold, 'Crown rail', [(1.66, 6.35), (1.63, 6.42), (1.5, 6.42), (1.47, 6.35)])
lathe(dark, 'Lens well', [(1.47, 6.35), (1.47, 6.24), (1.17, 6.24)])
lathe(cyan, 'Fresnel lens', [(1.17, 6.24), (1.17, 6.32), (1.03, 6.43),
                             (.72, 6.51), (.38, 6.55), (.08, 6.565)])

for batch in (steel, dark, gold, cyan):
    batch.build()

path = Path(__file__).resolve().parents[1] / 'public/models/synergy-node.glb'
path.parent.mkdir(parents=True, exist_ok=True)
bpy.ops.export_scene.gltf(filepath=str(path), export_format='GLB', export_extras=True)
print('EXPORTED', path)
