"""Build New Albany's offline 3D survey layer. Run from the project root.

Dependencies: pip install numpy scipy shapely>=2.1 laspy lazrs requests pyproj pillow
Downloads GIS and point tiles only on rebuild. Cache goes under a specified temp
directory. See docs/new-albany.md for provenance and reconstruction limits.
"""
from concurrent.futures import ThreadPoolExecutor
import hashlib
import json
from pathlib import Path
import os
import sys
import tempfile

import laspy
import numpy as np
from PIL import Image
import pyproj
import requests
import shapely as sh
from shapely.geometry import shape
from shapely.affinity import affine_transform
from scipy import ndimage
from scipy.spatial import cKDTree

CACHE = Path(sys.argv[1] if len(sys.argv) > 1 else tempfile.mkdtemp())
CACHE.mkdir(exist_ok=True, parents=True)
ROOT = Path(__file__).resolve().parents[1]
EPT = 'https://s3-us-west-2.amazonaws.com/usgs-lidar-public/OH_StatewideP3_5_B21'
GIS = 'https://gis.franklincountyohio.gov/hosting/rest/services/BaseMap/Reference_Data/MapServer'
NAIP = 'https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer'
BBOX = '-82.82,40.076,-82.800,40.09'
X0, Y0 = pyproj.Transformer.from_crs(4326, 3857, always_xy=True).transform(-82.81, 40.083)
WIDTH, DEPTH = 1706, 1554
SAVE = ROOT / 'public/new-albany'
SAVE.mkdir(exist_ok=True, parents=True)


def download(url, key):
    file = CACHE / key
    if not file.exists():
        r = requests.get(url, timeout=120, verify=os.getenv('SSL_CERT_FILE') or True)
        r.raise_for_status()
        file.write_bytes(r.content)
    return file


def features(layer):
    path = f'{GIS}/{layer}/query?geometry={BBOX}&geometryType=esriGeometryEnvelope&inSR=4326&outSR=4326&outFields=*&f=geojson'
    data = json.loads(download(path, f'franklin-{layer}.json').read_text())
    if data.get('exceededTransferLimit') or len(data['features']) == 2000:
        raise RuntimeError('County response truncated')
    for row in data['features']:
        geometry = affine_transform(shape(row['geometry']), [85294, 0, 0, -111036, 82.81*85294, 40.083*111036])
        for geom in sh.get_parts(geometry):
            yield row, geom


def lidar_tiles():
    # Entwine octree in Web Mercator. Collect parent samples as well as leaves.
    bounds = json.loads(download(f'{EPT}/ept.json', 'ept.json').read_text())['bounds']

    def relevant(key):
        depth, i, j, k = map(int, key.split('-'))
        size = (bounds[3] - bounds[0]) / 2**depth
        return depth <= 11 and all(
            abs(origin - (bounds[n] + (.5+index)*size)) < size*.5 + reach
            for n, (origin, index, reach) in enumerate(((X0,i,1120),(Y0,j,1020),(315,k,50)))
        )

    def subtree(key):
        data = json.loads(download(f'{EPT}/ept-hierarchy/{key}.json', f'{key}.json').read_text())
        return {k: v for k,v in data.items() if relevant(k)}

    tree = subtree('0-0-0-0')
    with ThreadPoolExecutor(8) as pool:
        while -1 in tree.values():
            for branch in pool.map(subtree, [k for k,v in tree.items() if v == -1]):
                tree.update(branch)
        return list(pool.map(lambda key: download(f'{EPT}/ept-data/{key}.laz', f'{key}.laz'), sorted(tree)))


def lidar(tiles):
    def read(file):
        with laspy.open(file) as src:
            p = src.read()
            x, z = (np.asarray(p.x)-X0)*.766, (Y0-np.asarray(p.y))*.763
            y, c = np.asarray(p.z), np.asarray(p.classification)
            ok = (abs(x)<858) & (abs(z)<782) & (y>270) & (y<380)
            return np.array([x[ok], z[ok], y[ok], c[ok]], dtype=np.float32)

    with ThreadPoolExecutor(8) as pool:
        return np.concatenate(list(pool.map(read, tiles)),axis=1)


