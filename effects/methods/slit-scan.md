# Slit-scan  (slit-scan, version 1, Dec 8 2026)
- Also called: the Stargate effect, streak photography, strip photography.
- Batch / test status: 2 / NOT TESTED YET.

## What it does on camera
Long streaks of light or stretched shapes that seem to rush past. Each part of the picture comes from a different moment.

## Why it works
- The camera's shutter is open for a long time while only a moving slit lets light through.
- Each point of the film sees the scene at the moment the slit passed it.
- The camera also moves during the exposure, so the light smears into planes.

## The template
- John Whitney's slit-scan experiments, 1950s-60s, and Douglas Trumbull's machine for 2001: A Space Odyssey, 1968 (RECALLED). The method only.

## Shelf pieces
- three.js camera and camera.mjs.
- The art to scan: a lit studio prop (an inked card made with the workshop paint tools, as a prop).
- GAP: no slit mask. Smallest way to make it: a black velvet sheet with a cut slit (workshop scalpel) in front of the lens, moved per sub-frame.
- No other piece needed: the exposure is the sum of many sub-frame renders. That is the camera's own shutter.

## Directions
1. Lock the art and the lamp.
2. For one film frame, run M sub-frames:
   - in each, move the slit a little across the frame;
   - move the camera toward the art by a step.
3. Each sub-frame adds light only through the slit's place.
4. Add all M in linear light. Develop once with camera.mjs.
5. Repeat for each film frame, shifting the start.

## Dials and real numbers
- M (64 or more sub-frames).
- Slit width.
- Camera travel per frame.
- Exposure fixed.

## Tells
- Banding. Fix: M too small; raise it.
- Streaks that do not line up. Fix: the camera path is not straight.

## The test
- A single lit dot. A camera moving 1 m toward it over a frame, with the slit sweeping.
- Measurement: the streak's length.
- Pass mark: it matches the dot's projected path across the frame within 2 pixels. With no motion, it is one dot.

## Receipt fields
- `subframes_M`
- `slit_width`
- `camera_path`
- `art_prop`
