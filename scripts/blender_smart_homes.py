"""Terra Axis prototypes from CF-17. Inferred building/lot details, in metres.

blender -b -t 3 -P scripts/blender_smart_homes.py [-- render]
For the compressed web build run scripts/pack-smart-homes.mjs afterwards.
One pack shares PBR surfaces across four compounds. Local X right, -Y street,
Z up, +Z toward street after glTF conversion. Render each design in isolation.
"""
import math
from math import cos, sin, tau
from pathlib import Path
import random
import sys
from collections import defaultdict
import bpy
import numpy as np
from mathutils import Vector

ROOT = Path(__file__).resolve().parents[1]
bpy.ops.wm.read_factory_settings(use_empty=True)
scene = bpy.context.scene
collection = scene.collection
mats = {}


def rgb(code):
    return tuple((n / 255 / 12.92 if n <= 10 else ((n / 255 + .055) / 1.055) ** 2.4)
                 for n in bytes.fromhex(code))


def finish(name, rough=.64, metal=0, emission=None, texture=None, alpha=1):
    m = mats[name] = bpy.data.materials.new(name)
    if bpy.app.version < (5, 0, 0):
        m.use_nodes = True
    m.use_backface_culling = name not in ('Leaves', 'Low E')
    nodes = m.node_tree.nodes
    shader = nodes.get('Principled BSDF')
    shader.inputs['Roughness'].default_value = rough
    shader.inputs['Metallic'].default_value = metal
    shader.inputs['Alpha'].default_value = alpha
    if alpha < 1:
        m.surface_render_method = 'BLENDED'
    if emission:
        shader.inputs['Emission Color'].default_value = (*rgb(emission), 1)
        shader.inputs['Emission Strength'].default_value = 2.5
    if texture is not None:
        height, width = texture.shape[:2]
        image = bpy.data.images.new(name, width, height, alpha=False)
        pixels = np.ones((height, width, 4), dtype=np.float32)
        pixels[:, :, :3] = texture.clip(0, 1)
        image.pixels.foreach_set(pixels.ravel())
        image.pack()
        source = nodes.new('ShaderNodeTexImage')
        source.image = image
    else:
        source = nodes.new('ShaderNodeVertexColor')
        source.layer_name = 'Finish'
    m.node_tree.links.new(source.outputs['Color'], shader.inputs['Base Color'])


def surfaces():
    # A 6 x 10 laminated cell sheet with collector tabs and clipped corners.
    v, u = np.mgrid[:320, :192] / 32
    s, t = abs(u % 1 - .5), abs(v % 1 - .5)
    cells = np.ones((*u.shape, 3)) * [.035, .095, .205]
    cells += (.024 * (np.floor(u * 3 + np.floor(v)) % 5))[:, :, None]
    cells[:, 4::8] += .13
    cells[(s > .485) | (t > .485) | (s + t > .915)] = [.52, .61, .68]
    finish('PV laminate', .23, .39, texture=cells)
    rng = np.random.default_rng(11)
    v, u = np.mgrid[:256, :256] / 256
    grain = u * 38 + .2 * np.sin(v * tau) + np.sin(31 * u + .35 * np.cos(v * tau))
    wood = .94 + .10 * np.cos(grain * tau) + rng.normal(0, .05, u.shape)
    wood *= rng.uniform(.85, 1.1, 8)[(u * 8).astype(int)]
    wood[:, ::32] *= .48
    finish('Thermal ash', .51, texture=wood[:, :, None] * [.72, .49, .31])
    grass = .89 + rng.normal(0, .15, u.shape) + .07 * np.sin(tau * u * 3)
    finish('Lawn', .96, texture=grass[:, :, None] * [.33, .48, .24])
    finish('Mineral')
    finish('Zinc', .36, .43)
    finish('Low E', .10, .1, alpha=.21)
    finish('Leaves', .85)
    finish('Opal', .38, emission='ffbc69')
    finish('Indicator', .28, emission='12d9b4')


surfaces()
ZINC, EDGE, SAND, BLACK, COPPER = '46484b', '282d34', 'e3d9c6', '181e23', 'ac744a'
PORCELAIN, TIMBER, LIGHT = 'edebe3', 'a56841', 'ffedcd'
parts = defaultdict(lambda: ([], [], [], []))
site = False


