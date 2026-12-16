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


white = material("Porcelain composite", 'f4f6fb', .17, .27)
pearl = material("Ceramic edging", 'b3bdc6', .45, .28)
seal = material("Graphite elastomer", '15191e', .08, .60)
frame = material("Dark alloy", '353c46', .7, .3)
steel = material("Turned titanium", '9da9b8', .83, .23)
glass = material("Smoked optics", '051322', .30, .085)
gold = material("Brass contacts", 'd69949', .7, .31)
status = material("Status LED", '37d8ef', .03, .32, 2.4)
kraft = material("Kraft board", 'b98351', .01, .81)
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


def loft(mat, rings, n=16, power=1, origin=(0,0,0), axis=(0,1,0), smooth=True):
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
    r = 100+abs(y-35)*.18
    loft(frame, [(y,r,84),(y+7,r+3,86),(y+19,r,84)],16,.77)
for s in (-1,1):
    rod(steel,(s*88,21,-52),(s*120,224,-59),12)
    rod(seal,(s*109,124,-57),(s*125,240,-59),17)

loft(frame, [(155,106,83),(180,123,99,-9),(310,164,111,-8),(406,171,92,-8),
             (454,142,81,-6),(484,79,65,-4)],24,.8)
loft(white,[(189,109,94,17),(202,126,101,16),(259,151,111,17),
            (358,169,114,14),(426,171,101,10),(458,143,94,6),(488,85,76,2),
            (493,72,73)],24,.82)
# Breastplate channel and status lens.
for s in (-1,1):
    rod(pearl,(s*5,292,129),(s*79,316,122),2.2)
    rod(pearl,(s*114,402,94),(s*149,368,72),2)
    bevel(white,(s*69,318,-95),(98,201,48),19,.65)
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
    rod(steel,(s*46,1,-21),(s*55,89,5),9)
finish()

joint("Head","Neck",(0,140,0))
loft(frame,[(-97,39,45,27),(-64,68,75,20),(-18,86,99),(50,82,88),(73,57,82)],24)
loft(white,[(-45,59,61,-39),(-14,87,78,-32),(37,92,102,-10),
            (76,89,103,-7),(98,77,88,-11),(120,55,61,-13),(132,28,33,-16),
            (133.5,14,17,-16)],28)
loft(white,[(-105,30,36,41),(-99,45,40,43),(-66,58,49,48),(-36,75,48,53),
            (22,81,42,62),(52,76,53,47)],24,.77)
for s in (-1,1):
    hub(s*78,-2,-8,36,15,s)
    rod(glass,(s*100,-2,-8),(s*101,-2,-8),21,18)
    rod(status,(s*101,-2,-8),(s*102,-2,-8),14,16)
    rod(white,(s*79,-16,3),(s*49,-78,49),14)
    rod(steel,(s*62,64,65),(s*84,20,35),2)
    # Independent recessed binocular cameras under a white brow.
    loft(glass,[(-13,19,8,0,0),(-10,27,9,0,0),(5,29,9,0,0),
                (13,19,7,0,0)],16,.67,(s*32,13,99),(-s*.20,1,0))
    rod(steel,(s*32,13,106),(s*32,13,110),9,18)
    rod(glass,(s*32,13,110),(s*32,13,112),8,18)
    rod(status,(s*32,13,112),(s*32,13,113),2)
    rod(pearl,(s*51,-30,88),(s*34,-83,83),2)
bevel(pearl,(0,-53,97),(42,5,5),2)
bevel(white,(0,-21,102),(18,30,13),4,.72)
finish()

