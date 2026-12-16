"""M1 walking service android, in millimetres. Run from the repository root:
blender -b -t 2 --factory-startup -P scripts/blender_animus_prime.py

Connected Mega Campus M1 supplies the white enclosures, dark exposed spine,
temple optics and parcel grip. Titan Works CF-08 and Animus Prime supply the
bearing packs, black bellows and segmented digits. R-101 is an envelope only.
The exported GLB is an articulated hard-surface hierarchy. Each object origin
is a mechanical hinge shared with the runtime's terrain-following IK.
"""
from math import sin, cos, tau, copysign
from pathlib import Path
import bpy
from mathutils import Vector

bpy.ops.wm.read_factory_settings(use_empty=True)
parts = {}
finishes = []


def material(name, rgb, metal, roughness, emission=0):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    node = m.node_tree.nodes.get("Principled BSDF")
    linear = tuple((c / 255)**2.2 for c in bytes.fromhex(rgb)) + (1,)
    node.inputs['Base Color'].default_value = m.diffuse_color = linear
    node.inputs['Metallic'].default_value = metal
    node.inputs['Roughness'].default_value = roughness
    node.inputs['Emission Color'].default_value = linear
    node.inputs['Emission Strength'].default_value = emission
    finishes.append(m)
    return len(finishes)-1


white = material("Porcelain composite", 'e3e7f1', .17, .27)
pearl = material("Ceramic edging", 'b3bdc6', .45, .28)
seal = material("Graphite elastomer", '15191e', .08, .60)
frame = material("Dark alloy", '353c46', .7, .3)
steel = material("Turned titanium", '9da9b8', .83, .23)
glass = material("Smoked optics", '051322', .30, .085)
gold = material("Brass contacts", 'd69949', .7, .31)
status = material("Status LED", '1c9afa', .03, .32, 1.4)
kraft = material("Kraft board", 'af6d39', .01, .81)
tape = material("Tape", 'deb487', .01, .49)


def gltf(point):
    x, y, z = point
    return (x/1000, -z/1000, y/1000)


def joint(name, parent, offset):
    global obj, vertices, faces, colors, shades
    vertices, faces, colors, shades = [], [], [], []
    obj = bpy.data.objects.new(name, bpy.data.meshes.new(name + " shell"))
    bpy.context.collection.objects.link(obj)
    parts[name] = obj
    if parent:
        obj.parent = parts[parent]
    obj.location = gltf(offset)


def finish():
    mesh = obj.data
    mesh.from_pydata(vertices, [], faces)
    palette = sorted(set(colors))
    for index in palette:
        mesh.materials.append(finishes[index])
    for face, mat, smooth in zip(mesh.polygons, colors, shades):
        face.material_index = palette.index(mat)
        face.use_smooth = smooth
    mesh.update()


def loft(mat, rings, n=16, power=1, origin=(0,0,0), axis=(0,1,0), smooth=True, rise=None):
    """Swept superellipse. Each row is height, half-width, half-depth, fore, lateral."""
    v = Vector(axis).normalized()
    w = Vector((0,0,1) if abs(v.z) < .97 else (0,-1,0))
    u = v.cross(w).normalized()
    w = u.cross(v)
    base = len(vertices)
    def signed(x):
        return copysign(abs(x)**power, x)
    for k, row in enumerate(rings):
        y, rx, rz, z, x = (*row, 0, 0)[:5]
        for i in range(n):
            a = i*tau/n
            p = Vector(origin)+u*(x+rx*signed(sin(a)))+v*y+w*(z+rz*signed(cos(a)))
            if rise:
                p.y += rise(k, a)
            vertices.append(gltf(p))
            if k:
                lo = base+(k-1)*n
                j = (i+1)%n
                faces.append((lo+i,lo+j,lo+n+j,lo+n+i))
                colors.append(mat)
                shades.append(smooth)
    end = base+(len(rings)-1)*n
    faces.extend([tuple(range(base+n-1,base-1,-1)), tuple(range(end,end+n))])
    colors.extend([mat,mat])
    shades.extend([False,False])


