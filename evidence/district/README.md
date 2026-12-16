# New Albany and campus walkthrough

Open **New Albany** and leave the lighting on daytime. The four proposed homes begin at 58% battery charge. The following test uses the 35-facility case. Power is instantaneous at the beginning of each displayed interval. The campus end of the feeder includes a 3% loss in the direction of transfer.

| Action | Solar at homes | Home load | Transfer at campus | Unserved at homes |
| --- | ---: | ---: | ---: | ---: |
| Open Solar neighborhood | 30.24 kW | 6.80 kW | 3.58 kW received | 0 kW |
| Enable Clouds and EV load, advance 15 minutes | 7.26 kW | 35.60 kW | 8.60 kW sent | 0 kW |
| Keep those settings and select Outage | 7.26 kW | 35.60 kW | Disconnected | 8.34 kW |

In the first row, the four batteries absorb 19.75 kW. In the last row, they supply their combined limit of 20 kW. Energy remains in storage, but the inverters cannot serve all the charging demand at once. **Energy balance** shows the remaining unmet load. These are scenario results. They do not measure New Albany consumption or utility service.

| Proposed home connection | Market Square reconstruction |
| --- | --- |
| ![Four residential meters feeding the campus](neighborhood.jpg) | ![County buildings near Market Square](town-market.jpg) |

## Village Center

The 683 building footprints come from Franklin County. Lidar supports 679 roof profiles. Four buildings use inferred roof geometry. The aerial view continues beyond the modeled sector with regional imagery. The Rose Run view follows the pedestrian bridge beneath the tree canopy.

| Town center | Rose Run crossing |
| --- | --- |
| ![Survey and surrounding streets](town-city.jpg) | ![Bridge deck and railing](town-rose.jpg) |
| **Library** | **Arts district** |
| ![Columned library entrance](town-library.jpg) | ![Hinson Amphitheater and performance lawn](town-arts.jpg) |

## Campus connection

The [Terra Axis exhibit](terra-axis.jpg) is one of five on campus. The four New Albany lots have their own simulated residential meters. The campus exhibits do not add duplicate meters.

| Intertie during an outage | Campus battery bank |
| --- | --- |
| ![Disconnected supply](outage.jpg) | ![Storage enclosures](storage.jpg) |

| Sky Vector and its dock | M1 and its step meter |
| --- | --- |
| ![Cargo transfer](sky-dock.jpg) | ![Android on kinetic tiles](walker.jpg) |

| Gallery solar home | Helios solar |
| --- | --- |
| ![Home with the meter panel](phone-home.jpg) | ![Solar with the energy controls](phone-solar.jpg) |

These images come from the production bundle in Chromium with software WebGL, touch input and reduced motion at 1000 × 680 and 390 × 844. They show live scene geometry. To reproduce, run `npm run build`, then `CAMPUS_CAPTURE_DIR=/tmp/campus-review npm run test:district` with Chromium installed. Set `CHROMIUM_PATH` to select a local executable. Use `CAMPUS_ALL_STOPS=1` to capture every energy station.

See the [system assumptions](../../docs/energy-infrastructure.md), [mapped area and sources](../../docs/new-albany.md) and [four Blender studies](../../docs/terra-axis.md).
