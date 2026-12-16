# New Albany Village Center

The model covers a 1.706 × 1.554 km area around Market Square, Rose Run Park and the arts district. This is a geographic reconstruction of one sector with a proposed residential overlay. It does not establish the location of the campus, utility service, permission to develop land, a city partnership or the present condition of any individual property.

## Coordinate frame

The local origin is 40.083° N, 82.810° W. East is +X, south is +Z and one unit is one metre. WGS84 bounds are 82.820° to 82.800° W and 40.076° to 40.090° N. Heights are relative to a 313.61 m local ground datum. Four 22 × 26 m lots and the tie to the energy model are hypothetical. That part of the field is graded to local zero with a transition into the measured terrain. Render isolation from the campus uses a separate 16 km translation with no geographic meaning.

## Sources and reconstruction

- [Franklin County Auditor reference data](https://gis.franklincountyohio.gov/hosting/rest/services/BaseMap/Reference_Data/MapServer) supplies 683 building outlines and roof-height attributes from layer 1, both sides of pavement and trails from layer 2, and stream traces from layer 4. The payload contains geometry and feature identifiers. It omits owner and parcel data.
- [USGS 3D Elevation Program](https://s3-us-west-2.amazonaws.com/usgs-lidar-public/OH_StatewideP3_5_B21/ept.json) provides point samples from Ohio Phase 3, block 5, work unit 300168. The [NOAA project description](https://www.fisheries.noaa.gov/inport/item/80508) identifies the coverage and acquisition program. The build selected 18,441,563 points through octree level 11. Ground samples produce a smoothed 173 × 157 height grid. Roof profiles on 668 footprints use median estimates from nearby surface returns inside the corresponding outline. The remaining 15 use a constant roof height. The 7,325 canopy peaks approximate vegetation and may include other elevated objects.
- The [USGS NAIP image service](https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer) supplies the registered 2048 × 1870 orthophoto used as terrain albedo. [USDA imagery metadata and public domain status](https://catalog.data.gov/dataset/national-agriculture-imagery-program-naip-imagery). At approximately 83 cm per pixel, fine ground details are unresolved. Aircraft imagery, lidar and county updates may differ in date.
- [Village Center plan](https://newalbanyohio.org/village-center/), [Hinson Amphitheater architectural brief](https://newalbanyfoundation.org/wp-content/uploads/2021/07/Architecture-Design-Hinson-Amphitheater.pdf) and [McCoy Center history](https://mccoycenter.org/history/) inform the architectural interpretation. The library portico, Hinson canopy, seating, crossing, roof transitions, masonry, windows, tree forms and site materials are approximations. Facades are not photogrammetric scans. The plain landscape beyond the boundary has no survey detail.

## Rebuilding

Runtime uses local assets only. From the repository root, in a Python virtual environment, run the following commands to regenerate the survey and NAIP tile. The optional directory caches county responses and 570 lidar tiles. Use a new directory for a fresh survey. Live upstream revisions can change the results.

```sh
python -m pip install numpy scipy 'shapely>=2.1' laspy lazrs requests pyproj
python scripts/new_albany_survey.py /tmp/new-albany-cache
node --test tests/new-albany.test.js
```

The payload stores terrain heights and building coordinates in decimetres. Each building contains its county ID, local datum, reference roof height, packed X/Z/height triples, triangle indices, wall rings and a flag for lidar support. Canopy records contain metre X/Z and decimetre ground/height. Curbs, paths and stream traces are decimetre X/Z pairs.
