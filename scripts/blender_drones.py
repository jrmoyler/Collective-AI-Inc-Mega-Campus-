"""Build the three campus quadcopters as reusable, metre-scale GLB rigs.
blender-5.3.1 -b --factory-startup --python-exit-code 1 -P scripts/blender_drones.py
The Sky Vector plan controls the motor diagonal and the elevation controls the
skids. The CF-09 roof and Terra Axis photo supply survey colour and silhouette.
Coordinates in this file are right handed with -Y forward, Z up.
"""
import bpy
import bmesh
from math import pi, sin, cos, sqrt
from mathutils import Vector, Matrix
from pathlib import Path

OUT = Path(__file__).resolve().parents[1] / 'public/models/campus-drones.glb'
bpy.ops.wm.read_factory_settings(use_empty=True)


def finish(name, rgb, rough, metal=0, glow=0):
    m = bpy.data.materials.new(name)
    m.use_backface_culling = True
    p = m.node_tree.nodes.get('Principled BSDF').inputs
    color = tuple(((c / 255 + .055) / 1.055) ** 2.4 for c in bytes.fromhex(rgb)) + (1,)
    p['Base Color'].default_value = color
    p['Roughness'].default_value = rough
    p['Metallic'].default_value = metal
    if glow:
        p['Emission Color'].default_value = color
        p['Emission Strength'].default_value = glow
    return m


navy = finish('Void navy clearcoat', '0A1628', .26, .24)
alloy = finish('Velocity silver', 'CBD5E1', .29, .7)
cyan = finish('Arc cyan', '00E5FF', .21, .15, 1.35)
black = finish('Graphite', '191D26', .38, .35)
optic = finish('Optical coating', '08263D', .09, .4)
carbon = finish('3K weave', '323540', .73, .08)
white = finish('CF09 porcelain', 'F1F3F6', .25, .2)
grey = finish('Terra Axis tungsten', '34383F', .38, .38)
brass = finish('Charge contacts', 'B79865', .26, .77)
warm = finish('Work light', 'FFE9B1', .24, .1, 1.2)


def link(name, data, parent, loc):
    ob = bpy.data.objects.new(name, data)
    bpy.context.collection.objects.link(ob)
    ob.parent, ob.location = parent, loc
    return ob


class Part:
    """Build a batch for a single mechanical pivot. Rings indexed bottom up."""
    def __init__(self):
        self.v, self.faces, self.mats = [], [], []

    def rings(self, profiles, mat):
        start, n = len(self.v), len(profiles[0])
        last = start + (len(profiles)-1)*n
        for row in profiles:
            self.v.extend(row)
        self.faces.append(tuple(range(start+n-1, start-1, -1)))
        self.mats.append(mat)
        for row in range(start, last, n):
            for i in range(n):
                a, b = row+i, row+(i+1)%n
                self.faces.append((a, b, b+n, a+n))
                self.mats.append(mat)
        self.faces.append(tuple(range(last, last+n)))
        self.mats.append(mat)

    def turned(self, mat, center, profile, n=16, axis=(0,0,1)):
        q = Vector((0,0,1)).rotation_difference(Vector(axis))
        angles = [i*2*pi/n for i in range(n)]
        self.rings([[Vector(center)+q@Vector((r*cos(t), r*sin(t), z))
                     for t in angles] for z, r in profile], mat)

    def rod(self, mat, a, b, r, end=None, n=10):
        diff = Vector(b)-Vector(a)
        self.turned(mat, a, [(0,r),(diff.length,end or r)], n, diff.normalized())

    def case(self, mat, center, size, r, rot=0, fillet=0, n=3):
        x, y, z = (s/2 for s in size)
        ring = []
        for j, (dx,dy) in enumerate([(1,1),(-1,1),(-1,-1),(1,-1)]):
            for i in range(n+1):
                angle = (j+i/n)*pi/2
                ring.append((dx*(x-r)+r*cos(angle),dy*(y-r)+r*sin(angle)))
        layers = [(-z,1),(z,1)]
        if fillet:
            k = 1-fillet/min(x,y)
            layers = [(-z,k),(-z+fillet,1),(z-fillet,1),(z,k)]
        M = Matrix.Rotation(rot,3,'Z')
        self.rings([[Vector(center)+M@Vector((u*s,v*s,h))
                     for u,v in ring] for h,s in layers],mat)

    def save(self, name, parent, loc=(0,0,0)):
        mesh = bpy.data.meshes.new(name)
        mesh.from_pydata(self.v, [], self.faces)
        materials = list(dict.fromkeys(self.mats))
        for m in materials:
            mesh.materials.append(m)
        for f, m in zip(mesh.polygons, self.mats):
            f.material_index = materials.index(m)
        bm = bmesh.new()
        bm.from_mesh(mesh)
        bmesh.ops.recalc_face_normals(bm, faces=list(bm.faces))
        for face in bm.faces:
            face.smooth = True
        for edge in bm.edges:
            edge.smooth = edge.calc_face_angle(0) < .78
        bm.to_mesh(mesh)
        bm.free()
        if carbon in materials:
            uv = mesh.uv_layers.new()
            for loop in mesh.loops:
                x,y,_ = mesh.vertices[loop.vertex_index].co
                uv.data[loop.index].uv = (x*2.5+.5,y*2.5+.5)
        mesh.update()
        return link(name,mesh,parent,loc)


