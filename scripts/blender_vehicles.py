"""Blender 5.3.1. Run blender -b -t 2 --factory-startup --python-exit-code 1 -P scripts/blender_vehicles.py

Package sheets R-103..105 govern the proposed envelopes. CF-18 and CF-09
show the passenger and freight vehicles from the front. Rear treatments,
seating, wheel patterns and the rover shell are design interpretations.
Coordinates are width, forward, height in metres. GLB forward is +Z.
"""
import bpy
from math import pi, cos, sin
from pathlib import Path
from collections import defaultdict

bpy.ops.wm.read_factory_settings(use_empty=True)
materials = {}


def finish(name, rgb, rough, metal, light=0):
    m = bpy.data.materials.new(name)
    shader = m.node_tree.nodes["Principled BSDF"]
    color = (*rgb, 1)
    shader.inputs["Base Color"].default_value = color
    shader.inputs["Roughness"].default_value = rough
    shader.inputs["Metallic"].default_value = metal
    if light:
        shader.inputs["Emission Color"].default_value = color
        shader.inputs["Emission Strength"].default_value = light
    m.use_backface_culling = True
    materials[name] = m


finish("Titanium", (.176, .228, .337), .207, .805)
finish("Laminate", (.012, .037, .063), .14, .30)
finish("Gasket", (.012, .016, .023), .61, .12)
finish("Steel", (.13, .155, .198), .38, .66)
finish("Warm", (1, .53, .09), .28, .18, .85)
finish("Ice", (.32, .78, 1), .25, .1, 2.0)
finish("Signal", (.98, .03, .01), .28, .05, 1.2)
finish("Rubber", (.018, .019, .022), .86, 0)
finish("Alloy", (.29, .35, .45), .19, .87)

finish("Rim", (.045, .062, .082), .29, .7)
finish("Canopy", (.008, .016, .032), .11, .23)
finish("Rail", (.001, .392, .97), .19, .22, 2.13)


# Batch faces by finish under each moving joint before export.
def part(name, parent=None, loc=(0, 0, 0)):
    global buffers, joint
    buffers = defaultdict(lambda: ([], [], []))
    joint = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(joint)
    joint.parent = parent
    joint.location = loc[0], -loc[1], loc[2]
    return joint


def bake():
    for mat, (vertices, faces, smooth) in buffers.items():
        mesh = bpy.data.meshes.new(joint.name + "_" + mat)
        mesh.from_pydata([(x, -y, z) for x, y, z in vertices], [], [f[::-1] for f in faces])
        mesh.materials.append(materials[mat])
        mesh.polygons.foreach_set("use_smooth", smooth)
        mesh.update()
        obj = bpy.data.objects.new(mesh.name, mesh)
        obj.parent = joint
        bpy.context.collection.objects.link(obj)


def loft(mat, rings, caps=True, smooth=True, closed=True):
    """Horizontal CCW loops, or open edge strips with vertices ordered CCW."""
    verts, faces, shading = buffers[mat]
    first = len(verts)
    count = len(rings[0])
    for ring in rings:
        assert len(ring) == count
        verts.extend(ring)
    if caps:
        faces.append(list(reversed(range(first, first+count))))
        faces.append(list(range(len(verts)-count, len(verts))))
        shading.extend([False, False])
    for start in range(first, len(verts)-count, count):
        for i in range(count if closed else count-1):
            j = (i+1) % count
            faces.append([start+i, start+j, start+j+count, start+i+count])
            shading.append(smooth)


def rounded(z, w, fore, aft, radius, n=6):
    points = []
    for k in range(4):
        x = (w-radius) * (1 if k in (0, 3) else -1)
        y = fore-radius if k < 2 else aft+radius
        for i in range(n+1):
            a = (k+i/n)*pi/2
            points.append((x+radius*cos(a), y+radius*sin(a), z))
    # At CF-18 the front fascia is much lower than the wheel-arch belt.
    if joint.name == "Nomad" and .77 <= z <= 1.016:
        dip = .22 if z < .9 else .345
        points = [(x,y,h-dip*max(0,min(1,(y-2.42)/.49))) for x,y,h in points]
    return points