def rod(mat, start, end, r, n=10):
    axis = Vector(end)-Vector(start)
    loft(mat, [(0,r,r),(axis.length,r,r)], n, origin=start, axis=axis)


def bevel(mat, centre, size, radius, power=.3, n=12):
    x,y,z = [v*.5 for v in size]
    loft(mat, [(-y,x-radius,z-radius),(-y+radius,x,z),(y-radius,x,z),
               (y,x-radius,z-radius)], n,power,centre)


def hub(x, y, z, r, half, side):
    for mat, a, b, radius in [(seal,-half,half,r),(steel,half,half+3,r*.82),
                              (frame,half+3,half+5,r*.72),(seal,half+5,half+6,r*.44),
                              (steel,half+6,half+7,r*.21)]:
        rod(mat,(x+side*a,y,z),(x+side*b,y,z),radius,16)


# R-101. 86.5 mm sole, 430 mm lower leg, 440 mm femur. Neutral crown at 1.800 m.
joint("Pelvis", None, (0,956.5,0))
loft(frame,[(-70,55,64),(-32,122,85),(37,150,95),(64,116,93)],20,.77)
loft(frame,[(-75,38,57,10),(-70,44,64,14),(15,102,84,12),(36,131,88,12),
            (59,141,94,8),(71,129,85,8)],20,.8)
for s in (-1,1):
    bevel(frame,(s*125,15,0),(69,93,162),23,.78)
# Separate posterior service disconnect, recessed flush contacts.
bevel(seal,(0,20,-94),(113,65,16),6)
bevel(steel,(0,20,-103),(81,42,5),2)
for i in range(-2,3):
    rod(gold,(i*14,20,-106),(i*14,20,-109),5)
finish()

joint("Torso","Pelvis",(0,70,0))
loft(seal,[(-8,103,83),(39,95,76),(167,113,87),(211,135,96)],18,.9)
for y in (8,35,62,89,116,143):
    r = 98+abs(y-35)*.15
    loft(frame, [(y,r,84),(y+4,r+2,86),(y+23,r,84)],20,.86)
for s in (-1,1):
    rod(steel,(s*88,21,-52),(s*120,224,-59),12)
    rod(seal,(s*109,124,-57),(s*125,240,-59),17)

loft(frame, [(155,106,83),(180,123,99,-9),(310,164,111,-8),(406,171,92,-8),
             (454,142,81,-6),(484,79,65,-4)],24,.8)
# The bottom hem sweeps up toward the sternum over the dark midriff.
# Keep the lip and breastplate in the same section coordinates.
def hem(a):
    return max(0, cos(a))**4 * 68

loft(pearl,[(177,112,92,15),(181,120,98,14),(187,122,98,14)],
     32,.82,rise=lambda k,a: hem(a))
loft(white,[(184,119,98,14),(192,125,102,14),(226,141,109,16),
            (302,164,116,15),(350,168,114,14),(426,166,98,10),(458,143,94,6),
            (488,85,76,2),(493,72,73)],32,.82,
     rise=lambda k,a: hem(a) * (1,1,.85,.25,0,0,0,0,0)[k])
# Graphite dorsal service fairing, flush louvers, ceramic shoulder collar.
for s in (-1,1):
    rod(pearl,(s*5,277,130),(s*76,306,121),1.5)
    bevel(seal,(s*69,318,-95),(98,201,48),19,.65)
    for y in (282,300,318,336,354):
        bevel(frame,(s*68,y,-120),(61,8,5),2)
bevel(frame,(0,323,-114),(39,202,36),9)
for y in range(249,410,27):
    bevel(steel,(0,y,-135),(34,11,12),3)
for mat,start,end,r in [(frame,125,130,15),(pearl,130,132,11),(glass,132,134,9),
                        (status,134,135,4)]:
    rod(mat,(0,350,start),(0,350,end),r,24)
finish()

joint("Neck","Torso",(0,500,0))
rod(seal,(0,-23,0),(0,101,0),51,18)
for y in range(-6,89,17):
    rod(frame,(0,y,0),(0,y+10,0),54,18)