def fine_returns(geom, ground, measured, tiles):
    # Small outbuildings may only span two one-metre cells. The same 570
    # tiles also extend past the DEM crop on boundary-crossing footprints.
    # Query only intersecting tiles, excluding noise and low ground returns.
    x0,z0,x1,z1 = geom.bounds
    inner = geom.buffer(-.25)
    samples = []
    for file in tiles:
        with laspy.open(file) as src:
            lo,hi = src.header.mins,src.header.maxs
            if ((lo[0]-X0)*.766>x1 or (hi[0]-X0)*.766<x0 or
                    (Y0-hi[1])*.763>z1 or (Y0-lo[1])*.763<z0):
                continue
            p = src.read()
            x,z = (np.asarray(p.x)-X0)*.766, (Y0-np.asarray(p.y))*.763
            y = np.asarray(p.z)-ground
            ok = (np.asarray(p.classification)==1)&(y>1.6)&(y<measured+2.5)
            ok &= sh.contains_xy(inner,x,z)
            if ok.any():
                last = np.asarray(p.return_number)==np.asarray(p.number_of_returns)
                samples.append(np.column_stack((x[ok],z[ok],y[ok],last[ok])))
    if not samples:
        return None
    pts = np.concatenate(samples)
    # A dense set of final returns resolves the surface under overhanging
    # branches. Open-sided structures may have only first returns aloft.
    last = pts[pts[:,3]==1]
    if len(last)>max(12,geom.area*.8):
        pts = last
    if len(pts) < max(8,geom.area*.55):
        return None
    # Require spatial coverage rather than trusting a single dense cluster.
    if len(np.unique(np.floor(pts[:,:2]),axis=0)) < max(4,geom.area*.35):
        return None
    return pts


def survey(tiles):
    x,z,y,c = lidar(tiles)
    # A 2 m ground DEM from classified ground and water. Nearest fill under roofs.
    ix, iz = np.rint(x/2).astype(int)+430, np.rint(z/2).astype(int)+392
    ground = np.zeros((785,861),np.float32)
    valid = (c==2)|(c==9)
    ground[iz[valid],ix[valid]] = y[valid]
    nearest = ndimage.distance_transform_edt(ground==0, return_distances=False, return_indices=True)
    ground = ndimage.gaussian_filter(ground[tuple(nearest)],2)
    # Local datum at the proposed homes. Flatten only the illustrative grading pad.
    pad = ground[392+217,430-61]
    gz, gx = np.mgrid[-784:785:2,-860:861:2]
    grade = np.maximum(abs(gx+122)-62, abs(gz-433)-30)
    graded = (ground-pad)*np.clip(grade/22,0,1)
    def h(x,z):
        return ndimage.map_coordinates(graded, [np.array(z)/2+392,np.array(x)/2+430],order=1,mode='nearest')
    # Max unclassified first surface per metre. Exclude classified high/low noise.
    surface = np.zeros((1570,1722),np.float32)
    valid = (c==1)&(y<360)
    np.maximum.at(surface, (np.rint(z[valid]).astype(int)+784,np.rint(x[valid]).astype(int)+860), y[valid])
    surface = np.maximum(surface,ground.repeat(2,axis=0).repeat(2,axis=1))-pad
    grid_z,grid_x = np.mgrid[-777:778:157j,-853:854:173j]
    dem = np.rint(h(grid_x,grid_z)*10).astype(int)
    print(len(x), 'point samples, datum',float(pad),'m')
    return h, dem, surface, float(pad)


