# Interactive sections

Select a building, then open **View floor plan**. The three views share the same destination. A browser without WebGL keeps the schematic plan and room list.

| The Vault, CF-03 | Titan Works, CF-08 |
| --- | --- |
| ![Pavilion and the radial underground chambers](vault.jpg) | ![Cut through the production lines and crane bays](CF-08.jpg) |
| **Prism tower** | **Prism reception floor** |
| ![Floor bands behind the cut facade](CF-01.jpg) | ![Walkthrough furnishings with walls lowered](prism.jpg) |

**Building cutaway** slices through the illustrated exterior and the nearby detail geometry. Orbit, zoom and move the depth control to inspect the structure. At the Vault, start with the full section to see the entrance pavilion over the excavation. The drum, two radial levels, lift and equipment follow the perspective illustration. Their dimensions are inferred.

**Furnished floor** opens the actual walkthrough geometry for the chosen floor. Lower the walls to reveal the furnishings. Select a room on the model or in the list, then use **Frame room** and **Explore this room in 3D**. The same room index, furniture and floor layout load in the walking tour. The gold floor wash identifies the selected room. **Reset view** frames the whole floor again.

| Level 12 on a phone viewport | Observation gallery |
| --- | --- |
| ![Floor view with six destinations](phone.jpg) | ![Focused room before entering the tour](gallery.jpg) |

The artwork and the rectangular room schedules disagree on proportions, floor organization and sometimes the visible number of stories. The section preserves the artwork's building envelope. The floor view retains the program dimensions and circulation used by the walkthrough. They are two interpretations of the proposal. They do not establish that the scheduled floor fits inside the illustrated shell. The original area allowances for CF-24 and CF-25 remain unresolved.

## Comparing the floor schedule with the illustration

Choose **Building cutaway** and then **Compare floor**. The horizontal slice sits 1.2 m above the estimated floor elevation. Adjust opacity to compare the room schedule with the cut. The room selector and plan picking remain active. Six schedules turn 90° to reduce the excess. At 18 of the 74 elevations, the full-scale plan still extends past the visible shell along at least one axis.

Choose **Size to plan** on those floors to inspect a proposal. Each of the 12 affected facilities uses one horizontal scale across its levels. The study centers each full-scale plan on the resulting section and preserves vertical heights. **Original size** restores the illustration. These span checks cannot establish usable floor area in tapered or curved buildings, structural clearances, or the extent of deliberately removed walls.

| Titan Works at original size | Proposed outer span |
| --- | --- |
| ![The plan extends past the exterior](titan-compare.jpg) | ![Resized horizontal section](titan-sized.jpg) |
| **Vault comparison** | **Prism comparison on a phone** |
| ![Basement cut](vault-compare.jpg) | ![Level twelve](phone-compare.jpg) |

## Reproduce

Run `npm run build` and then `npm run test:sections`. Set `CHROMIUM_PATH` for a system browser and `CAMPUS_CAPTURE_DIR` for JPEG output. The script checks the cut control, floor change, room framing, return to the plan, teardown, phone layout and entry into the gallery. Captures use Chromium software WebGL with touch at 1280 × 880 and 402 × 874. They do not measure physical phone performance.

The [exterior contact sheets](../atlas-fidelity/README.md) show the 35 intact facility models. The [district walkthrough](../district/README.md) covers the operating fleet, solar homes and energy controls.
