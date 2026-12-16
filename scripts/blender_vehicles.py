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
finish("Laminate", (.003, .012, .022), .09, .42)
finish("Gasket", (.012, .016, .023), .61, .12)
finish("Steel", (.13, .155, .198), .38, .66)
finish("Warm", (1, .53, .09), .28, .18, .85)
finish("Ice", (.32, .78, 1), .25, .1, 2.0)
finish("Signal", (.98, .03, .01), .28, .05, 1.2)
finish("Rubber", (.018, .019, .022), .86, 0)
finish("Alloy", (.29, .35, .45), .19, .87)

finish("Rim", (.045, .062, .082), .29, .7)
finish("Cabin", (1, .505, .093), .36, .11, 3.8)
finish("Canopy", (.008, .016, .032), .11, .23)
finish("Rail", (.001, .309, .78), .19, .22, 1.62)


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


def lens(mat, x, y, z, profile, n=16):
    """Front-facing revolved shape, built from depth and radius pairs."""
    loft(mat, [[(x+r*cos(i*2*pi/n), y+d, z-r*sin(i*2*pi/n))
                for i in range(n)] for d,r in profile])


def arches(mat, profile, axles, radius):
    # Insert wheel-arch points directly in the beltline. The cut-outs
    # are open below and the first 3 cm turn inward to form a rolled lip.
    loops = []
    for row, (height, w, front, back, r) in enumerate(profile):
        corners = rounded(height, w, front, back, r)
        left = []
        for y in sorted(axles, reverse=True):
            # Keep the arch cheeks upright below the hub. The small
            # haunch at either end lets the lower valance stay level.
            opening = radius+.045
            left.append((-w,y+opening+.017,height))
            for j in range(19):
                angle = j*pi/18
                arch = opening*sin(angle)+radius
                h = max(height, arch+min(row,1)*.023+row*.009)
                # Keep the outer lip nearly flush as the sill rolls under.
                x = profile[2][1]-.003 if row == 1 else w
                left.append((-x, y+opening*cos(angle), h))
            left.append((-w,y-opening-.017,height))
        right = [(-x,y,z) for x,y,z in reversed(left)]
        loops.append(corners[:14]+left+corners[14:]+right)
    loft(mat, loops, False)


