# Airport against the owner's reference

Reference: "KAIRO Airport Redesign, Concept 5", one board of six rendered views and a list of design
elements, supplied by the owner on 2026-12-27. **The image is not in this repository:** its origin and
licence are not recorded, and this repository is public. It sets the direction; it is a concept
render, not evidence of what the game can do and not something to trace.

Compared by eye with real game screenshots: `main` from the audit (PR #153, `images/airport-audit/`,
diagnostic cameras) and the rebuilt gate C bay (PR #157 at `7e4af04`, `images/airport-stage-a/`). The
angles are similar, not matched, and no score is given.

## View by view

| Reference view | The reference shows | `main` today | Gap |
| --- | --- | --- | --- |
| Gate and apron | Two glazed storeys under a curved roof; pale Y-shaped columns; tug, carts, tower behind; white airliner with round engines | Low wall with small windows, grass strip, beam bridge, box vehicles, faceted aircraft | Very large |
| Terminal front | Curved canopy with a timber underside, lit glass hall, airport name on the facade, kerb with cars and planting | 4.7 m wall, flat teal roof, sign on posts, an empty kerb | Very large |
| Aerial | One long roof in flowing waves with skylights; bridges at every gate; dense taxi markings | A single flat teal rectangle; six bridges and aircraft are in place | Large; the layout is right, the building is not |
| Departure hall | Vaulted ceiling with light strips, polished floor, trees, flight screens, rows of seats | Bare floor, no ceiling, scattered benches | Very large |
| Jet bridge | Glass sides in metal frames, ribbed joints, a hood at the door | Solid box with a painted band | Very large; mostly closed at gate C by PR #157 |
| Runway | Number, threshold bars, touchdown marks, edge and centre lights, worn asphalt, hills | 09 and 27, threshold bars and one touchdown pair, but small numbers on a visible panel and bars off centre; small lights | Large, and the cheapest to close |

## The gate C bay (PR #157) against the reference

**Closer:** a glass wall with mullions, a tall hall, a glazed bridge with a rotunda that meets the
aircraft door, paving in place of grass, stand markings.

**Still different, most visible first:**

1. **Roof.** Flat, tilted and grey. The reference roof is curved, oversails deeply and has a warm
   timber underside. This is what makes the reference recognisable.
2. **Columns.** Thin dark posts with one strut. The reference has thick, pale Y-shaped columns.
3. **Glass.** Pale, with the old wall and its small windows visible behind it. The reference glass is
   darker and reflective, with a lit, furnished hall behind.
4. **Height.** The eaves are at 11.4 m. Judged against the aircraft, the reference is nearer 18 to
   20 m; that is an estimate from a picture.
5. **Aircraft and vehicles** beside it are unchanged, and now look the weakest.

**Recommendation:** settle items 1 to 3 on this one bay before Stage B. Stage B repeats the bay along
320 m, so a roof changed afterwards means doing it twice. One wave of the roof should span a whole
number of bays, so that it can be instanced.

## What this changes in the plan

- **Before Stage B:** a second pass on the one bay, for the roof, columns and glass.
- **Move forward:** proper runway numbers, threshold and touchdown marks. They are flat markings,
  cheap, and independent of the terminal. Done in PR #158. **Correction:** an earlier version of this
  page, and gap 10 of the audit, said these were missing. They were there but poorly drawn; the
  audit's picture was taken from the middle of the runway.
- **Add to Stage B or later:** the landside canopy, the airport name on the facade, kerb planting, and
  a tower shaped like the reference's. The audit gave these little weight.
- **Unchanged:** aircraft, vehicles and people as stages C to E; sky and lighting as stage F.

What a browser on this laptop will not reach: the reference's soft indirect light, true reflections
in floor and glass, and that density of people. The performance baseline
(`AIRPORT_PERFORMANCE_AND_SHADOWS.md`) already misses its frame target before any of this is added,
so each step has to stay inside the limits set there.

## Owner's decisions, 2026-12-27

1. **Livery: white and blue**, as in the reference, in place of cream, teal and red. The colours are
   set in `blender/scripts/build_airliner.py`.
2. **The camera comes inside the hall**, so the ceiling can be seen. Today `Airfield.ts` hides the roof
   when the player is under it. The camera has to stay below the ceiling and clear of columns and
   walls, and the roof then stays visible. Stage B has to build a real ceiling first.
3. **Wooded hills and the sea, both.** Suggested place: a wooded headland across the water to the
   north, so the sea lies between it and the runway. It must stay clear of the approach and climb-out,
   which run east and west. The camera draws nothing past 900 m and the haze hides most things well
   before that, so the hills need the airport's own haze setting (stage F) or a painted backdrop.
