# Pepper's ghost  (peppers-ghost, version 1, Dec 8 2026)
- Batch / test status: 2 / NOT TESTED YET.

## What it does on camera
A see-through, glowing figure appears in the scene, overlapping the set.

## Why it works
- A clear sheet of glass at 45 degrees passes the set behind it AND reflects a lit figure hidden to one side.
- Each face of the glass reflects about 5% at 45 degrees (Fresnel, n = 1.5: Rs about 0.092 and Rp about 0.0085, mean about 0.050). So the figure must be brightly lit and its hiding place dark.
- The back face makes a second, slightly offset image of about 0.95^2 x 0.050, which is about 0.045. Together the two faces reflect about 0.095.

## The template
- Pepper's ghost: Henry Dircks (design) and John Henry Pepper (staging), 1862 (RECALLED). A public-domain method.
- The Fresnel equations (public domain).

## Shelf pieces
- The pane: 'glass' as a `T.box`, mass 0, on a pine stand. Thin: 3 mm.
- optics.mjs `optics('glass')`.
- partylight.mjs `parCan` on the hidden figure.
- Black cotton velvet (prop meshes) to make the hiding place dark.
- GAP: three.js does not reflect by itself. Smallest way to make it:
  - render the scene a second time from the camera mirrored in each face's plane (a planar reflection: exact for a flat mirror);
  - weight each image by its face's share (front R, back (1 - R)^2 R);
  - weight the straight-through image by (1 - R)^2 times the glass's absorption;
  - add them all.
  This is the optics of the pane, not paint.
- GAP (optional): a black backing to kill the back-face image is not on the shelf.

## Directions
1. Stand the pane at 45 degrees between the camera and the set.
3. Light the prop brightly. Light the booth walls not at all.
4. Render the through view and the two mirrored views, and add them by Fresnel weights.

## Dials and real numbers
- Pane angle (45 degrees).
- n = 1.5.
- Front R at 45 degrees about 0.050 (computed); back image about 0.045.
- Pane thickness 3 mm.
- The prop's lamp.

## Tells
- A double image from the pane's back face. Fix: use thin glass; the double is real optics.
- Fix: none must fall into the set.
- The pane's edges visible. Fix: hide them out of frame.

## The test
- A white card in the booth, a black card behind the glass.
- Measurement: the brightness of each reflected image against the card seen directly, read where the front and back images do not overlap.
- Pass mark:
  - the front image 0.045-0.055;
  - the back image 0.040-0.050.

## Receipt fields
- `pane_angle`
- `pane_t`
- `R_front_computed`
- `R_back_computed`
- `booth` (velvet)
