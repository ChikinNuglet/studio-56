# Schufftan mirror  (schufftan-mirror, version 1, Dec 8 2026)
- Also called: the Schufftan process, mirror shot.
- Batch / test status: 2 / NOT TESTED YET.

## What it does on camera
Full-size actors walk into a huge building that is only a small model, in one shot, with no later joining.

## Why it works
- A mirror at 45 degrees in front of the lens reflects a miniature placed to the side.
- Where the mirror's silver is scraped off, the lens sees straight through to the full-size set behind.
- Both are seen through the same lens at once.

## The template
- The Schufftan process: Eugen Schufftan, about 1924; Metropolis, 1927 (RECALLED). A public-domain method.
- The law of reflection (public domain).

## Shelf pieces
- A miniature (miniatures-forced-perspective).
- Glass.
- optics.mjs: the aluminium F0.
- The planar-reflection render from peppers-ghost.
- GAP: no mirror. Smallest way to make it: a glass `T.box` with a thin aluminium coating on its front face (optics.mjs metal: measured n + ik).
- GAP: no "scrape". Smallest way to make it: the coating has a mask. Cells removed with the workshop scalpel become clear glass.

## Directions
1. Lock the camera.
2. Put the mirror at 45 degrees on the lens axis.
3. Place the miniature at the mirror image of where the building should stand, at its forced-perspective distance.
4. Scrape away the coating where the full-size set must show. Use the projection through the camera centre, as in glass-matte step 3.
5. Render:
   - coated cells take the reflected view, weighted by the aluminium's reflectance;
   - scraped cells take the through view, weighted by glass transmission.
6. Light both sets to match.

## Dials and real numbers
- Mirror angle.
- Aluminium reflectance about 0.9 in the visible (RECALLED; use optics.mjs's own number).
- Miniature scale k.

## Tells
- A brightness step at the scrape edge. Fix: match the lights, and feather the scrape edge.
- Fix: front-surface coating.
- Parallax if the camera moves. Fix: keep it locked.

## The test
- A half-coated mirror: a pine model on the mirror side, a pine wall straight ahead.
- Measurements:
  - (1) the reflected-to-direct brightness ratio, against the aluminium reflectance;
  - (2) the image across the scrape line.
- Pass mark: (1) within 5%; (2) shows no geometric shift (both images line up within 1 pixel at the line).

## Receipt fields
- `mirror_angle`
- `coating`
- `scrape_mask`
- `miniature_k`
- `R_measured`