def photo_profile(identifier, geom, peak):
    """Manual ridge traces from July 2025 Franklin County orthophotography.
    County height fixes the peak. Relative wing/eave heights are estimates.
    Keep the original projected footprint on the geometry's outer ring.
    """
    outlines = {452926:'c6949892b231b556',456607:'501145b72ebfb705',
                468379:'3ed189d388cd1220',469588:'87b8e1cab4eebc71'}
    if identifier not in outlines:
        return None
    corners = np.asarray(geom.exterior.coords)[:-1]
    # The ridge traces below reference specific perimeter vertices in order.
    digest = hashlib.sha256(np.rint(corners*10).astype('<i4').tobytes()).hexdigest()
    if digest[:16] != outlines[identifier]:
        raise ValueError(f'County perimeter changed, review ridge trace for {identifier}')
    if identifier == 468379:
        # Low stepped structure facing the ball diamond, not an enclosed shed.
        # Traverse each row from its front to the back, including riser faces.
        coords, faces = [], []
        for row in range(5):
            for side in range(2):
                a = (row+side)/5
                for i in [0,1]:
                    x,z = corners[i]*(1-a)+corners[3-i]*a
                    coords.append([x,z,peak*(row+1)/5])
                if len(coords)>2:
                    i = len(coords)-4
                    faces.extend([i,i+1,i+2,i+1,i+3,i+2])
        ring = list(range(1,20,2))+list(range(18,-1,-2))
        return [np.rint(np.asarray(coords)*10).astype(int).ravel().tolist(),
                faces,[ring],False,[176,175,164]]
    if identifier == 452926:
        # Main hip, narrow link, lower eastern wing and detached-height end bay.
        levels = [6.4]*11+[4.1]*5+[4.6]*2+[3.2]*8+[4.6]*2+[6.4]
        ridges = [(-213.7,548.7,peak),(-210.2,550.9,peak),
                  (-203.3,551.6,5.9),(-194.3,551.7,8.6),(-189.8,553.0,8.6),
                  (-181.7,547.9,5.4),(-179.2,548.6,5.4)]
        panels = [[*range(6),29],[5,6,7,8,9,10,30,29],[10,11,31,30],
                  [0,29,30,31,28],[11,12,13,14,15,31],[31,15,27,28],
                  [15,16,33,32],[16,17,25,33],[25,26,32,33],[26,27,15,32],
                  [17,18,19,20,21,22,35,34,25],[22,23,35],
                  [23,24,34,35],[24,25,34]]
        tone = [82,83,82]
    elif identifier == 456607:
        # Upper central hip with flanking wings, south return and service bay.
        levels = [6.3]*2+[7.2]*3+[3.4]*3+[6.3]*6
        ridges = [(-861.7,288.5,peak),(-862.1,295.4,peak),
                  (-851.0,289.0,9.6),(-851.5,297.5,9.6),
                  (-871.2,293.0,6.5),(-871.5,298.0,6.5),(-858.3,302.6,5.7)]
        panels = [[2,3,14],[3,4,15,14],[4,5,18,19,15],[5,6,19,18],
                  [6,7,20,19],[7,8,20],[8,15,19,20],[1,2,14,15,8,17,16],
                  [0,1,16],[0,16,17,9,10,11,12,13],[8,9,17]]
        tone = [125,125,122]
    elif identifier == 469588:
        levels = [2.1]*4
        ridges = [(-91.5,-683.2,peak),(-91.6,-682.2,peak)]
        panels = [[0,1,4],[1,2,5,4],[2,3,5],[3,0,4,5]]
        tone = [145,133,116]
    points = np.vstack((np.column_stack((corners,levels)),ridges))
    lookup = {tuple(p):i for i,p in enumerate(points[:,:2])}
    faces = []
    patches = []
    for indices in panels:
        patch = sh.Polygon(points[indices,:2])
        if not patch.is_valid:
            raise ValueError(f'Invalid roof panel {identifier} {indices}')
        patches.append(patch)
        for tri in sh.get_parts(sh.constrained_delaunay_triangles(patch)):
            faces.extend(lookup[p] for p in tri.exterior.coords[:-1])
    if (abs(sum(p.area for p in patches)-geom.area)>.001 or
            sh.union_all(patches).symmetric_difference(geom).area>.001):
        raise ValueError(f'Overlapping roof panels on {identifier}')
    return [np.rint(points*10).astype(int).ravel().tolist(),faces,
            [list(range(len(corners)))],False,tone]


