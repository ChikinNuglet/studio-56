# Oil and dye light shows  (oil-dye-light-show, version 1, 2026-12-08)
Also called: liquid light show, wet show, overhead projector blobs.
Batch / test status: 2 / NOT TESTED YET (heavy)

## What it does on camera
Big soft coloured blobs that drift, split and merge, thrown onto a wall or screen from a dish of oil and dyed water lit from below.

## Why it works
Oil and water do not mix, so dyed water makes blobs in oil. The lamp's heat sets the liquid moving by convection (warm rises), and surface tension changes with heat (Marangoni flow).

The dye takes light out by Beer-Lambert. A lens throws the dish's image large, so colour depth reads as colour on the wall.

## The template
- Rayleigh-Bénard convection: Bénard 1900, Rayleigh 1916 (RECALLED). Public-domain physics.
- Marangoni effect: RECALLED, 1865.
- Beer-Lambert: RECALLED, public-domain law.
- Liquid light shows of the 1960s: RECALLED, version not known, public-domain method.

## Shelf pieces
- `lib/stock/water.mjs` fluid2d (the water).
- `lib/stock/temperature.mjs` (heat in, conduction).
- `lib/stock/gas.mjs` air2d (the air above).
- `lib/stock/materials.mjs` 'glass' (the dishes).
- `lib/stock/partylight.mjs` lamp('100W') below.
- GAP: an oil (immiscible liquid). Smallest make: a second liquid row in water.mjs with an oil's density, viscosity and interface tension, plus an interface term in fluid2d.
- GAP: a dye. Smallest make: a scalar carried by the water with an absorption per band (Beer).
- GAP: a projector lens. Smallest make: one 'glass' lens disc with spectrace, as in practical-lens-flares.
- GAP: a screen. Make it from cotton.

## Directions
1. Put two shallow 'glass' dishes, nested, on a glass stage over a lamp. A lens is above them, and a screen 2-4 m away.
2. Fill the lower dish 2-5 mm deep with the oil (GAP row). Drop in dyed water (water + dye GAP scalar), 0.5-2 ml per colour.
3. Turn the lamp on. Its heat goes into the dish through temperature.mjs and drives convection in fluid2d. No stirring code.
4. Press the upper dish down gently (touch box contact) to spread the blobs.
5. The lens images the dish on the screen. The camera sees the screen side-on.
6. Every colour on the screen is lamp light through dye depth. Nothing is tinted after.

## Dials and real numbers
- Depth: 2-5 mm (RECALLED practice).
- Lamp: 100-1000 W (RECALLED).
- Dye absorbance per band: GAP, to measure.

## Tells
| tell | fix |
|---|---|
| blobs that move on their own with no heat | delete the forcing |
| hard edges | defocus the lens a little |
| colours not darkening with blob thickness | Beer per band |

## The test
Before the heavy show, Beer alone. The water + dye scalar at 1 mm and 2 mm depth, lamp through.
- Measure: the transmission per band.
- Pass: T(2 mm) = T(1 mm)² ±5%.
- Then the convection test: a plume onset from the lamp's heat within 20% of the Rayleigh number estimate.

## Receipt fields
`dials.depth_mm`, `dials.oil_row`, `dials.dye_absorb`, `dials.lamp_W`, `dials.lens`.