def form(verts, faces, color, mat='Mineral', cells=False):
    pos, polys, colors, coords = parts[site, mat]
    start = len(pos)
    pos.extend(verts)
    colors.extend([(*rgb(color), 1)] * len(verts))
    for f in faces:
        polys.append(tuple(start + k for k in f))
        if cells:
            coords.extend([(0, 0), (1, 0), (1, 1), (0, 1)])
        elif mat in ('Thermal ash', 'Lawn'):
            for k in f:
                x, y, z = verts[k]
                coords.append(((x+y)/1.1, z/2.5) if mat == 'Thermal ash' else (x/5, y/5))


def box(x, y, z, w, d, h, color, mat='Mineral'):
    verts = [(x+i*w/2, y+j*d/2, z+k*h/2) for k in (-1, 1)
             for i, j in [(-1, -1), (1, -1), (1, 1), (-1, 1)]]
    form(verts, [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5),
                 (2, 3, 7, 6), (3, 0, 4, 7)], color, mat)


def tube(a, b, radius, color, mat='Zinc', count=8):
    v = Vector(b) - Vector(a)
    u = v.orthogonal().normalized() * radius
    w = v.cross(u).normalized() * radius
    ring = [u*cos(i*tau/count) + w*sin(i*tau/count) for i in range(count)]
    verts = [Vector(p)+r for p in [a, b] for r in ring]
    pairs = [(i, (i+1) % count) for i in range(count)]
    form(verts, [(i, j, j+count, i+count) for i, j in pairs] +
         [tuple(reversed(range(count))), tuple(range(count, 2*count))], color, mat)


def compound(index, name, panels):
    root = bpy.data.objects.new(name, None)
    collection.objects.link(root)
    root['design'], root['panelCount'] = name, panels
    root['solarKWp'] = round(panels * .4, 1)
    for (garden, material), (points, faces, colors, uv) in parts.items():
        label = f"{name} {'garden' if garden else 'house'} {material}"
        mesh = bpy.data.meshes.new(label)
        mesh.from_pydata(points, [], faces)
        mesh.materials.append(mats[material])
        if uv:
            mesh.uv_layers.new(name='Projection').data.foreach_set(
                'uv', np.array(uv, dtype=np.float32).ravel())
        else:
            cols = mesh.color_attributes.new('Finish', 'BYTE_COLOR', 'POINT')
            cols.data.foreach_set('color', np.array(colors, dtype=np.float32).ravel())
        mesh.update()
        assert not mesh.validate(), label
        obj = bpy.data.objects.new(label, mesh)
        obj.parent = root
        obj['landscape'] = garden
        collection.objects.link(obj)
    parts.clear()
    return root


def solar(x, y, base, cols, rows):
    # Ventilated racking with a slight drain pitch, bus trunk at right.
    for row in range(rows):
        cy = y + (row - (rows-1)/2)*1.96
        for sign in [-1, 1]:
            # Both rails bear directly under the pitched module frames.
            height = .276+.68*sign*.103
            box(x, cy+.68*sign, base+height/2-.01, cols*1.12, .08, height, EDGE, 'Zinc')
        for col in range(cols):
            cx = x + (col - (cols-1)/2)*1.12
            corners = [(-1, -1), (1, -1), (1, 1), (-1, 1)]
            frame = [(cx+i*.544, cy+j*.895, base+.26+.092*j+k*.061)
                     for k in (0,1) for i,j in corners]
            form(frame, [(0,3,2,1), (4,5,6,7), (0,1,5,4), (1,2,6,5),
                         (2,3,7,6), (3,0,4,7)], 'adb2b5', 'Zinc')
            form([(cx+i*.522, cy+j*.873, base+.326+.09*j) for i,j in corners],
                 [(0,1,2,3)], BLACK, 'PV laminate', True)
            for sign in [-1,1]:
                box(cx+.548, cy+.68*sign, base+.32+sign*.07, .048,.14,.04, EDGE,'Zinc')
        tube((x+cols*.56-.14,cy+.63,base+.3),
             (x+cols*.56+.10,cy+.63,base+.078),.025, BLACK,count=6)
    box(x+cols*.56+.1, y, base+.05, .075, rows*1.96, .1, ZINC, 'Zinc')