def instruments(p, width, y, z, count, sign=-1):
    # Recessed stacked sensor window with silver lip, thin cyan piping and
    # independent glass optics. Also used by the stabilised survey head.
    for mat, w, h, d in [(black,.012,.018,0),(alloy,.006,.016,.005),
                         (cyan,.002,.013,.007),(black,0,.010,.009)]:
        # Round the ends along the housing's long axis in front elevation.
        start = len(p.v)
        p.case(mat,(0,0,0),(width+w,h+.035,.025),.020,fillet=.002,n=5)
        for i in range(start,len(p.v)):
            x,yy,zz = p.v[i]
            p.v[i] = (x,y+sign*d-zz,z+yy)
    lens = min(.013,width/(count*3))
    for i in range(count):
        x = width*.785*(i/(count-1)-.5)
        # Recess the smaller optical aperture in a dark, stepped barrel.
        pos, axis = (x,y,z), (0,sign,0)
        p.turned(black,pos,[(.020,lens*1.1),(.024,lens),(.025,lens*.89)],16,axis)
        p.turned(optic,pos,[(.025,lens*.83),(.026,lens*.76),(.027,lens*.49)],16,axis)
        p.turned(black,pos,[(.027,lens*.45),(.0275,lens*.4)],12,axis)
        p.turned(cyan,(x-.002,y,z+.003),[(.027,.0015),(.028,.0013)],6,axis)


