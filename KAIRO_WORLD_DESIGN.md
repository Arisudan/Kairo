# KAIRO World Design, Township Systems & Contributor Handbook

**Product:** KAIRO  
**Tagline:** Explore. Build. Live.  
**Status:** Living product specification — implementation must be verified against the current source before a feature is described as complete.  
**Repository:** https://github.com/Arisudan/kairo  
**Primary stack:** Astro, TypeScript, Three.js, Rapier, Blender-authored GLB assets.

> This document is the product-level source of truth for the direction of KAIRO. It explains what the game is, how its world should be organized, how contributors fit into that world, what the township gameplay loop should become, and how new people can contribute without guessing. It supersedes the old portfolio-first framing. Existing architecture/roadmap documents are useful implementation history, but any old “portfolio”, “personal island”, or ARISUDAN WORLD language must not override this KAIRO product direction.

---

## 1. What KAIRO is

KAIRO is an open-source, browser-based 3D open-world coastal township and living-world simulation.

The player enters one connected world through a web browser. The player can walk around, explore districts, meet residents, discover places, travel between islands, build and upgrade a township, manage production, move resources, complete deliveries, and visit community spaces built by contributors.

KAIRO is not a personal portfolio with a 3D background. The game itself is the product. The creator and contributor credits support the game; they are not the main gameplay.

### 1.1 Core pillars

1. **Explore a living world.** Walk through streets, neighbourhoods, waterfronts, parks, workshops and public spaces. Discover locations naturally rather than navigating a long list of project cards.
2. **Build a township.** Claim plots, plan roads, place buildings, gather resources, produce goods, deliver materials, serve residents and grow the town.
3. **Live in the world.** Meet NPCs with places to go, work to do, routines, dialogue and context-sensitive interactions. The town should feel inhabited, not like a static model.
4. **Travel and operate.** Walk, drive and use transport systems as they become genuinely implemented. Vehicles must follow roads and behave predictably.
5. **Belong to a community.** Each participating contributor can be represented on a dedicated Contributor Island with a home/house and an opt-in profile.
6. **Discover engineering through the world.** Optional research and innovation locations can host real interactive demonstrations. They must not turn the game into a personal résumé page.

### 1.2 Owner direction (25 December 2026)

- KAIRO is an open-world action-adventure: on-foot exploration, vehicle driving and mission-based combat, in third person with an optional first-person view.
- **Exploration is the main theme.** Driving and missions serve it.
- Buildings and people should look real. The present flat-colour, low-poly art is a placeholder for that.
- Where this differs from older text below, this section wins.

Status: third person, first person, walking and driving exist. Combat and realistic art do not.

The mainland has a hospital (west), railway station and airport (north), beach (south), and port and harbour (east), all code-built exteriors: no interiors, moving trains, planes or boats yet. Contributor Island is about 300 m out to sea and reached by ferry (no bridge).

### 1.3 Product boundaries

- KAIRO is the game; it is not a showcase site for one person's career.
- Do not put a contributor's full project catalogue, résumé, education history, employment history or technology list inside generic Credits, Creator or pause menus.
- Do not claim a planned feature is playable. Use the status labels **Implemented**, **Prototype**, **Planned** and **Blocked** consistently.
- Do not copy protected maps, characters, missions, vehicles, brands, UI, sounds or assets from commercial games. Genre inspiration is not permission to copy their expression.
- The world must remain usable in a normal browser. No launcher or desktop installation should be required for the basic game.
- “Flawless” is an aspiration, not a test result. Release quality is earned through repeatable tests on agreed desktop and mobile browsers.

---

## 2. Separate the game from the old portfolio panels

The current interface contains panels labelled **Credits**, **Exhibits** and **Creator**. The current data model also imports the owner's projects, recognition, journey and skills into world pins and panels. That makes the game feel like a portfolio and mixes several unrelated purposes.

### 2.1 Intended information architecture

The main navigation should be game-first and concise. Prefer world-facing actions such as:

