# Haze and light beams  (haze-light-beams, version 1, Dec 8 2026)
- Also called: atmos, smoke-filled stage, god rays, shafts of light.
- Batch / test status: 1 / NOT TESTED YET.

## What it does on camera
A thin haze in the air makes the path of a lamp's beam visible.
It also gives depth: far things go paler.

## Why it works
- Tiny drops scatter a little light sideways toward the lens, all along the beam.
- Stage haze is near-white glycol drops: they scatter much more than they absorb (single-scatter albedo near 1).
- What is left of the beam goes down with distance by Beer-Lambert: I = I0 exp(-sigma L). The part scattered toward the lens is sigma_s = albedo x sigma.
- The haze must be thin, so the beam shows but the set does not vanish.

## The template
- Beer-Lambert law (Bouguer 1729, Lambert 1760, Beer 1852; RECALLED). A public-domain law.
- Single scattering along a ray. Public-domain physics (Rayleigh / Mie theory, RECALLED). Only the single-scatter integral is used.

## Shelf pieces
- gas.mjs `air2d`: a stage slab whose tracer field (`soot`, kg/m3) is used only as the CARRIER of the haze density, moved by the air.
  - Soot's own optics are NOT used: real soot mostly absorbs, and would give a dark, dim beam.
- partylight.mjs `parCan`: the beam angle and `beam(r)`.
- camera.mjs `develop`.
- three.js camera.
- GAP "haze fluid optics": glycol haze is not a shelf material. Until then the tracer carries an `albedo` dial (GUESS 0.9), named on the receipt.
- GAP: three.js has no volumetric light. The page must march each camera ray through the baked tracer grid and sum single scatter. This is the studio camera doing optics, not paint. Until that marcher exists it is a GAP.

## Directions
1. Make the stage room with `air2d` (dx 0.02).
2. Add tracer with `.add('soot')` at a low corner. Let the air carry it for about 30 s so it spreads evenly.
3. Turn tracer density into extinction sigma per metre (a written factor, on the receipt). Set sigma_s = albedo x sigma.
4. Place a `parCan` in the shot, aimed across the stage.
5. For each pixel, step along the camera ray. Add the light scattered toward the lens: sigma_s * I_beam(x) * dl. Here I_beam has already been dimmed by Beer-Lambert from the lamp to x.
6. Then dim the background behind by exp(-sigma * L).
7. Expose the result once, with camera.mjs, at a fixed exposure.

## Dials and real numbers
- sigma: the extinction per metre. Keep the optical depth over the stage width (sigma * W) between 0.05 and 0.3, so things stay seen. This band is a pick (a GUESS) and the test confirms it.
- albedo 0.9 (GUESS, a GAP until haze optics are sourced).
- The beam angle comes from partylight PARS: 10-12 degrees (shelf, from memory).

## Tells
- A beam with hard, painted-looking edges and no grain. Fix: use the tracer's real unevenness.
- A beam that does not fade along its length. Fix: Beer-Lambert must dim it.
- A dark, dim beam. Fix: the soot's absorption was used instead of the albedo dial.
- Beams visible with no haze in the air. Never do this.

## The test
- Shoot one PAR beam across the haze.
- The beam widens, so measure the brightness summed ACROSS its width (a column integral of the beam's pixels) at 0.5 m and at 1.5 m along it.
- Pass mark:
  - the ratio of the two sums matches exp(-sigma * 1.0) within 10%;
  - with no tracer, the beam is invisible: scatter < 1/255.

## Receipt fields
- `sigma`
- `albedo` (GUESS 0.9)
- `optical_depth`
- `carrier: "gas.mjs tracer (soot field)"`
- `lamp`
