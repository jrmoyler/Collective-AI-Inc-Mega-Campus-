# Campus energy and water systems

Open **Energy** in the campus viewer to inspect the installations. The selector moves the camera to equipment in the exterior scene. The lighting control and scenario controls change the simulated dispatch. Under **Systems**, turn on energy distribution for the aerial network. The moving markers indicate direction and activity. Their speed and spacing do not encode power. The route positions are schematic.

## Source hierarchy

The 220-acre package's September 16 expansion placement brief (S16, revision 1.2) determines the 35 facility identities. Its utility and living-system adjacencies govern the proposed equipment locations. Both CF-24 and CF-25 retain provisional area allowances. CF-34 is a research and demonstration site connected to CF-21. All outdoor service yards are accessories to the existing facilities.

The infrastructure drawings control the system relationships. See C-103 and C-104 for energy corridors, water and drainage, E-101 for the electrical topology, E-102 for thermal and resource loops, E-103 and E-104 for the 35 connected-load estimates and E-105 for dispatch roles. The June blueprint (S13, §08 and facility profiles) supplies the EnerGenius and Helios plant context.

The alternate scenario draws from the Master Development Dossier v3 (S14, pp. 4–5). That study uses an earlier building program and a much larger data center. Switching the scenario changes the calculation and keeps the current campus layout. Its capacities and annual targets remain assumptions. The Nexus docking exhibit draws from the fluid-compute study (S02). Neither evaporative android cooling performance nor the proposed replacement of server capacity is assumed.

## What to inspect

| Camera | Visible installation | Interpretation |
| --- | --- | --- |
| Utility intertie | Dual inbound portals, three transformer bays, metering cabinets and campus distribution ring | Utility supply is the bulk source. The reserve transformer illustrates the redundancy concept. The intertie indicators go dark during an outage. |
| Helios solar | Ground array and inverters near visitor operations | Rooftop solar, a road canopy south of CF-23 and the charging shelters illustrate additional surfaces. Available sunlight changes solar output. |
| Battery reserve | Enclosures and power converters near CF-21 and CF-34 | Ten indicator segments per enclosure show the approximate campus state of charge. A charging bank reverses the corresponding flow marker. |
| Cogeneration | CF-21 turbine gallery, headers and stacks | Heat demand drives gas cogeneration in the scenario. Absorption chilling is a possible use of recovered heat. |
| Heat recovery | CF-02 warm-water return, plate exchangers and heat pumps | The thermal circuit links the server cooling loop to district heating and Eden Spire. Heat appears in MWth. |
| Ground loop | Supply and return headers, wellheads, thermal storage tanks | The exposed manifold represents the buried heat exchange field. The power calculation counts avoided electrical demand. |
| Dry cooling | Three air-cooled banks with nine moving fans | Impeller speed changes with the illustrative remaining load. This is a qualitative rejection indicator. |
| Water reuse | Filtration and vessel train beside CF-28 | Purple pipes indicate the nonpotable circuit. CF-21 reclamation, CF-28 testing and CF-25 polishing are represented separately from the drinking-water supply. |
| Algae and biogas | Baffled raceways, covered digester and small cogeneration pilot adjacent to CF-25 | Water polishing and nutrient recovery are the primary purposes. Pilot electric output is a scenario input. |
| Android Energy Streets | One of the operating kinetic strips | **Android** follows a walker. Each simulated step contributes 3 J to local storage, sensors and lights. These joules stay outside campus generation. |
| Solar charging court | CF-16 public chargers, cables and solar shelters | The court illustrates local EV infrastructure. Residential EV demand is a separate scenario control. |
| Vector Hub docks | Inductive service pads, overhead hoods, utility returns and separate battery cabinets | This shows the proposed heat capture and condensate collection arrangement. No throughput, recovered heat or rated charging power is claimed for these docks. |
| Critical power | UPS cabinets and standby units at CF-02 | Standby lamps turn amber on simulated dispatch. The power balance reports unmet load when supply falls short. |
| Wind study | Perimeter turbines | Wind is an optional resource in E-102. The pilot control enables rotor movement and illustrative output. |
| Eden Spire | CF-11 glazed growing towers and crop lighting | A thermal load that can use recovered heat. Electrical demand includes lighting and pumps. |
| Energy Commons | CF-34 demonstration hall beside the central plant | A shared research and grid-analysis facility. |
| Terra Axis | Prototype residence at CF-17 | **New Albany** shows the proposed neighborhood scenario separately. |

## Model boundaries

The paired incoming feeds, ring, local routes, pipework and equipment counts explain topology. Their dimensions and positions are illustrative. Groundwater, water quality, thermal mass, feeder protection, short-circuit behavior, generator sequencing and hydraulic performance require separate engineering studies. The battery and household balance is a discrete scenario. No time series, interconnection agreement, commissioned equipment, actual grid dispatch or utility telemetry is implied.

The aerial overlays use gold for electrical corridors, warm tones for recovered heat and cyan for storage and water links. The geometry uses the artwork coordinate frame. No route establishes a physical crossing, easement or construction alignment.

Run `node --test tests/energy-infrastructure.test.js tests/district-power.test.js tests/landscape-individuality.test.js` to check the geometry, operating states, placement clearances, power balances and landscape regressions.

## Reading the simulation

Use **Energy balance** in either view. The 220-acre case starts with 40,417 kW connected across 35 facilities, including a screening allowance of 13 MW at CF-02. Multiplying by the drawing's 0.75 factor gives 30.313 MW before ground-loop savings. For comparison the earlier dossier case uses 102.5 MW, the midpoint of its annual average range. The 96 MW IT figure in that case represents capacity. Neither case models a utility commitment or predicts annual savings.

| Model input | Current campus case | Dossier v3 comparison |
| --- | --- | --- |
| Solar DC capacity | 12 MW assumed | 24 MW from study |
| Battery rating | 10 MW / 40 MWh assumed | 40 MW / 160 MWh from study |
| Grid shaving threshold | 20 MW assumed | 90 MW assumed |

The following inputs are illustrative. The sunny daytime AC solar factor is 0.84, clouds multiply it by 0.24 and dusk produces no solar electricity. The gas turbine follows useful heat demand up to 3 MW electric. The biogas pilot contributes 170 kW. The optional wind pilot uses a fixed wind fraction with a cubic power curve. Backup is capped at 5 MW. Any shortfall remains visible. There is no fuel schedule, weather feed, hourly load history, water yield or financial projection.

**+15 min** applies one interval at the currently selected conditions. It advances stored energy independently of the activity clock, which drives the walkers, flights and precipitation. **Play** animates the view. **Recharge campus battery** uses metered grid power. **Outage** disconnects both the utility and the proposed residential tie. Batteries can discharge to 25% while connected or 5% in an outage, with 95% efficiency in each direction. Switching demand cases resets the storage clock.

Home meters include a 13.5 kWh, 5 kW battery per house. **EV load** adds 7.2 kW to each house. Home solar first serves local demand and charges the battery. A surplus passes through the proposed neighborhood connection to the campus. Gold indicates imports and teal indicates exports from a house. The modeled connection charges 3% losses per direction. The campus balance includes these transfers in MW. Heat and electrical power are displayed separately. Exported JSON records proposed meter values separately from measured community outcomes. No private property, service agreement or real utility account is connected.