- **World** — map, districts, discovered places and travel destinations.
- **Build** — plot management, building catalogue, resources, production and township orders.
- **Community** — Contributor Island directory and contributor homes.
- **Journal / Missions** — current objectives, discoveries, deliveries and progression.
- **Settings** — audio, graphics, controls, accessibility and save information.

The exact layout can be refined by the UI implementation, but the main navigation must not be a list of the owner's career sections.

### 2.2 What each old panel becomes

| Existing panel | New responsibility | Must not contain |
|---|---|---|
| Credits | Game credits, asset attributions, licences, acknowledgements and contributor thanks | The owner's complete project catalogue, résumé or technology stack |
| Exhibits | Discoverable in-world places and genuinely implemented demonstrations | A global dump of all repository links pretending to be gameplay |
| Creator | A short “About KAIRO” note and creator credit, if useful | Education timeline, work history, personal résumé or every project |
| Projects / engineering details | Optional Research or Innovation locations inside the world | The main game navigation or the player's core progression |
| Community | Contributor directory and Contributor Island homes | Private profile data or unapproved personal details |

Credits should remain available from a pause/about/legal area, not occupy a primary exploration slot. An exhibit is a location in the world, not merely a card in a menu.

### 2.3 Existing project information

Do not delete useful project information without an owner-approved content migration. First remove it from inappropriate panels, then decide whether each item is worth retaining as an optional in-world engineering experience.

Where retained, place it in a relevant location such as the Robotics Lab, Research District or Innovation Workshop. It should be represented as one of:

- **[A] Playable Simulation** — the visitor can actually operate a meaningful simulation.
- **[B] Interactive Demo** — the visitor can manipulate or inspect a real interactive demonstration.
- **[C] Inspectable Exhibit** — the visitor can read a concise explanation and open the source link.

Do not label a GitHub link or static information card as a playable simulation. Keep descriptions short and relevant to the location. The main purpose of KAIRO remains exploration and township gameplay.

---

## 3. World layout and island plan

The world should feel like one coastal region, with islands and districts connected by visible, understandable routes. Each island needs a reason to exist and a distinct gameplay purpose. Avoid isolated empty islands that only display text.

### 3.1 KAIRO Central — the player's town

**Purpose:** The main place to live, build, manage and return to.

Recommended areas:

- Town Hall / Town Operations — town level, orders, approvals, civic objectives and overview.
- Residential neighbourhoods — homes, gardens, residents and community spaces.
- Market street — shops, services, trading and visible foot traffic.
- Construction yard — building materials, building placement and upgrades.
- Farm and green belt — crops, trees, water and basic renewable resources.
- Industrial edge — production buildings and freight access, with suitable buffers from homes.
- Waterfront promenade — fishing, boats, public spaces and routes to the harbour.
- Transport hub — bridge, bus/rail stop, ferry or other unlocked travel systems.

The player should be able to recognize how the town changes as it grows. Empty plots, construction states, finished buildings, residents and deliveries must be visually distinct.

### 3.2 Contributor Island — one home for each contributor

**Purpose:** A dedicated community island that visibly thanks the people building KAIRO.

Each opted-in contributor receives one house/plot. A house is their persistent place in the world, not merely a row in a credits list.

Each contributor home can contain:

- A visible house nameplate using the contributor's approved display name or handle.
- A compact profile card: display name, role or contribution area, and a short self-written note.
- A record of accepted contributions, such as merged pull requests, accepted assets, documentation or verified issue work.
- Optional links to their GitHub profile, website or other links they explicitly provide.
- A small customisation set: house style, colour accents, garden or a few decorative props.
- A doorstep or noticeboard that shows their KAIRO contribution summary.

The home must be personalisable within a safe, controlled catalogue. Do not begin with unrestricted user-uploaded models, scripts, HTML or arbitrary executable content.

**Contributor identity and consent rules**

- Participation is opt-in. Do not create public homes by scraping GitHub names or profile data without an explicit contribution/profile choice.
- Store only the public profile fields needed by the game: stable contributor ID, approved display name, optional approved handle, short bio, role tags, approved links, house/plot ID and contribution references.
- Never expose email addresses, private repository names, private messages, authentication tokens, real-world addresses or private profile details.
- Let a contributor request a display-name/link correction or removal.
- A house is a community acknowledgement and creative space. It does not grant repository write permissions, moderator privileges or ownership of other people's assets.
- Give contributors a clear code of conduct and a reporting/moderation route for abuse.

