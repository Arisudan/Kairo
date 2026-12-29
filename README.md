![KAIRO — Explore. Build. Live.](docs/images/kairo_readme_banner.png)

# KAIRO — Explore. Build. Live.

**KAIRO** is a browser-based 3D open-world coastal township and living-world simulation. The goal is to build a place people can enter through a web browser, explore on foot, meet other residents, build a township, move resources, travel between islands and contribute to a shared world.

KAIRO is an independent project created by **Arisudan** and intended to grow with its contributors. It is a game first — not a personal portfolio wrapped in a 3D scene.

> **Development status:** KAIRO is an early prototype. The first Contributor Island and township gameplay vertical slice from [PR #11](https://github.com/Arisudan/Kairo/pull/11) is now merged into `main`. Screens labelled “concept” are design references; screenshots labelled “implementation preview” are captures from that merged implementation and do not imply that every long-term system is complete.

---

## Start here

- **Play / explore:** [KAIRO on GitHub Pages](https://arisudan.github.io/Kairo/)
- **Source code:** [github.com/Arisudan/Kairo](https://github.com/Arisudan/Kairo)
- **Report a bug or propose an idea:** [GitHub Issues](https://github.com/Arisudan/Kairo/issues)
- **Contribute:** Read the [contributor guidance](CONTRIBUTING.md), then open or pick up an issue.

## What KAIRO is becoming

KAIRO brings together six connected pillars:

1. **Explore** — walk through a coastal town, discover places and travel around the world.
2. **Build** — claim plots, plan streets, place buildings and expand neighbourhoods.
3. **Live** — encounter NPCs, homes, shops, services, daily routines and community spaces.
4. **Produce** — gather materials, operate workshops, store goods and manage supply.
5. **Travel** — use roads, bridges, rail, boats and airport connections as those systems become available.
6. **Contribute** — help make the world and, with permission, receive a home on Contributor Island.

## World layout

| Area | Purpose | Current direction |
|---|---|---|
| **KAIRO Central** | Main township: homes, Town Hall, market, public spaces, roads and services | Main playable world prototype |
| **Contributor Island** | Community island where each participating contributor can have one opt-in home | Prototype: first island, QA sample house and open plots are in the current build; contributor onboarding and populated homes remain planned |
| **Aviation District** | Airport, hangars and maintenance spaces | Planned (Phase 5); not in the game yet |
| **Research District** | Robotics, computer vision, SLAM and experimental laboratories | Planned |
| **Industrial District** | Farms, forestry, quarries, factories, warehouses and production chains | Planned |
| **Harbour District** | Port, fishing, freight, passenger boats and island connections | Planned / partial environment direction |
| **Innovation District** | Maker spaces, software studios and optional engineering demonstrations | Planned |

The world should feel connected. Every island needs a clear purpose, a reachable spawn point and a working route to and from the rest of the world. An island must not be shown as “available” merely because it appears in a menu.

---

## The game interface: Credits, Exhibits and About KAIRO

KAIRO is moving away from the old portfolio-style panels. The game interface should describe the world and the people who build it — not display the creator's résumé, career timeline, contact details or a long list of personal projects.

The following visual is the **approved information-architecture concept** for the redesigned panels. It is a design reference, not a screenshot of the current running game.

![KAIRO Credits, Exhibits, About KAIRO and Contributor Island interface concept](docs/images/kairo-information-architecture.svg)

### Current game interface — implementation preview

The following capture shows the **World | Build | Community** navigation now merged into the default branch. It is a screenshot of the current integration build, not a claim that every planned world system is complete.

![KAIRO Central gameplay capture with World, Build and Community navigation](docs/images/kairo-current-gameplay-desktop.png)

### Credits — recognise the people and work behind the game

Credits should contain only game-related acknowledgements:

- Contributors who opt in to being credited.
- Their accepted contributions: code, 3D art, animation, environment design, audio, testing, accessibility, documentation and community work.
- Third-party libraries, tools, fonts, textures, audio and other assets with their required attribution and licences.
- Special acknowledgements for people who helped the project.

Credits must **not** be a personal profile for the creator. Do not put the creator's email, education history, employer timeline, skill list or unrelated GitHub project catalogue here. Contributor recognition should be based on meaningful accepted work, not popularity.

### Exhibits — discover real places in the world

Exhibits should be physical places the player can visit, not a menu that dumps every project link into one list.

Examples of suitable locations:

- **Transport depot:** vehicles, maintenance equipment and safe game simulations.
- **Research laboratory:** robotics, sensors, computer vision and SLAM demonstrations.
- **Innovation workshop:** maker projects, electronics and software demonstrations.
- **Harbour operations centre:** port logistics, shipping and town supply systems.

Every exhibit must use an honest tier:

| Tier | Meaning | What the visitor can do |
|---|---|---|
| **A — Playable Simulation** | A real, working game simulation | Operate a meaningful simulation and see its state change |
| **B — Interactive Demo** | A real interactive demonstration | Manipulate, configure or inspect a working demo |
| **C — Inspectable Exhibit** | Information and media only | Read about it and optionally open its source page |

A static card or GitHub link is not a playable simulation. Do not label a project Tier A or B until its interaction exists and has been tested. Exhibits should be curated to fit their physical location and should not overwhelm the main game.

### About KAIRO — a concise creator acknowledgement

The creator area should explain the game itself and provide a short acknowledgement, for example:

> **KAIRO is an independent browser-world project created by Arisudan. Its world, systems and experiences are being built with the help of its contributors.**

That is enough for the in-game creator/about panel. Personal career details and unrelated project histories do not belong in the main game interface.

---

## Contributor Island — one home for every participating contributor

Contributor Island is intended to be a dedicated community space. Each person who chooses to participate can receive **one house and plot** in the island.

A contributor's home can include:

- An approved display name or public handle on the house nameplate.
- A short contributor-written introduction.
- A few contribution categories, such as code, character art, modelling, animation, testing or documentation.
- Links the contributor chooses to share.
- A record of accepted KAIRO contributions.
- Limited home customisation from a safe in-game catalogue.

The island should be explorable: visitors can walk between homes, inspect a house, view the approved profile and return to KAIRO Central.

### Contributor privacy and recognition

- Profiles and houses are **opt-in**. Do not scrape GitHub contributors or create public profiles without consent.
- Store only the public information required for the in-game profile.
- Never expose email addresses, private repository details, private messages, access tokens or real-world addresses.
- Contributors can request corrections or removal of their profile.
- Only accepted work should appear as an accepted contribution.
- A house is community recognition; it does not grant repository permissions or moderation privileges.
- Do not accept arbitrary executable scripts, HTML or unrestricted uploads for house customisation.

### Contributor profile data direction

The target data model should use stable IDs and separate contributor information from game-owner/about data:

```ts
type ContributorProfile = {
  id: string;
  displayName: string;       // contributor-approved
  handle?: string;            // optional and approved
  roleTags: string[];
  bio?: string;               // contributor-written, plain text
  links: { label: string; url: string }[];
  houseId: string;             // one stable house/plot
  contributionIds: string[];
  profileVisible: boolean;    // explicit opt-in
};

type ContributionRecord = {
  id: string;
  contributorId: string;
  category:
    | 'code' | 'art' | 'animation' | 'design'
    | 'docs' | 'testing' | 'accessibility' | 'audio' | 'community';
  title: string;
  summary: string;
  sourceUrl?: string;
  status: 'proposed' | 'accepted' | 'reverted';
  acceptedAt?: string;
};
```

This is a target contract; it is not yet implemented as a full contributor onboarding service. PR #11 contains a static registry, one clearly marked QA sample profile, one sample home and open plots to demonstrate the direction.


### Contributor Island — integration preview

The current merged PR #11 implementation includes a sample QA house, open house plots (its original footbridge was later replaced by a ferry to an island far out to sea) and catalogue-based style/accent customisation. The sample profile is explicitly marked as test data, not a real contributor.

![Contributor Island sample house and opt-in profile card from the PR #11 implementation now merged into `main`](docs/images/kairo-contributor-island-preview.png)

![KAIRO Contributor Island travel and house view on a mobile-sized viewport](docs/images/kairo-mobile-gameplay-preview.png)

---

## Township gameplay

Township management should be a connected gameplay system, not just a coin counter and a few buttons. The intended loop is:

![KAIRO township gameplay loop concept: discover, gather, process, store, deliver, build and grow](docs/images/kairo-township-gameplay-loop.svg)

### First gameplay loop

The first complete slice should be small and reliable:

1. **Discover a need:** Town Hall or a resident requests a building, material or delivery.
2. **Gather:** collect a resource such as wood or stone.
3. **Process:** convert wood into planks at a sawmill.
4. **Store:** place outputs into a warehouse or defined building storage.
5. **Deliver:** reserve the required cargo and deliver it to a real destination.
6. **Build:** use the delivered materials to construct or upgrade a building.
7. **Grow:** receive the correct reward, unlock useful choices and expand the town.

The first chain can be as simple as:

**Wood → Sawmill → Planks → Delivery order → House / Workshop construction**

Only add more resource types after this end-to-end loop works.

### Township — integration preview

The merged game includes a first wood → sawmill → planks → plot validation → workshop construction → harbour order path, with a completed-order guard and save/reload evidence. This is a narrow prototype slice, not a full balanced township economy.

![Township Operations panel showing the sawmill, plot, workshop construction and completed harbour order in the merged PR #11 implementation](docs/images/kairo-township-operations-preview.png)

The main navigation, Contributor Island sample and township slice were covered by a Playwright run before PR #11 was merged. Its recorded QA output shows zero console errors, zero page errors and zero failed requests for that run. This should not be treated as broad browser, hardware or long-session certification.

### Township systems that the world should eventually support

- **Land plots:** stable plot IDs, size, permitted use, road access and ownership/claim state.
- **Building placement:** preview, rotation, snapping, collision checks, confirm and cancel.
- **Construction:** visible build stages, material requirements and upgrades that alter the building's appearance.
- **Resources:** a small data-driven catalogue with quantities and defined sources.
- **Production:** recipes with input costs, output quantities, time, capacity and clear blocked reasons.
- **Storage:** capacity limits and explicit destinations for produced goods.
- **Deliveries:** real orders, cargo reservation, destinations, route status and one-time rewards.
- **Residents:** homes, occupancy, work destinations, schedules and access to services.
- **Progression:** meaningful unlocks for buildings, plots, transport and districts.
- **Town services:** roads, water/power where implemented, parks, markets and civic buildings.

Economy transactions must be safe: failed construction should not consume resources, missing inputs must not produce outputs, delivery rewards must not be granted twice, and inventory must never become negative. Production and plot/building state must persist across browser reloads.

---

## Current implementation status

The table below is deliberately conservative. A code module or an old roadmap entry does not prove a feature is complete. Status must be upgraded only after the current branch and the relevant browser/test evidence are checked.

| System | Status | What exists / what remains |
|---|---|---|
| Browser application shell and 3D scene | **Prototype** | Astro + Three.js world entry and a coastal-town scene are present; desktop/mobile and longer-session QA remain |
| Game entry screen and staged startup | **Prototype** | Entry screen with a browser-local explorer profile; the 3D runtime and models are requested only after Play; the selected avatar, second avatar and residents stream in after the first playable frame (a simple stand-in is shown until then). Covered by `npm run test:smoke` including a throttled Chromium startup profile; real-device and real-GPU timing remain |
| World / Build / Community navigation | **Prototype** | Game-first top navigation is merged in `main`; desktop and mobile layouts verified |
| World Map and walking routes | **Prototype** | `M` or the Map button: schematic drawn from the loaded scene, player position, search, pan/zoom, route preview from the walking grid; Town View walks the route, Adventure Mode shows distance and direction only. Planned districts are named but have no location or route. The only transport is the ferry to Contributor Island. Covered by unit tests and `npm run test:smoke` (desktop and `390×844`); real-device QA remains |
| Credits and About KAIRO | **Prototype — PR #11** | In-game Credits is reduced to tool/licence attributions and About KAIRO is concise; the repository has no selected root project licence yet |
| Exhibits / world destinations | **Prototype** | World menu destinations are badged with `[A]`/`[B]`/`[C]` exhibit tiers from `kairoRegistry.ts` and covered by `npm run test:smoke`; full physical exhibit interaction curation remains planned |
| Town View and Adventure Mode | **Prototype** | Isometric navigation, ferry travel, third-person mode, and male/female switching are covered by `npm run test:smoke`; full edge-case and real-GPU QA remain |
| Player characters and NPC behaviour | **Prototype** | Character switching and NPC movement/behaviour modules exist; facing, turning and head-on/crowd avoidance are covered by tests, while strafe/backpedal are unused and resident models have no turn clips; character quality, schedules, collision and performance require continued validation |
| Vehicles and traffic | **Prototype** | Procedural traffic and arcade driving systems exist; robust road/junction behaviour and final vehicle assets remain |
| Contributor Island | **Prototype — Hardened** | Offshore island reached by ferry, seeded QA sample house, open plots, profile card, live catalogue customisation, and registry invariant checks (`validateContributorRegistry`) are verified; general contributor onboarding remains planned |
| Island travel | **Prototype — PR #11** | KAIRO Central ↔ Contributor Island transition is demonstrated; other island scenes/routes remain incomplete |
| Township construction and economy | **Prototype — Hardened** | `wood → sawmill → planks → plot validation → Plank Workshop / Timber Cottage → Harbour & Cottage Supply Orders` with atomic transactions and double-reward guard are verified; full multi-tier logistics remain planned |
| Save migration | **Prototype — Hardened** | `v1`/`v2` → `v3` migration, reload persistence, and malformed save sanitization (`style`/`accent`/numeric bounds) are verified |
| Automated gameplay test suite | **Smoke Suite (`npm run test:smoke`)** | Committed Playwright smoke suite (`scripts/qa_smoke.mjs`) verifying nav, `validateContributorRegistry`, island travel, Township loop, double-reward guard, mobile (`390×844`), and 0 console/page/request errors; broader multi-agent/NPC regression remains planned |

### Important current-code cleanup

The in-game Credits, Creator/About panels, and `#world-data` payload (`src/pages/index.astro` now serializes only `{ name, github }` for `about`) have been decoupled from personal résumé fields, and `openPinCard` / contributor pins use text-safe DOM APIs (`textContent` + `isSafeHttpUrl`). The legacy portfolio page and `src/data/site.ts` are removed. `/` opens on the entry screen (the in-game **Guide** button returns to it). Without WebGL 2, Play shows an error; without JavaScript, `/` shows a KAIRO-only fallback page. `/showcase` is a developer rig viewer: unlinked and marked `noindex`. Exhibits still need a curation pass so the player discovers physical places instead of a marker list.

---

## Technical overview

- **Application:** Astro static site, TypeScript.
- **3D rendering:** Three.js.
- **Physics:** Rapier 3D WASM compatibility package.
- **3D authoring:** Blender 4.2 LTS; glTF/GLB assets.
- **Hosting path:** GitHub Pages project site at `/Kairo/`.

### Key source areas

| Path | Responsibility |
|---|---|
| `src/pages/index.astro` | Browser entry, game shell and UI overlay |
| `src/data/world.ts` | KAIRO map pins, intro and attribution |
| `src/data/kairoRegistry.ts` | Current district/exhibit data registry |
| `src/game/core/GameEngine.ts` | Main game orchestration and interaction wiring |
| `src/game/core/GameState.ts` | Runtime state |
| `src/game/save/SaveManager.ts` | Browser save persistence and legacy migration |
| `src/game/economy/EconomyManager.ts` | Current economy prototype |
| `src/game/islands/IslandRegistry.ts` | Island definitions |
| `src/game/transport/TransportManager.ts` | Current transport-terminal prototype |
| `src/game/npcs/` | NPC registry, behaviour, movement and dialogue |
| `src/game/vehicles/` | Player vehicle and traffic systems |
| `src/game/physics/` | Physics world and character collision systems |
| `public/models/` | Runtime GLB assets |
| `blender/` | Blender source and asset-authoring scripts |

### Local development

**Requirements:** Node.js 22.23.4+ (CI uses 24) and npm. Blender is only needed when authoring or exporting 3D assets.

```bash
git clone https://github.com/Arisudan/Kairo.git
cd Kairo
npm ci
npm run dev
```

Open [http://127.0.0.1:4321/Kairo/](http://127.0.0.1:4321/Kairo/).

Build and preview:

```bash
npm test             # unit tests (tests/*.test.mjs)
npm run typecheck
npm run build
npm run preview
npx playwright install chromium   # once, for the smoke suite
npm run test:smoke   # Playwright smoke suite (scripts/qa_smoke.mjs) under headless SwiftShader
```

`npm run test:smoke` exercises the core navigation, Contributor Island, and Township vertical slice under headless SwiftShader (build first). Pull request CI runs the unit tests, type check, build and smoke suite; real-GPU performance and broader NPC/vehicle regression remain separate.

### Current controls

| Action | Control |
|---|---|
| Move | `W A S D` or arrow keys |
| Run | `Shift` |
| Jump | `Space` |
| Interact / talk | `E` |
| Enter / exit vehicle | `F` |
| World Map | `M` or the Map button; `Escape` closes it |
| Town View navigation | Drag to pan; scroll or pinch to zoom; click a ground point to navigate |
| Touch screens | Phones play in landscape. Left stick to move, drag to look, on-screen buttons on foot and at the wheel; the ☰ menu holds modes, World, Build, Community, Town Ops and control settings |

Controls may change as the interface is redesigned. In-game prompts should always match the current implementation.

---

## How we work on KAIRO

KAIRO welcomes developers, 3D artists, animators, game designers, simulation enthusiasts, testers and people learning these skills.

### Contribution areas

- **Three.js / TypeScript:** world systems, UI, gameplay, data structures and performance.
- **Blender / 3D art:** characters, houses, buildings, vehicles, props, rigging and animation.
- **NPCs / AI:** navigation, schedules, dialogue and crowd behaviour.
- **Physics / vehicles:** character collisions, driving, traffic, junctions and safe movement.
- **Township systems:** resources, recipes, production, storage, construction and deliveries.
- **World design:** islands, roads, neighbourhoods, landscapes, interiors and public spaces.
- **Testing / documentation:** bug reproduction, browser compatibility, accessibility and clear guides.

### One README as the project-context source of truth

**Keep this existing `README.md` as the single living project-context document.**

When Claude, ChatGPT or another contributor needs to update KAIRO's product direction, world structure, feature status, architecture overview, roadmap, contributor workflow or implementation context, update the relevant section of this README rather than creating another overview/roadmap/architecture Markdown file.

- Do not create new project-context Markdown files.
- Do not edit `KAIRO_WORLD_DESIGN.md`, `MASTER_ARCHITECTURE.md`, `MASTER_ROADMAP.md` or other existing context/audit notes for routine progress updates.
- Continue to edit the actual source code, tests, assets and configuration files needed for implementation.
- Keep each README update concise, factual and consistent with the current code and test evidence.
- Preserve specialist policy files such as security, code-of-conduct and asset/licence notices; only change them when the maintainer explicitly asks or a legal/security correction is required.

#### Root Markdown inventory

| Classification | Files |
|---|---|
| **Living project-context truth** | `README.md` |
| **Active specialist policy & provenance** (preserve unless maintainer requests) | `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, `ASSET_SOURCES_AND_LICENSES.md`, `THIRD_PARTY_NOTICES.md` |
| **Frozen historical / legacy context** (do not edit for routine updates) | `ART_DIRECTION.md`, `AUTONOMOUS_DEVELOPMENT_LOG.md`, `CURRENT_PROJECT_AUDIT.md`, `KAIRO_WORLD_DESIGN.md`, `KNOWN_ISSUES.md`, `MASTER_ARCHITECTURE.md`, `MASTER_ROADMAP.md`, `NEXT_ACTIONS.md` |

### Swarm responsibilities

| Collaborator | Primary responsibility |
|---|---|
| **Claude** | Primary implementation: gameplay, UI, assets, browser integration, tests and feature PRs |
| **ChatGPT** | Triage and task assignment, acceptance criteria, review and README stewardship |
| **Arisudan (maintainer)** | Final product decisions; approval of anything involving security, privacy, licensing, permissions, secrets, destructive actions, public claims or other high-impact changes |

Claude and ChatGPT may open and update PRs and merge eligible ones: CI passing on the current head, diff and tests reviewed, and no unresolved important issue. The agent that did not write a change reviews it when available. Nobody pushes directly to `main`, force-pushes or rewrites history. Merging to `main` deploys to GitHub Pages.

For parallel work, each task must have one clear owner, a defined subsystem/file scope, acceptance criteria and evidence. Avoid two agents changing the same source files at the same time. Agents should report implementation status and test results in PRs and update this README when a meaningful project-level fact changes.

### Definition of done

A gameplay change is not complete just because it compiles. A good contribution includes:

1. A clear description of the player-visible behaviour.
2. A focused implementation with no unrelated architecture rewrite.
3. Relevant tests or a reproducible browser test.
4. A successful production build.
5. Screenshots or video for visible world/UI changes.
6. Save migration checks where persistent state changes.
7. Asset provenance and licence information for contributed media.
8. Known limitations and untested cases stated honestly.

---

## Licensing and assets

The repository currently has no root `LICENSE` file. A public GitHub repository is not automatically licensed for reuse; the maintainer has not selected a project licence yet. Third-party assets and libraries keep their own licences, listed in the documents below.

- [Asset sources and licences](ASSET_SOURCES_AND_LICENSES.md)
- [Third-party notices](THIRD_PARTY_NOTICES.md)
- [Code of Conduct](CODE_OF_CONDUCT.md)
- [Security policy](SECURITY.md)

Do not import or submit third-party models, textures, fonts, audio or code without checking their actual licence. A code licence does not automatically license artwork or media.

---

## Roadmap

1. **Game-first interface:** remove portfolio-style Credits/Exhibits/Creator content and make the world the primary experience.
2. **Contributor Island:** create one reusable house/plot, opt-in contributor profiles and reliable travel to/from KAIRO Central.
3. **Construction slice:** plot selection, placement preview, collision/road checks, construction stages and persistence.
4. **Economy slice:** one working wood → planks → delivery → building chain, with storage and transaction safety.
5. **Living township:** homes, residents, jobs, services and schedules.
6. **Transport:** functional inter-island routes, vehicles, rail/boats/airport as implemented and tested.
7. **World expansion and polish:** additional districts, streaming, accessibility, browser compatibility and performance.

Build complete vertical slices before adding many disconnected features. A small reliable system is more valuable than a large collection of non-functional menu entries.

---

**KAIRO is being built in the open, one working piece at a time. Explore. Build. Live.**