def living(x, y, z, w, i):
    # A genuine open room behind the storefront. Floor, media wall, sofa,
    # timber island, high stools, drop pendants and curtains.
    box(x, y+5.4, z+1.39, w-.4, .13, 2.8, TIMBER, 'Thermal ash')
    box(x-.68, y+5.28, z+1.48, 2.1, .13, 1.15, BLACK)
    box(x-.68, y+5.1, z+.39, 3.5, .44, .44, SAND)
    box(x-.7, y+2.38, z+.03, 3.25, 2.95, .045, 'b4a495')
    box(x-.77, y+2.75, z+.22, 2.8, .94, .3, '938576')
    box(x-.77, y+3.13, z+.58, 2.8, .21, .6, SAND)
    for t in [-1, 0, 1]:
        box(x-.77+t*.89, y+2.62, z+.395, .87, .69, .14, PORCELAIN)
        box(x-.77+t*.89, y+2.93, z+.64, .84, .17, .44, ['a86a45','6d7e78','cfbba5'][t+1])
    tube((x-.67,y+1.56,z+.11),(x-.67,y+1.56,z+.34),.3,EDGE,count=16)
    tube((x-.67,y+1.56,z+.34),(x-.67,y+1.56,z+.4),.58,SAND,count=20)
    a = x+w/2-1.05
    box(a, y+3, z+.49, .84, 2.84, .98, ZINC)
    box(a-.13, y+3, z+1, 1.16, 2.96, .07, PORCELAIN)
    for j in range(3):
        b = y+2+j*.97
        tube((a-.97, b, z), (a-.97, b, z+.68), .048, EDGE)
        tube((a-.97, b, z+.68), (a-.97, b, z+.74), .24, TIMBER, count=14)
        tube((a, b, z+1.98), (a, b, z+2.84), .013, BLACK, count=5)
        tube((a, b, z+1.88), (a, b, z+2.08), .18, COPPER)
        tube((a, b, z+1.86), (a, b, z+1.89), .164, LIGHT, 'Opal')
    for s in [-1, 1]:
        for j in range(6):
            box(x+s*(w/2-.36-j*.08), y+.37+(j%2)*.04, z+1.36, .085, .085, 2.66,
                ['dcccc0', 'f9f2e4'][j%2])


def glazed(x, y, z, span, height, count, side=0):
    def local(u, v):
        return (x-side*v, y+u) if side else (x+u, y+v)
    for j in range(count+1):
        a, b = local((j/count-.5)*span, -.018)
        box(a, b, z+height/2, .12 if side else .064, .064 if side else .12, height, BLACK, 'Zinc')
    # Single sheet avoids self-occlusion and double transparency.
    form([(*local(u*span*.5, 0), z+k*height) for u,k in [(-1,0),(1,0),(1,1),(-1,1)]],
         [(0, 1, 2, 3)], '91b2c1', 'Low E')
    for elevation in [z+.055, z+height-.055]:
        box(x, y, elevation, .12 if side else span, span if side else .12, .1, BLACK, 'Zinc')


