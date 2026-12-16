# Campus operations

## Follow the simulation

Use the **Android**, **Drone** and **Water** controls under the header. Close a view to return to the previous camera, or drag the scene to orbit freely. Pause to inspect a handoff or advance five simulation seconds at a time. Reduced motion starts paused. All three cameras share the same session. A reload starts a new session.

| View | What to check |
| --- | --- |
| Android | Watch a heel strike compress an individual plate. The light trace follows contact. Fleet totals cover all 24 walking circuits, including those outside the camera frame. |
| Drone | Follow the parcel between CF-09 and CF-27. **Jump to next handoff** pauses on the moving tray. Press **Play** to watch the sliding doors close. The next handoff alternates between the receiver and the hub. |
| Water | Change ponds, turn jets off and start rain. The rainfall control sets 15 mm/h. The volume counts rain while the clock advances. Changing to another camera ends the rain event. |

![A walking android and a compressed plate](walkway.jpg)
![The cargo cradle over an open transfer bay](transfer.jpg)
![Simulated rainfall in the water gardens](rain.jpg)

## What the numbers mean

The campus design package describes Android Energy Streets in the S14 master development dossier, with local buffering for lights and sensors in the E-102 and E-105 diagrams. The active site retains the later 35-facility plan. The model uses the illustrative 3 J per contact. Its assumptions are an 800 N average force, a 7.5 mm stroke and 50% conversion. No field measurements are available.

Each circuit has a 30 J buffer and a nominal 5 W local load. The lights respond to charge and surplus goes to the edge lights. Power is the recovered energy in the last five simulation seconds divided by five. The balance is recovered joules = stored joules + joules used locally. Android propulsion is outside that calculation. The model makes no claim of surplus electricity for the grid.

Four cargo flights unload at CF-03, CF-10, CF-26 and CF-27. A drop counts once per simulated unloading cycle. Twelve survey drones use separate loops. The two proposed divisions associated with CF-26 and CF-27 are **Pending Until Activation**. The viewer depicts a full-expansion scenario.

The seventh pond connects to the rest of the network through a proposed western channel. The reflections use simplified silhouettes of the banks. Rain volume uses the plan area of the seven modeled basins, including bridged areas. One millimeter over one square meter equals one liter. This gross volume excludes channel rainfall, runoff, infiltration, pumping, evaporation and treatment. It cannot establish usable supply.

## Reproduce a baseline

**Export log** saves a local JSON snapshot with separate clocks for the outdoor simulation and fleet. Interiors and hidden tabs pause exterior updates. Hiding the fleet stops its clock. Tracking an android or drone temporarily enables the fleet. Simulation seconds may advance slower than wall time under load.

Run the same route and contact calculations without rendering. The two arguments specify seconds and rainfall in millimeters per hour.

```sh
node scripts/campus-activity.mjs 3600 0 > run.json
node scripts/campus-activity.mjs 600 15 > rain.json
npm run test:operations
```

The [one-hour dry scenario](one-hour.json) produced 183,168 contacts, 152.64 Wh of gross recovery and 279 campus drops. The 24 circuits contain 3,096 tiles. Only active walking plates contribute. In a future partner study, campus activity must be distinguished from transfers to residents. The export reserves separate fields for the partner, transfers and measured outcomes. No community, municipal agreement or external service capacity is assumed.

## Building revisions

Additional facade and roof work covers the Prism observation crown, Vector Hub control room and ports, Civic Core plaza, energy operations gallery, bioenergy atrium and Water Observatory treatment terrace. Blender 5.3.1 rendered the updated factory geometry. The operational vehicles and lifting equipment load separately in the exterior scene. Original cutaways and unseen elevations still require interpretation. CF-24 and CF-25 retain the estimated area caveats.

![Updated building models rendered in Cycles](buildings.jpg)