**Contribution recognition policy**

A contributor should not need to be a famous developer to receive recognition. Meaningful accepted work can include code, 3D assets, animation, world design, sound, documentation, accessibility, testing, bug reproduction, translations and community support. Recognition criteria should be public, understandable and applied consistently.

Suggested data-driven record:

```ts
type Contributor = {
  id: string;                 // stable internal ID, not a display name
  displayName: string;        // contributor-approved
  handle?: string;            // contributor-approved public handle
  roleTags: string[];
  bio?: string;               // contributor-written and moderated
  links: { label: string; url: string }[];
  houseId: string;
  contributionIds: string[];
  profileVisible: boolean;    // explicit opt-in
};

type Contribution = {
  id: string;
  contributorId: string;
  category: 'code' | 'art' | 'animation' | 'design' | 'docs' |
            'testing' | 'accessibility' | 'audio' | 'community';
  title: string;
  summary: string;
  sourceUrl?: string;
  status: 'proposed' | 'accepted' | 'reverted';
  acceptedAt?: string;
};
```

Treat this as a target data contract, not a claim that the implementation already exists. Validate URL schemes, lengths, unique IDs and ownership when the registry is loaded.

### 3.3 Aviation District / Island

Planned for Phase 5 of the world upgrade; the current game has no aviation district.

**Purpose:** Airport, hangars, maintenance workshops and transport.

Possible experiences: aircraft displays, delivery dispatch and airport transport. Drones were removed from KAIRO; do not reintroduce them.

### 3.4 Research District / Island

**Purpose:** Robotics, computer vision, SLAM, sensors and experimental laboratories.

Use this district for optional interactive technology demonstrations that fit naturally into the world. A research lab can show a project, but should still look and behave like a place in a game.

### 3.5 Industrial District

**Purpose:** Township production and logistics.

This is the working side of the economy: farms, forestry, quarrying, workshops, factories, warehouses, freight yards, roads, loading bays and delivery points. Production should connect to real town needs rather than being decorative machinery.

### 3.6 Harbour District

**Purpose:** Port, fishing, freight, boats and inter-island connections.

The harbour should support visible cargo flows, boat traffic, passenger ferries and town orders as those features are implemented.

### 3.7 Innovation District

**Purpose:** Software studios, maker spaces, electronics workshops and open-source/community technology spaces.

Optional owner-authored engineering projects may appear here as carefully scoped demonstrations or exhibits. They must not take over Credits, Creator or the community island.

### 3.8 Connections and navigation

- Every unlocked island must have a clear route: road/bridge, ferry, rail, airport or another visibly represented transport method.
- Locked destinations should show why they are locked and what is required to reach them.
- Do not display a destination as available if it has no scene, spawn point or working transition.
- Island registry entries must have valid IDs, scene/model references, spawn coordinates, links and unlock conditions.
- Moving between islands must preserve player state, position, vehicle state where applicable, inventory and save data.
- A loading/transition state is better than a broken portal or an invisible teleport.
- The long-term target is seamless-feeling traversal. Start with reliable transitions and progressively reduce loading interruptions; do not fake seamless streaming.

---

## 4. Township gameplay — give the town a reason to exist

Township management must be a real gameplay pillar, not only a HUD showing coins and reputation. The town should have a clear economy, resource flows, production chains, land use, residents and visible progression.

### 4.1 The core gameplay loop

1. **Discover a need.** Town Hall, a resident, a shop or a market order requests a building, resource or delivery.
2. **Plan.** Choose an available plot, check road access, zoning, cost, footprint and required resources.
3. **Gather.** Collect or produce raw materials from suitable locations.
4. **Process.** Convert raw materials into useful building goods or products.
5. **Build.** Place or upgrade a building; construction visibly progresses.
6. **Operate.** Buildings consume inputs, produce outputs, require storage and may need workers or energy.
7. **Deliver and trade.** Move goods to a warehouse, shop, port or order destination using the logistics system.
8. **Grow.** Earn currency/reputation, attract residents, unlock new plots/buildings and expand the town.
9. **Maintain.** Provide roads, services, storage, utilities and enough resources for the town to stay healthy.

