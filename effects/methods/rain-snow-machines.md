# Rain and snow machines  (rain-snow-machines, version 1, Dec 8 2026)
- Also called: rain bars, rain towers, snow drop, snow blankets.
- Batch / test status: 2 / NOT TESTED YET.

## What it does on camera
Rain or falling snow over a set, with rain that shows only where it is backlit.

## Why it works
- Real film rain is pipes with holes held overhead. Drops fall at their real speed.
- Rain shows on camera only against a dark background with light from behind (forward scatter).
- Film snow is light flakes (paper, foam, soap) falling slowly through still air.

## The template
- Drop size spread: Marshall-Palmer, 1948. Fall speed: Gunn & Kinzer, 1949. Both are on the shelf in water.mjs.
- Snowflake fall speed of about 1 m/s: Locatelli & Hobbs, 1974 (RECALLED).
- Drag law (public domain).

## Shelf pieces
- water.mjs `rain()`, `terminal`, `splashes`, `drip`.
- wind.mjs `rainIn(W, rain)` to lean it.
- ground.mjs snow, to settle on.
- Paper flakes: paper.mjs or the material 'printer paper'.
- Backdrop: cotton velvet, as a prop mesh.
- Lamp: partylight.mjs `parCan` behind the rain.
- GAP: no rain bar. Smallest way to make it: a copper pipe (material 'copper') with holes drilled at a spacing. Each hole is a drip (water.mjs `drip`, Tate's law) fed from above.
- GAP: no falling-flake object. Smallest way to make it: small paper discs that fall with real drag (wind.mjs `drag`). That is the old paper-snow method.

## Directions
1. Hang the copper pipe out of frame, above the set.
2. Drip from each hole with water.mjs (or use `rain()` from that height with its spread).
3. Light from behind and to one side with a PAR can, against the black velvet.
4. Snow: drop paper discs from the bar's height, with random starting tilt, under drag and gravity. They tumble on their own.
5. Let rain splash (water.mjs `splashes`) and snow settle (ground.mjs).
6. A bar only a few metres up gives drops below their terminal speed. That is what a real rain bar gives too, and it is said on the receipt.

## Dials and real numbers
- Rain rate in mm/h (Marshall-Palmer).
- Drop speed: up to about 9 m/s for big drops at terminal (Gunn-Kinzer, shelf).
- Bar height.
- Flake size.
- Paper basis weight from the shelf.

## Tells
- Rain lit from the front disappears. Fix: backlight.
- Drops all one size. Fix: use the measured spread.
- Snow falling straight. Fix: tumbling paper, or a light wind.

## The test
- Drop 200 paper flakes, and one 2 mm drop, from 2 m.
- Measurements:
  - the flakes' mean fall speed;
  - the drop's speed at the floor, against the speed water.mjs's own drag trajectory gives at 2 m. A 2 mm drop needs several metres to reach its terminal speed of about 6.5 m/s, so terminal speed is not the target here.
- Pass mark:
  - flakes between 0.5 and 1.5 m/s (the snow band, RECALLED);
  - the drop within 5% of the trajectory value.

## Receipt fields
- `rain_rate`
- `bar` (material, height, hole spacing)
- `flakes` (material, size, count)
- `backlight`