def roof(identifier, geom, measured, surface, ground, pad, tiles, image):
    # Subdivide constrained triangles along shared edges to keep the survey's
    # concave footprints, inner courts and measured roof relief watertight.
    x0,z0,x1,z1 = map(round,geom.bounds)
    z,x = np.mgrid[z0:z1+1,x0:x1+1]
    ok = sh.contains_xy(geom.buffer(-.55), x,z) & (abs(x)<860) & (abs(z)<784)
    values = surface[z[ok]+784,x[ok]+860]-ground
    good = (values>1.6)&(values<measured+2.5)
    tree = None
    if good.sum() > max(5, geom.area*.18):
        tree = cKDTree(np.stack([x[ok][good],z[ok][good]],axis=1))
        values = values[good]
    else:
        pts = fine_returns(geom, ground+pad, measured, tiles)
        if pts is not None:
            tree = cKDTree(pts[:,:2])
            values = pts[:,2]
    if tree is None:
        profile = photo_profile(identifier,geom,measured)
        if profile is not None:
            return profile
    # Sample inside the outline, away from eaves. Keep colours neutral in
    # dense shade or where late-season foliage has covered the actual roof.
    rows = np.floor((z[ok]/DEPTH+.5)*image.shape[0]).astype(int)
    cols = np.floor((x[ok]/WIDTH+.5)*image.shape[1]).astype(int)
    inside = (rows>=0)&(rows<image.shape[0])&(cols>=0)&(cols<image.shape[1])
    tone = None
    if inside.sum()>max(6,geom.area*.25):
        rgb = np.median(image[rows[inside],cols[inside]],axis=0)
        if np.ptp(rgb)<52 and rgb[1] < rgb[0]+12:
            tone = np.clip(rgb,65,215).astype(int).tolist()
    vertices = {}
    def point(p):
        if p not in vertices:
            vertices[p] = len(vertices)
        return vertices[p]
    def split(a,b):
        return round((a[0]+b[0])*.5,2),round((a[1]+b[1])*.5,2)
    def length(a,b):
        return (a[0]-b[0])**2 + (a[1]-b[1])**2
    step = (4 if geom.area < 450 else 6) if tree is not None else 1.4
    faces = []
    def triangle(a,b,c):
        # Compare against the original triangle. Rotating twice before
        # comparing all three lengths can leave a shared edge unsplit.
        ab,bc,ca = length(a,b),length(b,c),length(c,a)
        if bc>ab and bc>=ca: a,b,c = b,c,a
        elif ca>ab: a,b,c = c,a,b
        if length(a,b)>step**2:
            mid = split(a,b)
            triangle(a,mid,c)
            triangle(mid,b,c)
        else:
            faces.extend((point(a),point(b),point(c)))
    geom = geom.segmentize(step-.02)
    for tri in sh.get_parts(sh.constrained_delaunay_triangles(geom)):
        triangle(*list(tri.exterior.coords)[:3])
    def wall(a,b):
        if length(a,b)<=step**2: return [point(a)]
        mid = split(a,b)
        return wall(a,mid)+wall(mid,b)
    walls = []
    for ring in [geom.exterior,*geom.interiors]:
        points = list(ring.coords)
        walls.append([i for a,b in zip(points,points[1:]) for i in wall(a,b)])
    coords = np.array(list(vertices))
    if tree is not None:
        _,ids = tree.query(coords,k=5)
        heights = np.median(values[ids],axis=1)
        if np.ptp(heights) < 1.4: heights[:] = np.median(heights)
    else:
        # For unsampled roofs, infer a hip from the inward offset of the
        # county footprint. Preserve the supplied peak and mark as inferred.
        dist = sh.distance(sh.points(coords), geom.boundary)
        heights = measured - np.minimum(dist.max() - dist, measured*.48)*.55
    packed = np.rint(np.column_stack((coords,heights))*10).astype(int).ravel().tolist()
    return [packed,faces,walls,tree is not None,tone]