def band(mat, profile, caps=False):
    loft(mat, [rounded(*p) for p in profile], caps)


def box(mat, x, y, z, width, length, height, r=0, tilt=0):
    rings = []
    for side in [-1, 1]:
        h = z+side*height/2
        if r:
            ring = rounded(h, width/2, length/2, -length/2, r, 3)
        else:
            ring = [(a*width/2, b*length/2, h) for a,b in [(1,1),(-1,1),(-1,-1),(1,-1)]]
        rings.append([(x+xx, y+yy+side*tilt/2, zz) for xx, yy, zz in ring])
    loft(mat, rings, smooth=bool(r))


def disc(mat, x, y, z, radius, height, n=16):
    loft(mat, [[(x+radius*cos(i*2*pi/n), y+radius*sin(i*2*pi/n), z+h)
                for i in range(n)] for h in [-height/2, height/2]])


def arches(mat, profile, axles, radius):
    # Insert wheel-arch points directly in the beltline. The cut-outs
    # are open below and the first 3 cm turn inward to form a rolled lip.
    loops = []
    for row, (height, w, front, back, r) in enumerate(profile):
        corners = rounded(height, w, front, back, r)
        left = []
        for y in sorted(axles, reverse=True):
            for j in range(19):
                angle = j*pi/18
                arch = (radius+.045)*sin(angle)+radius
                h = max(height, arch+(0 if row == 0 else .023))
                left.append((-w, y+(radius+.045)*cos(angle), h))
        right = [(-x,y,z) for x,y,z in reversed(left)]
        loops.append(corners[:14]+left+corners[14:]+right)
    loft(mat, loops, False)


def wheels(root, axles, width, r, tire):
    part(root.name+"_Axle", root, (width-tire/2, axles[0], r))
    # One reusable wheel asset, instanced about each axle by the viewer.
    def lathe(mat, profile, n=28, caps=False):
        loft(mat, [[(a*tire, r*b*cos(i*2*pi/n), r*b*sin(i*2*pi/n))
                    for i in range(n)] for a,b in profile], caps)
    lathe("Rubber", [(-.49,.65),(-.5,.84),(-.44,.96),(-.32,1),(.32,1),(.44,.96),(.5,.84),(.49,.65)])
    lathe("Steel", [(-.48,.65),(.25,.65)], caps=True)
    lathe("Alloy", [(.24,.67),(.48,.68),(.50,.62),(.44,.61),(.32,.61)])
    lathe("Alloy", [(.22,.19),(.47,.19),(.485,.15)], 16, caps=True)
    for i in range(8):
        a = i*pi/4
        loft("Rim", [[(s*tire, r*b*cos(a+k), r*b*sin(a+k))
                         for b,k in [(.13,-.24),(.64,.03),(.64,.21),(.13,.20)]]
                        for s in [.25,.44]], smooth=False)
    bake()
    # Shared wheel meshes, independent pivots, including in a raw GLB viewer.
    for side in [-1,1]:
        for y in axles:
            if side == 1 and y == axles[0]:
                continue
            axle = joint.copy()
            bpy.context.collection.objects.link(axle)
            axle.location.x *= side
            axle.location.y = -y
            axle.rotation_euler.z = pi if side < 0 else 0
            for wheel in joint.children:
                copy = wheel.copy()
                copy.parent = axle
                bpy.context.collection.objects.link(copy)
    root.location.x = {"Gaia":-2.6,"Nomad":0,"Vector":3.5}[root.name]
    root["axles"] = list(axles)
    root["radius"] = r


