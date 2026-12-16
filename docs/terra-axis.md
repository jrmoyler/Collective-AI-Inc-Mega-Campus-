# Terra Axis smart home study

The CF-17 plate in the 220-acre campus artwork shows a prototype home village beside the Terra Axis Living Systems Yard. The facility schedule places the housing demonstration, property materials lab, inspection equipment and Helios operations there. The plate shows compact, flat-roofed units with dark portal frames, a recessed glass front, vertical cladding and garden paths. It supplies neither residential construction drawings nor a site approval for New Albany.

On approach to CF-17, five demonstration bays share the Blender geometry used in the proposed New Albany neighborhood. From west to east they show Gallery, Terrace, Court, Canopy and a second Court. The middle Court faces the Terra Axis camera in Energy. Its meter mirrors the first proposed home. Only the four homes in New Albany contribute to the residential energy balance.

The street elevations use graphite portals, recessed glazing, bronze trim and narrow warm lamps. Each entrance has a standing-seam roof with a pair of raised rooflights. The photovoltaic racks rise 18 cm across each module, with separate frame, clips, rails and conduit. The compact deck includes slatted chairs, planters, a low fire bowl and a flower bed. The installation at CF-17 uses its own paving. The New Albany versions add full yards, trees, walks, drives and two carports. Their layouts, service equipment, room furnishings, cladding, planting and dimensions are design proposals. All four parcels measure 22 by 26 metres. The layouts include a battery cabinet, inverter, meter, EV charger with cable, heat pump, roof PV array, shaded terrace and planted setbacks. The two upper-storey variants add a sleeping area. The street models show furnished bays behind the glass. Selecting **Enter home** loads a walkable model at the same lot position and yaw. The model uses the Blender shell dimensions, glazed bays and furniture positions. The unseen partitions, finishes, rear rooms and stair layouts are inferred. Local bounce lighting and contact shading are baked into vertex colors. The mirrors use a static finish.

Court and Gallery each have five room stops. Terrace and Canopy each have ten, including the staircase and upper suite. Use WASD or the arrow keys to walk, Q and E to turn, and drag to look. Number keys 1–9 and 0 jump to stops. On a phone, use the movement stick and drag anywhere in the view. **Exit home** restores the original street camera. Room shortcuts are optional. The route tests walk the collision model in 12 cm steps to check that each room is reachable from the living room.

The map and home meter use the same scenario. The **Campus impact** comparison holds the current battery dispatch fixed on both sides, converts the next 15 minutes of demand met and surplus solar into kWh, and reports exchanges by home. The model covers these four lots only.

| Study | Levels | 400 W modules | Peak DC power |
| --- | ---: | ---: | ---: |
| Court | 1 | 18 | 7.2 kW |
| Gallery | 1 | 20 | 8.0 kW |
| Terrace | 2 | 24 | 9.6 kW |
| Canopy | 2 | 28 | 11.2 kW |

The simulation in `viewer/campus/district-power.js` treats the four homes as illustrative loads and generators. Installed equipment, interconnection rights, geography of the feeder and delivered energy have no field verification.

## Reproduce and inspect

From the project root, the Blender 5.3.1 generator writes one shared GLB. The optional `-- render` argument makes four separate Cycles views for inspecting the designs in illustrative surroundings. The rendered backgrounds are studio context. The mapped terrain and feeder are part of the live explorer.

```sh
blender -b -t 3 --python-exit-code 1 -P scripts/blender_smart_homes.py -- render
packdir=$(mktemp -d)
npm install --prefix "$packdir" --ignore-scripts @gltf-transform/core@4.2.1 @gltf-transform/extensions@4.2.1 @gltf-transform/functions@4.2.1 meshoptimizer@0.24.0
cp scripts/pack-smart-homes.mjs "$packdir/"
node "$packdir/pack-smart-homes.mjs"
node --test tests/smart-homes.test.js
```

The viewer uses Three.js's included Meshopt decoder. The test decodes the compressed models, checks image data, reconciles panel counts and slopes against the model, checks spacing between exhibits and verifies that the CF-17 copies share geometry with the four homes.

The first visit to the neighborhood, a visit to the Terra Axis energy stop or an approach within 210 m of the yard centre loads one shared model. Above 245 m, the campus returns to its lightweight village. This separation avoids repeated switches at the boundary. If the model fails to load, the original distant village stays visible. A new approach or visit retries the load.

| Court | Gallery |
| --- | --- |
| ![Court](../evidence/terra-axis-court.jpg) | ![Gallery](../evidence/terra-axis-gallery.jpg) |
| Terrace | Canopy |
| ![Terrace](../evidence/terra-axis-terrace.jpg) | ![Canopy](../evidence/terra-axis-canopy.jpg) |