def shell(x, front, z, w, d, skin, i, upper=False):
    # Folded metal returns frame a deep ash-lined portal, as on the CF-17 plate.
    y, h = front+d/2, 3.36
    box(x, y, z+.15, w, d, .30, EDGE, 'Zinc')
    box(x, y, z+.312, w-.18, d-.22, .044, 'ccac88')
    box(x, y, z+3.07, w, d, .22, ZINC, 'Zinc')
    box(x, y, z+2.94, w-.19, d-.15, .055, 'e8cfad')
    box(x, y, z+3.185, w-.18, d-.18, .036, '777a78')
    box(x, front+d-.1, z+1.62, w, .19, 2.72, skin, 'Zinc')
    for sign in [-1, 1]:
        a = x+sign*(w/2-.095)
        # Open corner window on the west return.
        if sign < 0:
            box(a, front+.43, z+1.63, .19, .86, 2.75, skin, 'Zinc')
            glazed(a, front+2.33, z+.33, 2.94, 2.59, 2, -1)
            box(a, front+(d+3.8)/2, z+1.62, .19, d-3.8, 2.7, skin, 'Zinc')
        else:
            box(a, y, z+1.62, .19, d, 2.7, skin, 'Zinc')
        for j in range(int(d/.33)):
            if sign < 0 and .8 < j*.33 < 3.8:
                continue
            box(a+sign*.106, front+.04+j*.33, z+1.65, .027, .037, 3.24, EDGE, 'Zinc')
        box(a, y, z+h-.1, .2, d, .25, skin, 'Zinc')
        box(a, y, z+h+.04, .255, d+.04, .045, EDGE, 'Zinc')
        b = y+sign*(d/2-.1)
        box(x, b, z+h-.1, w-.4, .2, .25, skin, 'Zinc')
        box(x, b, z+h+.04, w-.4, .24, .045, EDGE, 'Zinc')
        box(x+sign*(w/2-.209), front+.43, z+1.64, .055, .86, 2.63, TIMBER, 'Thermal ash')
    # Deep graphite portal and shadow line frame the inset storefront. Sliding
    # door pulls, a bronze head and a pair of vertical lamps remain readable
    # at street height even when the soffit is in shadow.
    for s in (-1,1):
        a = x+s*(w/2-.137)
        box(a, front-.045, z+1.63,.276,.105,3.25, EDGE,'Zinc')
        box(a, front-.105, z+1.56,.095,.044,.95,BLACK,'Zinc')
        box(a, front-.133, z+1.56,.052,.035,.813,LIGHT,'Opal')
        box(x+s*.106,front+.71,z+1.47,.036,.055,.53,COPPER,'Zinc')
    box(x,front-.052,z+3.12,w,.134,.334,EDGE,'Zinc')
    box(x,front-.121,z+2.991,w-.53,.024,.033,COPPER,'Zinc')
    box(x, front+.26, z+2.9, w-.55, .044, .04, LIGHT, 'Opal')
    # Rear facade faces the garden. Add inset window panels and overhangs.
    for s in (-1,1):
        a,b = x+s*w*.25,front+d
        box(a,b+.036,z+1.89,w*.33,.105,1.64,EDGE,'Zinc')
        for j in (-1,1):
            box(a+j*w*.078,b+.094,z+1.89,w*.146,.038,1.48,
                '536169' if s!=j else '41515b','Zinc')
        box(a,b+.16,z+1.06,w*.35,.36,.07,SAND)
        box(a,b+.22,z+2.76,w*.36,.55,.08,EDGE,'Zinc')
    for a in [x-w/2+.29,x+w/2-.29]:
        tube((a,front+d+.077,z),(a,front+d+.077,z+3.28),.063,EDGE)
        for elevation in (.44,2.71):
            tube((a,front+d+.077,z+elevation),(a,front+d+.077,z+elevation+.055),.081,COPPER)
    glazed(x, front+.84, z+.33, w-.46, 2.59, 2*round(w/3))
    if not upper:
        living(x, front+.84, z+.33, w, i)
    else:
        box(x, y+.37, z+1.65, w-.45, .15, 2.63, SAND)
        box(x, y-.1, z+1.03, 2.42, .19, 1.35, TIMBER, 'Thermal ash')
        box(x, y-1.18, z+.66, 2.27, 2.08, .58, PORCELAIN)
        box(x, y-1.79, z+.979, 2.34, .78, .102, '617472')
        box(x, y-2.15, z+.77, 2.34, .071, .416, '617472')
        for sign in [-1,1]:
            for j in range(12):
                box(x+sign*(w/2-.35-j*.096), front+1.09+(j%2)*.05, z+1.64,
                    .099, .097, 2.56, ['dccdc0', 'f9f2e4'][j%2])
            box(x+sign*.52, y-.57, z+1.04, .95, .45, .18, SAND)
            box(x+sign*1.46, y-.13, z+.63, .56, .56, .65, EDGE)
            box(x+sign*1.46, y-.13, z+1.14, .28, .28, .36, LIGHT, 'Opal')


