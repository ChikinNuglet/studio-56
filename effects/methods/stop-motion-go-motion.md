# Stop motion and go-motion  (stop-motion-go-motion, version 1, Dec 8 2026)
- Also called: stop trick, substitution splice, replacement, frame-by-frame, go-motion.
- Batch / test status: 1 / STOP TRICK TESTED (v1, Dec 8 2026, first test, checker round 9): locked camera, original->double 0 px and double->back 0 px outside both difference masks. Stop motion and go-motion: NOT TESTED YET. Receipt: kept in the studio (not shipped).

## What it does on camera
- Stop trick: one thing becomes another in one frame, in exactly the same place.
- Stop motion: a prop moved a little between frames reads as moving by itself.
- Go-motion: the prop moves DURING each exposure, so it smears like real motion.

## Why it works
- The camera only sees frames. If the camera and everything else hold still between frames, a swap leaves no join.
- Motion blur is the light from many moments added into one exposure. So averaging sub-frames across the shutter time is real blur.

## The template
- The stop trick: Georges Melies, c.1896 (RECALLED). A public-domain method.
- Go-motion: Phil Tippett and the ILM team, about 1981, moving puppets by rods during exposure (RECALLED). Only the method is taken.

## Shelf pieces
- A three.js camera, locked.
- camera.mjs, with exposure fixed (never 'meter': metering changes with the swap).
- The props: touch.mjs boxes, and the subject's own model (unchanged).
- For go-motion: N sub-frame renders summed in linear light before camera.mjs develops them.
- GAP: none.

## Directions
1. Lock everything: the camera position, fov, exposure, white balance and lamps. Write them on the receipt.
2. Stop trick:
   - at swap frame S, remove prop A from the scene;
   - put prop B at A's exact place (the same base point and facing);
   - nothing else moves.
3. Check the swap: render frame S-1 and frame S. Every pixel outside A's and B's footprints must match exactly.
4. Stop motion: move the prop by its planned step between frames, using its poses on a list. No physics drives it.
5. Go-motion:
   - for each frame, render n sub-frames spread over the shutter;
   - shutter = 0.5 / 24 s (a 180 degree shutter, RECALLED standard);
   - average them in linear light, then develop once.

## Dials and real numbers
- Swap frame S.
- Sub-frames n (8 or more).
- Shutter angle 180 degrees (RECALLED).

## Tells
- A jump in the background or the light at the swap. Fix: lock everything, and fix the exposure.
- Stop motion with no blur reads as stuttery (sometimes wanted). Fix: go-motion.
- The double's base drifts. Fix: snap both to the same floor point.

## The double: known limit
- A cube-grid double can't follow a round top. The grid starts on the floor, so its top row ends at a whole number of cubes (1.500 m at S = 0.075). A subject whose top is at about 1.48 m (the clay stand-in) leaves the top cube row standing about 3 image rows above its tip, and inside that one row the subject goes from 0 to about 55 px wide.
- So some image rows of the double's top cube row (the dome; here 86-89) fail the per-row half-width mark (within S) in every floor-based grid of this S. This is a documented known limit.
- The mark is NOT changed, and there is no 2-D edge rule: the receipt still reports per-row FAIL on those rows. It names them as the known limit.
- Rows outside the top cube row are not covered by this limit. The foot rows have their own ruling (next section); every other row must pass.

## The double: the rounded foot is a known limit too
- The same thing happens at the bottom. Inside the lowest cube row the clay stand-in's foot narrows from about 133 px to about 50 px wide, so no single row of cubes fits it.
- So the image rows at the foot (here 292-294) fail the per-row half-width mark too. This is a documented known limit, like the dome.
- The mark is NOT changed: the receipt still reports per-row FAIL on those rows and names them as the known limit.

## The test
- Swap the subject for the block double at frame S, with the camera locked.
- Measurement: the count of changed pixels outside the union of the two silhouettes.
- Pass mark: 0.

## Receipt fields
- `swap_frames`
- `prop_out`
- `prop_in`
- `locked_camera` (copy)
- `subframes`
- `shutter_deg`
