# Crumble (blocks blown apart)  (crumble, version 1, Dec 8 2026)
- Also called: break-apart, collapse, blow-apart, block explosion (no explosive: a knock).
- Batch / test status: 1 / NOT TESTED YET. Its test is the first test (step 3).

## What it does on camera
A shape built of loose blocks gets one knock, then falls into a pile under real gravity.

## Why it works
- Loose stacked blocks hold only by friction and their own weight.
- One push starts them moving. From then on, gravity, contact and friction decide every path.
- Nothing is steered, so the pile looks real.

## The template
- XPBD rigid bodies: Mueller, Macklin, Chentanez, Jeschke, Kim, "Detailed Rigid Body Simulation with Extended Position Based Dynamics", SCA 2020. Built in rigid.mjs (MIT, the studio's own).
- Contact manifolds: Erin Catto, "Contact Manifolds", GDC 2007 (named in rigid.mjs).
- Drag law F = 0.5 rho Cd A U^2. A public-domain law; the shelf has it as wind.mjs `drag`.
  - Cd of a cube face-on is about 1.05 (textbook, RECALLED; also in the wind.mjs header).

## Shelf pieces
- touch.mjs: `touchWorld`, `T.floor('pine')`, `T.box({ size, at, quat, material: 'pine' })`.
- rigid.mjs, through touch.mjs.
- The knock: wind.mjs `windOn` with `W.rigid(box, { Cd })` for one puff; or one pine ram.
- Materials: pine, and cotton velvet for the backdrop.
- GAP: the scalpel cut and the ink fill of a digit (workshop.mjs) are not simulated as geometry. The digit is drawn as an inset face on the block. It does not change the block's mass by more than 1%, and that is said on the receipt.

## Directions
1. Build the shape from boxes. Each is a real pine `T.box` with mass from its volume.
   - **No falling body has mass 0.** Mass 0 is allowed only for the fixed rig: the floor, a ramp, a stop. Each one is listed on the receipt with why.
2. Settle: run at least 0.5 s with no knock. Every box must stay where it was placed (drift < 1 mm). If one creeps, fix the stack, not the physics.
3. One knock, at one moment only, after the settle window. Choose one:
   - (a) PREFERRED: a pine ram released by gravity down a fixed pine ramp. Hold it at first with a fixed stop; release it after the settle by removing the stop, or start it further up a longer ramp.
   - (b) An air puff: a wind.mjs push on the boxes for a set short time.
   - (c) A ram given a starting speed, via `T.R.box({ v })` if `T.box` does not pass `v` on (CHECK).
4. After the knock, apply no force except gravity and contact. Run until everything is still (speed < 1 mm/s), or for 3 s.
5. Store the pose of every box at every frame (dt = 1/24 s, for reverse-footage).
6. Rerun with substeps 40. Compare the pile statistics (see the test). A collapse is chaotic, so single blocks may land in different places without the engine being wrong.

## Dials and real numbers
- Pine density: from materials.mjs (shelf).
- Friction: TOUCH.pair('pine', 'pine') (shelf). For a ramp release, its static friction must be below tan(ramp angle).
- Cube side: 4-7% of the subject's height (a pick, written down).
- Puff:
  - a cube of side s slides when 0.5 rho_air Cd s^2 U^2 > mu rho_pine s^3 g, so U = sqrt(2 mu rho_pine s g / (rho_air Cd));
  - for s = 0.1 m, mu 0.5, rho_pine about 500 kg/m3, rho_air 1.204 and Cd 1.05: U is about 20 m/s;
  - that is about Beaufort 8 at block height (17.2-20.7 m/s, the WMO scale, RECALLED). The log law lowers the wind near the floor, so the dial must be set for block height;
  - smaller cubes need less wind (U goes as sqrt(s)).
- Substeps: 20 (touch.mjs default), checked at 40.

## Tells
- Blocks that hover, or move after the knock. Fix: a hidden pin or a leftover force; remove it.
- A pile too neat or symmetric. Fix: the knock was steered; use one push from one side.
- Blocks sinking into the floor. Fix: more substeps.

## The test
Run the crumble at substeps 20 and 40, and measure:
1. Bodies with mass 0, read from each body's inverse mass, other than the listed rig.
   - Pass mark: 0.
2. Drift during the settle window (0-0.5 s).
   - Pass mark: < 1 mm.
3. Outside forces logged after the knock.
   - Pass mark: none.
4. Pile statistics, 20 against 40 substeps, as a BAND (a collapse is chaotic; checker N5, round 5, carried over by Claude from the builder's PLAN.md, Dec 8):
   - run 3 releases a hair apart at each substep count (e.g. the knock's angle +-0.05 deg, or +-1 mm);
   - pile centroid: the 20-vs-40 gap is no bigger than the largest gap between those releases at one substep count;
   - highest cube: within 1 cube side;
   - spread (standard deviation of x): within 20%.
   - The per-cube median difference is reported for information only (chaotic).
   - Never widen a mark after seeing the number.
   - Substeps: use the LOWEST count whose settle drift is under 1 mm AND whose release band is tighter than the step gap; check it against double that count (checker R1, round 7: the glued double settles at 40, not 20). Decide this before seeing the higher run.
5. The shape is gone: the highest cube at rest is below half the shape's height.
6. The lowest box bottom.
   - Pass mark: no lower than -1 mm.

## Receipt fields
- `blocks`
- `cube_m`
- `knock` (kind, ramp/U/v0, time)
- `mass0` (list with why)
- `settle_drift_mm`
- `substeps`
- `rerun_substeps`
- `pile_stats_20_vs_40`
