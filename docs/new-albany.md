# New Albany Village Center

The model covers a 1.706 × 1.554 km area around Market Square, Rose Run Park and the arts district. This is a geographic reconstruction of one sector with a proposed residential overlay. It does not establish the location of the campus, utility service, permission to develop land, a city partnership or the present condition of any individual property.

## Coordinate frame

The local origin is 40.083° N, 82.810° W. East is +X, south is +Z and one unit is one metre. WGS84 bounds are 82.820° to 82.800° W and 40.076° to 40.090° N. Heights are relative to a 313.61 m local ground datum. Four 22 × 26 m lots and the tie to the energy model are hypothetical. That part of the field is graded to local zero with a transition into the measured terrain. The viewer places that local origin 1,820 scene metres east of the campus center so visitors can see both sites together. The campus parcel, relative bearing, distance, connecting road and electrical route are illustrative. The New Albany map retains its original registration.

The regional view shares one terrain surface between the aerial and street representations of New Albany. At distance it uses the survey footprints, roof heights and canopy locations. Street furniture, vehicles, detailed buildings and smart homes load on approach. Switching the level of detail preserves the camera, selected destination, scenario clock and meter state.

## Sources and reconstruction

- [Franklin County Auditor reference data](https://gis.franklincountyohio.gov/hosting/rest/services/BaseMap/Reference_Data/MapServer) supplies 683 building outlines and roof-height attributes from layer 1, both sides of pavement and trails from layer 2, and stream traces from layer 4. The payload contains geometry and feature identifiers. It omits owner and parcel data.
- [USGS 3D Elevation Program](https://s3-us-west-2.amazonaws.com/usgs-lidar-public/OH_StatewideP3_5_B21/ept.json) provides point samples from Ohio Phase 3, block 5, work unit 300168. The [NOAA project description](https://www.fisheries.noaa.gov/inport/item/80508) identifies the coverage and acquisition program. The build selected 18,441,563 points through octree level 11. Ground samples produce a smoothed 173 × 157 height grid. Roof profiles on 679 footprints use median estimates from nearby surface returns. The one-metre raster covers 668 profiles. For the other 11, the builder checks individual raw points in the same tiles, including returns outside the cropped terrain grid. It rejects isolated clusters and prefers final returns under overhanging branches when sufficiently dense. The four remaining footprints use the newer county imagery described below. The survey retains an explicit false lidar flag for each. The 7,325 canopy peaks approximate vegetation and may include other elevated objects. Twelve radial traces per peak estimate crown spread from the local height field. Each trace stops at a height drop, footprint buffer or survey boundary. The rendered radius uses the median, constrained to 14–45% of tree height. Where a peak overhangs the Rose Run crossing, its inferred trunk is set back from the deck. The original peak remains in the survey.
- The [USGS NAIP image service](https://imagery.nationalmap.gov/arcgis/rest/services/USGSNAIPImagery/ImageServer) supplies the registered 2048 × 1870 orthophoto used to distinguish vegetation and pavement. Median RGB samples inside 629 lidar-supported outlines tint the roof surfaces. The sampler rejects sparse or strongly coloured patches, and the remaining roofs retain a slate palette. The light Hinson canopy keeps its architectural finish. [USDA imagery metadata and public domain status](https://catalog.data.gov/dataset/national-agriculture-imagery-program-naip-imagery). At approximately 83 cm per pixel, fine ground details are unresolved. Aircraft imagery, lidar and county updates may differ in date.
- [Village Center plan](https://newalbanyohio.org/village-center/), [Hinson Amphitheater architectural brief](https://newalbanyfoundation.org/wp-content/uploads/2021/07/Architecture-Design-Hinson-Amphitheater.pdf) and [McCoy Center history](https://mccoycenter.org/history/) inform the architectural interpretation. The library portico, Hinson canopy, seating, crossing, roof transitions, masonry, windows, tree forms and site materials are approximations. The facades use continuous window spacing along aligned wall segments, a common storey height for each footprint, limestone courses and modeled storefront canopies around Market Square. Window bays, door placements and finishes are inferred. The outer terrain strip extends the boundary elevations beneath footprints that cross the survey edge. A second USGS NAIP tile covers 82.85° to 82.77° W and 40.055° to 40.111° N. It continues the streets and fields in the background of the aerial view at about 3.3 m per pixel. Only the central 2.65 km² has modeled buildings and measured terrain. A narrow strip of that second tile blends the edges of the measured sector into the surrounding landscape.

## Four structures added from county photography

Across these footprints, the Ohio Phase 3 point cloud mostly shows ground. The low-resolution NAIP base also shows grass or paving in their place. The [Franklin County Auditor’s July 2025 orthophotography](https://tiles.arcgis.com/tiles/7r2Wl09a1Apy459r/arcgis/rest/services/2025_Leaf_On_Imagery_RGB_Tile_Package/MapServer) resolves structures there at 12 inches per pixel. The project stores hand-traced geometry and approximate material colors. It does not redistribute county imagery.

| County ID | What the imagery shows | County height | Tile references at zoom 19, row / column |
| --- | --- | ---: | --- |
| 452926 | Main hip, connecting passage and two lower wings | 11.2 m | 198335–198336 / 141539–141540 |
| 456607 | Tall central hip, side wings and a rear extension | 12.8 m | 198331–198332 / 141528 |
| 468379 | Low structure at the ball diamond, interpreted as stepped spectator seating | 1.6 m | 198316 / 141530 |
| 469588 | Small outbuilding with a short north–south ridge | 3.1 m | 198314–198315 / 141541 |

Each profile uses the county footprint and the county peak height rounded to decimeters. Eave heights, secondary roof elevations, slopes, seat classification and row count are estimates. The builder checks the perimeter coordinates and vertex order before applying the traces. New lidar observations that pass the sample thresholds take precedence.

## Street life and surface detail

The ground shader uses the aerial survey to separate land cover, then shades pavement and grass at street scale. The regional photograph blends back in near the survey boundary. Twelve road alignments, 26 sidewalk sections and the roundabout carry moving traffic. The raised curbs, cycle and pedestrian routes, plantings, crossings, furniture, lanterns, vehicle mix and parking layout are interpretations. Roof relief uses the geometry above. Near the center, recessed glazing, window trim and projecting storefront shades add depth. Occupied windows and street lamps respond to the lighting control.

Rose Run follows the terrain depression where county stream lines stop. The channel, gravel banks, stones, sedges and ripples represent a visual interpretation. Water levels and stream flow are uncalibrated.

The simulation clock drives walkers, cyclists, vehicles, vegetation and water. Cars slow for curves. The roundabout runs continuously. Open paths repeat at their endpoints. This is a local illustration of activity without live traffic counts, traffic forecasting or pedestrian demand data. Distant pedestrians and small trim are culled. Pausing freezes activity while preserving camera movement.

## Geometry checks

The roof generator splits each triangle at the midpoint of its longest edge. The combined 80,962 roof and seating triangles share vertices with adjoining triangles and wall rings. A test counts every undirected edge twice, including boundaries where the wall closes the roof. This catches open seams that appeared on the library and other roofs when the subdivision skipped an edge. It checks topology, not the accuracy of the lidar elevations.

The Rose Run viewpoint sits under the tree canopy at the southern approach. Timber planks, handrails, cable guards, supports and ramps are modeled interpretations of the crossing.

## Rebuilding

Runtime uses local assets only. From the repository root, in a Python virtual environment, run the following commands to regenerate the survey and NAIP tile. The optional directory caches county responses and 570 lidar tiles. Use a new directory for a fresh survey. Live upstream revisions can change the results.

```sh
python -m pip install numpy scipy 'shapely>=2.1' laspy lazrs requests pyproj pillow
python scripts/new_albany_survey.py /tmp/new-albany-cache
node --test tests/new-albany.test.js
```

The payload stores terrain heights and building coordinates in decimetres. Each building contains its county ID, local datum, reference roof height, packed X/Z/height triples, triangle indices, wall rings and a flag for lidar support and an optional RGB roof tone. Canopy records contain metre X/Z and decimetre ground/height. The parallel crownRadii array stores spread radii in decimetres. Curbs, paths and stream traces are decimetre X/Z pairs.
