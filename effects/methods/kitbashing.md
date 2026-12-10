# Kitbashing  (kitbashing, version 1, 2026-12-08)
Also called: greebling, model-kit detailing.
Batch / test status: 2 / NOT TESTED YET

## What it does on camera
A big surface, such as a ship hull or a machine wall, looks rich and engineered because it is covered in real small parts.

## Why it works
The eye reads scale from repeated small mechanical detail. Real parts bring real proportions, real shadows and real joins.

## The template
- Model-kit detailing film practice: RECALLED (1970s spaceship models), version not known, public-domain method.
- Studio rule 5 (copies, each with its own story): studio rule.

## Shelf pieces
- `lib/stock/workshop.mjs` part('gear' | 'bolt' | 'bracket' | 'hinge' | 'spring', dial).
- `lib/stock/fasteners.mjs` (screws, nails).
- `lib/stock/sections.mjs` (steel sections).
- `lib/stock/touch.mjs` box (base panels).
- `lib/stock/timedial.mjs`, `lib/stock/rust.mjs` (each copy's story).
- `lib/stock/paint.mjs`, if the hull is painted as a prop.
- three.js camera.

## Directions
1. Build the base form from shelf solids (touch box / plywood / steel).
2. Pick 3-8 shelf part kinds. Copy them, never hand-model a new widget.
3. Place them in clusters along the form's structure lines (seams, ribs). Leave some areas plain so the detail reads.
4. Fix every part with a named fastener from fasteners.mjs. Nothing floats.
5. Give each copy its own story with rust.mjs or timedial years, so copies differ.
6. Paint as a prop with paint.mjs, if wanted. List every part on the receipt.

## Dials and real numbers
- Part sizes come from their workshop dials (sourced there).
- Plain share: 30-50% (pick).

## Tells
| tell | fix |
|---|---|
| copies identical | give each its own story |
| detail everywhere evenly | add plain areas |
| floating parts | fasten every one |

## The test
A 1 m panel with 40 parts.
- Measure: (a) the share of geometry that is a named shelf part or base; (b) parts without a fastener; (c) pairwise-identical copies.
- Pass: (a) is 100%, (b) is 0, (c) is 0.

## Receipt fields
`dials.parts` (kind, dial, count), `dials.fasteners`, `dials.stories`.
