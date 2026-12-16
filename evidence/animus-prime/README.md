# M1 service android

The service operator follows the white and graphite figure in the M1 panel of the Connected Mega Campus Systems Atlas. The head has separate camera recesses and temple sensors. The wrists and individual fingers use the segmented metal treatment in the Animus Prime poster. The CF-08 Titan Works cutaway informed the exposed joints.

The proposed R-101 envelope in Campus Infrastructure Blueprints, page 16, bounds a standing unit at 1.80 m high, 0.65 m wide and 0.45 m deep. The model in its unloaded standing pose measures 1.800 × 0.615 × 0.391 m in that order. The carton and movement extend outside that pose. The illustration leaves the reverse side, individual fasteners, service interfaces and most moving joints unresolved. Those details are interpretations. The following captures verify the browser geometry and poses, without establishing pixel identity or physical-device performance.

| Loaded walk cycle | Unloaded walk cycle | Rear service contacts |
| --- | --- | --- |
| ![Two-hand delivery grip](m1-1.jpg) | ![Empty-handed gait](m1-2.jpg) | ![Posterior joint housings](m1-3.jpg) |

The 24 moving operators share 17 instanced meshes, including a carton used by eight of them. The cargo grip follows the torso through turns. The ground carrier uses one additional mesh. At the CF-09 Nexus docks, one stationary operator stands on a pad while another kneels at the carrier's rear service panel. These two do not generate footfall telemetry. Parcel carrying and maintenance are staged poses. They do not report completed deliveries, repair events or actual charging.

Regenerate the runtime asset from the repository root with Blender 5.3.1.

```sh
blender -b -t 2 --factory-startup -P scripts/blender_animus_prime.py
node --test tests/animus-prime.test.js
```

To reproduce the close-ups, use the Vite development server with an 840 × 950 viewport.

- Loaded at `/qa/fleet.html?subject=android&az=.48&d=3.85&ly=.88&h=1.33&i=0&t=12.2`
- Unloaded at `/qa/fleet.html?subject=android&az=-.22&d=3.85&ly=.88&h=1.38&i=1&t=12.15`
- Rear at `/qa/fleet.html?subject=android&az=2.5&d=3.85&ly=.88&h=1.40&i=2&t=12.08`