def shuttle():
    root = part("Nomad")
    # CF-18: unbroken capsule, silver lower skirt, tall panoramic
    # windscreen, dark side glass and a two-panel crown skylight.
    axles = [1.80, -1.80]
    arches("Titanium", [
        (.16,.975,2.92,-2.92,.65),(.19,1.02,2.955,-2.954,.66),
        (.51,1.05,2.987,-2.987,.645),(.78,1.048,2.994,-2.993,.66),
        (.95,1.044,2.982,-2.98,.66)], axles,.395)
    box("Gasket",0,0,.45,1.51,5.57,.56,.26)
    box("Steel",0,0,.73,1.82,5.21,.12,.11)
    # The face dips below the side window sill to house the wipers.
    band("Gasket",[(.945,1.044,2.982,-2.98,.66),(1.015,1.05,2.98,-2.97,.66)])
    windshield=[(1.015,1.05,2.98,-2.97,.66),(1.51,1.05,2.945,-2.95,.66),
                (1.94,1.031,2.84,-2.908,.66),(2.24,.991,2.70,-2.852,.66)]
    band("Laminate",windshield)
    band("Gasket",[windshield[-1],(2.30,.978,2.66,-2.82,.66)])
    band("Titanium",[(2.30,.978,2.66,-2.82,.66),(2.45,.919,2.51,-2.72,.645),
                     (2.57,.80,2.32,-2.53,.558),(2.648,.63,2.08,-2.32,.408),
                     (2.675,.46,1.87,-2.11,.31)],True)
    # Follow the roof curvature right down to the rolled shoulders.
    canopy=[(-.81,2.57),(-.63,2.662),(-.46,2.69),(0,2.698),
            (.46,2.69),(.63,2.662),(.81,2.57)]
    for material,dz,half in [("Gasket",-.006,1.17),("Canopy",0,1.135)]:
        loft(material,[[(x,.24+end*(half-max(abs(x)-.63,0)*.41),z+dz)
                        for x,z in canopy] for end in [-1,1]],False,True,False)
    for side in [-1,1]:
        box("Gasket",side*.787,.24,2.563,.05,2.138,.04)
    # Black upper edge of the front console and an inset operator screen.
    box("Gasket",0,2.506,.857,1.81,.487,.218,.169)
    box("Steel",0,2.52,.985,1.69,.281,.074,.09)
    box("Canopy",0,2.38,1.067,.493,.104,.204,.04)
    for end in [-1,1]:
        box("Gasket",0,end*2.341,2.214,1.61,.182,.169,.082)
    for x in [-.53, .53]:
        box("Warm",x,2.43,2.225,.148,.023,.023)
    for y in [1.51,-1.26]:
        box("Steel",0,y,2.663,1.154,.018,.021)
    box("Steel",0,.24,2.698,.019,2.27,.004)
    box("Steel",0,-1.52,2.663,1.16,.55,.061,.09)
    for i in range(-3,4):
        box("Gasket",0,-1.52+i*.059,2.696,1,.035,.007)
    for side in [-1,1]:
        # Fine LED blades follow the swept A-pillars over the lamps.
        for end in [-1,1]:
            rings=[]
            for z,w,f,b,r in [(.55,1.05,2.986,-2.986,.645),(.69,1.044,2.982,-2.98,.66)]+windshield[1:]:
                blade=[(side*(w-r+(r+.011)*cos(a)),(f-r if end>0 else b+r)+end*(r+.011)*sin(a),z)
                       for a in [.746,.843]]
                rings.append(blade[::side*end])
            loft("Ice" if end>0 else "Signal",rings,False,True,False)
            x,y = side*.851,end*2.768
            box("Steel",x,y,.462,.21,.135,.21,.059)
            box("Ice" if end>0 else "Signal",x,y+end*.055,.464,.131,.07,.136,.033)
            for z in [.29,.361,.432]:
                box("Gasket",side*.515,end*2.967,z,.112,.032,.032)
            box("Gasket",side*.55,end*2.406,2.05,.084,.072,.388)
            box("Canopy",side*.55,end*2.43,1.875,.18,.11,.069)
            box("Warm",side*.55,end*2.49,1.87,.104,.016,.034)
        box("Gasket",0,side*2.99,.383,.561,.014,.117)
        box("Ice" if side>0 else "Signal",0,side*2.998,.388,.33,.004,.065)
        for y in [-1.89,-1.16,-.56,.12,.82,1.55,2.22]:
            loft("Gasket", [[(side*(w+.003),y+dy,z) for dy in [-.035,.035][::side]]
                            for z,w,*rest in windshield],False,True,False)
        # Inside-facing two-seat benches, grab rails, low threshold and reader.
        for end in [-1,1]:
            for y in [1.12,1.86]:
                box("Steel",side*.62,end*y,1.04,.5,.64,.12,.057)
                box("Steel",side*.83,end*y,1.34,.123,.64,.63,.048)
                box("Warm",side*.764,end*y,1.58,.013,.46,.02)
            disc("Warm",side*.735,end*.76,1.514,.016,1.49,10)
            box("Gasket",side*1.048,end*.81,.591,.013,.019,.705)
        box("Steel",side*1.043,0,.561,.017,1.58,.69)
        box("Gasket",side*1.042,0,.217,.015,1.65,.062)
        box("Warm",side*1.051,.12,.543,.01,.087,.533)
        box("Warm",side*.744,0,2.232,.037,4,.025)
        for y in [-1.605,1.097]:
            box("Warm",side*.81,y,1.821,.023,.034,.579)
    bake()
    wheels(root,axles,1.043,.395,.231)