def entry(i, front, height):
    # Entry beside the raised terrace.
    l, r, y = 1.62, 5, front+.44
    x, w = (l+r)/2, r-l
    # Recess the wood around the meter wall, leaving a tall slot window
    # and vertical, staggered privacy fins alongside the stair.
    box(x-.098,y+3.94,height/2,w-.196,7.88,height,TIMBER,'Thermal ash')
    box(4.91,y+.99,height/2,.18,1.98,height,TIMBER,'Thermal ash')
    box(4.91,y+5.79,height/2,.18,4.18,height,TIMBER,'Thermal ash')
    box(4.91,y+2.84,.87,.18,1.72,1.74,TIMBER,'Thermal ash')
    box(4.91,y+2.84,height-.24,.18,1.72,.48,TIMBER,'Thermal ash')
    box(4.83,y+2.84,height/2+.57,.09,1.72,height-2.19,BLACK)
    glazed(4.94,y+2.84,1.74,1.72,height-2.22,2,1)
    for j in range(10):
        box(5.068,y+4.61+j*.309,height/2,.155,.059,height,EDGE,'Zinc')
    if height>5:
        for j in range(13):
            box(2.94+j*.157,y-.083,(height+3.19)/2,.08,.197,height-3.19,EDGE,'Zinc')
    # Rear windows and a sheltered shade at the utility wall.
    for floor in range(2 if height>5 else 1):
        for j in range(3):
            a = 2.43+j*.84
            b = floor*3.23+1.61
            box(a,y+7.923,b,.82,.097,1.63,EDGE,'Zinc')
            box(a,y+7.987,b,.71,.058,1.49,'485560','Zinc')
        box(x,y+8.073,floor*3.23+2.53,2.97,.43,.097,EDGE,'Zinc')
    box(5.067,y+.51,2.05,.47,2.24,.09,EDGE,'Zinc')
    box(x,y-.07,1.62,1.96,.16,2.73,BLACK,'Zinc')
    box(x-.2,y-.17,1.6,1.23,.085,2.58,['815039','40372d','65361f','724327'][i])
    box(x+.25,y-.26,1.46,.048,.084,.97,'eac58e','Zinc')
    box(x+.7,y-.17,1.6,.4,.09,2.58,'5b6f72','Zinc')
    box(x+1.24,y-.06,1.48,.21,.13,.33,EDGE,'Zinc')
    box(x+1.24,y-.14,1.48,.13,.03,.16,'12d9b4','Indicator')
    for j in range(11):
        box(l+.055+j*.054,y-.08,1.64,.03,.22,3.18,COPPER,'Zinc')
    box(x,y-.6,3.14,w,1.3,.18,EDGE,'Zinc')
    box(x,y-1.24,3.065,w-.28,.044,.036,LIGHT,'Opal')
    # Raised standing-seam roof and twin clerestories in the CF-17 study.
    box(x,y+3.94,height+.04,w+.09,7.96,.09,'5f6060','Zinc')
    for j in range(9):
        box(x+(j-4)*.419,y+3.94,height+.098,.031,7.92,.048,EDGE,'Zinc')
    for s in (-1,1):
        box(x+s*w/2,y+3.94,height+.111,.081,7.98,.17,EDGE,'Zinc')
        box(x,y+3.94+s*3.94,height+.111,w,.094,.17,EDGE,'Zinc')
    for a,b in [(x-.31,y+2.13),(x+.09,y+5.66)]:
        box(a,b,height+.177,1.64,1.98,.182,EDGE,'Zinc')
        for j in (-1,1):
            box(a+j*.385,b,height+.274,.722,1.843,.023,'344455','Zinc')
        box(a,b,height+.31,.047,1.98,.054,'929c9c','Zinc')
    # Reveal boards and recessed sidelights, matching the ribbed portal.
    for s in (-1,1):
        box(x+s*1.041,y-.085,1.63,.081,.2,2.86,EDGE,'Zinc')
        box(x+s*1.041,y-.199,1.64,.044,.05,1.93,LIGHT,'Opal')
    for j in range(6):
        box(x-.714+j*.19,y-.216,1.61,.014,.015,2.49,'432f23')
    for j in range(3):
        box(x+.704,y-.226,.574+j*.67,.4,.041,.029,EDGE,'Zinc')
    for k in range(3):
        box(x,y-.9-.37*k,.265-.095*k,2.46+.33*k,1.76+.02*k,.13,'b4ada3')
    # Energy cabinet with battery, inverter, smart meter, dedicated EVSE.
    box(5.14,-2.98,.094,1.14,2.8,.16,'a7a59b')
    box(5.24,-3.08,.96,.38,1.79,1.61,EDGE,'Zinc')
    box(5.45,-2.81,.98,.19,.88,1.32,PORCELAIN)
    box(5.553,-2.81,1.37,.03,.44,.027,'14b3a1','Indicator')
    box(5.45,-3.57,1.31,.18,.43,.56,'babdc2','Zinc')
    tube((5.54,-3.57,1.31),(5.62,-3.57,1.31),.15,BLACK,count=16)
    box(5.623,-3.57,1.31,.016,.16,.063,'87d1bd')
    box(5.24,-4.01,1.28,.35,.21,.52,PORCELAIN)
    box(5.24,-4.13,1.37,.245,.05,.174,BLACK)
    box(5.24,-4.165,1.37,.147,.018,.043,'12d9b4','Indicator')
    for j in range(17):
        def cable(n):
            return 5.24+.193*cos(n*tau/17),-4.115,.778+.346*sin(n*tau/17)
        tube(cable(j),cable(j+1),.026,BLACK,count=5)
    for k in range(3):
        box(5.04,-2.31+.13*k,(height+1.5)/2,.079,.053,height-1.35,EDGE,'Zinc')
    # Heat-pump condenser with finned coil and horizontal exhaust grille.
    box(5.39,.16,.57,.75,1.28,1.07,'bcc2bf','Zinc')
    tube((5.74,.16,.57),(5.81,.16,.57),.42,BLACK,count=18)
    for k in range(11):
        box(5.825,.16,.18+.078*k,.032,1,.022,'b4b9b7','Zinc')


