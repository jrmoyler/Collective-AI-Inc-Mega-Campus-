"""Build New Albany's offline 3D survey layer. Run from the project root.

Dependencies: pip install numpy scipy shapely>=2.1 laspy lazrs requests pyproj
Downloads GIS and point tiles only on rebuild. Cache goes under a specified temp
directory. See docs/new-albany.md for provenance and reconstruction limits.
"""
from concurrent.futures import ThreadPoolExecutor
import json
from pathlib import Path
import os
import sys
import tempfile

import laspy
import numpy as np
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


def lidar():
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

    def read(key):
        file = download(f'{EPT}/ept-data/{key}.laz', f'{key}.laz')
        with laspy.open(file) as src:
            p = src.read()
            x, z = (np.asarray(p.x)-X0)*.766, (Y0-np.asarray(p.y))*.763
            y, c = np.asarray(p.z), np.asarray(p.classification)
            ok = (abs(x)<858) & (abs(z)<782) & (y>270) & (y<380)
            return np.array([x[ok], z[ok], y[ok], c[ok]], dtype=np.float32)

    tree = subtree('0-0-0-0')
    with ThreadPoolExecutor(8) as pool:
        while -1 in tree.values():
            for branch in pool.map(subtree, [k for k,v in tree.items() if v == -1]):
                tree.update(branch)
        return np.concatenate(list(pool.map(read,sorted(tree))),axis=1)


def survey():
    x,z,y,c = lidar()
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


def roof(geom, measured, surface, ground):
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
    vertices = {}
    def point(p):
        if p not in vertices:
            vertices[p] = len(vertices)
        return vertices[p]
    def split(a,b):
        return round((a[0]+b[0])*.5,2),round((a[1]+b[1])*.5,2)
    def length(a,b):
        return (a[0]-b[0])**2 + (a[1]-b[1])**2
    step = 4 if geom.area < 450 else 6
    faces = []
    def triangle(a,b,c):
        if length(a,b)<length(b,c): a,b,c = b,c,a
        if length(a,b)<length(c,a): a,b,c = c,a,b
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
        heights = np.full(len(coords),measured)
    packed = np.rint(np.column_stack((coords,heights))*10).astype(int).ravel().tolist()
    return [packed,faces,walls,tree is not None]


def build():
    h,dem,surface,pad = survey()
    buildings = []
    footprints = []
    for row,g in features(1):
        if g.is_empty or g.area < 2: continue
        geom = g.simplify(.25).buffer(0)
        if geom.geom_type!='Polygon': raise RuntimeError(row['id'])
        footprints.append(geom)
        height = max(2.4,min((row['properties']['Roof_Height'] or 10)*.3048,40))
        ground = float(h([geom.centroid.x],[geom.centroid.y])[0])
        buildings.append([row['id'],round(ground*10),round(height*10),*roof(geom,height,surface,ground)])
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
    area = sh.box(-853,-777,853,777)
    lines = []
    for layer in [2,4]:
        for row,geom in features(layer):
            kind = 'creek' if layer==4 else ('trail' if row['properties']['Type']=='Multipurpose Paths' else 'curb')
            for line in sh.get_parts(geom.intersection(area).simplify(.3)):
                if line.geom_type=='LineString':
                    lines.append([kind,np.rint(np.array(line.coords)*10).astype(int).ravel().tolist()])
    data = dict(datum=round(pad,2),terrain=dem.tolist(),buildings=buildings,trees=canopy.ravel().tolist(),lines=lines)
    target = ROOT / 'viewer/campus/new-albany.json'
    target.write_text(json.dumps(data,separators=(',',':'))+'\n')
    print(len(buildings),'buildings,',len(canopy),'crowns,',len(lines),'lines')
    tile = download(f'{NAIP}/exportImage?bbox={BBOX}&bboxSR=4326&imageSR=4326&adjustAspectRatio=false&size=2048,1870&format=jpg&compressionQuality=90&f=image','naip.jpg')
    if tile.read_bytes()[:2]!=b'\xff\xd8':raise ValueError('NAIP export failed')
    (SAVE/'naip.jpg').write_bytes(tile.read_bytes())


if __name__=='__main__':
    build()