for s in (-1,1):
    rod(steel,(s*42,1,-26),(s*51,89,5),7)
finish()

joint("Head","Neck",(0,140,0))
# Tapered chin, temple and brow are continuous across the crown. The
# lower cheeks taper toward the front to leave the neck boot visible.
loft(frame,[(-97,34,39,24),(-64,59,67,22),(-18,81,93),(50,79,85),(73,54,79)],24)
loft(white,[(-102,24,26,48),(-98,37,33,50),(-77,48,40,53),
            (-45,63,48,51),(-18,72,58,44),(9,75,62,39),(29,78,60,43),
            (39,78,58,43),(49,72,56,42)],28,.78)
loft(white,[(-42,53,53,-43),(-24,70,68,-36),(4,83,91,-16),(31,84,108,-5),
            (42,84,109,-4),(71,82,105,-5),(98,71,89,-11),
            (118,52,64,-13),(130,31,34,-14),(133.5,12,17,-14)],28,.91)
for s in (-1,1):
    # High-mounted optical pods with a dark swept cheek recess.
    loft(seal,[(-47,4,7,-1,-s*10),(-16,13,31),(16,15,43),
               (36,15,36),(51,10,22),(56,6,12)],16,.93,(s*73,4,-8))
    rod(white,(s*71,-10,27),(s*45,-78,52),12)
    hub(s*76,19,-9,34,14,s)
    rod(glass,(s*97,19,-9),(s*98,19,-9),20,18)
    rod(status,(s*98,19,-9),(s*99,19,-9),15,16)
    rod(white,(s*99,19,-9),(s*100,19,-9),5,12)

    # Each dark camera recess wraps around its own curved cheek.
    loft(glass,[(-13,15,9),(-10,25,10),(6,27,10),(13,22,9)],
         16,.70,(s*32,12,94),(-s*.12,1,0))
    rod(frame,(s*31,12,100),(s*31,12,105),9,16)
    rod(glass,(s*31,12,105),(s*31,12,107),7,16)
    rod(status,(s*31,12,107),(s*31,12,108),2)
    rod(pearl,(s*48,-30,86),(s*32,-81,81),1.6)
    rod(pearl,(0,-57,99),(s*19,-54,96),1.7)
loft(white,[(-30,9,6,101),(-24,11,10,102),(8,7,6,100)],12,.68)
finish()