def freight():
    root = part("Vector")
    # R-104 rigid body and 6 m wheelbase. CF-09's brushed cargo
    # casing, recessed cap intake, swept cab and cyan running boards.
    axles=[3,-3]
    box("Gasket",0,0,.713,1.62,9.72,.69,.17)
    box("Titanium",0,-1.446,2.268,2.49,7.086,2.42,.075)
    box("Steel",0,-1.446,3.472,2.50,7.108,.042,.019)
    box("Titanium",0,-1.446,3.49,2.31,6.97,.02,.008)
    box("Steel",0,-1.446,1.074,2.50,7.106,.098,.036)
    for side in [-1,1]:
        box("Steel",side*1.202,0,.696,.084,4.42,.564,.04)
        box("Rail",side*1.247,0,.885,.006,3.84,.061)
        for y in [-1.432,1.433]:
            box("Gasket",side*1.246,y,.651,.006,.025,.373)
        for y in [-4.866,1.978]:
            box("Steel",side*1.248,y,2.31,.004,.038,2.334)
        for y in [-4.53,-3.246,-1.962,-.678,.606,1.88]:
            box("Alloy",side*1.248,y,1.169,.003,.051,.042)
        box("Steel",side*1.09,-3,1.018,.32,1.32,.081,.034)
        box("Gasket",side*1.09,-3.68,.61,.305,.05,.741)
        for y in [-4.69,-2.07,1.91]:
            box("Warm",side*1.248,y,1.074,.004,.112,.045)
        box("Steel",side*1.072,-4.85,.84,.301,.26,.38,.07)
        box("Signal",side*1.072,-4.98,.87,.261,.031,.114)
    # Panel latches and joints along the loading face.
    for i in range(13):
        box("Steel",0,-4.995,1.184+i*.18,2.27,.01,.016)
    for x in [-.71,.71]:
        box("Alloy",x,-4.992,2.211,.038,.016,2.087)
    box("Steel",0,-4.865,.513,2.43,.24,.152,.04)
    arches("Titanium",[(.248,1.18,4.935,2.197,.21),(.342,1.232,4.969,2.178,.208),
                       (1.12,1.25,4.964,2.178,.19),(1.46,1.249,4.943,2.178,.19)],[3],.462)
    band("Laminate",[(1.46,1.243,4.943,2.178,.19),(2.115,1.219,4.831,2.178,.192),
                     (2.595,1.18,4.683,2.178,.19)])
    band("Titanium",[(2.595,1.187,4.683,2.178,.19),(2.916,1.165,4.507,2.18,.205),
                     (3.169,1.138,4.211,2.184,.214),(3.376,1.071,3.731,2.184,.217),
                     (3.438,.985,3.249,2.194,.207)],True)
    box("Gasket",0,3.177,3.398,1.054,.713,.138,.066)
    box("Steel",0,3.144,3.465,1.065,.621,.063,.025)
    box("Gasket",0,4.956,.73,1.57,.08,.82,.035)
    for i in range(4):
        box("Steel",0,4.993,.443+i*.162,1.445,.014,.043)
    box("Alloy",0,4.95,1.267,.31,.037,.073)
    for side in [-1,1]:
        box("Gasket",side*.957,4.881,.703,.375,.223,.392,.09)
        box("Ice",side*.957,4.973,.701,.233,.053,.164,.024)
        box("Warm",side*1.104,4.96,.726,.044,.074,.14)
        box("Ice",side*.521,4.711,2.581,.101,.038,.046)
        # Cab door trailing panel and the rising lower edge of side glass.
        for z0,z1,w0,w1,y0,y1 in [(1.46,2.115,1.25,1.23,4.61,3.31),(2.115,2.595,1.23,1.188,3.31,3.31)]:
            loft("Titanium", [[(side*w,y,z) for y in [2.34,front][::side]]
                              for z,w,front in [(z0,w0,y0),(z1,w1,y1)]],False,True,False)
        box("Steel",side*1.237,3.18,1.75,.025,.15,.037)
        box("Gasket",side*1.248,2.492,1.095,.004,.022,1.14)
        for i in range(3):
            box("Gasket",side*1.248,2.81,1.425-i*.061,.004,.476,.024)
        box("Steel",side*1.203,4.687,2.186,.081,.21,.289,.033)
        box("Rail",side*.956,4.989,.62,.243,.019,.049)
        box("Canopy",side*1.20,4.794,2.197,.072,.044,.132)
        box("Gasket",side*.89,4.98,.406,.484,.022,.052)
        box("Steel",side*1.192,4.585,2.05,.079,.084,1.16,tilt=-.265)
        box("Steel",side*1.097,3.972,.33,.27,1.13,.127,.057)
        box("Rail",side*1.233,3.992,.351,.014,.981,.021)
        box("Steel",side*1.176,2.35,.53,.132,.26,.34)
    bake()
    wheels(root,axles,1.244,.462,.3)


