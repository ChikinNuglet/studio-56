# Reverse footage  (reverse-footage, version 1, Dec 8 2026)
- Also called: reverse motion, reverse action, run it backwards.
- Batch / test status: 1 / TESTED (v1, Dec 8 2026, first test, checker round 9): the reversed list plays in its own order, time runs strictly backward, 4 of 4 panels match the forward frames they claim by hash (frames 96, 64, 32, 0), 97 frames at dt 1/24 s. Receipt: kept in the studio (not shipped).

## What it does on camera
A thing that falls apart is seen to fly back together, or a jump down becomes a leap up.
Things that are easy to destroy look as if they were impossibly built.

## Why it works
- The camera's record is a list of frames. Played last-to-first, time runs backwards.
- For a sim this is exact. The frames ARE the real fall, read in the other order.
- Nothing is animated and nothing is re-simulated.
- Gravity reversed in time still looks like gravity working "upward". Bounces that lose energy look like a mysterious gain. That is the magic.

## The template
- Reverse projection of film: the Lumiere company showed "Demolition d'un mur" (1896) run backwards, so the wall stood back up (RECALLED). Edition: n/a. Licence: a public-domain method.

## Shelf pieces
- Any shelf sim that writes frames, e.g. a frames.json from a bake.
- The studio camera: a three.js camera plus camera.mjs.
- No new piece.
- GAP: none.

## Directions
1. Make the forward event with real shelf physics, for example crumble.
2. Keep EVERY frame at the film step: dt = 1/24 s, the same dt as the bake. Do not keep just a few moments.
3. Lock the camera for the whole run (one fixed position, fov and exposure).
4. Read the frame list from last to first and render it in that order. Nothing in the list is changed.
5. Lighting must not change in time (no flicker), or the flicker will run backwards too.
6. On the receipt, name the forward method and the frame indices that were reversed.

## Dials and real numbers
- dt = 1/24 s: the film rate (RECALLED, the standard since sound film). It must equal the bake's frame step.
- Only reversed frames are used: no speed change, no new frames in between.

## Tells
These give the trick away. Each has a fix:
- Things that can only go one way: dust settling, smoke spreading, fire, ink spreading, splashes. Reversed, they read as fake. Fix: keep them out of a reversed shot.
- Sliding friction reversed: a block speeds up from rest by itself. Fix: accept it as part of the magic, or end on bounces.
- Something left still at the start of the forward fall reads as a sudden stop at the end of the reversed shot. Fix: hold a few still frames at the end.

## The test
- Bake a fall at dt = 1/24 s. Render frame k forward and frame N-1-k reversed.
- Measurement: a pixel compare of the two images.
- Pass mark: the reversed frame k equals forward frame N-1-k to the pixel (difference 0).
- Checker: confirm no frame was edited or interpolated (the frame count and hashes match).

## Receipt fields
- `reversed_from` (the forward effect)
- `frame_range`
- `dt`
