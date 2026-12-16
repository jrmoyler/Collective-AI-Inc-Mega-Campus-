# Road fleet review

The 220-acre package's Campus Infrastructure Blueprints, sheets R-103 through R-105 (pages 18–20), govern proposed dimensions. The geometry tests measure each complete Blender prefab, including wheels, at rest in the GLB. Width, length and height are within 0.01 mm of the nominal drawing envelopes. This measures the models only. These are proposed vehicles.

| Render in the Three.js inspection scene | Length × width × height | Reference and visible details |
| --- | --- | --- |
| [Nomad passenger shuttle](shuttle.jpg) | 6 × 2.1 × 2.7 m | R-103. CF-18 lower right shows a blue-silver shell, panoramic front, vertical light strips, inset roof glazing and an amber boarding mark. |
| [Vector freight vehicle](freight.jpg) | 10 × 2.5 × 3.5 m | R-104 specifies a rigid truck with 6 m wheelbase. CF-09 cross-docking bays show the swept cab, cargo box, grille, roof inlet and blue running lights. |
| [Agricultural rover](rover.jpg) | 1.2 × 0.8 × 0.65 m | R-105 provides a packaging outline. The model includes a sample crate, depth optics, lidar, bumpers and stop switch. |

## Changes after comparing the reference views

- The shuttle now carries curved corner lamp lenses below the two front light strips. The side glazing continues onto the shoulders of the shorter split skylight. The lower step, amber door panel, interior lighting and front console are visible in the [boarding-side view](shuttle-side.jpg).
- The truck has a rolled roof intake with a recessed mouth, a darker windshield, a tapered grille and triangular blue lamps. A silver reveal follows the cab roof. The [rear view](freight-rear.jpg) shows the marker lights, cargo door latches and side service panels.
- The rover carries a removable divided tray with clips, recessed handles, two depth lenses, a stop button on a raised collar, a guarded battery tray, cooling fins and a [rear service panel](rover-rear.jpg).
- The tyre grooves and hub caps turn with the existing wheel pivots. A regression test casts rays from outside the shells to check that the lights, glazing, intake and sensors are visible. A second test checks for collapsed triangles.

The art shows small front three-quarter views. Curvature, reflections, hidden panels, seating and wheel design remain interpretations. CF-09 also depicts longer articulated trucks with additional axles. The simulation follows the two-axle rigid vehicle in R-104. R-105 gives no detailed exterior finish. The truck follows the perimeter route, the shuttle follows the campus loop and the rover uses the greenhouse road shoulder. Paths and speeds are illustrative.

To regenerate the linked wheel and body meshes, run Blender 5.3.1 with `blender -b --factory-startup --python-exit-code 1 -P scripts/blender_vehicles.py`. Then run `node --test tests/blender-vehicles.test.js` to check envelopes, road contact, wheel rotation, camera following, instancing and failure isolation.

For inspection, start Vite from the repository and use a 900 × 700 viewport. The close-ups use the same fleet loader and rig as the campus, with studio lighting and a straight test road.

- `/qa/fleet.html?subject=shuttle&h=10.6&ly=1.3&d=20&az=.489&fov=15`
- `/qa/fleet.html?subject=freight&h=16&ly=1.7&d=28&az=.51&fov=16`
- `/qa/fleet.html?subject=rover&h=1.35&ly=.3&d=2&az=.73`
- `/qa/fleet.html?subject=shuttle&h=2.3&ly=1.3&d=9&az=-.88`
- `/qa/fleet.html?subject=freight&h=2.3&ly=1.7&d=14&az=2.25`
- `/qa/fleet.html?subject=rover&h=.6&ly=.3&d=2.3&az=2.6`