def rover():
    root=part("Gaia")
    axles=[.36,-.36]
    box("Steel",0,0,.189,.49,1.128,.227,.058)
    box("Titanium",0,0,.345,.756,1.166,.11,.052)
    box("Gasket",0,0,.411,.731,1.09,.032,.015)
    box("Steel",0,-.105,.462,.67,.78,.113,.054)
    # Exchangeable lipped field crate and divided sample tray.
    for s in [-1,1]:
        box("Titanium",s*.309,-.105,.557,.036,.766,.124,.017)
        box("Titanium",0,-.105+s*.37,.553,.595,.033,.122,.014)
        box("Gasket",0,s*.56,.24,.465,.08,.084,.03)
        box("Ice" if s>0 else "Signal",0,s*.583,.351,.271,.014,.022)
        box("Warm",s*.382,-.105,.347,.008,.535,.024)
    for i in range(-1,2):
        box("Gasket",0,-.105+i*.175,.556,.58,.009,.094)
    box("Gasket",0,.435,.461,.453,.183,.113,.044)
    for s in [-1,1]:
        box("Laminate",s*.134,.526,.467,.076,.015,.063)
    disc("Steel",0,.434,.539,.056,.063)
    disc("Laminate",0,.434,.592,.092,.055)
    disc("Titanium",0,.434,.634,.094,.032)
    disc("Signal",.27,.425,.456,.037,.064)
    bake()
    wheels(root,axles,.40,.143,.125)


shuttle()
freight()
rover()
# Keep door seams and glazing reveals inside R-103 at maximum beam.
for child in bpy.data.objects["Nomad"].children:
    if child.type == 'MESH':
        for vertex in child.data.vertices:
            vertex.co.x *= 1.05/1.056
out = Path(__file__).resolve().parents[1]/'public/models/campus-vehicles.glb'
bpy.ops.export_scene.gltf(filepath=str(out), export_format='GLB', export_extras=True,
                          export_animations=False, export_yup=True, export_texcoords=False)
