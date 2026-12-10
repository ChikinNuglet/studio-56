# Vortex rings  (vortex-rings, version 2, 2026-12-08)
Also called: smoke rings, air cannon rings.
Batch / test status: 2 / NOT TESTED YET

## What it does on camera
A smoke ring leaves a hole and glides across the room, holding together.

## Why it works
A short push through a hole rolls the edge into spinning air that carries itself forward (Helmholtz). The side camera's 2D slice computes a SLOT-JET VORTEX PAIR: the 2D stand-in for a ring. A pair's self-speed differs from a round ring's (the ring's has a log term). What is drawn is a pair, said plainly.

## The template
- Helmholtz vortex theorems, 1858 (RECALLED). Public-domain physics.
- Formation number about 4: Gharib, Rambod and Shariff, J. Fluid Mech. 1998 (RECALLED). It is for round rings, so it is approximate for a slot.

## Shelf pieces
- `lib/stock/gas.mjs` air2d, tracer.
- `lib/stock/materials.mjs` 'cardboard' (box), 'rubber' (membrane).
- GAP: a piston in air2d. Smallest make: a set inflow velocity in the hole's cells for the stroke time (a moving wall), written on the receipt.
- GAP: a near-white smoke tracer. Soot absorbs; see haze-light-beams' albedo dial.
- GAP: an axisymmetric solver, for true rings.

## Directions
1. Make air2d at rest, with dx about D/10.
2. Build a cardboard box with a slot of width D. Fill it with tracer.
3. One stroke: inflow U for t_s, so L/D = U·t_s/D is about 3-4.
4. Stop the push. Nothing else drives the air.
5. Draw the tracer only, side-on.

## Dials and real numbers
- L/D: 2-4 (ring value, approximate for a slot).
- D: 0.05-0.3 m.
- U: 1-5 m/s (pick).

## Tells
| tell | fix |
|---|---|
| a trailing jet | shorten the stroke |
| it stalls | refine the grid |
| called a "ring" in a receipt | it is a pair in 2D |

## The test
D = 0.1 m, U = 2 m/s, L/D = 3.
- Measure: (a) whether the pair stays together over 10 D with no driving after the stroke; (b) the pair speed / U.
- Pass: (a) yes; (b) the same within 10% at dx and dx/2.

## Receipt fields
`dials.D`, `dials.U`, `dials.stroke_L_over_D`, `dials.dx`, `dials.piston_cells`, `dials.slice: "slot pair"`.
