# Cloud tank  (cloud-tank, version 1, Dec 8 2026)
- Also called: the Trumbull tank, inkwell clouds, salt-water clouds.
- Batch / test status: 2 / NOT TESTED YET.

## What it does on camera
Huge rolling clouds or alien skies that boil and spread along a flat ceiling.
They are made in a tank of layered water.

## Why it works
- Fresh water floats on salt water. That leaves a sharp density step: an invisible "floor".
- White dye squirted in sinks or rises until it reaches its own density. Then it spreads sideways along the step in billows, like cloud under an inversion.
- The motion is driven by the reduced gravity g' = g drho/rho, which is small, so the flow is slow.
- Shot overcranked and played at 24 frames a second, it reads as sky-sized, by Froude scaling: keep U / sqrt(g' L) the same.

## The template
- The cloud tank: Douglas Trumbull's team, Close Encounters of the Third Kind, 1977 (RECALLED). The method only.
- The Boussinesq approximation for buoyant flows. Joseph Boussinesq, 1903 (RECALLED). A public-domain law.
- Reduced gravity g' = g drho/rho. Public-domain physics.

## Shelf pieces
- gas.mjs `air2d`: a Boussinesq slab with buoyancy, semi-Lagrangian transport and pressure projection, and a tracer field (`soot`). It stands in for the tank:
  - the temperature layering plays the density layering (warm on top equals fresh on top);
  - the tracer plays the dye.
- water.mjs `fluid2d`: real water, but it carries no salt and no dye. GAP.
- The camera: three.js plus camera.mjs; partylight.mjs `parCan` lights it from the side.
- GAP: no salinity field and no dye. Smallest way to make them:
  - add a `salt` scalar to fluid2d and turn it into density; density rises roughly linearly with salt (brine at 35 g/kg is about 1025 kg/m3, sea water, RECALLED);
  - dye is a passive scalar carried by the same flow.
  - Until then: the air2d stand-in, named as such on the receipt.

## Directions
1. Make the slab: `air2d({ box: [0, 0, 0.6, 0.4], dx: 0.005 })`.
2. Layer it: the bottom half cool, the top half warmer. The step gives g'. Choose drho/rho of about 0.02 for brine against fresh water (RECALLED), and set the temperature step so that (T - T0)/T0 equals it.
3. Let it sit 10 s. The layers must not mix by themselves (the check).
4. Inject the tracer with `.add('soot')` plus a small momentum jet from the top, for 1 s. Then stop. No further steering.
5. Record frames at a fixed dt.
6. Overcrank: play at 24 frames a second the frames taken every (1/24) * sqrt(L_tank / L_sky * g / g') s.
7. Render the tracer as white scatter with Beer-Lambert (haze-light-beams' marcher, with its albedo dial), lit from the side, on black velvet behind.

## Dials and real numbers
- drho/rho: 0.01 to 0.03 (RECALLED, brine against tap water).
- Jet speed: about 0.05 m/s (a pick).
- dx 0.005 m.
- g: 9.81.
- Playback factor: from Froude, as in step 6.

## Tells
- Clouds with sharp edges and no curl. Fix: dx too coarse.
- The interface visible as a line. Fix: light from the side only.
- Wall effects (spread stops at the box edge). Fix: a bigger box than the frame.

## The test
- Two runs: a layered slab and an unlayered slab, with the same injection.
- Measurement: the ratio of how far the tracer spreads sideways to how far it spreads vertically, at 5 s.
- Pass mark: the layered run is at least 3 times flatter than the unlayered one.
- Plus: the layers alone, run for 10 s, change by less than 1% (no false mixing).

## Receipt fields
- `stand_in` ("air2d" or "fluid2d+salt")
- `drho_over_rho`
- `jet`
- `playback_factor`