def sky_body(root):
    b = Part()
    # The radiused six-sided shell follows the orthographic top view.
    outline = [(.084,-.221),(.104,-.219),(.116,-.21),(.162,-.065),
               (.166,-.045),(.166,.046),(.161,.067),(.114,.204),
               (.104,.216),(.084,.221)]
    outline += [(-x,y) for x,y in reversed(outline)]
    def deck(mat, *profile):
        b.rings([[(x*s,y*s,h) for x,y in outline] for h,s in profile],mat)
    deck(alloy,(-.129,.905),(-.123,.98),(-.105,1.001),(-.103,.985))
    deck(black,(-.103,.985),(-.1,.99))
    deck(navy,(-.1,.994),(-.094,1.001),(-.047,1.008),(-.045,1.001))
    deck(black,(-.045,1),(-.043,1))
    deck(navy,(-.043,1.001),(-.04,1.008),(.031,1.007),(.034,.996))
    deck(black,(.034,.995),(.037,.994))
    deck(navy,(.037,1),(.045,.992),(.064,.928),(.065,.915))
    deck(alloy,(.065,.922),(.067,.91))
    deck(black,(.067,.88),(.069,.87))
    deck(carbon,(.069,.854),(.073,.83))
    for s in [-1,1]:
        instruments(b,.161,s*.216,-.072,4,s)
        b.case(cyan,(0,s*.218,.047),(.158,.005,.009),.002)
        # Thin side access panels and the circuit traces around the VS mark.
        for line in [[(-.030,.012),(-.017,-.009),(-.004,.012)],
                     [(.018,.012),(.004,.012),(-.002,.003),(.014,.003),(.009,-.009),(-.005,-.009)]]:
            for (y,z),(yy,zz) in zip(line,line[1:]):
                b.rod(alloy,(s*.1674,s*y,z),(s*.1674,s*yy,zz),.00155,n=6)
        for line in [[(-.034,.020),(-.029,.025),(.028,.025)],
                     [(-.036,.013),(-.019,-.016),(.020,-.016)],
                     [(-.038,-.022),(.015,-.022),(.020,-.016)],
                     [(.020,.012),(.027,.004),(.034,.004)]]:
            for (y,z),(yy,zz) in zip(line,line[1:]):
                b.rod(alloy,(s*.1675,s*y,z),(s*.1675,s*yy,zz),.00055,n=5)
            y,z=line[-1]
            b.turned(alloy,(s*.1675,s*y,z),[(0,.0023),(.0006,.002)],8,(s,0,0))
            b.turned(black,(s*.1681,s*y,z),[(0,.0013),(.0002,.0013)],8,(s,0,0))
        for t in [-1,1]:
            for z in [-.060,.011]:
                b.turned(black,(s*.161,t*.064,z),[(0,.006),(.003,.005)],12,(s,0,0))
                b.turned(alloy,(s*.164,t*.064,z),[(0,.003),(.0005,.0027)],6,(s,0,0))
            panel=[(.156,.083,.032),(.162,.064,.008),(.161,.064,-.061),
                   (.151,.101,-.094),(.124,.186,-.094),(.120,.2,-.061),(.120,.2,.034)]
            for a,c in zip(panel,panel[1:]):
                b.rod(black,(s*a[0],t*a[1],a[2]),(s*c[0],t*c[1],c[2]),.0011,n=5)
        b.case(cyan,(s*.132,0,.0732),(.002,.056,.0008),.0007,n=1)
        for t in [-1,1]:
            b.rod(cyan,(s*.132,t*.028,.0732),(s*.135,t*.035,.0732),.0008,n=5)
            b.rod(cyan,(s*.135,t*.035,.0732),(s*.125,t*.069,.0732),.0008,n=5)
    # Concentric magnetic coupling beneath the belly.
    b.turned(black,(0,0,0),[(-.16,.116),(-.154,.13),(-.14,.136),(-.125,.141)],40)
    b.turned(cyan,(0,0,0),[(-.156,.128),(-.154,.131)],40)
    b.turned(black,(0,0,0),[(-.161,.121),(-.158,.126)],40)
    # Step the circular interface toward the central pickup. Discrete
    # bands and contacts can also be seen looking up after a delivery.
    for m,r,z in [(cyan,.113,-.1613),(black,.111,-.1615),(carbon,.094,-.1617),
                  (black,.084,-.1619),(grey,.076,-.1621),(black,.061,-.1623),
                  (cyan,.037,-.1625),(black,.034,-.1627),(optic,.024,-.163)]:
        b.turned(m,(0,0,0),[(z,r),(z+.0002,r)],32)
    for i in range(8):
        t=i*pi/4
        x,y=cos(t),sin(t)
        b.case(black,(.109*x,.109*y,-.1616),(.023,.016,.002),.004,t,n=2)
        b.turned(brass,(.109*x,.109*y,0),[(-.163,.003),(-.1626,.004)],8)
        b.turned(brass,(.080*x,.080*y,0),[(-.1627,.002),(-.162,.0025)],8)
    # Outrigger feet correspond to ±0.62 m on the heavy-lift dock.
    for s in [-1,1]:
        x=s*.62/3.6
        b.case(black,(x,0,-.333111),(.028,.374,.016),.0135,fillet=.003)
        b.case(black,(x,0,-.323),(.019,.307,.005),.009,fillet=.001)
        for t in [-1,1]:
            b.case(alloy,(x,t*.169,-.325),(.027,.035,.008),.013,fillet=.002)
            # Sculpt the shoulder and foot into a continuous splayed strut.
            a=(s*.112,t*.108,-.114)
            foot=(x,t*.108,-.326)
            axis=Vector(foot)-Vector(a)
            b.turned(alloy,a,[(0,.022),(.023,.017),(.040,.010),(.196,.0065)],14,axis)
            b.turned(black,foot,[(0,.014),(.008,.012),(.024,.0075),(.031,.0075)],14,-axis)
            # Inboard rail track follows the 35 mm release stroke.
            b.case(black,(s*.152,t*.108,-.29333),(.030,.058,.014),.005,fillet=.002,n=2)
            b.case(alloy,(s*.152,t*.108,-.286),(.021,.053,.003),.004,n=2)
    b.save('Monocoque',root)