def leaves(x,y,z,r,colors,n):
    for j in range(n):
        a = random.uniform(0,tau)
        t = random.uniform(-.32,1)
        w = (1-t*t)**.5
        b = random.uniform(.55,1)
        p = Vector((x+r*b*w*cos(a), y+r*b*w*sin(a),z+r*b*t))
        tangent = Vector((-sin(a),cos(a),0)) * r*(.087 if r>.7 else .17)
        tip = Vector((cos(a),sin(a),t+.16)) * r*(.164 if r>.7 else .31)
        middle = p+Vector((0,0,r*.064))
        form([p-tip,middle+tangent,p+tip,middle-tangent], [(0,1,2),(2,3,0)],
             random.choice(colors), 'Leaves')


def bed(x,y,w,d,flowers=False):
    box(x,y,.144,w,d,.19,'938f83')
    box(x,y,.245,w-.13,d-.12,.045,'574633')
    for j in range(int(w/.48)):
        px,py = x-w/2+.26+j*.48, y+random.uniform(-.14,.14)
        leaves(px,py,.45,.43,['405c24','647d2c','7c8c43','2c4c2c'],55)
        if flowers:
            leaves(px,py,.86,.114,['c48a9e','efbbca','e6d1ca'],26)


def lot(i, left, front):
    global site
    site = True
    box(0,0,.011,21.95,25.95,.05,'ffffff','Lawn')
    box(7.48,-6.52,.056,4.1,12.96,.08,'878787')
    for j in range(7):
        box(7.48,-1-j*1.846,.105,4.07,1.822,.037,'bab8af')
    for j in range(9):
        box(3.31,-5.595-j*.866,.074,1.71,.832,.079,'d3cbbf')
    bed(-5,-11.64,9.6,1.1)
    for side in [-1,1]:
        for j in range(4):
            x, y = 3.31+side*1.2,-6.92-j*1.64
            box(x,y,.306,.115,.115,.526,EDGE,'Zinc')
            box(x,y,.554,.124,.124,.112,LIGHT,'Opal')
            box(x,y,.632,.136,.136,.045,EDGE,'Zinc')
    if i in (1,3):
        for x in [5.94,9.25]:
            for y in [-6.62,-.92]:
                box(x,y,1.55,.14,.14,3.1,ZINC,'Zinc')
            box(x,-3.74,3.16,.2,6.68,.18,ZINC,'Zinc')
        for j in range(19):
            box(7.6,-.44-j*.36,3.34,3.81,.149,.19,TIMBER)
    # The compact terrace belongs to the exhibit too, unlike the 22 m parcel.
    site = False
    # Terrace with a varied shade screen, a pair of loungers and a fire bowl.
    box((left+1.5)/2,front-1,.166,1.5-left,2,.25,'a9876b')
    for j in range(13):
        box((left+1.5)/2,front-.094-.152*j,.306,1.5-left,.136,.045,TIMBER)
    for x in [left+.35,1.24]:
        box(x,front-1.88,1.782,.128,.128,3,EDGE,'Zinc')
        box(x,front-.96,3.208,.139,2.031,.127,EDGE,'Zinc')
    box((left+1.5)/2,front-1.88,3.21,1.5-left,.14,.17,EDGE,'Zinc')
    for j in range(11):
        box((left+1.5)/2,front-.11-j*.17,3.318,1.5-left,.087,.092,COPPER)
    bed((left+1.31)/2, front-2.7, 1.31-left,1.07,True)
    # Open timber chairs show through to the deck. Back slats turn the
    # upright fabric cushions into legible chairs in oblique views.
    for a in [left+1.35,left+3.64]:
        for s in [-1,1]:
            for y in [front-.52,front-1.23]:
                box(a+s*.454,y,.61,.066,.071,.608,EDGE,'Zinc')
            box(a+s*.454,front-.87,.931,.091,.886,.056,TIMBER)
            box(a+s*.454,front-.87,.596,.063,.84,.07,EDGE,'Zinc')
        for j in range(5):
            box(a,front-.429,.76+.116*j,.933,.049,.09,TIMBER)
        box(a,front-.88,.639,.89,.811,.08,TIMBER)
        box(a,front-.93,.756,.841,.726,.163,SAND)
        box(a,front-.54,1.015,.832,.171,.448,'d9c7ac')
        box(a-.159,front-.681,.98,.388,.139,.311,
            ['95503c','476460','c58b58','66765b'][i])
    bx,by=left+2.5,front-1.19
    tube((bx,by,.315),(bx,by,.562),.244,EDGE,count=16)
    tube((bx,by,.562),(bx,by,.719),.396,'716960',count=22)
    tube((bx,by,.719),(bx,by,.741),.32,BLACK,count=22)
    for j in range(10):
        a=j*tau/10
        tube((bx+.224*cos(a),by+.224*sin(a),.736),
             (bx+.224*cos(a),by+.224*sin(a),.8),.064,'56534f',count=6)
    for a in [left+.782, .74]:
        tube((a,front-.49,.3),(a,front-.49,.842),.282,'acaa9d',count=12)
        tube((a,front-.49,.838),(a,front-.49,.881),.307,EDGE,count=12)
        for j in range(3):
            b = j*tau/3
            leaves(a+.134*cos(b),front-.49+.134*sin(b),1.06+j*.194,.314,
                   ['395b34','6a833b','476533','8b993e'],46)
    site=True
    # Split-rail planting edge at the rear and a private pocket garden.
    for j in range(10):
        box(-10.35+j*2.3,11.76,.68,.118,.14,1.36, SAND)
    for h in [.36,.76,1.15]:
        box(0,11.76,h,20.76,.08,.13, PORCELAIN)
    for k,(x,y) in enumerate([(-8.39,-8.65),(-8.4,8),(7.6,7.88)]):
        h = (2.23 if k==0 else 3.19) + .1*i
        tube((x,y,0),(x+.14,y,h),.108,'594333',count=7)
        for j in range(6):
            a=j*tau/6+random.random()
            p=x+cos(a),y+sin(a),h+random.uniform(.2,1.3)
            tube((x+.08,y,h*.65),p,.046,'5f4532',count=5)
            for m in range(3):
                b = a+m*tau/3
                q = (p[0]+.53*cos(b),p[1]+.44*sin(b),p[2]+random.uniform(.06,.83))
                tube(p,q,.019,'543a2a',count=5)
                leaves(*q,.827,['526a22','718332','809643','324d22','345c32'],139)
    site = False


