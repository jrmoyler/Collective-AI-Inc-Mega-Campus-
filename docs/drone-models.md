# Campus aircraft

The active fleet has four Sky Vector flights, eight white Vector Hub surveyors and four graphite Terra Axis surveyors. Six additional white aircraft occupy the two CF-09 exchange stands and four idle roof ports. They are display models and never count as in-flight aircraft or deliveries.

| Source | Interpretation | Limits |
| --- | --- | --- |
| Sky Vector autonomous drone concept art | Navy six-sided case, woven lid, silver belt, four optical windows per end, cyan motor rings, swept blades, VS side insignia, ring coupling, skids and detachable module | The native GLB has a 980 × 915 mm rotor sweep, 420 mm height and 915 mm motor diagonal. The illustrated perspective and plan differ. I used the stated dimensions. |
| CF-09 Vector Hub facility atlas | White tapered body, swept tail, dark nose, tapered white arms and four feet | The small three-quarter views do not resolve the optics or all surfaces. |
| Terra Axis worksite survey artwork | Graphite body, wider feet, raised motors and a stabilised camera | The two survey finishes share the proposed R-102 motor diagonal of 650 mm. |
| Campus Infrastructure Blueprints R-106 | Cargo docking and latch concept | The 1.6 m reserved envelope is a separate clearance study. It is neither the Sky Vector specification nor a validated fit. |

Flying and parked aircraft retain their native dimensions. Raised adapters at the eight rooftop lifts carry a smaller rail gauge, sliding doors and a tray sized to the Sky Vector module. The older procedural fallback uses its original full-width cradle. Neither the model nor its routes predict real aircraft performance or validate construction.

## Reproduction

Run from the repository root with Blender 5.3.1 on the path.

```sh
blender -b --factory-startup --python-exit-code 1 -P scripts/blender_drones.py
blender -b --factory-startup --python-exit-code 1 -P scripts/render_drone_review.py
node --test tests/blender-drones.test.js tests/drone-routes.test.js tests/fleet-follow.test.js
```

## Visual comparison

The [Sky Vector studio view](../evidence/sky-vector-studio.jpg) shows the unloaded aircraft from the delivery concept. The side casing now carries the VS traces, panel joints and fasteners. The front sensors have smaller stepped apertures. Tapered legs and silver foot caps replace the earlier slab supports. The track on each strut remains visible because it guides the two sliding rails during delivery. The concept combines a view over the lid with a view under the belly. Inspect the underside after a handoff to see the concentric pickup rings and contacts.

The [detached module](../evidence/sky-vector-pack.jpg) has a recessed grip, a status lamp and charging contacts. Its grip meets the pickup 163 mm below the aircraft origin. The outer lights stay inside the modeled parcel well. Grip clearance, the width envelope and the tray contact are measured on the exported mesh.

In the [survey comparison](../evidence/survey-aircraft.jpg), the white Vector Hub aircraft on the left has a long tapering tail and white propellers. The Terra Axis aircraft on the right has a shorter, broader hull and higher outboard motors. The two share the same charging deck elevation. The small source illustrations establish overall shapes and colors. Camera housings, grip clearance, joint detail and unseen surfaces are interpretations.

The Cycles studio views use the exported GLB with the woven lid recreated at presentation resolution. Select each aircraft in the live flight view to inspect the WebGL rendering. It batches opaque surfaces at each pivot, shares instances and switches to simpler silhouettes at distance. If a fetch fails, the procedural rigs preserve flight routes. Tests check finite, nondegenerate faces, rotor spacing, survey silhouettes, dock contacts, handoff state, stationary rotors during transfer, roll cancellation, flight counts and distant triangle cost. They do not establish identical pixels or real-device frame times.