for s, suffix in ((-1,"L"),(1,"R")):
    joint("Shoulder"+suffix,"Torso",(s*190,440,0))
    loft(seal,[(-79,38,45),(-62,61,63),(-21,73,76),(12,72,77),
               (42,61,66),(59,48,51),(68,27,27),(71,11,14)],18)
    loft(white,[(-56,33,53,0,s*38),(-30,38,73,0,s*36),(6,40,76,0,s*39),
                (41,32,66,0,s*36),(61,23,46,0,s*25),(73,14,23,0,s*14)],16,.84)
    rod(frame,(0,-58,0),(0,-260,0),44,14)
    loft(white,[(-234,39,41),(-210,49,56),(-126,58,57),(-58,57,63),(-41,47,51)],16)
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
    rod(seal,(s*37,-201,-14),(s*49,-58,-26),5)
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
    loft(white,[(-359,54,56,9),(-327,61,69,8),(-188,80,91,6),
                (-125,82,90,4),(-89,75,80,4),(-79,62,66,4)],18,.85)
    rod(seal,(s*44,-113,-68),(s*32,-388,-49),14)
    rod(steel,(-s*39,-164,-57),(-s*29,-400,-39),10)
    rod(frame,(s*71,-112,32),(s*51,-319,38),3)
    finish()
    joint("Knee"+suffix,"Hip"+suffix,(0,-440,0))
    hub(0,0,0,58,52,s)
    bevel(frame,(0,-7,43),(96,117,47),17,.73)
    bevel(white,(0,10,59),(75,63,39),17,.8)
    rod(frame,(0,-42,0),(0,-405,0),39,14)
    loft(white,[(-365,39,38,4),(-319,46,53,1),(-203,53,70,-6),
                (-141,63,76,-10),(-85,58,63,-5),(-67,49,49,0)],16,.77)
    rod(steel,(s*11,-168,-79),(s*11,-383,-46),9)
    rod(seal,(-s*15,-158,-77),(-s*15,-395,-42),11)
    rod(steel,(s*48,-315,-1),(s*61,-118,7),3)
    for y in (-405,-387,-369):
        rod(frame,(0,y,0),(0,y+9,0),43,16)
    finish()
    joint("Ankle"+suffix,"Knee"+suffix,(0,-430,0))
    hub(0,0,0,39,44,s)
    loft(seal,[(-86.5,55,117,53),(-77,62,128,53),(-61,61,127,53)],16,.48)
    loft(white,[(-64,59,124,53),(-56,61,126,53),(-39,60,119,49),
                (-16,55,94,27),(-3,49,59,4)],16,.54)
    bevel(white,(0,-14,28),(89,80,69),19,.71)
    bevel(frame,(0,-52,109),(117,18,7),3,.58)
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
for s in (-1,1):
    rod(frame,(s*20,62,117),(0,96,117),5,8)
    rod(frame,(s*8,73,118),(0,88,118),3,8)
rod(frame,(-11,68,118),(10,68,118),4,8)
finish()

# Small wheeled service unit shown alongside the kneeling operator in M1.
# The separate carrier node is stowed clear of the operator in the raw GLB.
joint("Carrier",None,(1000,0,0))
blue = material("Cerulean service insert", '1e72c3', .2, .33)
bevel(frame,(0,147,0),(512,114,563),35,.34,20)
bevel(white,(0,395,0),(605,596,661),52,.21,24)
bevel(glass,(0,527,323),(481,193,39),14,.27,20)
for s in (-1,1):
    for mat,z,r in [(frame,349,37),(steel,352,30),(glass,356,26),(status,357,11)]:
        rod(mat,(s*173,530,z-7),(s*173,530,z),r,20)
    bevel(frame,(s*304,404,-154),(13,534,89),4,.25)
    rod(seal,(s*306,414,70),(s*311,414,70),14)
    for z in (-198,198):
        for mat,x1,x2,r in [(seal,210,317,120),(steel,317,325,82),(frame,325,330,66),
                            (steel,330,337,29)]:
            rod(mat,(s*x1,120,z),(s*x2,120,z),r,24)
    bevel(frame,(s*187,337,-330),(120,131,22),6,.28)
    for y in (300,326,352,378):
        bevel(steel,(s*187,y,-343),(62,8,7),2)
    rod(glass,(s*206,269,330),(s*206,269,338),18)
bevel(blue,(0,360,329),(122,102,21),8,.31)
bevel(glass,(0,210,331),(213,134,29),11,.37)
bevel(steel,(0,212,346),(102,35,6),2)
bevel(glass,(0,692,0),(468,16,468),5,.26)
for x in range(-189,190,63):
    bevel(blue,(x,701,0),(57,4,411),1,.09)
finish()

out = Path(__file__).resolve().parents[1] / "public/models/animus-prime.glb"
bpy.ops.export_scene.gltf(filepath=str(out),export_format='GLB',export_animations=False,
                          export_texcoords=False,export_yup=True)
print("Generated",out,"with",len(parts),"articulated parts")
