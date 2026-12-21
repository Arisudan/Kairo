# Gate 3 Architectural Design Specification — Research District

## 1. District Identity & Narrative
- **Conceptual Theme**: Computer vision, Visual SLAM (`ORB-SLAM3` on ROS 2 Jazzy), optical flow, ADAS lane/object detection, and edge AI on embedded platforms.
- **Project Anchors**:
  - `MARKER_slam` — **ORB-SLAM3 on ROS 2 Jazzy** (anchored at the main Computer Vision & SLAM Research Institute)
  - `MARKER_more` — **Smaller builds and experiments** (anchored at the Perception & Embedded AI Annex: Lane Detection YOLOv8, Lucas-Kanade Optical Flow, ASTER, QuickSplit Pro, Embedded Careers Hub)

## 2. Urban Connection & Spatial Placement
- **Coordinate Placement**: `cx = 13.0m, cy = -12.0m` (in Blender; `x = 13.0, z = +12.0` in Three.js), positioned directly **south** of the Robotics & UAV District (`cy = 0.0m`), creating an L-shaped urban expansion connected via a continuous north-south avenue and pedestrian promenade.
- **Seam Alignment**:
  - North edge (`y = -6.0m` relative to Research, `y = -6.0m` world) meets the south edge of Robotics & UAV (`y = -6.0m`) seamlessly with matching `MAT_StonePlaza` and `MAT_EarthBase` flush-trimmed edges—zero duplicate curb lip.
  - A north-south asphalt avenue (`x = 6.5m`–`8.4m`) connects the Engineering/Robotics boulevard (`y = -4.65m`) down into the Research District plaza with zebra crosswalks.

## 3. Architectural Elements
1. **Contemporary Research Institute (`RES_CV_Institute`)**:
   - **Massing**: 3-story stepped concrete-and-glass research facility (`3.6m × 2.6m × 2.4m`) on a raised sandstone plinth with entry steps and cantilevered glass canopy.
   - **Facade**: Recessed glass curtain wall ribbons with vertical architectural sun-shading louvers on the south and east faces, framed upper windows, and a 2nd-floor observation balcony.
   - **Rooftop Sensor Installations**: Geodesic/hemispherical **Sensor Observatory Dome** (`RES_SensorDome`), weather/GNSS mast, and HVAC mechanical units (`ASSET_HVAC`).
2. **Perception & Embedded AI Annex (`RES_Perception_Annex`)**:
   - **Massing**: 2-story warm brick-and-concrete laboratory (`2.6m × 2.1m`) complementing the Engineering District brick workshop for architectural continuity across the city.
   - **Details**: Framed multi-pane windows with glowing warm lab interiors, Juliet balcony, rooftop skylight, and solar array (`ASSET_SolarArray`).
3. **Sensor Calibration Courtyard (`RES_Calibration_Yard`)**:
   - Landscaped turf quad (`MAT_Grass`) with paved stone walkways, **dual AprilTag/checkerboard calibration targets** (`ASSET_CalibrationTarget`), **autonomous UGV rover** (`ASSET_Rover_UGV`) running SLAM/lane-test trajectories, and an **outdoor research workstation & equipment rack** (`ASSET_Workstation`, `ASSET_EquipmentRack`).

## 4. Urban Props, Landscaping & Lighting
- **Street Furniture**: Streetlights (`ASSET_Streetlight`), benches (`ASSET_Bench`), stone planters (`ASSET_Planter`), bollards (`ASSET_Bollard`), and a parked research service sedan (`ASSET_Car_Navy`).
- **Vegetation**: Varied oak, autumn ginkgo, pine, and blossom trees (`ASSET_Tree_*`) plus low shrubs (`ASSET_Bush`) framing the calibration courtyard.
- **Materials & Lighting**: Reuses `blender/materials.blend` and `blender/asset_library.blend` verbatim, matching the golden-hour sun direction `(18, 26, 14)` and Three.js `GLTFLoader` pipeline.
- **Export Target**: `blender/research_district.blend` → `public/models/research.glb`.
