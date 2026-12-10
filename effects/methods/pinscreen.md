# Pinscreen  (pinscreen, version 1, 2026-12-08)
Also called: pin board animation, pin art.
Batch / test status: 2 / NOT TESTED YET

## What it does on camera
A field of pins, pushed in and out, draws soft grey pictures in shadow under a low side light.

## Why it works
A pin that sticks out further throws a longer shadow under a grazing lamp, so it reads darker. Thousands of pins at different heights give continuous tone.

## The template
- Shadow length L = h / tan(e), where h is how far the pin sticks out and e is the lamp's elevation. Public-domain geometry.
- Pinscreen animation: Alexeieff and Parker, 1930s (RECALLED), version not known, public-domain method.

## Shelf pieces
- `lib/stock/touch.mjs`: the pins as thin boxes; the board, plywood with holes, as fixed boxes. Friction in the hole comes from TOUCH.pair.
- `lib/stock/materials.mjs` 'steel wire', 'plywood'.
- `lib/stock/partylight.mjs` parCan at a low angle.
- three.js camera face-on to the board.
- GAP: a friction-fit sleeve per pin (a pin held by clamping, not just a contact). Smallest make: each pin in a square fixed sleeve of four mass-0 boxes, with friction from the steel/plywood pair. The sleeves are the board, not a hidden pin; the checker confirms the pins themselves have mass.

## Directions
1. Make the board: plywood with a grid of sleeves, 3-5 mm pitch for a small test.
2. Put a steel wire pin in each sleeve, all pushed flush.
3. Light with one lamp at elevation e = 10-25°, from one side.
4. Push a real shaping body (a sphere or shape, via touch) into the back to raise the pins. Pins stay where friction holds them.
5. Shoot face-on. Re-push for the next frame (stop motion).
6. Tone comes only from the shadows.

## Dials and real numbers
- e: 10-25° (pick).
- Pitch: 3-5 mm (pick).

## Tells
| tell | fix |
|---|---|
| pins sliding back | friction too low: check the pair |
| a flat picture | the lamp is too high |

## The test
A 30 mm sphere pressed into a 20 x 20 pin board.
- Measure: (a) each pin's height vs the sphere's depth at that point; (b) the shadow length.
- Pass: (a) within ±1 mm; (b) h / tan(e) ±5%; (c) no pin has mass 0.

## Receipt fields
`dials.pitch`, `dials.lamp_elevation`, `dials.pusher`, `dials.pin_material`.