The first playable version should complete one loop from gathering to production to delivery to construction. Do not implement ten disconnected resource types before one loop works end-to-end.

### 4.2 Initial resource model

Start with a small, understandable set and extend only when the loop is balanced.

| Resource | Initial source | Example uses |
|---|---|---|
| Wood | Trees / forestry yard | Planks, houses, basic workshops |
| Stone | Quarry | Blocks, roads, foundations |
| Crops | Farm plots | Food, market orders |
| Fish | Harbour / fishery | Food and market orders |
| Ore | Quarry/mining site, when implemented | Metal goods |
| Planks | Sawmill processing wood | Construction and furniture |
| Stone blocks | Stoneworks processing stone | Roads and buildings |
| Metal parts | Foundry/workshop processing ore | Advanced buildings and vehicles |
| Energy | Utility building | Production and town services |

Currency and reputation are progression values, not physical resources. Inventory and storage capacity must be visible.

### 4.3 Building families

**Residential:** small house, family house, apartment block, contributor home, guest house.  
**Resource gathering:** farm plot, tree nursery/forestry yard, quarry, fishery.  
**Processing:** sawmill, stoneworks, food processor, metal workshop.  
**Storage/logistics:** warehouse, depot, loading bay, market stall, delivery centre.  
**Civic/services:** Town Hall, clinic, fire service, school/community centre, park, water/power services.  
**Commercial:** general store, market, café, repair shop.  
**Transport:** roads, bridges, bus stops, rail station, harbour, ferry terminal, airport.

Buildings need a footprint, placement constraints, cost, build time, input/output recipe (if applicable), storage/worker/energy configuration, visual states and upgrade path.

### 4.4 Production and logistics rules

- Production recipes must be data-driven, not hard-coded in UI components.
- Production consumes inputs and produces outputs at a documented rate.
- A building cannot produce if required inputs, storage space, power or operating conditions are missing.
- Output must go somewhere: building storage, a connected warehouse or an explicit overflow state.
- Delivery jobs reserve their cargo and destination so two vehicles cannot deliver the same order twice.
- A delivery succeeds only when the correct quantity reaches the correct destination.
- Failed or cancelled deliveries must release reservations and avoid duplicating or deleting resources.
- Show players why a building is stopped: missing wood, no storage, no road connection, no power, no worker or full output.
- Production timing must be save-safe. Validate elapsed-time behaviour after reload, tab sleep, offline time and clock changes.
- Economy transactions need one authoritative path, bounds checking and tests against duplicated rewards or negative inventory.

### 4.5 Land, construction and zoning

- Divide the town into stable, data-driven plots with unique IDs and world coordinates.
- A plot has size, permitted building categories, road access, owner/claim state and placement bounds.
- Use a placement preview with rotation, snapping, collision/overlap checking and cancel/confirm.
- Reject buildings that overlap roads, other buildings, water or blocked terrain.
- Construction has visible stages and should not instantly replace a bare plot with a finished building unless the game design explicitly chooses instant construction.
- Upgrades should change a building visually as well as numerically.
- Save plot ownership and building state using versioned persistent data.

### 4.6 Residents and town life

- Residential buildings should have capacity and occupancy.
- Residents need believable homes, destinations and daily routines.
- Workers should travel to appropriate jobs and contribute to production or services only when their assignment is valid.
- Shops, services and public spaces should create reasons for NPCs to move around.
- Town growth can depend on services, jobs, transport access, safety, environment and housing capacity.
- Keep far-away residents cheap to simulate; use detailed behaviour near the player.
- Do not count a static mesh as a resident or a parked car as active traffic.

### 4.7 Progression and balance

Progression should unlock useful choices rather than just inflate numbers. Example progression:

- Early: basic materials, starter home, small farm, market delivery.
- Growing town: sawmill, stoneworks, more plots, roads and storage.
- Developing town: workshops, resident jobs, local services and freight.
- Established town: industrial chains, harbour exports, better transport and larger neighbourhoods.
- Connected world: island services, contributor community, specialist districts and advanced production.

All rewards, costs, rates, capacity and unlock thresholds should live in tuneable data files. Record balance changes in the development log.

---

## 5. Exploration, NPCs, vehicles and browser-world behaviour

### 5.1 Player movement

- Town View supports a clear strategic/isometric camera and point-to-point movement.
- Adventure Mode supports third-person movement, camera orbit, collision, slopes, steps, jumping and contextual interaction.
- The player must not fall through terrain, become stuck inside buildings, clip through closed boundaries or spawn inside blocked geometry.
- Keyboard and touch input need clear prompts. Gamepad support can be added as a later milestone if it is not already tested.
- Switching modes must preserve the player's position and not corrupt save state.

### 5.2 NPCs

NPCs should have identity, role, home/work destinations, schedule, movement state and interaction affordances. Their system should have distance-based simulation tiers.

Near the player: collision-aware movement, navigation, dialogue, interaction and animation.  
In the active district: simplified route/schedule updates.  
Far away: low-cost schedule or aggregate state.  
Unloaded islands: persist state without running every agent every frame.

### 5.3 Vehicles and transport

- Only parked vehicles should remain stationary by design. Active traffic needs routes and movement.
- Vehicle simulation should account for lane following, safe following distance, junction rules, braking, turning and obstacle handling.
- Pedestrians should not be driven through by traffic; implement yielding/crossing rules.
- Enter/exit and driving state transitions must be explicit and reversible.
- Vehicles need real geometry or clearly labelled prototype geometry; no box placeholder should be presented as a final asset.
- Transport transitions must use actual registered destinations and valid spawn positions.

### 5.4 Browser-first performance

- Keep rendering and gameplay state separate. Three.js is the presentation layer, not the source of truth for economy or save state.
- Use instancing, LOD, shared materials, compressed textures and chunked loading where profiling demonstrates value.
- Avoid loading every island, building interior, NPC and texture at initial page load.
- Pause or reduce nonessential simulation when the tab is hidden.
- Provide low/medium/high graphics settings and adapt pixel ratio carefully.
- Test desktop and at least one representative mobile/touch configuration. Headless/SwiftShader results are diagnostic, not proof of real GPU performance.
- Record frame-time percentiles, draw calls, triangles, texture memory, active NPC/vehicle counts and loading duration.

---

## 6. Technical architecture and data ownership

This section defines boundaries; implementation details must be confirmed by reading the current code.

### 6.1 Runtime layers

- **Astro application shell:** routes, static page delivery, asset paths and browser entry.
- **Game presentation:** Three.js scene, cameras, lighting, materials, animation and UI overlays.
- **Simulation/domain state:** player state, world plots, resource inventory, production recipes, deliveries, missions, NPC schedules, transport and progression.
- **Physics:** character/vehicle collision and physical queries behind a small adapter boundary.
- **Content registries:** districts, islands, buildings, resources, recipes, contributors, homes, vehicles, NPC archetypes and missions.
- **Persistence:** one versioned save schema with explicit migration functions.
- **Validation and QA:** unit/integration/browser tests plus visual and performance evidence.

### 6.2 Data-driven registries

New contributors should be able to add content without editing the main game loop. Prefer focused registries such as:

- `DistrictRegistry`
- `IslandRegistry`
- `PlotRegistry`
- `BuildingRegistry`
- `ResourceRegistry`
- `ProductionRecipeRegistry`
- `MissionRegistry`
- `ContributorRegistry`
- `ContributionRegistry`
- `VehicleRegistry`
- `NPCRegistry`

Each registry needs schema validation and stable IDs. UI components should render registry data; they should not become the place where game rules are defined.

### 6.3 Persistence and compatibility