homes=[]
for i,(name,cols,rows,w,front,tone) in enumerate([
    ('Court',6,3,7.76,-3.72,'505154'),
    ('Gallery',5,4,8.77,-2.62,'bea996'),
    ('Terrace',6,4,9.45,-4.12,'323a40'),
    ('Canopy',7,4,9.92,-3.21,'85786c'),
]):
    random.seed(483+i)
    x = 1.62-w/2
    shell(x,front,0,w,9.3,tone,i)
    entry(i,-3.05, [3.68,4.1,6.83,6.54][i])
    cy = front+4.65
    if i >= 2:
        shell(x+.065,front+.05,3.38,w-.15,9.18,['35373e','c5b59d'][i-2],i,True)
    if i == 1:
        # Low western side court in a perforated shade screen.
        for j in range(18):
            box(1.62-w-.52,front+.17+j*.43,1.55,.13,.163,3.1,TIMBER)
        box(1.62-w-.26,front+3.8,3.09,.75,7.86,.118,ZINC,'Zinc')
    solar(x,cy,6.59 if i>=2 else 3.21,cols,rows)
    lot(i,1.62-w,front)
    homes.append(compound(i,name,cols*rows))

bpy.ops.export_scene.gltf(filepath=str(ROOT/'public/models/terra-axis.glb'),export_format='GLB',
                          export_extras=True,export_animations=False,export_vertex_color='ACTIVE')


