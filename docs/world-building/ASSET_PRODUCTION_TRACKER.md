# KAIRO Asset Production Tracker

**Scope:** initial AAA world-design prompt library. This is a planning tracker, not a claim that assets have been modelled or integrated.

Status vocabulary: Prompted / Referenced / Modelled / Textured / Exported / Integrated / Playable / Approved.

| Asset ID | Asset | District | Priority | Prompt file | Initial status |
|---|---|---|---|---|---|
| BLD_Hospital_Main | Hospital main block | Hospital | P0 | DISTRICT_AND_BUILDING_PROMPTS.md | Prompted |
| BLD_Hospital_ED | Emergency department | Hospital | P0 | DISTRICT_AND_BUILDING_PROMPTS.md | Prompted |
| PROP_Hospital_AmbulanceBay | Ambulance bay/service yard | Hospital | P0 | DISTRICT_AND_BUILDING_PROMPTS.md | Prompted |
| BLD_Airport_Terminal | Regional airport terminal | Aviation | P0 | DISTRICT_AND_BUILDING_PROMPTS.md | Prompted |
| BLD_Airport_ATCT | Air traffic control tower | Aviation | P1 | DISTRICT_AND_BUILDING_PROMPTS.md | Prompted |
| BLD_Airport_Hangar | Aircraft hangar | Aviation | P1 | DISTRICT_AND_BUILDING_PROMPTS.md | Prompted |
| BLD_Railway_Station | Regional railway station | Railway | P1 | DISTRICT_AND_BUILDING_PROMPTS.md | Prompted |
| ROAD_Local_TwoLane | Modular local street | Central / all | P0 | ENVIRONMENT_INFRASTRUCTURE_PROMPTS.md | Prompted |
| PROP_Sidewalk_Module | Sidewalk/kerb/accessibility kit | Central / all | P0 | ENVIRONMENT_INFRASTRUCTURE_PROMPTS.md | Prompted |
| BLD_Coastal_House_Type_A | Coastal family house | Residential | P0 | DISTRICT_AND_BUILDING_PROMPTS.md | Prompted |
| BLD_Market_Street_Shops | Market frontage | Commercial | P0 | DISTRICT_AND_BUILDING_PROMPTS.md | Prompted |
| VEH_Compact_Hatchback | Everyday compact car | Traffic | P0 | VEHICLE_AIRCRAFT_PROMPTS.md | Prompted |
| VEH_Sedan | Family sedan/taxi base | Traffic | P1 | VEHICLE_AIRCRAFT_PROMPTS.md | Prompted |
| VEH_City_Bus | Urban bus | Transit | P1 | VEHICLE_AIRCRAFT_PROMPTS.md | Prompted |
| VEH_Street_Motorcycle | Commuter motorcycle | Traffic | P1 | VEHICLE_AIRCRAFT_PROMPTS.md | Prompted |
| VEH_Ambulance | Ambulance | Hospital | P1 | VEHICLE_AIRCRAFT_PROMPTS.md | Prompted |
| VEH_Police_Sedan | Police patrol sedan | Police | P1 | VEHICLE_AIRCRAFT_PROMPTS.md | Prompted |
| AIR_Regional_Passenger_Aircraft | Regional passenger aircraft | Aviation | P1 | VEHICLE_AIRCRAFT_PROMPTS.md | Prompted |
| BLD_Police_Station | Local police station | Civic services | P2 | DISTRICT_AND_BUILDING_PROMPTS.md | Prompted |
| BLD_Fire_Station | Fire station | Civic services | P2 | DISTRICT_AND_BUILDING_PROMPTS.md | Prompted |
| BLD_School | Local school | Education | P2 | DISTRICT_AND_BUILDING_PROMPTS.md | Prompted |
| BLD_Supermarket | Neighbourhood supermarket | Commercial | P2 | DISTRICT_AND_BUILDING_PROMPTS.md | Prompted |
| BLD_Petrol_Station | Fuel/service station | Commercial | P2 | DISTRICT_AND_BUILDING_PROMPTS.md | Prompted |
| BLD_Hotel | Coastal hotel | Hospitality | P2 | DISTRICT_AND_BUILDING_PROMPTS.md | Prompted |
| BLD_Warehouse | Logistics warehouse | Industrial | P2 | DISTRICT_AND_BUILDING_PROMPTS.md | Prompted |
| BLD_Ferry_Terminal | Passenger ferry terminal | Harbour | P2 | ENVIRONMENT_INFRASTRUCTURE_PROMPTS.md | Prompted |
| VEG_Coastal_Palm | Coastal palm family | Landscape | P1 | ENVIRONMENT_INFRASTRUCTURE_PROMPTS.md | Prompted |
| VEG_Rain_Tree | Broad-canopy shade tree | Landscape | P1 | ENVIRONMENT_INFRASTRUCTURE_PROMPTS.md | Prompted |
| PROP_Streetlight | Streetlight family | Streets | P1 | ENVIRONMENT_INFRASTRUCTURE_PROMPTS.md | Prompted |
| PROP_Traffic_Signal | Traffic signal family | Streets | P2 | ENVIRONMENT_INFRASTRUCTURE_PROMPTS.md | Prompted |
| INT_Hospital_Lobby | Hospital lobby | Hospital | P2 | DISTRICT_AND_BUILDING_PROMPTS.md | Prompted |
| INT_Airport_CheckIn | Airport check-in hall | Aviation | P2 | DISTRICT_AND_BUILDING_PROMPTS.md | Prompted |
| INT_Retail_Shop | Local shop interior | Commercial | P3 | ENVIRONMENT_INFRASTRUCTURE_PROMPTS.md | Prompted |
| INT_Restaurant | Restaurant interior | Commercial | P3 | ENVIRONMENT_INFRASTRUCTURE_PROMPTS.md | Prompted |

## Priority definitions

- **P0:** foundational visual samples and replacements for the most visible/important existing placeholders.
- **P1:** major district identity assets and common vehicles/vegetation.
- **P2:** supporting buildings, services, traffic and interiors.
- **P3:** detailed interiors and secondary interactions.
- **P4:** decorative/ambient assets that should only be produced after performance headroom is measured.

## First art-direction sample set

Do not mass-produce the full catalogue immediately. Build one representative sample of each:
1. Hospital exterior and emergency entrance.
2. Airport terminal facade module.
3. A local road + sidewalk + street corner.
4. A South Indian coastal family house.
5. A market shop frontage.
6. One everyday vehicle with exterior/interior and working pivots.

Review each in Blender and in the running game. Approve material scale, architecture language, lighting, geometry density and browser performance before scaling the asset family.

## Required evidence before status advances

- Referenced: reference image/source plus provenance and licence check.
- Modelled: Blender source file and measured dimensions.
- Textured: material/texture manifest and close-up review render.
- Exported: GLB, clean re-import check and object hierarchy report.
- Integrated: feature-branch commit, runtime placement and screenshot.
- Playable: collision, navigation and interaction test evidence.
- Approved: visual QA and performance evidence reviewed.

Never mark an asset complete merely because a prompt exists or a viewport screenshot looks polished.