- Treat saved data as a versioned public contract between game versions.
- Add explicit migration functions for every schema change.
- Preserve legacy saves; never silently replace a valid old save with a default state.
- Validate incoming data and handle malformed or partial saves safely.
- Test save/restore for inventory, currency, reputation, unlocked islands, plot ownership, buildings, production timers, deliveries, contributor-home customisation, missions, player position and settings.
- Use local persistence that works in the browser. Evaluate IndexedDB for larger world state; do not migrate away from a working format without a migration plan.
- Provide a clear reset-save action with a confirmation step.

### 6.4 Asset pipeline

- Author original assets in Blender and retain editable source files where repository size/licensing policy permits.
- Export deterministic GLB files with documented unit scale, orientation, origins, material setup, animation clips, bounds and LOD expectations.
- Keep collision proxies simpler than render meshes.
- Record asset provenance, author, exact licence, source URL, modifications and attribution in the asset ledger.
- Do not assume a repository's code licence also licenses its 3D models, textures, fonts, sounds or generated art.
- Prefer optimized web-delivery assets. Large Blender source/backup files must not accidentally block normal GitHub pushes; use an approved asset-storage strategy or Git LFS when configured.

---

## 7. Contributor workflow and shared ownership

KAIRO should be approachable to a beginner while still following professional engineering practices.

### 7.1 Where contributors can help

- TypeScript and Three.js gameplay systems.
- Economy, production, delivery and town progression.
- NPC navigation, schedules, dialogue and crowd performance.
- Vehicle models, driving, traffic and transport.
- Blender modelling, retopology, UVs, materials, rigging and animation.
- Environment design, buildings, landscaping and world layout.
- Accessibility, browser compatibility and performance profiling.
- Documentation, testing, bug reproduction, localisation and community support.

### 7.2 Standard work process

1. Read the README and this document.
2. Check existing issues and active pull requests before starting.
3. For substantial work, open or comment on an issue with the problem, proposed solution and acceptance criteria.
4. Work on a focused feature/fix/docs branch based on the agreed integration branch.
5. Keep code, assets and documentation changes scoped and reviewable.
6. Run the relevant tests and `npm run build`; include browser evidence for UI/gameplay changes.
7. Open a PR explaining behaviour, files changed, tests run, screenshots and known limitations.
8. Wait for review; do not merge your own work unless repository policy explicitly allows it.

### 7.3 Swarm collaboration rules

The project can use multiple agents and human contributors at once, but parallel work must be coordinated:

- **Antigravity — implementation lead:** owns the primary integration branch, gameplay implementation, asset/UI integration and executable browser tests.
- **OpenCode — independent reviewer / systems auditor:** audits current implementation, verifies feature claims, reviews data contracts, identifies regressions and proposes tests. It must not edit the same files as the implementation lead unless a separate task and branch are explicitly assigned.
- **ChatGPT — product/specification and integration support:** maintains product decisions, contributor documentation, acceptance criteria, cross-agent coordination and review of evidence.
- **Human maintainer — final authority:** approves product changes, public claims, asset/licence decisions, sensitive profile content, merges and deployment.

Every parallel task must state its owner, scope, exact files or subsystem, branch, dependencies, acceptance criteria and expected evidence. Do not assign two agents to modify the same files simultaneously. Share findings through the project coordination channel and link to issues/PRs. Agents should not create competing “master” documents or independent long-lived branches for the same feature.


### 7.5 Licensing and public contribution status

The current repository tree has `THIRD_PARTY_NOTICES.md` and `ASSET_SOURCES_AND_LICENSES.md`, but no root `LICENSE` file was present when this handbook was prepared. A public repository is not automatically licensed for reuse. Until the maintainer selects, reviews and adds a project licence, contributors must not assume that they have permission to reuse, redistribute or incorporate the project's code or authored assets. Do not add a licence or change asset permissions without the maintainer's explicit approval. Third-party dependencies and art assets retain their own separate licences.

For public announcements, describe KAIRO as a **public project being developed in the open** until the repository has an explicit licence that supports the intended open-source contribution model. Update this section and the README when the licence decision is made.

### 7.4 Definition of a good contribution

