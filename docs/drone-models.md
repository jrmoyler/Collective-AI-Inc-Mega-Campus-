# Campus aircraft

The active fleet has four Sky Vector flights, eight white Vector Hub surveyors and four graphite Terra Axis surveyors. Six additional white aircraft occupy the two CF-09 exchange stands and four idle roof ports. They are display models and never count as in-flight aircraft or deliveries.

| Source | Interpretation | Limits |
| --- | --- | --- |
| Sky Vector autonomous drone concept art | Navy six-sided case, woven lid, silver belt, four optical windows per end, cyan motor rings, swept blades, VS side insignia, ring coupling, skids and detachable module | The native GLB has a 980 × 915 mm rotor sweep, 420 mm height and 915 mm motor diagonal. The illustrated perspective and plan differ. I used the stated dimensions. |
| CF-09 Vector Hub facility atlas | White streamlined body, dark nose, four outboard motors, four feet | The small three-quarter views do not resolve the optics or all surfaces. |
| Terra Axis worksite survey artwork | Graphite survey model with separate stabilised cameras | The two survey finishes share the proposed R-102 motor diagonal of 650 mm. |
| Campus Infrastructure Blueprints R-106 | Cargo docking and latch concept | The 1.6 m reserved envelope is a separate clearance study. It is neither the Sky Vector specification nor a validated fit. |

Flying and parked aircraft retain their native dimensions. Raised adapters at the eight rooftop lifts carry a smaller rail gauge, sliding doors and a tray sized to the Sky Vector module. The older procedural fallback uses its original full-width cradle. Neither the model nor its routes predict real aircraft performance or validate construction.

## Reproduction

Run from the repository root with Blender 5.3.1 on the path.

```sh
blender -b --factory-startup --python-exit-code 1 -P scripts/blender_drones.py
blender -b --factory-startup --python-exit-code 1 -P scripts/render_drone_review.py
node --test tests/blender-drones.test.js tests/drone-routes.test.js tests/fleet-follow.test.js
```

The [studio view](../evidence/sky-vector-studio.jpg) imports the shipped GLB, hides the detached pack and sliding rails, and uses Cycles lighting. Inspect all three moving rigs through the campus flight selector. The WebGL view uses shared instanced meshes, merges small opaque parts at each pivot, and switches to low-detail silhouettes at distance. On a failed fetch the procedural flight rigs preserve the routes. The tests verify rotor spacing, skid and payload contact, visible handoff state, stationary rotors during transfer, roll cancellation, flight counts and distant triangle cost. They do not establish identical pixels or real-device frame times.
