# Rear and front projection  (rear-front-projection, version 1, Dec 8 2026)
- Also called: process shot, back projection, front projection, transparency.
- Batch / test status: 2 / NOT TESTED YET.

## What it does on camera
An actor or prop on the stage in front of a moving background (a road, a sky) that is a projected studio plate.

## Why it works
- Rear: a projector behind a translucent screen throws the plate, and the camera films the actor in front of it.
- Front: the projector sits beside the camera and its beam goes through a half-silvered mirror. It falls on a screen that sends light straight back where it came from (retroreflective), so the screen is bright and the actor's own faint image is lost in the shadow the actor hides.
- Brightness on the screen falls as the inverse square of the distance.

## The template
- Rear projection: Hollywood practice, 1930s (RECALLED).
- Front projection with a retroreflective screen: about 1960s; 2001: A Space Odyssey, 1968 (RECALLED). The method only.
- Inverse square law (public domain).

## Shelf pieces
- The lamp: partylight.mjs `lamp` or `parCan`.
- The lens: 'glass'.
- The rear screen: 'cotton' (translucent).
- electric.mjs `lux(I, d, cos)`.
- The plate: frames rendered by the studio from a book method (never a painted or outside image).
- GAP: no projector. Smallest way to make it:
  - a lamp behind a frame of the plate (a "slide": a thin film whose transmittance per pixel is the studio plate);
  - a glass lens forming the image by pinhole-thin-lens maths;
  - on the page, a three.js SpotLight with the plate as its map does this, sized by the lens's throw.
- GAP: no retroreflective sheeting and no half mirror. Smallest way to make them:
  - glass beads on a backing, each a sphere that sends light back (the maths of a glass sphere);
  - a half mirror of glass with a thin aluminium layer (optics.mjs metal).

## Directions
1. Render the background plate first, with its own receipt.
2. Rear: set the screen behind the stage, the projector behind it, the camera in front, all locked. Front: the projector at 90 degrees to the camera; the half mirror at 45 degrees on the lens axis; the bead screen behind.
3. Match the screen brightness to the stage lamps with `lux`, by the projector's power and distance only.
4. Each stage frame shows plate frame n, in step.

## Dials and real numbers
- Throw distance.
- Lamp lumens (partylight LAMPS).
- Screen gain (cotton about 1, beads much higher, RECALLED).

## Tells
- A hot spot in the middle of a rear screen. Fix: a longer throw.
- A dark outline around the actor in front projection. Fix: line the projector exactly up with the lens.
- The plate out of step. Fix: lock the frame counts.

## The test
- Project a test plate (a studio render of a pine grid) onto a cotton screen at 2 m and at 4 m.
- Pass mark: the screen brightness ratio is 4 within 10%, and the grid lines are straight within 1 pixel.

## Receipt fields
- `plate_receipt`
- `kind` (rear / front)
- `throw_m`
- `lamp`
- `screen`
