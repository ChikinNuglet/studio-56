# Hanging miniatures  (hanging-miniatures, version 2, 2026-12-08)
Also called: foreground miniature, hanging foreground model.
Batch / test status: 2 / NOT TESTED YET

## What it does on camera
A model hung near the lens lines up with the full-size set behind it, so the set looks finished and huge.

## Why it works
A pinhole camera sees only angles. A 1:n model at 1/n of the distance fills the same angle. The join holds while the camera turns about its entrance pupil.

## The template
- Pinhole camera / similar triangles: public-domain law.
- No-parallax rotation about the entrance pupil: RECALLED.
- Film practice: RECALLED, version not known, public-domain method.

## Shelf pieces
- `lib/stock/touch.mjs` T.hang, box.
- `lib/stock/materials.mjs`.
- `lib/stock/workshop.mjs`.
- three.js camera.
- `lib/stock/camera.mjs`.

## Directions
1. Fix the camera and mark the entrance pupil.
2. Build the model at 1:n. Hang it on real wires (T.hang) at D/n from the lens. No mass-0 model.
3. Line up its edge with the real set's edge, as seen from the camera.
4. Leave it hanging undisturbed in still air. The rigid engine may barely damp, so do not wait for the sway to end: report the sway that is there.
5. Match the light directions.
6. Pan or tilt only about the pupil. Never truck.
7. Everything sharp: a pinhole (three.js), said on the receipt.

## Dials and real numbers
- Model distance D/n (exact).
- Pendulum period 2π·sqrt(L/g) (exact), to read the sway.

## Tells
| tell | fix |
|---|---|
| a seam that slides | the camera is off the pupil |
| light mismatch | match the lamp directions |
| visible sway | report it, or use a shorter wire |

## The test
A wall at 10 m with its 1:10 model at 1 m.
- Measure: (a) the edge mismatch; (b) the sway amplitude in px over 2 s, undisturbed.
- Pass: (a) at most 2 px; (b) under 1 px; (c) the model has mass.

## Receipt fields
`dials.scale_n`, `dials.model_distance`, `dials.wire`, `dials.sway_px`, `dials.pupil`.