for s, suffix in ((-1,"L"),(1,"R")):
    joint("Shoulder"+suffix,"Torso",(s*190,440,0))
    loft(seal,[(-79,38,45),(-62,61,63),(-21,73,76),(12,72,77),
               (42,61,66),(59,48,51),(68,27,27),(71,11,14)],18)
    loft(white,[(-56,33,53,0,s*38),(-30,38,73,0,s*36),(6,40,76,0,s*39),
                (41,32,66,0,s*36),(61,23,46,0,s*25),(73,14,23,0,s*14)],16,.84)
    # Cap service port visible on the side of the right operator in M1.
    for mat,x,r in ((pearl,80,27),(frame,82,23),(seal,84,20),(steel,85,6)):
        rod(mat,(s*(x-6),8,0),(s*x,8,0),r,16)
    rod(frame,(0,-58,0),(0,-260,0),39,14)
    loft(white,[(-241,39,41),(-223,46,52),(-126,53,55),(-58,53,58),(-41,44,51)],16)
    loft(pearl,[(-239,40,44),(-232,43,48),(-229,43,48)],16)
    rod(steel,(s*24,-226,-31),(s*24,-264,-27),8)
    rod(steel,(-s*24,-226,-31),(-s*24,-264,-27),8)
    finish()
    joint("Elbow"+suffix,"Shoulder"+suffix,(0,-290,0))
    hub(0,0,0,44,41,s)
    rod(frame,(0,-19,0),(0,-252,0),32,14)
    for j in (-1,1):
        rod(steel,(j*27,-38,-11),(j*20,-220,-21),9)
    loft(white,[(-213,34,32,7),(-174,45,42,7),(-95,53,57,7),
                (-45,48,53,7),(-38,39,43,7)],16,.72)
    loft(frame,[(-196,4,6,-14,s*38),(-176,6,13,-14,s*41),
                (-89,8,22,-14,s*49),(-69,4,16,-14,s*49)],12,.67)
    rod(seal,(s*37,-191,-14),(s*49,-80,-14),5)
    for y in (-48,-175):
        rod(steel,(s*37,y,12),(s*(46 if y==-175 else 52),y,12),5)
    for y,r,mat in ((-238,36,steel),(-222,35,seal),(-216,38,pearl)):
        rod(mat,(0,y,0),(0,y+7,0),r,16)
    finish()
    joint("Wrist"+suffix,"Elbow"+suffix,(0,-260,0))
    hub(0,0,0,26,16,s)
    bevel(frame,(0,-51,0),(40,76,81),13,.61)
    bevel(pearl,(s*18,-50,0),(16,64,71),6,.57)
    # Four three-link digits and an opposing thumb. Titanium knuckles with dark bearings.
    for i,length in enumerate((64,79,85,76)):
        z = i*20-30
        p = (0,-84,z)
        for fraction,inset in ((.44,-1),(.34,-7),(.22,-14)):
            q=(s*inset,p[1]-length*fraction,z)
            rod(seal,(p[0],p[1],z-9),(p[0],p[1],z+9),9)
            rod(steel,p,q,7.5,8)
            p=q
    rod(frame,(0,-26,29),(-s*20,-62,54),13)
    rod(steel,(-s*20,-62,54),(-s*21,-99,55),11)
    finish()

    joint("Hip"+suffix,"Pelvis",(s*100,0,0))
    hub(0,-34,0,70,50,s)
    rod(frame,(0,-45,0),(0,-403,0),50,14)
    loft(white,[(-388,51,51,5),(-363,55,60,6),(-276,64,75,8),(-188,74,86,5),
                (-125,76,87,4),(-75,68,77,4),(-47,53,59,4)],18,.85)
    rod(seal,(s*44,-113,-68),(s*32,-388,-49),14)
    rod(steel,(-s*39,-164,-57),(-s*29,-400,-39),10)
    for mat,x,r in ((pearl,77,25),(seal,79,21),(frame,81,13)):
        rod(mat,(s*66,-110,8),(s*x,-110,8),r,16)
    loft(pearl,[(-387,52,53,5),(-380,54,55,5),(-376,53,54,5)],18,.85)
    finish()
    joint("Knee"+suffix,"Hip"+suffix,(0,-440,0))
    hub(0,0,0,58,52,s)
    bevel(frame,(0,-7,41),(96,117,44),17,.73)
    # Cap and toe shells also support the kneeling pose on the dock.
    loft(white,[(-10,12,9,58),(4,24,15,67.8),(27,32,16,61.8),
                (45,31,14,51),(51,16,11,45)],16)
    rod(frame,(0,-42,0),(0,-405,0),39,14)
    loft(white,[(-365,37,38,4),(-319,41,51,1),(-203,48,68,-6),
                (-141,57,74,-10),(-85,53,61,-5),(-67,48,49,0)],16,.77)
    rod(steel,(s*11,-168,-79),(s*11,-383,-46),9)
    rod(seal,(-s*15,-158,-77),(-s*15,-395,-42),11)
    loft(pearl,[(-365,38,39,4),(-355,39,42,4),(-352,38,41,4)],16,.77)
    for y in (-405,-387,-369):
        rod(frame,(0,y,0),(0,y+9,0),43,16)
    finish()
    joint("Ankle"+suffix,"Knee"+suffix,(0,-430,0))
    hub(0,0,0,39,44,s)
    loft(seal,[(-86.5,55,117,53),(-77,62,128,53),(-61,61,127,53)],16,.48)
    loft(white,[(-64,59,124,53),(-56,61,126,53),(-39,60,119,49),
                (-16,55,94,27),(-3,49,59,4)],16,.54)
    bevel(white,(0,-14,28),(89,80,69),19,.71)
    # Split toe and arched instep plates following the contour of the shoe.
    for y,z,w in ((-7,61,35),(-16,93,39),(-25,117,42)):
        rod(frame,(-w,y,z),(w,y,z),5)
        rod(pearl,(-w,y+3,z),(w,y+3,z),4)
    loft(pearl,[(-66,56,50,130),(-55,59,54,130),(-45,57,50,132),
                (-37,51,43,132),(-32,39,35,130)],16,.62)
    loft(white,[(-62,57,46,137),(-52,58,48,138),(-41,55,42,137),
                (-34,49,39,138),(-29,32,31,137)],16,.62)
    for x in (-36,36):
        for z in (2,127):
            rod(gold,(x,-85,z),(x,-86.5,z),8)
    finish()

