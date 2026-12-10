# Practical lens flares  (practical-lens-flares, version 2, 2026-12-08)
Batch / test status: 2 / NOT TESTED YET

## What it does on camera

## Why it works
Each glass surface reflects a few percent (Fresnel).

## The template
- Fresnel equations: Fresnel 1823 (RECALLED). Public-domain law. R = ((n-1)/(n+1))², 0.04 at n = 1.5.

## Shelf pieces
- `lib/stock/spectral.mjs` fresnelDielectric.
- `lib/stock/materials.mjs` 'glass'.
- `lib/stock/optics.mjs` optics('glass').
- `lib/stock/spectrace.mjs`.
- `lib/stock/partylight.mjs`.
- `lib/stock/camera.mjs` develop.
- GAP: a lens model in the camera. Smallest make: 'glass' elements (a tilted plate, or a meniscus disc) in front of the spectrace camera.

## Directions
1. Build the element stack: thicknesses, spacings, tilts or curvatures written down.
2. Put a lamp in or near the frame.
3. Trace through the elements with spectrace. Reflections come from fresnelDielectric per wavelength.
4. Develop with a fixed exposure.
5. Shape the flare only by changing the glass, never the image.

## Dials and real numbers
- R = 0.04 per uncoated face at n = 1.5.

## Tells
| tell | fix |
|---|---|
| too strong | fewer faces |
| no fringes | per-band n |

## The test
One glass plate, 5 mm thick, tilted 5°, n = 1.5. Point lamp 10° off axis.
- Pass: 0.00147 ±30%, and the position within 2 px of the trace.

## Receipt fields
`dials.elements` (count, thickness, spacing, tilt, curvature, n), `dials.lamp`, `dials.tracer_samples`.
