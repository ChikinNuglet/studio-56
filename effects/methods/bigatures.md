# Bigatures  (bigatures, version 2, 2026-12-08)
Also called: big miniatures, large-scale models.
Batch / test status: 2 / NOT TESTED YET

## What it does on camera
A model built very large (1:4 to 1:12) stands in for a huge real thing. It holds real detail, and its falls and breaks read at a believable speed.

## Why it works
Gravity does not scale. A 1:n model falls in a time sqrt(n) shorter than the real thing. A bigger model (smaller n) needs less slow-down, and its grain and break sizes come closer to full size.

## The template
- Froude scaling, from William Froude's towing-tank tests (RECALLED, 1870s). Public-domain law: gravity-driven time scales as sqrt(length scale).
- Large-model film practice: RECALLED, version not known, public-domain method.

## Shelf pieces
- `lib/stock/touch.mjs`
- `lib/stock/breaking.mjs`
- `lib/stock/materials.mjs`
- a three.js camera
- GAP: material strength does not scale. Pick a weaker material or cut finer (segs, bricks); the pick goes on the receipt.

## Directions
1. Choose n (4-12). Build at 1/n from shelf materials. Every length scales: geometric similarity.
2. The subject is not in the model. If it is in shot, it is full size beside full-size pieces.
3. Run the event with gravity 9.81, never scaled.
4. Save frames at sim time. Show frame k at k·dt·sqrt(n) (overcranking).
5. Camera at the scaled eye height, side-on. Everything sharp: a pinhole camera (three.js has no depth of field), as in miniatures-forced-perspective.
6. Write n, the stretch and the material pick on the receipt.

## Dials and real numbers
- n: 4-12 (pick).
- Stretch: sqrt(n) (Froude, exact).
- g: 9.81, never changed.

## Tells
| tell | fix |
|---|---|
| the fall looks too fast | stretch by sqrt(n) |
| it breaks too cleanly | use a weaker or finer material |
| dust too coarse | use finer pieces |

## The test
- Setup: a pine tower 0.1 x 0.1 x 2 m, and the geometrically similar 1:4 tower, 0.025 x 0.025 x 0.5 m. Both are released from the same written tilt of 2° with no push.
- Measure: the time from release to the top hitting the floor.
- Pass: the ratio is 2.0 ±5%, at substeps 20 and at 40.

## Receipt fields
`dials.scale_n`, `dials.playback_stretch`, `dials.material_pick_for_strength`, `dials.release_tilt_deg`.
