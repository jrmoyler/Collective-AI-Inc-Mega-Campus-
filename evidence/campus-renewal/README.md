# Building and navigation review

The 35 numbered views below use the same facility factories as the exterior viewer, including the detail that appears on approach. The [reproduction steps](../../README.md#review-the-building-models) export the geometry and render it in Blender 5.3.1 with Cycles. The site, interactive materials and lighting differ from these isolated views.

![Facilities 1 through 12](model-1.jpg)
![Facilities 13 through 24](model-13.jpg)
![Facilities 25 through 35](model-25.jpg)

The original sheets combine exterior views, exposed interiors and underground sections. The viewer preserves the registered footprints and presents interiors separately. Hidden elevations, lettering, equipment, planting and some proportions remain interpretations. Areas for CF-24 and CF-25 are still estimates.

## Touch navigation

The production viewer uses Quick travel by default on coarse pointers, including phones in landscape. Tap a building or its numbered marker to frame it immediately. In Systems, disable Quick travel to see the animated route. In a room, open Explore this floor to change the same preference. Enabling reduced motion keeps jumps immediate. To test the floor picker, search for Prism observation gallery, open it, select L1 and visit Arrival / client reception.

The 74 floors contain 582 new two-person gallery benches. Another 1,117 fitted additions occupy 355 of the 444 rooms. The placement pass reserves routes, clearances and space for activities. All 444 destinations remain reachable in the engine checks.

The following captures show the first floor of the Prism in the running WebGL viewer.

![Prism ground-floor corridor](prism-corridor.jpg)
![Prism reception lounge](prism-reception.jpg)

## Rendering measurements

The baseline is commit `8e8f8ee`. A Chromium software WebGL capture used a 412 × 860 CSS viewport with touch and device scale factor 3, reduced motion, default daylight, balanced quality and a 618 × 1290 exterior drawing buffer. See the [opening view](phone.jpg). The single-frame counters include shadow work. To repeat, open the built app with `/?debug` and read `window.__campus.renderer.info.render` after the campus appears and both GLBs load.

| View | Previous triangles | Revised triangles | Previous calls | Revised calls |
| --- | ---: | ---: | ---: | ---: |
| Full opening view | 9,205,299 | 4,744,147 | 1,279 | 1,280 |
| Landscape alone, aerial | 3,176,979 | 1,024,236 | 61 | 54 |
| Landscape alone, pond | 3,196,737 | 1,333,034 | 58 | 62 |

The isolated landscape measurements count the color pass. Woodland switches to simpler instanced crowns at distance. Aerial planting now includes 10,450 trees. Switching does not move individual trees.

These measurements describe submitted work. They do not establish frame rates, battery use or thermal behavior in iOS Safari. The Systems menu has a local device recorder for timing an actual visit.