def payload(root):
    p = Part()
    # Parcel well has a hard width limit of .95 / 3.6 metres.
    for m,z,h,w,d in [(black,-.278111,.016,.238,.18),(alloy,-.267,.009,.26,.202),
                      (navy,-.233,.059,.258,.207),(alloy,-.199,.009,.261,.205),
                      (navy,-.192,.006,.252,.196)]:
        p.case(m,(0,0,z),(w,d,h),.039,fillet=.002,n=5)
    for s in [-1,1]:
        p.case(black,(0,s*.103,-.222),(.156,.006,.016),.002)
        p.case(cyan,(0,s*.106,-.219),(.137,.002,.002),.0008)
        p.turned(cyan,(0,s*.104,-.222),[(0,.009),(.004,.008)],16,(0,s,0))
        p.turned(black,(0,s*.104,-.222),[(.004,.006),(.005,.005)],16,(0,s,0))
        p.turned(cyan,(0,s*.104,-.222),[(.005,.003),(.006,.003)],12,(0,s,0))
        p.case(black,(s*.129,0,-.227),(.003,.087,.012),.002)
        p.case(cyan,(s*.131,0,-.227),(.001,.073,.002),.0006)
        p.case(cyan,(s*.086,0,-.1888),(.008,.052,.001),.003)
        p.case(black,(s*.058,0,-.188),(.031,.045,.006),.005,fillet=.001)
        p.case(black,(s*.057,0,-.179),(.013,.031,.021),.005,fillet=.002)
        for i in range(3):
            p.case(brass,(s*.119,.01*(i-1),-.278),(.003,.006,.005),.001,n=1)
    # Leave a finger recess under the handle. Its top meets the belly
    # coupling at -163 mm without intersecting the charged interface.
    p.case(black,(0,0,-.167),(.125,.031,.008),.006,fillet=.002)
    p.save('Payload',root)
    bar = Part()
    bar.case(black,(0,0,0),(.283,.018,.014),.003,fillet=.001,n=2)
    for t in [-1,1]:
        bar.save('RailFront' if t<0 else 'RailAft',root,(0,t*.325/3.6,-1.056/3.6))