joint("Parcel","Torso",(0,93,344))
bevel(kraft,(0,0,0),(338,244,232),2,.045,12)
bevel(tape,(0,123,0),(41,1,231),.3,.045,12)
bevel(white,(-88,123,0),(94,1,106),.3,.045,12)
for k in range(15):
    x=-127+k*5
    rod(seal,(x,124,-31),(x,124,9),1+k%3*.3,6)
# Dark compression guards on the bottom and rear corners. Recycled-board
# symbol printed above the bottom fold.
for s in (-1,1):
    bevel(frame,(s*163,0,-114),(12,245,10),1,.15)
    bevel(frame,(s*152,-111,0),(37,24,235),2,.15)
    bevel(frame,(s*158,-93,116),(22,44,7),2,.16)
bevel(frame,(0,-123,0),(339,13,234),2,.06)
def mark(a,x,y):
    return (x*cos(a)-y*sin(a),81+y*cos(a)+x*sin(a),117)


for a in (tau/6,tau/2,5*tau/6):
    rod(frame,mark(a,-16,8),mark(a,12,8),4,8)
    rod(frame,mark(a,6,1),mark(a,12,8),3,8)
finish()

# Small wheeled service unit shown alongside the kneeling operator in M1.
# The separate carrier node is stowed clear of the operator in the raw GLB.
joint("Carrier",None,(1000,0,0))
blue = material("Cerulean service insert", '1e72c3', .2, .33)
bevel(frame,(0,147,0),(512,114,563),35,.34,20)
bevel(white,(0,395,0),(605,596,661),52,.21,24)
bevel(frame,(0,527,321),(509,202,36),16,.27,20)
bevel(glass,(0,527,326),(493,189,38),14,.27,20)
for s in (-1,1):
    for mat,z,r in [(frame,349,37),(steel,352,30),(glass,356,26),(status,357,11)]:
        rod(mat,(s*173,530,z-7),(s*173,530,z),r,20)
    bevel(frame,(s*304,395,-154),(13,568,72),4,.25)
    bevel(seal,(s*311,395,-154),(9,560,45),4,.25)
    bevel(frame,(s*206,391,329),(43,66,10),4,.32)
    rod(gold,(s*298,300,-95),(s*310,300,-95),15)
    rod(seal,(s*298,414,70),(s*311,414,70),14)
    for z in (-198,198):
        for mat,x1,x2,r in [(seal,210,317,120),(steel,317,325,82),(frame,325,330,66),
                            (steel,330,337,29)]:
            rod(mat,(s*x1,120,z),(s*x2,120,z),r,24)
    bevel(frame,(s*187,222,-330),(120,139,22),6,.28)
    for y in (183,209,235,261):
        bevel(steel,(s*187,y,-343),(62,8,7),2)
    rod(glass,(s*206,269,318),(s*206,269,338),18)
bevel(blue,(0,365,329),(99,107,21),8,.31)
bevel(glass,(0,210,331),(213,134,29),11,.37)
bevel(steel,(0,212,346),(102,35,6),2)
bevel(glass,(0,692,0),(468,16,468),5,.26)
for x in (-106,106):
    bevel(blue,(x,701,0),(204,4,411),1,.09)
finish()

out = Path(__file__).resolve().parents[1] / "public/models/animus-prime.glb"
bpy.ops.export_scene.gltf(filepath=str(out),export_format='GLB',export_animations=False,
                          export_texcoords=False,export_yup=True)
print("Generated",out,"with",len(parts),"articulated parts")