def render():
    scene.render.engine = 'CYCLES'
    scene.cycles.samples = 8
    scene.cycles.max_bounces = 5
    scene.cycles.use_denoising = True
    scene.render.resolution_x = 1080
    scene.render.resolution_y = 810
    scene.render.resolution_percentage = 100
    scene.render.image_settings.file_format = 'JPEG'
    scene.render.image_settings.quality = 91
    scene.view_settings.view_transform = 'AgX'
    scene.view_settings.look = 'AgX - Medium High Contrast'
    scene.view_settings.exposure = -.6
    scene.world = bpy.data.worlds.new('Afternoon sky')
    if bpy.app.version < (5, 0, 0):
        scene.world.use_nodes = True
    nodes = scene.world.node_tree.nodes
    sky = nodes.new('ShaderNodeTexSky')
    sky.sun_elevation = math.radians(24)
    sky.sun_rotation = math.radians(115)
    sky.sun_intensity = .62
    background = nodes.get('Background')
    background.inputs['Strength'].default_value = .28
    scene.world.node_tree.links.new(sky.outputs[0],background.inputs[0])
    bpy.ops.mesh.primitive_plane_add(size=2400,location=(0,0,-.04))
    bpy.context.object.data.materials.append(mats['Lawn'])
    for loop in bpy.context.object.data.uv_layers.active.data:
        loop.uv *= 480
    # Neighbouring landscaping for a scale reference in the presentation.
    for j in range(6):
        for child in homes[j%4].children:
            if child.name.endswith('Lawn'):
                continue
            other=child.copy()
            other.data=child.data
            other.location=(-53+j*22,26,0)
            collection.objects.link(other)
    bpy.ops.object.camera_add()
    scene.camera = camera = bpy.context.object
    camera.data.lens = 44
    for i,home in enumerate(homes):
        for block in homes:
            for obj in block.children:
                obj.hide_render = block != home
        camera.location = [(10,-21,10),(-6,-22,11),(12,-21,14),(-8,-24,11)][i]
        camera.rotation_euler = (Vector((-1,-1,1.35 if i<2 else 2.85))-camera.location).to_track_quat('-Z','Y').to_euler()
        scene.render.filepath = str(ROOT/f'evidence/terra-axis-{home.name.lower()}.jpg')
        bpy.ops.render.render(write_still=True)


if 'render' in sys.argv:
    render()