A contribution is complete when:

- Its intended behaviour is described.
- It is implemented without breaking existing save data or controls.
- Tests cover normal, edge and failure paths appropriate to the change.
- The browser build passes.
- Screenshots/video or a reproducible test report are attached for visible gameplay changes.
- New assets have verified licences and provenance.
- Documentation and status labels match what was actually delivered.

---

## 8. Roadmap — build vertical slices, not disconnected features

This roadmap is ordered by dependency. Dates are intentionally omitted until the implementation team estimates effort from the current source.

### Phase 1 — Product identity and navigation cleanup

- Replace the portfolio-shaped Credits / Exhibits / Creator navigation with concise game actions.
- Keep Credits for legal/asset/contributor acknowledgements only.
- Move optional engineering exhibits to appropriate physical in-world locations.
- Keep creator attribution concise and separate from the owner's project catalogue.
- Add World, Build and Community entry points with working empty/loading/error states.

**Gate:** A new player understands that KAIRO is a township game within the first minute and can start moving without opening a personal portfolio panel.

### Phase 2 — Contributor Island vertical slice

- Add Contributor Island to the island/district registry.
- Create one reusable house/plot template and one deterministic spawn/visitor route.
- Add a data-driven contributor directory with opt-in display profiles.
- Assign one home to each participating contributor in the test fixture.
- Show a house nameplate and a compact contribution card.
- Add profile privacy/removal rules and validation tests.

**Gate:** A visitor can travel to Contributor Island, walk between houses, inspect profiles, and return to KAIRO Central without losing state.

### Phase 3 — Township construction vertical slice

- Implement plot selection, building preview, rotation, collision/road checks and placement.
- Add a small building catalogue: home, farm, forestry yard, sawmill, warehouse and market.
- Persist plot ownership and building state.
- Show construction progress and upgrade state.

**Gate:** A player gathers a basic resource, places a building on a valid plot, sees it appear in the world and restores it after reload.

### Phase 4 — Production and delivery vertical slice

- Define a small resource set and recipe registry.
- Produce planks from wood; use planks and stone for a basic building.
- Add storage capacity and clear blocked-production states.
- Create an order, reserve cargo, deliver it and grant one reward exactly once.
- Add a vehicle route only after the delivery transaction works with a simple test path.

**Gate:** The full gather → process → store → deliver → build → reward loop passes automated tests and a browser walkthrough.

### Phase 5 — Residents and services

- Add residential capacity, resident assignment, a small number of job types and daily schedules.
- Connect homes, farms, workshops, shops and civic services.
- Add simple town satisfaction and service needs only after the basic economy is stable.
- Use simulation tiers for distant NPCs.

**Gate:** The town looks inhabited, residents have valid destinations, and population state survives save/reload.

### Phase 6 — Vehicles, roads and transport

- Upgrade placeholder vehicles to reviewed original GLB assets.
- Validate road/lane graphs, junctions, safe spacing, yielding and path replanning.
- Connect Contributor Island and other districts via real transport stops/routes.
- Add boat, rail or airport transitions as actual destinations become available.

**Gate:** A repeatable two-minute browser test shows traffic moving, stopping, turning and yielding without teleporting, deadlocks or collisions.

### Phase 7 — World expansion and release quality

- Add remaining district content only when it has a gameplay purpose.
- Stream/activate world regions progressively.
- Test desktop and mobile browsers, low graphics mode, slow network, reload, sleep/resume and save migration.
- Audit licences, accessibility, security and contributor profile moderation.
- Publish only after review and explicit maintainer approval.

**Gate:** No known critical blocker in the agreed test matrix; actual performance measurements and limitations are published.

---

## 9. QA and acceptance checklist

### Navigation and identity
- Main menu has no personal résumé/project dump.
- Credits lists only game credits, licences, asset attribution and approved acknowledgements.
- Community opens Contributor Island; Build opens working town-management UI.
- Every visible button performs a real action or is visibly disabled with an explanation.
- Keyboard, touch and browser back/reload behaviour do not trap the player.