def build():
    tiles = lidar_tiles()
    h,dem,surface,pad = survey(tiles)
    tile = download(f'{NAIP}/exportImage?bbox={BBOX}&bboxSR=4326&imageSR=4326&adjustAspectRatio=false&size=2048,1870&format=jpg&compressionQuality=90&f=image','naip.jpg')
    if tile.read_bytes()[:2]!=b'\xff\xd8':raise ValueError('NAIP export failed')
    image = np.asarray(Image.open(tile).convert('RGB'))
    buildings = []
    footprints = []
    for row,g in features(1):
        if g.is_empty or g.area < 2: continue
        geom = g.simplify(.25).buffer(0)
        if geom.geom_type!='Polygon': raise RuntimeError(row['id'])
        footprints.append(geom)
        minimum = 0 if row['id']==468379 else 2.4  # Field seating is lower than a storey.
        height = max(minimum,min((row['properties']['Roof_Height'] or 10)*.3048,40))
        ground = float(h([geom.centroid.x],[geom.centroid.y])[0])
        buildings.append([row['id'],round(ground*10),round(height*10),*roof(row['id'],geom,height,surface,ground,pad,tiles,image)])
    # Find distinct canopy maxima separated by at least 6 m. Exclude buildings,
    # the concept site, and tall outliers with no leaf mass in adjacent cells.
    zz,xx = np.mgrid[-777:778,-853:854]
    top = surface[7:1562,7:1714]-h(xx,zz)
    density = ndimage.uniform_filter((top>2.5).astype(float),5)
    maximum = ndimage.maximum_filter(top,7)
    mask = (maximum==top)&(top>3.8)&(top<33)&(density>.39)&((abs(xx+122)>65)|(abs(zz-433)>33))
    x,z = xx[mask],zz[mask]
    occupied = sh.union_all([g.buffer(2) for g in footprints])
    sh.prepare(occupied)
    allowed = ~sh.contains_xy(occupied,x,z)
    # Bandshell fascia and pergola are structural returns, not trees.
    allowed &= (np.hypot(x+168,z+48)>34) | (z < -54)
    canopy = np.column_stack([x,z,np.rint(h(x,z)*10),np.rint(top[mask]*10)])[allowed].astype(int)
    # Estimate crown spread independently of tree height. Walk 12 rays
    # through a local maximum filter to bridge small gaps in the point cloud.
    # Stop at the first drop-off, footprint buffer or edge of the survey.
    cover = ndimage.maximum_filter(top,3)
    radii = []
    for a in np.arange(12)*np.pi/6:
        d = np.arange(1,13)
        xs = canopy[:,0,None]+np.rint(np.cos(a)*d).astype(int)
        zs = canopy[:,1,None]+np.rint(np.sin(a)*d).astype(int)
        values = cover[np.clip(zs+777,0,1554),np.clip(xs+853,0,1706)]
        ok = (values>=canopy[:,3,None]*.045)&(abs(xs)<=853)&(abs(zs)<=777)
        ok &= ~sh.contains_xy(occupied,xs,zs)
        radii.append(np.logical_and.accumulate(ok,axis=1).sum(axis=1))
    radius = np.clip(np.median(radii,axis=0)-.5,canopy[:,3]*.014,canopy[:,3]*.045)
    area = sh.box(-853,-777,853,777)
    lines = []
    for layer in [2,4]:
        for row,geom in features(layer):
            kind = 'creek' if layer==4 else ('trail' if row['properties']['Type']=='Multipurpose Paths' else 'curb')
            for line in sh.get_parts(geom.intersection(area).simplify(.3)):
                if line.geom_type=='LineString':
                    lines.append([kind,np.rint(np.array(line.coords)*10).astype(int).ravel().tolist()])
    data = dict(datum=round(pad,2),terrain=dem.tolist(),buildings=buildings,trees=canopy.ravel().tolist(),
                crownRadii=np.rint(radius*10).astype(int).tolist(),lines=lines)
    target = ROOT / 'viewer/campus/new-albany.json'
    target.write_text(json.dumps(data,separators=(',',':'))+'\n')
    print(len(buildings),'buildings,',len(canopy),'crowns,',len(lines),'lines')
    (SAVE/'naip.jpg').write_bytes(tile.read_bytes())
    region = download(f'{NAIP}/exportImage?bbox=-82.85,40.055,-82.77,40.111&bboxSR=4326&imageSR=4326&adjustAspectRatio=false&size=2048,1870&format=jpg&compressionQuality=86&f=image','naip-region.jpg')
    if region.read_bytes()[:2]!=b'\xff\xd8':raise ValueError('Regional NAIP export failed')
    (SAVE/'naip-region.jpg').write_bytes(region.read_bytes())


if __name__=='__main__':
    build()
