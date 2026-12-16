# Terra Axis smart home study

The CF-17 plate in the 220-acre campus artwork shows a prototype home village beside the Terra Axis Living Systems Yard. The facility schedule places the housing demonstration, property materials lab, inspection equipment and Helios operations there. The plate shows compact, flat-roofed units with dark portal frames, a recessed glass front, vertical cladding and garden paths. It supplies neither residential construction drawings nor a site approval for New Albany.

The Court model occupies the middle demonstration bay at CF-17 when the solar district models load. The proposed New Albany lots use the same home along with three variants. Their layouts, service equipment, room furnishings, cladding, planting and dimensions are design proposals. All four parcels measure 22 by 26 metres. The layouts include a battery cabinet, inverter, meter, EV charger with cable, heat pump, roof PV array, shaded terrace and planted setbacks. The two upper-storey variants add a sleeping area. These exteriors show furnished bays behind the glass. They do not include residential walkthroughs.

| Study | Levels | 400 W modules | Peak DC power |
| --- | ---: | ---: | ---: |
| Court | 1 | 18 | 7.2 kW |
| Gallery | 1 | 20 | 8.0 kW |
| Terrace | 2 | 24 | 9.6 kW |
| Canopy | 2 | 28 | 11.2 kW |

The simulation in `viewer/campus/district-power.js` treats the four homes as illustrative loads and generators. The campus demonstration copy is excluded from the residential meter count. Installed equipment, interconnection rights, geography of the feeder and delivered energy have no field verification.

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

The viewer uses Three.js's included Meshopt decoder. The test decodes the actual compressed models, checks image data, reconciles individual panel faces to the meter model, verifies lot fit and exercises the CF-17 replacement.

| Court | Gallery |
| --- | --- |
| ![Court](../evidence/terra-axis-court.jpg) | ![Gallery](../evidence/terra-axis-gallery.jpg) |
| Terrace | Canopy |
| ![Terrace](../evidence/terra-axis-terrace.jpg) | ![Canopy](../evidence/terra-axis-canopy.jpg) |
