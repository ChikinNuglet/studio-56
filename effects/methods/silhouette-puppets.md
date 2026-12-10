# Silhouette puppets  (silhouette-puppets, version 1, 2026-12-08)
Also called: shadow puppets, cut-out silhouette animation.
Batch / test status: 2 / NOT TESTED YET

## What it does on camera
Black jointed shapes act against a glowing screen.

## Why it works
An opaque card between a lamp and a thin cloth screen throws a shadow on the screen. The lamp's size sets how soft the edge is (the penumbra). The distances set the magnification by similar triangles.

## The template
- Similar triangles: shadow size = puppet size · D_lamp-to-screen / D_lamp-to-puppet. Public-domain geometry.
- Penumbra width = lamp size · D_puppet-to-screen / D_lamp-to-puppet.
- Silhouette film practice: Reiniger 1926 (RECALLED), plus older shadow theatre. Version not known, public-domain method.

## Shelf pieces
- `lib/stock/materials.mjs` 'cardboard', 'playing card stock', 'cotton' (the screen).
- `lib/stock/workshop.mjs` scalpel, scissors.
- `lib/stock/fasteners.mjs` or `lib/stock/wirerod.mjs` (joints).
- `lib/stock/partylight.mjs` lamp.
- three.js camera on the far side of the screen.

## Directions
1. Draw nothing freehand. Cut the puppet from card with the scalpel, from an outline the shot gives.
2. Join the parts with wire pins or fasteners at the pivots. The parts hang and swing under real gravity, and are moved by rods (touch boxes).
3. Stretch a cotton screen and put a lamp behind the puppet.
4. Shoot the screen from the other side: side-on to the scene, the screen filling the frame.
5. Animate by moving the rods per frame (stop motion) or by physics.

## Dials and real numbers
- Distances are written down. Magnification and penumbra follow the formulas (exact).

## Tells
| tell | fix |
|---|---|
| edges too sharp or too soft for the lamp size | check the distances |
| joints that bend where there is no pin | add a pin, or remove the bend |

## The test
A 0.1 m card disc, 0.5 m from a lamp, with the screen 1.5 m from the lamp.
- Measure: the shadow width.
- Pass: 0.3 m ±2%, and the penumbra width within 10% of the formula.

## Receipt fields
`dials.distances`, `dials.lamp_size`, `dials.joints`, `dials.outline_source`.
