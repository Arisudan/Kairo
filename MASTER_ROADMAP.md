# Master Roadmap & Task Registry — ARISUDAN WORLD

| Task ID | Stage | Description | Dependencies | Priority | Status | Acceptance Criteria |
|---|---|---|---|---|---|---|
| **T0.1** | Stage 0 | Audit repo, branch `dev/arisudan-world`, write Architecture/Art/Audit/Roadmap docs | — | P0 | **DONE** | Docs committed, branch active |
| **T1.1** | Stage 1 | `EventBus`, `GameClock` (day/night), `GameState` & `SaveManager` v2 migration | T0.1 | P0 | **DONE** | Versioned save restores currency, rep, inventory, clock, buildings, missions |
| **T1.2** | Stage 1 | Dual-protagonist world presence (inactive protagonist autonomous routine) | T1.1 | P0 | **DONE** | Switching Male/Female swaps control while partner remains active in world |
| **T2.1** | Stage 2 | Fix Showcase shadow bias; MPFB2 human & NPC systems verified | T0.1 | P0 | **DONE** | Showcase shadow acne fixed; garment spikes eliminated |
| **T3.1** | Stage 3 | `EnvironmentManager`: day/night cycle, sun/sky/fog, clouds, rain/weather, birds & tree sway | T1.1 | P1 | **DONE** | Verified Morning/Sunset/Night & Sunny/Cloudy/Rain/Fog transitions |
| **T4.1** | Stage 4 | `RoadNetwork`, `TrafficManager` (moving cars on city roads), `VehicleController` (enter/exit/drive with `KeyF`) | T1.1 | P0 | **DONE** | Verified moving traffic (`carMoved: true`) & player driving substate |
| **T5.1** | Stage 5 | `TransportManager` (Harbour, Helipad, Transit terminal proximity & island destination registry) | T1.1, T4.1 | P1 | **PARTIAL** | Terminal proximity & destination listing works; dedicated island GLB scenes pending |
| **T6.1** | Stage 6 | Township Economy: `EconomyManager` (production, storage, deliveries, building upgrades) | T1.1 | P0 | **DONE** | Verified collect + deliver (`250 → 470` coins, `10 → 40` rep) |
| **T7.1** | Stage 7 | `MissionManager` (`MISSION_REGISTRY`, rewards, persistence) | T1.1, T6.1 | P1 | **DONE** | Verified mission tracking & completion rewards |
| **T8.1** | Stage 8 | Portfolio Landmarks & Quick-Access Directory preserved & integrated | T1.1 | P0 | **DONE** | All project markers, Work menu, About/Resume, plain fallback intact |
| **T9.1** | Stage 9 | `AudioManager` (Web Audio SFX/mute) + `GameHUD` (coins, rep, clock, missions, Town Ops) | T3.1–T7.1 | P1 | **DONE** | Clean HUD on desktop & mobile (`0` console errors) |
| **T10.1** | Stage 10 | `npm run build` + Playwright visual & gameplay QA + release docs | T1.1–T9.1 | P0 | **DONE** | Build passes (`1.18s`), screenshots inspected, docs updated |
