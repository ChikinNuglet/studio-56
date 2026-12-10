# Starfield on black velvet  (starfield-velvet, version 2, 2026-12-08)
Also called: pinhole starfield, star cloth.
Batch / test status: 2 / NOT TESTED YET

## What it does on camera
A sky of stars of different brightness, made from a lit cloth, behind the subject.

## Why it works
Velvet pile traps light and reads near-black. Holes in it let through lamp light from behind, a flux ∝ the hole area. A hole smaller than a pixel reads as a point.

## The template
- Aperture flux ∝ area, plus the inverse-square law. Public-domain laws.
- Pogson magnitude scale, 1856 (RECALLED).
- Star-cloth practice: RECALLED, version not known, public-domain method.

## Shelf pieces
- `lib/stock/materials.mjs` 'cotton velvet' (fabric).
- `lib/stock/workshop.mjs` tool('scalpel').
- `lib/stock/partylight.mjs` lamp('100W').
- `lib/stock/electric.mjs` lux().
- `lib/stock/cosmos.mjs`, optional.
- three.js camera.
- GAP: velvet albedo (optics('cotton velvet') missing): logged, never guessed silently.
- GAP: an emitting hole. A sub-pixel hole lit from behind does not render in three.js by itself. Smallest make: each hole is a tiny emitter whose power is lamp flux at the hole × hole area / pixel footprint, set from electric.lux at the sheet, never a picked brightness.

## Directions
1. Hang a taut velvet sheet 1-3 m behind the subject.
2. Stars from cosmos.mjs, or a seeded magnitude list.
3. Cut each hole with the scalpel, area ∝ 10^(-0.4 m), smallest about 0.3 mm (pick).
4. Lamp behind the sheet, set back until electric.lux varies under 10% across the sheet.
5. Render each hole as an emitter (the GAP make above).
6. Light the subject from the front-side. Keep spill off the velvet.
7. Fixed exposure, set so the faintest star just shows.

## Dials and real numbers
- Area ∝ 10^(-0.4 m).
- Smallest hole 0.3 mm (pick).

## Tells
| tell | fix |
|---|---|
| equal stars | areas by magnitude |
| grain shows | lamp further back |
| no parallax | the cloth must sit at a real distance |

## The test
Two holes with areas 1 : 4.
- Measure: the summed pixel value of each star.
- Pass: the ratio is 4 ±10%, and the velvet sits under 3% of the brightest star.

## Receipt fields
`dials.hole_areas`, `dials.lamp_distance`, `dials.lux_at_sheet`, `dials.star_source`.
