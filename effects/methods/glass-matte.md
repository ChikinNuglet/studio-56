# Matte painting on glass  (glass-matte, version 1, Dec 8 2026)
- Also called: glass shot, glass painting, Dawn process.
- Batch / test status: 1 / NOT TESTED YET.

## What it does on camera
A pane of real glass stands between the lens and the set. Part of it is painted: a ceiling, distant hills.
Through the clear part the real set shows. The two join into one picture.

## Why it works
- The camera sees angles. Paint on the glass covers exactly the angles of the set it replaces.
- With everything in focus (a pinhole), the near glass and the far set are both sharp.
- Clear glass passes most of the light. Each face reflects about 4%: ((n-1)/(n+1))^2 with n = 1.5, from the Fresnel equations.

## The template
- The glass shot: Norman Dawn, about 1907 (RECALLED). A public-domain method.
- Fresnel reflection at normal incidence. A public-domain law.
- The pinhole camera.

## Shelf pieces
- The pane: the material 'glass' as a `T.box` with mass 0 (a fixed prop on a stand, like a slat), or breaking.mjs `B.pane`.
- Its stand: pine.
- Paint: paint.mjs `paintJob` + `coat(recipe)` on the pane's face. The colour comes from Kubelka-Munk (`job.colour`). This is the workshop paint, a real film.
- optics.mjs `optics('glass')` for n and absorption.
- The camera: three.js locked, plus camera.mjs.
- GAP: paint.mjs's ground is wood. A glass ground is not a named ground. Paint over a clear ground: treat the ground as black/clear and say so on the receipt.
- GAP: three.js does not pass light through glass with Fresnel loss and absorption. Smallest way to make it:
  - spectrace.mjs (a spectral path tracer) for the pane; or
  - a written per-pixel weight on the through image: (1 - R)^2 x exp(-absorb x t), from optics('glass').

## Directions
1. Lock the camera (as in stop-motion-go-motion, step 1).
2. Stand the pane 0.5 to 1 m in front of the lens, square to it, on a pine stand outside the frame.
3. Project the set's edges onto the pane through the camera's centre: for each point P, glass point = C + t (P - C). Mark the boundary of the region to paint.
4. Paint only that region with `paintJob` coats. Leave the rest clear.
5. Render through the pane:
   - clear glass passes the light, with Fresnel loss and the optics.mjs absorption (the GAP above);
   - painted cells show their own reflectance, lit by the stage lamp.
6. Light the paint and the set by the SAME lamp, so the brightness matches.

## Dials and real numbers
- Pane distance.
- n = 1.5 (soda-lime glass, RECALLED; optics.mjs has it per band).
- Paint recipe (paint-numbers RECIPES).
- Pane thickness 3 mm (as in breaking.mjs's tests).

## Tells
- A visible join line. Fix: soften the painted boundary across a few millimetres of paint.
- Paint lit differently from the set. Fix: one lamp.
- Reflections of the lamp in the glass. Fix: angle the lamp.
- Anything moving across the join. Fix: keep moving action in the clear part.

## The test
- Paint the top half of a pane to continue a pine wall. Render.
- Measurements:
  - (1) the clear-part transmittance against Fresnel (two faces about 0.92, times absorption);
  - (2) the pixel step across the join.
- Pass mark:
  - (1) within 2%;
  - (2) no more than 3/255 per channel. A toon render has no pixel noise to compare with, so the mark is fixed.

## Receipt fields
- `pane_distance_m`
- `painted_region`
- `paint_recipe`
- `n_glass`
- `transmittance_measured`
- `through_render` (spectrace or per-pixel weight)
