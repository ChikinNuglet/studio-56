# Pyro with miniatures  (pyro-miniatures, version 1, Dec 8 2026)
- Also called: miniature fire, model burn, scaled fire.
- Batch / test status: 2 / NOT TESTED YET.

## What it does on camera
A model building, ship or set catches fire, burns and throws sparks. Shot fast and played slow, it reads full size.

## Why it works
- The rise of smoke and hot gas is driven by buoyancy. Buoyant flow scales by Froude, so a small plume shot at sqrt(k) times the frame rate reads as a big one.
- Flame SPREAD over the fuel is a material rate. It does not scale by Froude.
  - So a small sheet burns through too fast for its size. That is the method's main tell.

## The template
- Froude scaling (public-domain law, Froude 1870s, RECALLED).
- Fire plume scaling: Heskestad and McCaffrey plume correlations, 1970s-80s (RECALLED). The method only.
- The explosions rule: ONLY burning and sparks, never anything that goes off.

## Shelf pieces
- fire.mjs `sheet(room, { material, box })`, `burnAir`, `candle`, `FUELS`.
- gas.mjs `air2d` for the room.
- sparks.mjs `burst`, `stepAll`.
- glow.mjs for colour from temperature.
- The model: touch.mjs / breaking.mjs pieces, scaled (miniatures-forced-perspective).
- GAP: fire.mjs burns paper sheets. Wood structures that burn through are not on the shelf. Smallest way to make them:
  - a pine FUELS row with its ignition and pyrolysis numbers, sourced;
  - welds in breaking.mjs that lose strength as their char depth grows.
  - Until then: paper burns only.

## Directions
1. Build the miniature at 1:k.
2. Stand paper (or a fuel with a FUELS row) in an `air2d` room.
3. Ignite with fire.mjs's `.heatEdge(T)` at one spot. Nothing else lights it.
4. Sparks: when a burning piece falls, `burst` from where it lands, at the measured speed.
5. Bake at a fixed dt. Play at the overcrank sqrt(k) (miniatures entry).
6. The light from the fire comes only from glow.mjs temperatures. No flame is painted.

## Dials and real numbers
- k.
- Paper ignition 233 C (fire.mjs).
- Heat of combustion: fire.mjs's sourced 15.9 MJ per kg of gas.
- Overcrank sqrt(k).

## Tells
- Flame spread too fast for the model: a 1:k sheet burns in 1/k of the time, but overcranking only stretches it by sqrt(k). At 1:4 it reads twice as fast. Fix: a bigger model (bigatures), or a slower-spreading fuel.
- Flames too big for the model. Fix: a bigger model.
- Smoke too thin. Fix: gas.mjs soot from the burn, not added by hand.

## The test
- One paper sheet burnt at full size, and a 1:4 sheet shot at 2x and played at 24.
- Measurements:
  - (1) the plume's rise: the time for the hot plume to reach a height scaled by k, in played seconds;
  - (2) the flame-spread time across the sheet, in played seconds.
- Pass mark:
  - (1) full size and model match within 25% (buoyant, so Froude);
  - (2) is reported against its predicted ratio of 0.5 (model against full size), as the tell. It is not a pass mark.

## Receipt fields
- `scale_k`
- `overcrank`
- `fuel`
- `ignite_C`
- `plume_rise_ratio`
- `spread_ratio`
- `spark_bursts`