def survey(root, paint):
    b = Part()
    # The atlas shows a shallow swept airfoil with a dark wraparound nose,
    # four suspended feet and slender spars. Keep the optics articulated.
    def fuselage(m, stations):
        rings = []
        for y, half, depth, z in stations:
            rings.append([(half*cos(i*pi/10),y,z+depth*sin(i*pi/10)) for i in range(20)])
        b.rings(rings,m)
    field = paint == grey
    if field:
        # The Terra Axis worksite aircraft has a higher domed crown, blunt
        # nose, shorter tail and wider stance than the white terminal model.
        fuselage(paint,[(-.13,.061,.040,-.003),(-.085,.086,.054,.004),
                        (-.032,.092,.061,.010),(.027,.090,.057,.008),
                        (.091,.068,.042,.002),(.127,.035,.023,-.003)])
        fuselage(optic,[(-.153,.039,.022,-.006),(-.144,.053,.033,-.003),
                        (-.13,.061,.04,-.003)])
        b.turned(black,(0,0,.059),[(0,.042),(.009,.035),(.012,.032)],20)
        b.turned(paint,(0,0,.071),[(0,.031),(.004,.027)],20)
    else:
        fuselage(paint,[(-.141,.055,.037,-.003),
                        (-.086,.075,.052,.004),(.007,.076,.057,.009),
                        (.077,.066,.046,.005),(.141,.05,.026,0),(.166,.021,.013,-.005)])
        fuselage(optic,[(-.178,.028,.016,-.013),(-.167,.045,.024,-.010),
                        (-.146,.055,.032,-.006),(-.141,.055,.037,-.003)])
        b.case(black,(0,.042,.056),(.053,.091,.011),.013,fillet=.003)
        b.case(paint,(0,.042,.062),(.047,.088,.008),.014,fillet=.002)
        # Small swept vertical stabiliser above the tapering tail.
        b.rings([[(dx*w,y+dy*l,z) for dx,dy in [(1,1),(-1,1),(-1,-1),(1,-1)]]
                 for z,w,y,l in [(.012,.009,.121,.035),(.034,.005,.130,.022),(.069,.003,.151,.009)]],paint)
        b.turned(black,(0,-.051,.056),[(0,.011),(.004,.009)],12)
    b.case(black,(0,0,-.043),(.114,.194,.034),.027,fillet=.007)
    for s in [-1,1]:
        lip=-.137 if field else -.153
        b.rod(black,(s*.039,lip,-.021),(s*.039,lip-.01,-.021),.009,.007)
        b.rod(warm,(s*.039,lip-.009,-.021),(s*.039,lip-.012,-.021),.006,.005)
        b.rod(black,(s*.044,-.092,-.036),(s*.044,-.092,-.083),.007)
        b.turned(alloy,(s*.042,-.092,-.083),[(0,.009),(.006,.01),(.011,.007)],12,(s,0,0))
        for t in [-1,1]:
            x=s*(.113 if field else .095)
            y=t*(.075 if field else .088)
            b.rod(black,(s*.052,t*.057,-.024),(x,y,-.084),.012,.008)
            b.turned(black,(x,y,0),[(-.119,.009),(-.087,.012),(-.079,.010),(-.074,.006)],12)
            b.rod(alloy,(x,y,-.105),(x,y,-.11),.011)
            b.case(black,(x,y,-.119),(.02,.044,.011),.009,fillet=.001)
            b.rod(warm,(x,y,-.09),(x,y+t*.013,-.09),.004)
    b.save(root.name+'Hull',root)
    g=Part()
    g.case(black,(0,0,0),(.079,.061,.052),.012,fillet=.008)
    instruments(g,.063,-.021,0,2)
    g.save(root.name+'Gimbal',root,(0,-.092,-.083))


