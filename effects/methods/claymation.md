# Claymation  (claymation, version 1, 2026-12-08)
Also called: clay animation, plasticine stop motion.
Batch / test status: 2 / NOT TESTED YET

## What it does on camera
A clay figure moves and changes shape frame by frame, with the thumbprints and soft flow of real clay.

## Why it works
Clay keeps the shape it is pushed into (it yields and stays). Shaped a little, shot, shaped again, it moves when the frames run in order. Small differences in the shaping make the "boil" that reads as hand-made.

## The template
- MLS-MPM: Hu, Fang, Ge, Qu, Zhu, Pradhana, Jiang, SIGGRAPH 2018. Their demo is MIT (credited in ASSET-CREDITS.md; mpm.mjs header).
- Stop-motion clay practice: RECALLED, early 1900s onward, version not known, public-domain method.

## Shelf pieces
- `lib/stock/mpm.mjs` mpm({ clay: 'plasticine' }), sim.tool, sim.settle.
- `lib/stock/shaping.mjs` shape(words), TOOLS (fingertip, thumb, palm, rolling pin...).
- `lib/stock/materials.mjs` 'modelling clay'.
- `lib/stock/hollow.mjs` (if a shell is needed).
- `lib/stock/wirerod.mjs` (a wire armature).
- three.js camera, locked.

## Directions
1. Build the armature from wirerod. Pack modelling clay around it (mpm fill).
2. Write the shot as a list of shaping words per frame: "press a thumb dent", "roll the arm up a little".
3. For each frame, call shape(words) on the current clay. Use settle (the end state) unless the motion itself shows. Save the clay points. Shoot.
4. Never move clay points by hand. Only tools push.
5. Two frames per shaping (on twos) or one per shaping (on ones), written down.
6. The camera and lamps stay locked for the whole shot.

## Dials and real numbers
- Plasticine flow stress: from mpm.mjs CLAY rows (sourced there).
- Frame rate: 12 or 24 (pick).

## Tells
| tell | fix |
|---|---|
| no prints at all | use real tools, not a smooth morph |
| volume drifts | check that the clay volume holds |
| the camera nudged | lock it |

## The test
A 3-frame thumb dent on a plasticine block.
- Measure: (a) the dent depth after release vs pressed; (b) the clay volume across frames.
- Pass: (a) at least 90% kept; (b) within ±2%.

## Receipt fields
`dials.words_per_frame`, `dials.on_ones_or_twos`, `dials.clay_row`, `dials.armature`.