### Contributor Island
- Every listed house references a valid contributor and unique plot.
- No contributor is displayed without opt-in.
- No private contact information or hidden profile data is exposed.
- House names and links are escaped/validated; arbitrary scripts and uploads are not accepted.
- Directory, house visits and return travel work on desktop and mobile layouts.
- Profile removal/correction does not corrupt world saves.

### Township and economy
- Invalid plot placement is rejected with a clear reason.
- Resource costs are atomic; failed construction does not deduct resources.
- Production cannot create resources from missing inputs.
- Full storage and offline/reload timing behave predictably.
- Delivery reservations prevent double rewards.
- Inventory cannot become negative and currency cannot overflow.
- Buildings and plots persist after reload and save migration.

### World and movement
- Spawn points are valid, reachable and not inside geometry.
- Island transitions preserve player state and do not lose vehicles or inventory.
- NPCs do not routinely clip through walls, remain stuck or walk through traffic.
- Active vehicles move; parked vehicles are clearly distinguished.
- Unavailable destinations are not presented as working.

### Browser, performance and release
- No uncaught console errors or failed asset requests in supported test flows.
- Build and type checks pass.
- Real browser tests cover fresh save, existing save, malformed save, reload and migration.
- Performance reports state device, browser, resolution, graphics mode, sample duration and p50/p95/p99.
- Mobile input, reduced motion, low graphics and slow-loading asset behaviour are checked.
- Asset licences and contributor privacy are reviewed before release.

---

## 10. Current status reporting rules

A feature is **Implemented** only when it is present in the current target branch and its acceptance checks pass. A feature is **Prototype** when part of the experience works but important paths, edge cases or target-device evidence are missing. A feature is **Planned** when it exists only in a design or registry. A feature is **Blocked** when a dependency, decision or technical problem prevents progress.

Never copy a status from an old roadmap without rechecking the current branch. Each milestone report should include:

- Branch and commit SHA.
- Changed files and systems.
- Exact test commands and results.
- Browser/device used.
- Screenshot/video evidence.
- Known defects and untested paths.
- Whether data/save migration is affected.
- Whether the change is pushed, in a PR, merged or deployed.

No agent should say “flawless”, “fully working” or “complete” without the corresponding evidence.

---

## 11. First priorities for the implementation team

1. Audit the current merged `main` and identify every place where personal projects, résumé/history or technical-stack data appear in Credits, Exhibits, Creator, world pins and navigation.
2. Propose the new game-first UI map before deleting or moving content.
3. Build Contributor Island as a single end-to-end vertical slice with one reusable contributor house, opt-in profile data and travel in/out.
4. Audit the actual township/economy code and distinguish implemented behaviour from roadmap claims.
5. Build one complete gather → process → deliver → build loop before expanding the resource catalogue.
6. Update README and architecture/roadmap links to point to this document. New contributors should be able to understand product purpose, current status, setup, modules, work rules and acceptance criteria without relying on private chat history.
7. Keep all work on reviewable feature branches and use PRs. Never force-push, silently rewrite history, delete unrelated work or deploy without the maintainer's approval.

---

## 12. Glossary

- **District:** A themed area within an island or connected world region.
- **Island:** A major world region with a distinct identity and travel connection.
- **Plot:** A persistent, addressable piece of land that can be claimed or built on.
- **Building:** A world object with a defined footprint, type, level, visual state and optional simulation behaviour.
- **Recipe:** A data-driven rule that converts input resources into output resources over time.
- **Delivery:** A tracked transfer of reserved cargo to a destination or order.
- **Contributor home:** An opt-in community house assigned to a contributor on Contributor Island.
- **Exhibit:** A physical in-world discovery point; its playable/demo/inspectable tier must be honest.
- **Vertical slice:** A small complete path through gameplay, with real visuals, state, persistence and tests.
- **Source of truth:** The current reviewed branch and its tested implementation, not an old chat, mockup or unchecked roadmap.

---

**Maintainer principle:** KAIRO should feel like a place people can enter, explore, build in and contribute to. The world comes first; profiles, projects and credits exist to support that world, never to replace it.
