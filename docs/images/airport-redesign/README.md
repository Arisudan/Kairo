# Airport redesign (Concept 5): evidence

The interior was rebuilt after this, and hills added: see `../airport-interior/README.md`.

**Since these pictures and counts were taken** (at `3760b6b` or before): the glass is darker, closer to
the reference; the bridges' drive columns stay on their collision boxes when the tunnel draws back;
and the airport starts building from 540 m away instead of 480 m, where its outline could be seen
appearing through the haze. CI now runs `scripts/qa_airport_walk.mjs` on every pull request.

Before is `main` at `55b833b`; after is this branch. Both were photographed by
`scripts/qa_airport_views.mjs` from the same places, at about 10:00 in sunny weather. `main` had the
two small debug functions the script needs (`viewFrom`, `faceCamera`) added locally, and nothing else.

- `overview`, `front`, `elevated`, `gate`, `bridge`, `apron`, `interior`, `runway`: a free camera, HUD hidden.
- `played-*`: the game's own third-person camera and HUD.
- `night-*` and `town-inside` (Town View with the player indoors, roof lifted): after only.

## Against the Concept 5 reference

| Reference | Here |
| --- | --- |
| Glass halls under sweeping roofs with timber soffits | Built: three halls, the middle one tallest |
| Forked white columns, white roof edge, rooflights | Built |
| Two-level facade with lit interior | Built: ground floor, white band, gallery behind tall glass |
| Glazed jet bridges at several gates | Built at all six stands |
| White aircraft with blue tails, tugs, blue baggage containers | Built |
| Flared control tower with glass cab | Built |
| Vaulted hall with columns, trees, seats, screens | Built, but emptier: far fewer people and seats |
| Name on the landside glass, planting, traffic | Built |
| Runway 27 with markings, green surroundings | Built; the airport is on an island, so sea instead of hills |
| Photographic light and materials | **Not matched.** The game has no ambient occlusion, bounced light or screen-space reflections, and sun shadows only reach 50 m from the player. Glass reflects a painted sky, not the scene |

## Whole-scene cost

**Measured in headless Chromium on SwiftShader, a software renderer.** Milliseconds compare the two
builds with each other only; they do not predict any real device. **No real-device frame time has
been measured.** Counts include the town, traffic and crowds, which vary between runs.

| View | Draw calls | Triangles | Software render, ms |
| --- | --- | --- | --- |
| desktop overview | 1,299 → 1,110 | 378,118 → 596,108 | 324 → 712 |
| desktop front | 362 → 307 | 216,108 → 377,130 | 344 → 501 |
| desktop elevated | 558 → 380 | 236,082 → 448,760 | 483 → 491 |
| desktop gate | 517 → 291 | 316,318 → 427,486 | 377 → 706 |
| desktop bridge | 423 → 312 | 205,884 → 402,204 | 269 → 684 |
| desktop apron | 556 → 409 | 275,450 → 493,594 | 383 → 500 |
| desktop interior | 560 → 566 | 478,500 → 669,988 | 429 → 662 |
| desktop runway | 592 → 453 | 527,370 → 669,658 | 439 → 347 |
| desktop played-gate | 347 → 280 | 222,278 → 423,066 | – |
| desktop played-forecourt | 400 → 549 | 226,600 → 975,790 | – |
| desktop played-hall | 568 → 582 | 792,606 → 980,670 | – |
| desktop played-apron | 610 → 521 | 760,598 → 941,538 | – |
| mobile overview | 498 → 349 | 213,024 → 399,236 | 197 → 313 |
| mobile front | 300 → 268 | 208,940 → 331,492 | 257 → 353 |
| mobile gate | 314 → 271 | 197,134 → 408,508 | 217 → 299 |
| mobile played-gate | 347 → 277 | 498,440 → 640,972 | – |
| mobile played-forecourt | 393 → 391 | 745,588 → 862,914 | – |
| mobile played-hall | 291 → 331 | 599,950 → 739,090 | – |

Draw calls fall in most views, because each vehicle and hall is merged by material. Triangles rise by
about 100,000 to 220,000 in most views, counting the shadow pass; `desktop played-forecourt` rose far
more, as crowds and traffic had gathered there in one run and not the other. Software render time is
mostly higher, by up to about two and a half times at the bridge: large glass areas are drawn over
the interior. This is the main thing to check on a real phone.

- **The airport alone:** 93 meshes, 26 of which cast shadows, and about 96,000 triangles, without the
  aircraft (6,770 triangles each).
- **Textures:** ten on desktop and nine on phones, all drawn at run time. By calculation about 40 MB on
  desktop and 10 MB on phones, plus a few MB for the prefiltered sky. The renderer's own texture
  count is for the whole scene and moves by hundreds as signs load, so it cannot audit this.
- **Download:** about 19 KB more JavaScript gzipped; the aircraft model grows from 135 KB to 239 KB.
- **Building it:** one part a frame, at most 44 ms of script each on this machine. With drawing and
  shader compilation in software, the longest frame on first approach was 180 to 540 ms, against 23 to
  77 ms before.
- **Start-up:** nothing of the airport is built or drawn before the first playable frame. Time from
  Play to first playable frame, cold, in the smoke test's throttled profile (three starts a run, runs
  alternated): median 5,221 and 5,467 ms on `main`, 5,180 and 5,062 ms here; p75 6,061 and 5,588 ms
  on `main`, 5,377 and 5,248 ms here. No slower; the difference is within the spread between runs.

## Checks

- `node scripts/qa_airport_walk.mjs`: 18 walks in a real browser. 13 solid things stop the player
  (glass from three sides, columns, a shop, bridge wheels, steps and rotunda, a parked aircraft, the
  tower, a hangar) and 5 ways through stay open (service road, entrance, security, hall to gate C, kerb).
- `npm test`, `npm run typecheck`, `npm run build` and `npm run test:smoke` pass.
