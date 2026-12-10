# Melt  (melt, version 1, Dec 8 2026)
- Also called: meltdown, wax melt, heat-lamp melt, time-lapse melt.
- Batch / test status: 2 / NOT TESTED YET.

## What it does on camera
A solid thing sags, runs and puddles under heat.

## Why it works
- A meltable solid (wax, gelatin) loses its strength as it nears its melting point.
- Gravity then pulls the soft part down and it flows.
- In real films it is shot slowly with heat lamps and sped up, sometimes reversed (RECALLED).

## The template
- The enthalpy method for melting (the Stefan problem). Josef Stefan, 1889 (RECALLED). A public-domain law. It is already in temperature.mjs.
- MLS-MPM: Hu et al., SIGGRAPH 2018. Rebuilt in mpm.mjs; their demo code is MIT (credited, not copied).
- MPM with phase change: Stomakhin et al., "Augmented MPM for phase-change and varied materials", SIGGRAPH 2014 (authors and title RECALLED). The method only.

## Shelf pieces
- temperature.mjs `stateAt('paraffin wax', T)` and its conduction solver.
- mpm.mjs `mpm({ yieldStress, ... })`.
- Lamp: partylight.mjs `lamp` as the heat source.
- glow.mjs: no glow below 525 C, so the wax does not glow.
- Material 'paraffin wax'.
- GAP: no link from temperature to yield stress in mpm.mjs. Smallest way to make it:
  - each MPM point carries T from temperature.mjs's solver;
  - its yieldStress is scaled by a softening curve, going to near 0 at the melt point;
  - the curve must be sourced from wax data before the test, else it is a GUESS named on the receipt.

## Directions
1. Mould the shape in mpm.mjs clay with the 'paraffin wax' density. Check it stands at room temperature for 2 s: no slump above 1 mm.
2. Heat one face: a lamp's flux on that face by inverse square, fed to the conduction solver.
3. Each step:
   - temperatures pass into the points;
   - the yield stress drops by the softening curve;
   - the MPM step runs under gravity.
4. Nothing pushes the wax but gravity and the floor.
5. Record frames. Speed up by playing every n-th frame. Reverse with reverse-footage if an "un-melt" is wanted.

## Dials and real numbers
- Paraffin melts at about 46-68 C (temperature.mjs has its row; check it).
- Lamp watts.
- Lamp distance.
- Speed-up n.

## Tells
- Melting everywhere at once. Fix: heat must come from one side and conduct.
- Puddles that keep spreading forever. Fix: wax re-sets as it cools away from the lamp.

## The test
- A 4 cm wax cube, lamp on one side, beside a modelling-clay cube under the same lamp (the clay is the control, rule 14).
- Measurements:
  - (1) the wax cube's lit side sags first;
  - (2) two lamp fluxes: the higher flux gives the earlier 5 mm sag (ordered; not assumed linear);
  - (3) the clay cube sags less than 1 mm.
- Pass mark: all three.

## Receipt fields
- `softening_curve` (with its source or GUESS)
- `lamp`
- `speedup_n`
- `reversed` (true/false)
