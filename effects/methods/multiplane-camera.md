# Multiplane camera  (multiplane-camera, version 2, 2026-12-08)
Also called: multiplane, layered glass stand.
Batch / test status: 2 / NOT TESTED YET

## What it does on camera
Painted layers on glass sheets at real distances slide past each other as the camera moves: real parallax.

## Why it works
A layer at distance z shifts in the image by f·dx / z for a sideways camera move dx. A lens focused on one layer blurs the others.

## The template
- Perspective projection: public-domain geometry (Alhazen, RECALLED).
- Multiplane stands: Iwerks 1933, Disney 1937 (RECALLED), version not known, public-domain method.
- Paint on glass is a prop.

## Shelf pieces
- `lib/stock/materials.mjs` 'glass'.
- `lib/stock/breaking.mjs` pane.
- `lib/stock/paint.mjs` paintJob, coat.
- `lib/stock/workshop.mjs` paint tools.
- `lib/stock/partylight.mjs`.
- three.js camera.
- `lib/stock/camera.mjs`.
- GAP: depth of field. three.js has none. Smallest make: a thin lens in spectrace, or N renders from points across a real aperture, summed. Until then, everything is sharp and the receipt says so.

## Directions
1. Set 3-6 glass panes in frames at written z, 0.1-1 m apart.
2. Paint each pane with paint.mjs (made paint). Leave clear glass where the layers behind show.
3. Light each layer from the side, with no glare into the lens.
4. Move the camera at a set speed. Never move the layers to fake the shift.
5. Focus: only through the depth-of-field GAP make (aperture written); otherwise pinhole, said on the receipt.

## Dials and real numbers
- Layer z values, written down.
- Shift = f·dx / z (exact).

## Tells
| tell | fix |
|---|---|
| equal shift on every layer | the layers are not spaced |
| glare | angle the lamps |
| all sharp | say so, or close the DOF GAP |

## The test
Panes at z = 1, 2 and 4 m. The camera trucks 0.1 m.
- Measure: the image shift of a mark per pane.
- Pass: f·0.1/z within 1 px, every layer.

## Receipt fields
`dials.layers` (z, paint recipe), `dials.camera_move`, `dials.focus`, `dials.aperture_or_pinhole`.