def wheels(root, axles, width, r, tire):
    part(root.name+"_Axle", root, (width-tire/2, axles[0], r))
    # One reusable wheel asset, instanced about each axle by the viewer.
    def lathe(mat, profile, n=28, caps=False):
        loft(mat, [[(a*tire, r*b*cos(i*2*pi/n), r*b*sin(i*2*pi/n))
                    for i in range(n)] for a,b in profile], caps)
    lathe("Rubber", [(-.49,.65),(-.5,.84),(-.44,.96),(-.32,1),
                     (-.17,1),(-.15,.975),(-.13,1),(.13,1),(.15,.975),(.17,1),
                     (.32,1),(.44,.96),(.49,.87),(.5,.82),(.49,.65)])
    lathe("Steel", [(-.49,.65),(.25,.65)], caps=True)
    lathe("Alloy", [(.24,.67),(.48,.68),(.50,.62),(.44,.61),(.32,.61)])
    lathe("Alloy", [(.22,.215),(.446,.215),(.474,.174)], 16, caps=True)
    lathe("Rim", [(.467,.148),(.492,.122)], 16, caps=True)
    for i in range(8):
        a = i*pi/4
        loft("Rim", [[(s*tire, r*b*cos(a+k), r*b*sin(a+k))
                         for b,k in [(.13,-.23),(.64,.025),(.64,.27),(.13,.34)]]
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
    band("Gasket",[(.95,1.044,2.982,-2.98,.66),(1.015,1.05,2.98,-2.97,.66)])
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
    for material,dz,half in [("Gasket",-.006,1.00),("Canopy",0,.956)]:
        loft(material,[[(x,.24+end*(half-max(abs(x)-.63,0)*.41),z+dz)
                        for x,z in canopy] for end in [-1,1]],False,True,False)
    for side in [-1,1]:
        box("Gasket",side*.787,.24,2.563,.05,1.845,.04)
        # Polished shoulder bands between the roof and upper side windows.
        for y,span in [(-1.29,.465),(.24,.904),(1.476,.246)]:
            loft("Canopy", [[(side*x,y+k*(span-dy),z) for k in [-1,1][::side]]
                            for x,z,dy in [(.986,2.301,0),(.926,2.451,.009),
                                           (.828,2.548,.035)]],
                 False,True,False)
    # Black upper edge of the front console and an inset operator screen.
    box("Gasket",0,2.506,.857,1.81,.487,.218,.169)
    box("Steel",0,2.52,.985,1.69,.281,.074,.09)
    box("Canopy",0,2.38,1.067,.493,.104,.204,.04)
    for end in [-1,1]:
        box("Gasket",0,end*2.341,2.214,1.61,.182,.169,.082)
    # A front destination indicator, two corner markers and a lower blind.
    box("Gasket",0,2.647,2.111,1.094,.105,.186,.037,tilt=-.067)
    box("Cabin",0,2.715,2.098,.098,.025,.049)
    box("Cabin",0,2.773,2.051,.074,.018,.032)
    for x in [-.45, .45]:
        box("Ice",x,2.714,2.095,.106,.023,.021)
    box("Canopy",0,2.849,.906,1.186,.104,.412,.042)
    box("Steel",0,2.911,.819,.068,.031,.168)
    for side in [-1,1]:
        # Wiper arms parked against the lower windscreen.
        for z,w,y in [(1.094,.018,2.915),(1.127,.012,2.922)]:
            box("Gasket",side*.272,y,z,.514,.015,w)
    box("Steel",0,.24,2.698,.019,1.917,.004)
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
            # The lamps wrap around the nose, aligned with the pillar light.
            # Use a curved reveal instead of rectangular pods jutting out.
            for mat,depth,arc,half in [("Steel",.008,.203,.125),
                                       ("Gasket",.014,.171,.103),
                                       ("Ice" if end>0 else "Signal",.020,.126,.081)]:
                lamp=[]
                for dz,spread in [(-1,.52),(-.67,.91),(.4,1),(1,.68)]:
                    angles=[.797+spread*arc*k/3 for k in range(-3,4)]
                    lamp.append([(side*(.405+(.645+depth)*cos(a)),
                                  end*(2.342+(.645+depth)*sin(a)),.438+dz*half)
                                 for a in angles][::side*end])
                loft(mat,lamp,False,True,False)
            for z in [.29,.361,.432]:
                box("Gasket",side*.515,end*2.967,z,.112,.032,.032)
            box("Gasket",side*.55,end*2.406,2.05,.084,.072,.388)
            box("Canopy",side*.55,end*2.43,1.875,.18,.11,.069)
            box("Cabin",side*.55,end*2.49,1.87,.104,.016,.034)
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
                box("Cabin",side*.764,end*y,1.58,.013,.46,.02)
            disc("Warm",side*.735,end*.76,1.514,.016,1.49,10)
            box("Gasket",side*1.048,end*.81,.591,.013,.019,.705)
        box("Steel",side*1.043,0,.561,.017,1.58,.69)
        box("Gasket",side*1.053,.12,.563,.003,.014,.687)
        box("Warm",side*1.053,0,.208,.006,1.512,.024)
        # Luminous seat-back trim and suspended cabin lights seen through glass.
        for y in [-1.545,-.905,.457,1.177,1.865]:
            box("Cabin",side*.957,y,2.103,.027,.448,.044)
            box("Cabin",side*.937,y,1.166,.029,.424,.019)
        box("Gasket",side*1.042,0,.217,.015,1.65,.062)
        box("Warm",side*1.051,.12,.518,.01,.119,.372)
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
        box("Gasket",side*1.246,0,.869,.004,4.208,.143)
        box("Rail",side*1.249,0,.877,.002,3.984,.049)
        for y in [-1.937,1.937]:
            box("Steel",side*1.246,y,.602,.006,.351,.33)
            box("Canopy",side*1.249,y,.602,.001,.262,.253)
            box("Alloy",side*1.2495,y,.662,.001,.132,.025)
        # Load-body seam and contrasting corner protection.
        box("Steel",side*1.247,-1.445,3.388,.004,6.885,.072)
        box("Gasket",side*1.247,-1.445,1.214,.004,6.872,.019)
        box("Gasket",side*1.186,2.145,2.262,.098,.076,2.346)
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
        box("Steel",0,-4.992,1.184+i*.18,2.27,.009,.016)
    for x in [-.71,.71]:
        box("Alloy",x,-4.992,2.211,.038,.015,2.087)
        for z in [1.272,2.297,3.172]:
            box("Gasket",x,-4.993,z,.091,.014,.056)
        box("Alloy",x*.796,-4.993,1.381,.325,.014,.041)
        box("Warm",x*1.395,-4.993,1.114,.201,.014,.037)
    box("Gasket",0,-4.993,2.276,.016,.014,2.291)
    box("Steel",0,-4.865,.513,2.43,.24,.152,.04)
    arches("Titanium",[(.248,1.18,4.935,2.197,.21),(.342,1.232,4.969,2.178,.208),
                       (1.12,1.25,4.964,2.178,.19),(1.46,1.249,4.943,2.178,.19)],[3],.462)
    band("Laminate",[(1.46,1.243,4.943,2.178,.19),(2.115,1.219,4.831,2.178,.192),
                     (2.595,1.18,4.683,2.178,.19)])
    band("Titanium",[(2.595,1.187,4.683,2.178,.19),(2.916,1.165,4.507,2.18,.205),
                     (3.169,1.138,4.211,2.184,.214),(3.376,1.071,3.731,2.184,.217),
                     (3.438,.985,3.249,2.194,.207)],True)
    # Rolled roof intake from CF-09, with a dark recessed mouth.
    band("Gasket",[(3.275,.574,3.843,2.752,.109),
                   (3.406,.545,3.746,2.782,.091),
                   (3.459,.538,3.689,2.802,.068)],True)
    band("Alloy",[(3.437,.562,3.726,2.782,.079),
                  (3.464,.557,3.701,2.786,.074),
                  (3.497,.496,3.578,2.839,.067)],True)
    box("Canopy",0,3.777,3.407,.872,.044,.071,tilt=-.085)
    box("Alloy",0,4.637,2.715,.201,.02,.061,tilt=-.035)
    # Closing the cab corners preserves a dark lip above the grille.
    band("Gasket",[(1.403,1.25,4.956,2.178,.193),(1.46,1.25,4.951,2.178,.193)])
    box("Steel",0,4.936,.29,2.094,.112,.091,.054)
    box("Gasket",0,4.953,.73,1.473,.08,.82,.035)
    for i in range(4):
        box("Steel",0,4.993,.443+i*.162,1.265+i*.044,.014,.049)
    box("Alloy",0,4.967,1.267,.31,.037,.073)
    box("Warm",0,4.987,1.267,.142,.009,.036)
    for side in [-1,1]:
        box("Gasket",side*.957,4.881,.703,.375,.223,.392,.09)
        # CF-09 triangular blue lamp beneath an upright camera pod.
        for mat,w,d,y in [("Rail",.169,.097,4.996),("Ice",.121,.064,4.999)]:
            loft(mat,[[(side*(.957+k*half),y,z) for k in [1,-1][::side]]
                      for z,half in [(.699-d,w),(.699,w*.876),(.699+d,w*.419)]],
                 False,False,False)
        box("Warm",side*1.133,4.96,.726,.036,.074,.109)
        # Continue the silver A-pillar around the swept windshield edge.
        loft("Alloy", [[(side*(w-r+(r+.006)*cos(a)),f-r+(r+.006)*sin(a),z)
                         for a in [.427,.604,.781][::side]]
                       for z,w,f,r in [(1.46,1.243,4.943,.19),(2.115,1.219,4.831,.192),
                                       (2.595,1.18,4.683,.19),(2.916,1.165,4.507,.205),
                                       (3.169,1.138,4.211,.214),(3.376,1.071,3.731,.217)]],
             False,True,False)
        box("Ice",side*.521,4.711,2.581,.101,.038,.046)
        # Cab door trailing panel and the rising lower edge of side glass.
        for z0,z1,w0,w1,y0,y1 in [(1.46,2.115,1.25,1.23,4.61,3.31),(2.115,2.595,1.23,1.188,3.31,3.31)]:
            loft("Titanium", [[(side*w,y,z) for y in [2.34,front][::side]]
                              for z,w,front in [(z0,w0,y0),(z1,w1,y1)]],False,True,False)
        box("Steel",side*1.237,3.18,1.75,.025,.15,.037)
        loft("Alloy", [[(side*w,y+dy,z) for dy in [-.075,.005][::side]]
                       for z,w,y in [(1.46,1.25,4.61),(2.115,1.234,3.31)]],
             False,False,False)
        box("Gasket",side*1.248,2.492,1.095,.004,.022,1.14)
        for i in range(3):
            box("Gasket",side*1.248,2.81,1.425-i*.061,.004,.476,.024)
        box("Steel",side*1.203,4.687,2.186,.081,.21,.289,.033)
        box("Rail",side*.956,4.988,.505,.276,.019,.019)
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
    # Battery service drawer with an inset centre plate, guarded corners
    # and a finned compute housing under the front sensor bridge.
    box("Steel",0,0,.189,.49,1.128,.227,.058)
    box("Gasket",0,0,.173,.541,.402,.157,.034)
    box("Steel",0,0,.185,.577,.346,.147,.019)
    for s in [-1,1]:
        box("Gasket",s*.291,0,.18,.007,.292,.097)
        for i in range(-3,4):
            box("Titanium",s*.297,i*.036,.18,.007,.017,.073)
        box("Alloy",s*.223,0,.095,.022,.454,.047)
        box("Gasket",s*.306,.424,.243,.069,.138,.13,.014)
        for i in range(4):
            box("Steel",s*.336,.381+i*.028,.238,.021,.011,.084)
    box("Titanium",0,0,.345,.756,1.166,.11,.052)
    box("Gasket",0,0,.411,.731,1.09,.032,.015)
    box("Steel",0,-.105,.462,.67,.78,.113,.054)
    # Exchangeable lipped field crate and divided sample tray.
    for s in [-1,1]:
        box("Titanium",s*.309,-.105,.557,.036,.766,.124,.017)
        box("Titanium",0,-.105+s*.37,.553,.595,.033,.122,.014)
        box("Gasket",0,s*.56,.24,.465,.08,.084,.03)
        box("Ice" if s>0 else "Signal",0,s*.583,.351,.271,.014,.022)
        box("Gasket",s*.378,-.105,.347,.01,.557,.039)
        box("Warm",s*.384,-.105,.347,.004,.511,.013)
        # Captured hand grips, retaining clips and stacked crate lip.
        box("Gasket",s*.327,-.105,.561,.008,.162,.05,.003)
        box("Alloy",s*.337,-.105,.581,.027,.169,.011,.005)
        box("Alloy",s*.311,-.105,.615,.046,.774,.013,.006)
        box("Alloy",0,-.105+s*.37,.614,.599,.042,.012,.005)
        for y in [-.389,.177]:
            box("Gasket",s*.334,y,.498,.031,.058,.067,.008)
            box("Alloy",s*.345,y,.507,.018,.035,.044,.007)
            disc("Steel",s*.344,y,.427,.011,.013,8)
        for y in [-.51,.51]:
            disc("Gasket",s*.31,y,.427,.009,.004,8)
        box("Steel",s*.197,.583,.349,.015,.013,.049)
        lens("Gasket",s*.264,.581,.35,[(-.011,.02),(.006,.018)])
        lens("Laminate",s*.264,.587,.35,[(-.003,.014),(.002,.011)])
    for i in range(-1,2):
        box("Gasket",0,-.105+i*.175,.556,.58,.009,.094)
    for j in [-1,1]:
        box("Gasket",j*.094,-.105,.556,.007,.708,.094)
    for i in range(-4,5):
        box("Gasket",0,.565,.151+i*.009,.283,.007,.004)
    # Recessed service panel and charge state on the trailing face.
    box("Gasket",0,-.566,.149,.324,.009,.074)
    box("Steel",-.055,-.571,.149,.179,.007,.054)
    for i in range(4):
        box("Warm",.056+i*.027,-.572,.15,.018,.004,.025)
    for side in [-1,1]:
        box("Steel",side*.194,-.596,.24,.031,.006,.059)
    box("Gasket",0,.435,.461,.453,.183,.113,.044)
    for s in [-1,1]:
        lens("Steel",s*.134,.526,.467,[(-.003,.044),(.011,.042),(.018,.037)])
        lens("Gasket",s*.134,.544,.467,[(-.001,.034),(.001,.03)])
        lens("Laminate",s*.134,.546,.467,[(-.002,.028),(.005,.023),(.008,.014)])
        lens("Ice",s*.052,.526,.468,[(0,.005),(.002,.005)],10)
    disc("Steel",0,.434,.539,.056,.063)
    disc("Gasket",0,.434,.567,.095,.021,24)
    disc("Laminate",0,.434,.592,.092,.055,24)
    disc("Steel",0,.434,.617,.094,.007,24)
    for i in range(4):
        a=i*pi/2
        disc("Steel",.064*cos(a),.434+.064*sin(a),.648,.006,.004,8)
    disc("Titanium",0,.434,.633,.094,.029,24)
    disc("Alloy",0,.434,.648,.038,.003)
    disc("Warm",.27,.425,.435,.046,.017)
    disc("Gasket",.27,.425,.453,.021,.021)
    disc("Signal",.27,.425,.47,.036,.023)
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
