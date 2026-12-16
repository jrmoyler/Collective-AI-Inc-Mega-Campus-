"""Render a Sky Vector studio view from the shipping GLB in Blender 5.3.
Run with blender -b --factory-startup -t 4 --python-exit-code 1 -P scripts/render_drone_review.py
"""
import bpy
from mathutils import Vector
from pathlib import Path

repo = Path(__file__).resolve().parents[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(repo/'public/models/campus-drones.glb'))
scene = bpy.context.scene
scene.render.engine = 'CYCLES'
scene.cycles.samples = 12
scene.cycles.use_denoising = True
scene.cycles.max_bounces = 4
scene.render.resolution_x = 1440
scene.render.resolution_y = 830
scene.render.resolution_percentage = 100
scene.render.image_settings.file_format = 'JPEG'
scene.render.image_settings.quality = 95
scene.view_settings.view_transform = 'AgX'
scene.view_settings.look = 'AgX - Medium High Contrast'
scene.render.filepath = str(repo/'evidence/sky-vector-studio.jpg')
scene.world = bpy.data.worlds.new('Soft tent')
scene.world.color = (.28,.3,.34)

# The detached battery pack, cradle slides and the two survey aircraft are
# separate objects. Present the unloaded aircraft like the concept plate.
for obj in list(scene.objects):
    if obj.name in ['Payload','RailFront','RailAft','VectorHub','TerraAxis']:
        for nested in obj.children_recursive:
            nested.hide_render = True
        obj.hide_render = True
    if 'Rotor' in obj.name:
        obj.rotation_mode='XYZ'
        obj.rotation_euler.z = .94 if obj.name[-1] in '02' else -.42

# Recreate the woven carbon lid at presentation resolution.
m = bpy.data.materials['3K weave']
nodes, links=m.node_tree.nodes,m.node_tree.links
p=nodes.get('Principled BSDF')
checker=nodes.new('ShaderNodeTexChecker')
checker.inputs['Scale'].default_value=105
p.inputs['Roughness'].default_value=.74
p.inputs['Specular IOR Level'].default_value=.08
checker.inputs['Color1'].default_value=(.012,.014,.017,1)
checker.inputs['Color2'].default_value=(.055,.056,.065,1)
uv=nodes.new('ShaderNodeTexCoord')
rotation=nodes.new('ShaderNodeMapping')
rotation.inputs['Rotation'].default_value.z=.78
links.new(uv.outputs['UV'],rotation.inputs['Vector'])
links.new(rotation.outputs['Vector'],checker.inputs['Vector'])
links.new(checker.outputs['Color'],p.inputs['Base Color'])

bpy.ops.mesh.primitive_plane_add(size=90,location=(0,0,-1.228/3.6-.0001))
floor=bpy.data.materials.new('Seamless paper')
floor.node_tree.nodes['Principled BSDF'].inputs['Base Color'].default_value=(.75,.76,.79,1)
bpy.context.object.data.materials.append(floor)
aim=Vector((0,0,-.119))
def point(obj):
    obj.rotation_euler=(aim-obj.location).to_track_quat('-Z','Y').to_euler()
for pos,power,diameter,color in [((-1,-.7,1.6),95,1.2,(.78,.85,1)),
                                 ((1.4,.93,1.6),90,.9,(1,.94,.89)),
                                 ((1,-1.8,.54),30,1,(.68,.83,1)),
                                 ((-.3,1.5,1.25),95,.54,(1,1,1))]:
    bpy.ops.object.light_add(type='AREA',location=pos)
    light=bpy.context.object
    light.data.energy=power
    light.data.size=diameter
    light.data.color=color
    point(light)
bpy.ops.object.camera_add(location=(1.45,-3.15,.87))
scene.camera=bpy.context.object
scene.camera.data.type='ORTHO'
scene.camera.data.ortho_scale=1.34
point(scene.camera)
bpy.ops.render.render(write_still=True)