def propulsion(parent, cargo, paint):
    # Arm local Z runs radially through the motor. Linked data gives all
    # motors shared geometry and separate clockwise/counterclockwise props.
    radius = .915/2 if cargo else .65/2
    # Solve the rectangular propeller centres from the 980 x 915 mm
    # envelope and 915 mm diagonal stated in the concept sheet.
    delta = (.980-.915)/2 if cargo else 0
    x = (sqrt(2*radius**2-delta**2)+delta)/2
    offset_y = x-delta
    r = .49-x if cargo else .123
    hub_z = .42-1.228/3.6-.013 if cargo else .041
    z = 0 if cargo else .018 if paint == grey else .004
    rod = Part()
    if cargo:
        # Broad flared shoulder fillets, silver flanges, black spar web.
        rod.case(black,(0,0,0),(.035,.034,radius),.005,n=2)
        for s in [-1,1]:
            rod.case(paint,(0,s*.016,0),(.032,.006,radius-.025),.002,n=2)
        rod.case(black,(0,0,radius/2-.038),(.038,.038,.011),.005,fillet=.001,n=2)
        rod.rings([[(w*cos(i*pi/8),w*sin(i*pi/8),z) for i in range(16)]
                   for z,w in [(-.063,.043),(-.033,.036),(-.011,.025),(.001,.023)]],alloy)
        rod.turned(black,(0,0,0),[(-.031,.037),(-.029,.038),(-.023,.035),(-.021,.033)],16)
    else:
        # Aerodynamic tapered arms in the same finish as the main shell.
        rod.rings([[(w*cos(i*pi/8),h*sin(i*pi/8),z) for i in range(16)]
                   for z,w,h in [(-.11,.041,.021),(-.055,.031,.016),(.061,.017,.010),
                                 (.132,.014,.009),(.151,.016,.011)]],paint)
        rod.case(black,(0,0,.127),(.030,.021,.007),.006,fillet=.001,n=2)
    motor=Part()
    motor.turned(black,(0,0,0),[(-.047,.021),(-.044,.031),(-.038,.035),(.027,.035),(.031,.032)],20)
    motor.turned(alloy,(0,0,0),[(-.037,.0355),(-.029,.0355)],20)
    motor.turned(cyan if cargo else paint,(0,0,0),[(.013,.036),(.018,.036)],20)
    motor.turned(black,(0,0,0),[(.031,.02),(.034,.029),(.036,.026),(hub_z-.003,.022),(hub_z,.020)],16)
    motor.turned(alloy,(0,0,0),[(.011,.036),(.013,.036)],20)
    motor.turned(alloy,(0,0,0),[(.018,.036),(.020,.036)],20)
    if not cargo:
        motor.turned(paint,(0,0,0),[(.020,.036),(.034,.034),(.044,.023),(.045,.018)],20)

        motor.v=[(a*.68,b*.68,c*.82) for a,b,c in motor.v]

    blade=Part()
    blade.turned(black,(0,0,0),[(-.011,.024),(.009,.024),(.012,.016)],20)
    blade.turned(alloy,(0,0,0),[(.012,.013),(.0125,.012)],16)
    blade.turned(black,(0,0,0),[(.0125,.010),(.0128,.009)],16)
    blade.turned(alloy,(0,0,0),[(.0128,.006),(.013,.005)],6)
    if not cargo:
        blade.v=[(a*.7,b*.7,c*.8) for a,b,c in blade.v]
    for s in [-1,1]:
        rows=[]
        for u,chord,sweep,twist in [(.10,.05,0,.41),(.21,.089,.022,.34),(.35,.123,.051,.23),
                                     (.67,.088,.035,.18),(.96,.042,.018,.11),(1,.014,.015,.10)]:
            row = []
            for j in range(8):
                a=j*pi/4
                y=cos(a)*chord
                row.append((s*r*sqrt(max(0,u**2-(y+sweep)**2)),s*r*(y+sweep),r*(sin(a)*.009+y*twist)))
            rows.append(row)
        blade.rings(rows,white if paint == white else black)
    for i,(sx,sy) in enumerate([(1,-1),(-1,-1),(-1,1),(1,1)]):
        tip = Vector((sx*x,sy*offset_y,z))
        if not i:
            refs=[part.save(parent.name+name+'0',parent)
                  for name,part in zip(['Arm','Motor','Rotor'],[rod,motor,blade])]
            arm,bell,prop=refs
        else:
            arm,bell=[link(ref.name[:-1]+str(i),ref.data,parent,(0,0,0)) for ref in refs[:2]]
            if i==1:
                # Mirror pitch and sweep for the counter-rotating pair.
                blade.v=[(a,-b,c) for a,b,c in blade.v]
                prop=blade.save(parent.name+'Rotor1',parent)
                pair=[refs[2].data,prop.data]
            else:
                prop=link(parent.name+'Rotor'+str(i),pair[i%2],parent,(0,0,0))
        arm.location=tip/2
        arm.rotation_mode='QUATERNION'
        arm.rotation_quaternion=tip.normalized().to_track_quat('Z','Y')
        bell.location=tip
        prop.location=tip+Vector((0,0,hub_z))


sky = link('SkyVector',None,None,(0,0,0))
sky_body(sky)
payload(sky)
propulsion(sky, True, alloy)
for name, x, paint in [('VectorHub',1.18,white),('TerraAxis',-1.18,grey)]:
    obj = link(name,None,None,(x,0,0))
    survey(obj,paint)
    propulsion(obj,False,paint)

bpy.ops.export_scene.gltf(filepath=str(OUT),export_format='GLB',export_yup=True,
                          export_animations=False,export_extras=False)
