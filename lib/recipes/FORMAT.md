# The recipe format (`studio56-recipe/1`)

Written by the builder of the joint-recipes team, Dec 1 2026, for the builder and whoever comes after.
The code is `lib/stock/recipe.mjs`. Two working recipes: `lib/recipes/glue.json` and `lib/recipes/nail.json`. Read one of them next to this page.

## What a recipe is
A build saved as **steps**: the pieces (what they are made of, their shape, where they sit at step 0), then the **joints** between them (by kind and size), then the **load** the build carries, then the **answer** (what the real thing does, written before anyone runs it).
It replays through the physics from nothing, every time. It is **not** a recording. It has no keyframes and no positions after step 0. Nothing is held to the world unless the recipe names a real piece that holds it.

## The rules the loader enforces (it refuses the recipe if any is broken)
1. **Every number carries its label.** A number is written `{ "<unit>": value, "is": "LABEL" }`, for example `{ "mm": [300, 19, 40], "is": "OURS" }`.
   - Labels: `SOURCED` (needs `"src"`, naming where it came from), `RECALLED` (from memory, not re-read), `GUESS`, `FITTED`, `OURS` (our choice, such as a size).
   - Units: `mm m N kN s mm/s N/mm Pa MPa GPa Hz m/s2 kg share count`. Lengths go in as mm and are turned into SI.
   - A bare number anywhere is refused. The only exception is the top-level `"version"`.
2. **Directions are words**: `"+x" "-x" "+y" "-y" "+z" "-z"`. They are never numbers. Grain is `"x"`, `"y"` or `"z"`.
3. **Only the bench is fixed, and a bench must STAND.** A part with `"kind": "bench"` is the shop's bench: it is fixed and weighs nothing in the sim. Any other part marked `fixed` is refused. A bench must rest on the ground (its bottom on the floor) or on top of another standing bench with their footprints overlapping; a bench in mid-air is refused ("bench in mid-air"). (Round 2) Every other part weighs what its material and size say (`materials.mjs` density).
4. **No part may start inside another.** Touching faces are fine; any overlap is refused.
5. **Its own words.** `"name"` and `"words"` are required. `saveRecipe` puts them in the synonym list.
6. **There is a floor.** Every recipe gets the ground: a concrete `rigid.plane` at `world.floor` (mm, if given) or else at the lowest bench bottom. Nothing falls forever. (Round 2)
7. **The step is declared.** `world.minSubstepHz` is required: the coarsest physics step at which this recipe still lands on its key, found by the step sweep and labelled. Running below it is refused unless the runner asks for it (`allowBelowMin`, used only by the sweep, and every such run is marked `belowMin`). (Round 2)

## The shape of the file
```
{
  "format": "studio56-recipe/1", "version": 1,
  "name": "...", "words": "everyday words a person would search for it by", "home": "...", "generic": true,
  "says": "one paragraph: what is built, how it is held, how it is loaded",
  "world": { "gravity": {"m/s2": 9.81, "is": "SOURCED", "src": "..."},
             "substepHz": {"Hz": 4800, "is": "OURS"},          // the physics step SIZE (see below)
             "minSubstepHz": {"Hz": 4800, "is": "OURS", "src": "the sweep that found it"},   // REQUIRED (Round 2)
             "floor"?: {"mm": y, "is": "OURS"},                   // where the ground is (default: the lowest bench bottom)
             "jointIters": {"count": 24, "is": "OURS"} },
  "parts":  [ { "name", "kind"?: "bench", "material": "<materials.mjs solid>", "shape": "box", "grain"?: "x",
                "size": {"mm": [x, y, z], ...}, "at": {"mm": [x, y, z], ...} (box centre at step 0), "why"? } ],
  "joints": [ ...see below... ],
  "load":   { "kind": "pull", "on": "<part>", "at": {"mm": local point}, "toward": "+x",
              "speed": {"mm/s"}, "start": {"s"}, "cell": {"N/mm"}, "until": {"s"} },
  "answer": { "written": "date, who, BEFORE the first run", "load": {"N", "is", "src"}, "how": "...", "tolerance": {"share"},
              "independent": false, "notIndependent": "why the key and the sim share a number (printed every run)" },
  "untested": [ "plain words: each direction or way of failing this recipe does NOT test" ]   // printed every run
}
```

### Joint kinds on the shelf
| kind | fields | what it is in the engine | breaks how |
|---|---|---|---|
| `glue` | `glue` (`"PVA"`), `between` [a, b], `at` (mm, centre of the glue line), `normal` (a to b), `along`, `face` (mm, [along, across]), `stiffLength` (mm) | `rigid.weld` with `glueLine(glue, wood)`: the weaker of the glue's own strength (`GLUES`) and the wood's along-grain shear and across-grain tension (`breaking.mjs BREAK`), with `shearPeak: 1` (the average shear on the line, which is how D905 strength is reported) | at the substep the stress passes the limit: shear (`fs`) or peel (`ft`, from F/A + M/Z) |
| `nail` | `size` (`fasteners.mjs SIZES`, e.g. `"8d nail"`), `between` [head piece, holding piece], `at` (mm, where it crosses into the holding piece), `driven` | `fasteners.nailRigid`: held sideways, held along its line up to its grip `gripOf('nail', G, D, depth, endGrain)` (Wood Handbook), slides out past that | out when it has slid its full depth |
| `clamp` | `between` [part, bench part], `at` (mm, on the part's FAR face, over the bench), `pushes` (toward the bench), `squeeze` (N), `stiffness` (N/mm, the clamp frame), `tighten` (s, how long the screw takes to turn on) | (Round 2) a two-jaw custom joint: one jaw on the part's far face, one on the bench's face behind it, drawn together along `pushes` with the frame's stiffness; it can only pull the jaws together, never push them apart. The squeeze comes on over `tighten` seconds. The loader refuses a clamp whose part does not touch the bench along `pushes`, or whose jaw is not over both | it is not a pin: lift harder than the squeeze, or slide past friction, and the part moves. Its force must go through the bench: the audit flags it `inTheAir` if, for 0.05 s or longer, the bench pushes back less than half the clamp's pull |
| `peg` (the builder) | `between` [drilled piece, rod part], `fit` (mm: how much fatter the dowel is than its hole). One entry per hole: a dowel across a joint is two | `fasteners.pegRigid`: the hole is where the rod's box overlaps the piece (depth from the geometry; blind holes only, the peg bottoms). The two are set apart (no box contact): the joint is the hole wall. Grip = `touch.mjs` friction of the two woods x the fit pressure (`fasteners.pegFit`: Lame press fit with the woods' across-grain stiffness, capped at crushing across the grain, `PEG_WOOD`) x pi d L | slides out past static friction, then kinetic friction while it slides, the grip shrinking with the length left in; out when it has slid its depth. Sideways: a dowel in TWO holes snaps past `pegLateral`; a peg in ONE hole (a leg in its socket) lets go past `pegSocket` (Dec 3, below). The hole BOTTOM crushes past fc90 x pi d^2/4 (Dec 3). No direction is unlimited |
| `stitch` (the builder) | `between` [cloth a, cloth b], `from` / `to` (mm, the seam line on their shared face), `normal` (a to b across the plies), `stitch` (mm a stitch) | `sewing.stitchRigid`: ONE `rigid.weld` along the row, its force and moment shared out to the stitches each substep like a bolt row (even force + moment by distance from the row's middle), through the weld's `check` hook | a stitch past its share (`seamStrengthPerCm` x stitch, American & Efird) snaps; the rest re-share; the bond breaks when the last goes |
| `hinge` (the builder) | `between` [post, leaf], `size` (workshop hinge dial), `at` (mm, a LIST of knuckle centres on one pin line), `axis`, `postScrews` / `leafScrews` (the way each leaf's screws are driven, at step 0), `arm` (from the pin into the leaf, for the swing read-out) | `fasteners.hingeRigid`: each knuckle a ball joint; two on one line leave the turn about the pin only; steel pin friction (touch.mjs steel, the dial's pin radius) | each side's screws strip at once at `gripOf('screw')` x screws when the knuckle's force pulls them along their line; sideways held, no limit |
| `jaw` (the builder, round 2) | `between` [part, back plate], `front` (front plate), `pushes` (front plate toward the part), `squeeze` (N) | a testing machine's fixed jaw: two STANDING bench plates with the thin part squeezed between (both faces must touch, or it is refused). One `rigid.weld` over the gripped patch, no box contact | the part SLIPS when the pull in the jaw's plane passes `touch.mjs` mu_s(part, steel) x squeeze x 2 faces: the run says `TEST VOID: slipped in the jaw` <br>(hang a studio team, Dec 4) ON A BEAM (a rope, a bar): the jaw holds the welded piece its patch lies on, and the patch must lie on ONE piece (else refused): before this it held the beam's middle piece from afar, and a rope stretched over only half its length (the hemp rope read 40% short). Every other joint kind is refused on a beam part until it finds the piece under its point (recipe.mjs `pieceUnder`, `BEAM_AWARE`). A beam's stretching length is CENTRE TO CENTRE of the two held pieces (half of each gripped piece stretches, as in a grip that takes the load up evenly) |
| `bolt` (bolt team, Dec 4 2026: steel B, wood A) | `rod` (or `shank`: a steel `rod` part), `head`, `nut`, `washers` [head side, nut side] (steel box parts), `between` [the members, head side first], `axis` (head to nut, e.g. `"-y"`), `size` (`"M5"`..`"M12"`), `grade` (`"8.8"`), `hole` (mm, the clearance hole's diameter), `tighten` (words: `"by hand, to touch"`) | the steel: `fasteners.boltSteel` (head forged on, nut on the thread, washers the shank passes through); the wood: `fasteners.boltRigid` (the builder: each hole, Johansen per shear plane, washer bearing). Section below | the bolt's own: past its PROOF LOAD (ISO 898-1) at the nut = spent (an event; it holds on); torn at the head or in the thread past As Rm; sheared past 0.6 fub As; bent past My. The wood's: the builder's section |
| `mortar` (mortar bond team, Dec 5 2026: joint A, rows B) | `mortar` (the mortar as laid, e.g. `"lime mortar"`: the bond row key), `between` [brick, bed] (either order; the bed part must be the row's SET material, `"lime mortar (set)"`), `at`, `normal`, `along`, `face`, `stiffLength` (mm, at most HALF the bed's thickness across the line) as glue; OR expanded units (round 6): `between` [brick, brick] with `bed` (mm, the bed's thickness), `at` on the bed's middle line, `stiffLength` at most the bed's thickness | `rigid.weld` with `mortarBond(mortar, unit)`: `breaking.mjs MORTAR_BOND["brick|lime mortar"]` (fv0, mu, ft) and the set bed's `BREAK` E, G, fc; `shearPeak: 1` | at the substep the brick face lets go: SHEAR when tau passes fv0 + mu sigma_n (sigma_n the weld's own normal force over A, read every substep), TENSION / FLEXURE when F/A + M/Z passes ft, CRUSH at fc. After that the faces touch with `touch.mjs` brick\|lime mortar (set) friction (0.5, the cracked bed's sliding friction; expanded units touch on that same pair, not brick on brick) and never weld again |

**ONE-HOLE PEGS, THE HOLE BOTTOM, AND "WHICH RULE" (the builder, a studio team, Dec 3 2026).** Notes: the studio's notes (not shipped)
- **A peg in ONE hole** (no second `peg` joint on the same rod: a stool leg in its seat socket, a peg stood in a post) is no longer
  "sideways, no limit". `fasteners.pegSocket` gives it a limit from Johansen's rigid-peg equilibrium with EC5 embedment: the engine keeps the
  hole wall's push at the mouth (P1) and at the bottom (P2) apart, so it knows the shear F = |P1 + P2| AND the moment about the hole's middle
  Mc = (t/2)|P1 - P2| (racking a leg is mostly moment). Two ways to let go, whichever comes first:
  - the wall gives (embedment): (F / Fp)^2 + Mc / Mp >= 1, Fp = fh d t, Mp = fh d t^2 / 4 (a load at the mouth gives 0.414 fh d t, EC5 (8.9a)'s 0.4);
  - the peg snaps (bending): |M at the mouth| + F^2 / (2 fh d) >= My = MOR pi d^3 / 32 (`PEG_MOR`, Wood Handbook average).
  - fh = EC5 (8.32) 0.082 (1 - 0.01 d) rho, at the angle between the push and the drilled piece's grain ((8.31), (8.33) k90), read every
    substep; the peg's own wood crushed across its grain is the floor (the weaker is used). Fed the MEAN density (materials.mjs, 12%), no partial
    or 1.15 / 1.05 factors: a mean estimate, not a design value.
  - REFUSED (a GAP, never a silent pass): a peg fatter than 30 mm (`PEG_SOCKET.dMax`, EC5 8.5.1.1(2), RECALLED), a drilled piece with no
    `grain`, a hole running ALONG the piece's grain (end grain: EC5 has no dowel embedment there), a peg wood with no `PEG_MOR` row.
  - No new recipe field. The constraint row shows `socket: { Fp_across_N, Fp_along_N, Mp_across_Nm, My_Nm, fh_across_MPa, fh_along_MPa,
    fhPeg_MPa }`. Engine read-outs: `peg.socketNow` / `peg.socketMost` (`{ use, emb, bend, F, Mc, Mmouth, fhF, fhM }`, use >= 1 lets go),
    `peg.how` (the words of the way it let go). A pull run says `peg in ONE hole let go sideways: socket crushed (...)` or `peg snapped at the mouth (...)`.
  - Reference: `lib/recipes/peg-socket-sideways.json` (20 mm oak peg, 20 mm into a pine bench block, pulled across the grain 100 mm
    up): key 411.88 N by hand, sweep 412.0 N, spread 0.024%, VERDICT: PASS.
  - TRAP: a light peg held at two points against a heavy or fixed piece converges slowly one point after the other: the peg leans into its
    load and the load cell rises late, more so at coarse steps (24 passes: 1.78 s at 4800 Hz vs 0.71 s converged). The PEAK is right; the
    timing is not. Raise `jointIters` (the reference needs 384) and show the time agrees across steps and passes.
- **ROUND 2 (Dec 3, after the checker "Glued To Nothing"): A DOWEL IN TWO HOLES.** `pegLateral` (one shear plane) is used ONLY when the two
  pieces MEET at the dowel (their hole mouths within `SINK_OK_MM` along it), and it is refused above 30 mm too. Otherwise (a rung between two
  stiles, a leg pegged into a seat AND a foot pad) EACH hole gets its own `pegSocket` (same rules: <= 30 mm, `grain`, across it) and the
  dowel's FREE SPAN between the mouths is checked in bending by `fasteners.pegSpan`: the load's line is found from the two holes' four
  pushes, the span read as a beam on PINNED ends (OURS, the safe side: a rigid rung lets the solver split its end moments any way),
  M = |R| s (1 - s) L against My = MOR pi d^3 / 32 (PEG_MOR). Past it: `dowel snapped in its free span (...)`, both holes let go.
  Constraint row: `span: { My_Nm, mouthToMouth_mm }`; read-outs `peg.spanNow / spanMost` (`{ M, R, s, L }`) on the first hole's engine.
  Two FIXED pieces (both bench parts) no longer pair the dowel's two pulls (the pair is singular; it printed "hole bottom crushed (101,939,801
  N)"): each hole is solved alone. The fail line names the hole that went, with ITS numbers (`peg (<joint>): <how>`).
  Reference: `lib/recipes/rung-span-bend.json` (25 mm oak rung, 400 mm between two pine stiles, pulled 100 mm from one): key
  2,016.67 N by hand, sweep 2,014.2 N (-0.12%), the load found 25.0% along, VERDICT: PASS.
- **Every peg's HOLE BOTTOM** holds a push INTO the hole up to the wall's static grip plus the drilled piece's crushing strength x pi d^2/4:
  `BREAK[piece].fc90` (compression across the grain, Wood Handbook table 5-3a: pine 5.4, oak 7.0 MPa) when the hole runs across its grain,
  `fc` along it. Past it the bottom crushes and the joint lets go (`peg.how` says `hole bottom crushed`). Read-out `peg.bottomMost` (N past the grip).
- **WHICH RULE VOIDED IT.** `runTest` returns `voidedBy` (the event's failed clauses, in words) and `failedBy` (every reason the run fails:
  `event: ...`, `off the key`, `check ...`, `audit: ...`, `sank ...`). A kind names its own clauses by returning `voidedBy` (or
  `readout.voidedBy`); `benchcheck.mjs clauses({ name: bool, ... }) -> { happened, voidedBy }` helps. A kind that does not is read off its
  readout: `jointsOutside` (e.g. `jointsOutside: hidden peg in pine cube peg (pine cube / hidden peg)`), `touchesOtherThanPan`, `breaks`,
  `rigBreaks`, `bearingBroken`, and then says other unnamed clauses may also have failed; with none of those, it says the kind does not name
  the clause. `audit()` returns `notClean`: every failed clause of `clean`, in words (`no limit: ...`, `did not settle: ...`, `free energy: ...`,
  `outside the recipe: ...`, ...). bin/recipe.mjs prints `FAILED BECAUSE: a | b | c` under each failed run's line (never as the last line: the VERDICT
  line is unchanged). The sink check now skips a peg inside a hole drilled in a bench part (`r.holes`): that overlap is the hole.

Round 2 (the builder, Dec 2): a `peg` is held on its hole's line at TWO points (it cannot tilt) and one dowel's two holes are solved as one (`fasteners.pegMate`; a 2 g dowel between two stiff holds read soft otherwise); read-outs `peg.<piece>.tilt_deg / maxTilt_deg`. A `stitch` must name its `thread` (`sewing.mjs THREADS`: T-24 core-spun and, Dec 2, cotton tex 40; see "Shelf gaps filled"). A `hinge` screw grips with its THREADED length only (`fasteners.SCREW_THREAD`, 2/3 of the screw, ASME B18.6.1); its swing read-out's arm runs from the pin to the leaf's centre of mass. Peg, nail and hinge list their no-limit directions in `audit().unlimited`.

Parts (the builder): a part of a CLOTH material (`materials.mjs` fabric form) weighs its g/m2 x its face (the box's two big sides). Shape `"rod"` with `"axis": "x"|"y"|"z"`: a round bar (its two cross sides must be equal, the diameter), weight and turning inertia of a solid cylinder; it touches other parts as its square box.

Depth for a nail = its length minus the thickness of the head piece along the drive direction, capped by the thickness of the holding piece. End grain counts when the holding piece's `grain` lies along the drive. Its grip is then halved (that factor is not sourced; see fasteners.mjs).

### The load
(the builder) `"grip"`: a list of local points (mm) the jaw holds, each a press on the same crosshead sharing the cell's stiffness, the load their sum (a real jaw holds a strip across its width). Without it the jaw holds the one point `at`.
A testing machine's crosshead (`rigid.press`, mode `pull`). From `start` it is drawn along `toward` at `speed` through a load cell of stiffness `cell`, and it **pulls only**. Before `start` it does nothing, so the settle is free. The load cell is read **every substep** (the `meter` joint), so a break in the middle of a frame is never missed.

### Extra checks in the answer (the builder)
`"answer": { ..., "checks": [ { "read": "start.swing.quarter_s", "key": {"s": 0.43591, "is", "src"}, "tolerance": {"share"} }, { "read": "start.swing.maxGap_mm", "atMost": {"mm": 0.05, "is"} } ] }`. `start.` reads the joints' read-outs when the pull starts, `end.` at the end of the run. Read-outs: `swing.{quarter_s, period_s, crossings, firstPeak_deg, theta_deg, absTheta_deg, maxGap_mm, maxSlide_mm, maxOff_mm}` (a hinge), `peg.<piece>.{slid_mm, out}`, `seam.{broken, of}`. A recipe passes only if the load AND every check pass. Unit `deg` is allowed (compared in degrees).

## Replaying
```
import { loadRecipe, runRecipe, saveRecipe } from '../../assets3d/stock/recipe.mjs';
const r = loadRecipe(json, { hz: 60 });   // r.world, r.R (the Rigid), r.parts[name], r.joints, r.load, r.constraints, r.audit()
r.frame();                                // one fixed step of 1/hz
const out = runRecipe(json, { hz: 240 }); // settle -> pull -> fail -> { peak_N, failAt_s, how, error vs answer, pass, constraints, audit, curve }
```
Runner: `node bin/recipe.mjs lib/recipes/glue.json --sweep --pull` (Round 2: frame rates 30/60/120/240 at the recipe's step, AND physics steps 600/1200/2400/4800/9600 Hz at 60 Hz frames). `--rates 30,60` and `--steps 1200,4800` pick your own. It prints the spread over the runs at or above the declared minimum, whether the declared minimum HOLDS, and how each run below it behaved. Add `--json` for everything. Leave out `--pull` to print only the constraints and the audit.

Each run also reports `deepestSink_mm` (how far any free part's corner went into a bench or the ground before the failure; over `SINK_OK_MM` = 0.5 mm fails the run) and `sinkAfterFailure_mm` (after the joint broke, reported apart).

**Frame rate vs substep.** The frame rate (`hz`) is only how often you look. The physics step size is the recipe's `world.substepHz`, so substeps per frame = substepHz / hz (160 at 30 Hz, 20 at 240 Hz). The frame-rate sweep alone CANNOT see step-size dependence (the round-1 checker caught this), so the step is swept too (`--steps`), and the recipe declares the coarsest step that holds (`minSubstepHz`). Contacts are still found once per frame (the engine's way), so a rate can still change things.

## The audit (for the checker)
`r.constraints` is what the loader says it made: every bench part, every joint with its limits and their labels, and the press.
`r.audit()` **recounts from the live engine**, not from the recipe: the fixed bodies (and any that are not bench parts), the planes, axles, cables, motors and gears (all must be 0), the welds and their two bodies (`THE WORLD` would mean a world pin; there must be none), the custom joints (`holds: false` is the meter, which only reads), and the presses. `audit().clean` is true only if nothing holds the build except named pieces.
(Round 2) The audit also has: `ground` (the one plane, where it is), `benchesStand` (each bench and what it stands on), `clamps` (each clamp's squeeze, the worst time it pulled with nothing pushing back, `inTheAir`), `unlimited` (joints held without limit in some direction, in words) and `belowMinStep`. `clean` now also needs exactly one plane (the ground), every bench standing, and no clamp in the air.

## Adding a new joint kind (the builder)
1. Use the engine piece if one exists: `R.weld` (bonded, breaks on stress), `R.press` (`force` / `push` / `pull`), or `R.joint({ stateInit, begin, solve, end })`. The last is a custom constraint solved with the other joints every substep, with its numbers in world.state at `c.off`. `nailRigid` in fasteners.mjs is the worked example.
2. Strength numbers come from the shelf (`breaking.mjs BREAK`, `fasteners.mjs`, `GLUES` in recipe.mjs, `materials.mjs`) with their labels. Add sourced rows there, never in the recipe file. A recipe may name a dial; it never overrides a strength.
3. Add a branch in `loadRecipe` (where it says `joint kind ... not on the shelf`). Push an entry to `constraints` that names every limit and its label.
4. Write the answer before the first run. Run at 30/60/120/240. If the answer moves with the rate, find out why; do not tune.

## Traps found building the first two (each one cost a run)
- **Two faces exactly as wide as each other, flush** (board against a stop of the same width): a degenerate contact, and the pair squirted out sideways at 5 kN. Make the stop wider, as a real one is.
- **Friction under joint-loaded contacts.** A welded piece pushed against an unwelded one takes most of its push inside the joint passes, after friction has been worked. `recipe.mjs` turns on `jointFriction` in rigid.mjs (opt-in, off for everyone else) so that push gets its grip.
- **A second load path bends a glue line.** When B's free end also rested on the stop, any small tip of A bent the joint and peeled it at 8.2 kN, not 9.6. A lap joint propped at its far end peels; the shear rig leaves the free half hanging.
- **Nothing holding the work down.** The pull and the stop make a couple that tips the board up. Without a clamp it peeled at 3 kN. With a 2 kN F-clamp it shears.
- **rigid.press reads a pull as a negative force.**
- **Reading the load once a frame misses the break.** Use the meter.
- (the builder) **A light thin body in a clamp.** A 0.65 g cotton strip under a 3 kN clamp went through the jaw (the clamp's push lands after the contact pass; a dead load on a feather). Squeezed under a steel jaw bar onto a plate instead, the bar sank through the strip (a 3000:1 mass ratio the contacts cannot hold). A 54 g board clamped against a vertical jaw slid straight down. The stitch rig holds its upper strip as the bench (a test jaw that may not slip), and says so. GAP logged.
- (the builder) **Many stiff ties on one light body never agree.** Twenty zero-length stitch ties on a 0.65 g strip, solved one after another: the load shared 2:1 end to end and the seam went at 23-50% of its strength, the strip slowly turning. Solving the row as ONE bond (all six ways at once, the weld) and sharing its force out by the bolt-row rule fixed it (370.8 N against 370.7 N built in).
- (the builder) **A pull at one point lets a light strip swing round it.** Hence `load.grip`.
- (the builder) **A swing never stops without a loss.** The hinge leaf swings on its steel pin's friction only (no air): it takes ~90 s to settle, so the pull starts at 150 s. The pull acts ON the pin line, so even a swinging leaf would not be turned by it.
- (the builder) **Nested lists** (a hinge's knuckles) are read by `num` now (it used to multiply only a flat list).
- (the builder, round 2) **A light body between stiff holds reads soft, and the softness changes with the step.** The 2 g dowel and the 0.65 g cloth strips made the joint look springy and fail late (the checker's step sweep). Either solve the holds together (the dowel's two holes, `pegMate`) or give the solve enough passes (`jointIters`; the stitch needs 384) and show it has converged: compare passes as well as steps.
- (the builder, round 2) **Parts start square to the world**, so a hinged door can only start plumb or flat. Flat, it slams its head 35 mm from the pin and a rigid slam strips the screws in one step; the hinge recipe starts plumb and uses the door's own 2.5 deg swing.

## Test kinds

A recipe can ask its build a question other than "what if i pull you?": it carries a `"test": { "kind": ..., ... }` and no `"load"`.
`bin/recipe.mjs` and `runRecipe` hand it to the kind (`await loadTestKinds()` first: it loads the dynamics kinds).
Every kind's answer is an EVENT that has to happen in the run (it did not happen: the read is null, the run fails), keyed BEFORE the first
run, in the key's unit. Reference recipes: `the studio's notes (not shipped)`. Full notes and sweeps: the studio's notes (not shipped)
(statics) and `TESTS-B.md` (dynamics).

### The registration hook (recipe.mjs, the builder, test-kinds team, Dec 2 2026)
- `registerTestKinds(kinds, from, keep)` puts kinds in `TEST_KINDS`. A kind is either `{ run(json, o) }` (its own runner, as the dynamics
  file) or a BUILD kind: `{ words, expand?(rc, {num, dir}), build(ctx) }`. `expand` may add bench parts and a `load` (the beam rig, the
  lever's crosshead) to a copy of the recipe before it is loaded; `build` gets `{ rc, test, R, world, parts, specs, joints, constraints, load,
  floorY, g, num, dir, SETTLE_S, SETTLE_V }` after the parts are made and returns `{ t0, until, machine, work?(h, t), frame(r), read(r),
  report?(), clean?(), tail? }`. `read(r)` returns `{ got (SI), unit, event, happened, readout }`.
- `machine` names what the kind brings that the clean rule would otherwise refuse: `motors` (each needs a torque limit), `gears`, `cables`,
  `planes`, `forces` (bodies a declared outside force may push). Anything not named still fails the audit (`test.machineNotNamed`).
- `work(h, t)` is the machine's work this substep (a motor: torque x turn); it goes into the energy ledger, so a motor is paid for.
- A build kind must NOT import recipe.mjs (the dynamics file does and is loaded lazily, after recipe.mjs, for that reason).
- New shapes for kinds: `"shape": "ball"` (size [d, d, d]) and `"shape": "disc"` (size [d, thick, d], `"axis"` x | y | z).
- New units: `g`, `deg/s`, `rad/s`, `N m`, `ratio`, `m/s`, `kg/m3`, `J`, `%`.
- THE TOLERANCE CAP (round 2): `TOL_CAP` = 5%, exported from recipe.mjs (also `RECIPE.TOL_CAP`, `capTolerance(t, where)`), used by every
  test kind, static and dynamic. A wider `answer.tolerance` (or a check's) is refused at load, whatever its `is` or `src` (round 3: the
  round 2 SOURCED door is shut; a src line proves nothing). A wider band is a decision for the studio (DECISIONS.md), not a recipe field.
  Results print `tolerance` and `tolCap`.
- SELF-TEST kinds (round 2): a kind with `selfTest: true` checks one of the engine's own pieces, not a build. It runs only when the recipe
  says `"test": { "selfTest": true, ... }`, and its result carries `selfTest: "engine self-test: does not test a build"`. `turn` is one.
  An API builder may not claim a self-test as a test of what it built.
  Round 3: its `pass` is the string `'self-test'` (or false), never `true`; bin/recipe.mjs prints `SELF-TEST (not a pass)` and its spread
  line says `all of them pass: SELF-TEST ONLY`, so build-library's `/all of them pass: true/` never counts one.
- THE VERDICT LINE (round 4): the LAST line of every `bin/recipe.mjs ... --pull` run is exactly `VERDICT: PASS` or `VERDICT: FAIL <reason>`
  (reasons, `; `-joined, all bin/recipe.mjs's own words: `not a full sweep (run with --sweep: rates and steps)`, `engine self-test (does not test a
  build)`, `a frame-rate run failed`, `a physics-step run at or above the minimum failed`, `the declared minimum does not hold`, `the audit
  is not clean`, `joints with no limit in some direction`, `run failed (an error stopped the run)`). PASS needs --sweep. Every other line
  goes through one sanitizer: any line (split on every kind of line break) that would start with `verdict` (any case, after any blank
  characters) is prefixed `  (recipe text) `. Read ONLY the last line.
- JOINTS COUNT AS TOUCHES (round 3): `jointsOutside(R, tested, { allowed, own })` in `stock/benchcheck.mjs` lists every joint (weld,
  glue line, hinge or other custom joint, cable, gear, axle, motor) between a tested body and anything outside it (the world counts as
  outside). Every test kind refuses its event if the list is not empty, except the joints the kind allows (tip's table hold, sway's root
  weld). A hidden hinge or a glue line to the bench is a support the contact locks never saw.
- GLUE `stiffLength` CAP (round 3): it must be above 0 and at most the thinner glued part's thickness across the glue line. A km-long
  "stiff length" turned a glue line into a spring scale.
- `load.touch: true` (a push load): the crosshead starts from where the point IS at `start`, not where the recipe first put it (a real
  machine is jogged into contact). Off by default: the joint and beam recipes are unchanged.
- `floorGuard(R, floorY).took` (benchcheck.mjs): each body's push from the floor guard this substep. The floor is its frame contacts AND
  the guard: a leg's real push on the floor is both (sit read 9% of the load from the contacts alone).

### Test kinds that stand: weigh, bend, break, sit, tip, slide, turn, lift (the builder)
Code: `stock/testkinds-statics.mjs`.

| kind | the real pieces | reads (the event) | reference + key |
|---|---|---|---|
| `weigh` | `scale`: a BENCH part is the pan (a load cell: every push on it, every substep); the build is set on it | the mean push over the last `window` / g, once nothing moves faster than the settle limit and nothing but the build touches the pan | `weigh-pine-cube.json`: 100 mm pine cube, 571 g |
| `bend` | the three-point rig of pine-beam.json built round any `beam` part: a 4 mm knife on a block, a FREE rocker link on a block, a crosshead pushing midspan (reacts on the floor) | sag at `load` N, fitted over every substep from 0.5 to 1.5 x load, nothing broke | `bend-flat-bar.json`: 40 x 10 A36 flat bar over 600 mm, 100 N, PL^3/48EI = 0.675 mm |
| `break` | the same rig, pushed on | ductile (steel): the load at the full plastic hinge; brittle (wood): the peak when a weld between pieces snaps in TENSION. A rig weld that shears or crushes fails it | `break-flat-bar.json`: 4 Fy Zp / L = 1653.3 N (check: first yield 1102.2 N) |
| `sit` | `weight` (a piece set on the seat), `seat`, `legs` (parts, none bench); the floor is `world.floor` | each leg's push on the floor over the last 0.2 s of `hold`; the event: the legs' pushes sum to the whole build's weight within 2% (nothing else holds it), nothing broke, no leg moved 1 mm, the seat stayed level within 1 deg, the weight's push on the seat within 10% of its weight, the legs under crushing | `sit-pine-stool.json`: 20.1 kg steel on a pine stool, 55.672 N a leg (the mean: how four legs share is indeterminate) |
| `tip` | a TILT TABLE: a pine board on two shaft stubs (ball joints pushing back on their own steel bench posts; a stub shears at 0.6 fu A), turned by a gear motor (stall torque; its couple on its post; its work in the ledger) at `rate`; `on` is the free part on it | the table angle where the part's uphill edge stops carrying anything (under 0.2% of its footing over 1/30 s), then it goes over past 20 deg before it slid 1 mm | `tip-tall-block.json`: 50 x 200 pine block, atan(b/h) = 14.036 deg |
| `slide` | the same table | the angle where the footing first slips faster than 5 mm/s (creep before it reported), then on past 10 mm before it turned 0.5 deg | `slide-pine-block.json`: squat pine block, atan(mu_s 0.40) = 21.801 deg |
| `turn` | a spur pair: `pinion` / `wheel` counts, `module`, `thick`, `at`; steel gears on shaft stubs into one bench gear frame (a housing), a gear motor (`speed`, stall `motor`), a balanced steel arm bolted to the wheel stalls on a stop post | wheel turn / pinion turn at the pinion's quarter turn (wheel free), then the stall torque about the wheel axle from the stop's own impulses (`test.torqueRatio`) | `turn-gear-pair.json`: 20:40, ratio 0.5, torque x2 |
| `lift` | `lever` on bench pieces (a knife; its short end on a free rocker link), `weight` on it; a crosshead brought onto `effort` (lever-local) where it is at `start` (`load.touch`), pushing down at `speed` | the push (mean of the last 20 ms) when the weight has risen `rise` | `lift-steel-lever.json`: a flat bar balanced on its middle, F = W 200 / 250 = 92.410 N |

Fields: `weigh` { scale, build? (names; default every non-bench part), start, window, until }. `bend` { on, span, load, speed, start, cell,
until }; `break` the same without load. `sit` { weight, seat, legs [], start, hold, build? [] }. `tip` / `slide` { on | build [], surface, rate {deg/s},
motor {N m}, start, until } (the part's `at` is on the table top: `TESTKINDS_STATICS.TABLE` has the table's size and height). `turn`
{ module, pinion, wheel, thick, at, speed {rad/s}, motor {N m}, arm, shaft, start, until }. `lift` { lever, weight, effort, speed, start,
cell, until, rise }. `answer` is { key {unit, is, src}, how, tolerance {share}, checks? ("test.<readout>" with key + tolerance or atMost),
independent, notIndependent }.

**JOINTED BUILDS: `build` (the builder, a studio team, Dec 3 2026).** `tip`, `slide` and `sit` take a BUILD: `"build": [part names]`,
the parts and the recipe's own joints between them. Joints INSIDE the build are its own; any joint or touch from a member to anything
else voids the event (the readout names it). Reference: the studio's notes (not shipped).
- `tip` / `slide` with `build` (instead of `on`; both is refused). REFUSED at load: a name that is no part; the tilt table or a bench
  part in the build (a hidden post); any other free part in the recipe (the table carries the build alone); a build that is not ONE piece
  by the recipe's joints (a part joined to nothing in it rides on it, it is not part of it); a member not wholly over the 600 x 300 table,
  or starting below its top; no member resting on the table.
- How it reads: the footing is every member-table contact, each substep. "Uphill" is every contact more than 1 mm (EDGE_TOL, OURS) up the
  table from the downhill-most contact of that moment, so the uphill footing going light (under 0.2% over 1/30 s) means the build's
  COMBINED weight line has reached its downhill edge. Key it by hand: atan(d / h), d = the combined centre of mass's distance (along the
  tilt, +x rising) to the line through the downhill foot edges, h its height above the table top.
- The event also needs: the LEAST-turned member past 20 deg (one leg swinging out is not the build toppling); the pivot feet (the members
  resting on the table with the downhill-most bottom edge) not sliding first (slip speed, as `on`); every joint holding (no break, no peg
  out or snapped, and no member drifting more than 1 mm (GROUP_DRIFT, OURS) from where it sat in the build); `jointsOutside(R, members)`
  empty; and the TOUCH WATCH: no member touching anything but the table or another member (the floor, a bench part, the floor guard)
  from the start until the topple is done.
- Readout: `voidedBy` (each failed clause in plain words, empty when it happened), `build`, `mass_kg`, `atStart` { x_mm, aboveTable_mm
  (the engine's combined centre of mass at the start, to check a hand key against), downhillEdge_mm, pivots }, `uphillEdgeFreeAt_deg`,
  `leastTurned_deg`, `drift_mm` / `driftWho`, `jointsGave`, `touches`, `jointsOutside`, and the table's usual fields.
- `sit` with `build`: the stool's own parts (seat, every leg, dowels, rails...), joined into one piece; the `weight` is set ON it (never in
  it); no other free part. Members count inside `jointsOutside` and in the weight the legs must carry. Without `build`, sit is as before.
- `sit` (Dec 3, every sit): an oak leg had no Euler load (materials.mjs oak has no E, so P_cr was 0 and every oak-legged stool "buckled":
  runs/stool.5). E now falls back to `fasteners.mjs PEG_WOOD` E_L (Wood Handbook table 5-3a). A ROUND leg (shape `rod`, axis y) buckles
  with I = pi d^4 / 64 and crushes over pi d^2 / 4, not its square box. Readout `voidedBy` names the failed clause.
- The TILT TABLE rig, Dec 3 (every tip / slide, not only builds): the bearing posts are 120 mm along the tilt (were 40: the motor's
  start-up couple tipped the 40 mm post under a 2.45 kg stool, bench meter 2.76x), and the gear motor SOFT-STARTS (speed rising from 0
  over 0.5 s, `TABLE.ramp`; a speed step at 19,200 Hz jolted a pegged stool's sockets to 100+ N m and pulled its legs out). Both OURS.
  The group's slip speed is taken over a full 1/30 s of frames (the same time at every frame rate), and a build whose pivot feet moved
  over 1 mm before the read is refused (`pivotMovedBeforeRead_mm`): the engine's once-a-frame friction anchor lets three pegged feet
  creep 2-4 mm at 10-20 substeps a frame (a lone block creeps 0.47), so a pegged stool's minimum is 9600 Hz.
- SLIDE of a build (round 2, Dec 3): it read LATE and worse with a finer step (squat stool 22.2 / 22.9 / 23.5 deg at 2400 / 9600 /
  19200 Hz vs atan 0.40 = 21.80). The cause was in the ENGINE, not the event: the normal push was right (footing / weight 1.000), but once
  the slip began each frame's static grip held up to mu_s AND the velocity pass's kinetic friction cancelled the feet's motion the pegs
  caused after the static pass, outside the budget (0.41-0.45 of the push). Fix in rigid.mjs (ONE GRIP BUDGET, only under the recipe
  runner's `jointFriction`): kinetic hold while a pair is anchored this frame counts toward the same mu_s x push, BY ITS SIZE (a
  vector sum let kinetic against the static hold pass mu_s: round 3, glued leg caps), so a re-grip must fit under mu_s with it. Left
  out only for the touch between two bodies JOINED TO EACH OTHER (a weld or a two-body joint: glue.json's board A on the bench it is
  clamped to); every other touch of a welded body stays in. The lone pine block moved too: +1.07% -> -0.77% over the sweep, flat across
  steps (21.47 deg at 10 substeps a frame, was 23.8), so its 19,200 Hz minimum could come down (not changed yet). After: 21.87 (9600), 21.80 (19200). A lone block is unchanged in kind (nothing moves its feet after the
  static pass). NO slide-build reference yet: a footstool with 120 mm legs reads 20.5 deg (-5.7%, step-steady) because its pegs share the
  weight unevenly (level table A 0.31 / B 0.39 / C 0.30) and the light foot lets go early: a GAP (the studio's notes (not shipped)). Until it
  closes, `slide` with `build` is REFUSED at load (testkinds-statics.mjs; nothing in a recipe tells a safe squat build from a
  tall or glued one: 0.5 g caps glued to the legs read 19.8-20.6). Slide one part with `on`; tip / sit a build.
- Trap: the sweep's 8x-minimum run sets the wall time. A cloth build is slow (the 7-box teddy: ~31 s of wall a 60 Hz run at 2400 Hz,
  linear in the step), so a 19,200 Hz minimum means a 153,600 Hz run of ~34 min alone: it can never fit the 30-minute run. See
  the studio's notes (not shipped)

Round 2 (the checker fooled these; each is now in the EVENT, so a fooled run reads null-happened, not just a wrong number):
- weigh: every body that pushes on the pan in the read window must be in `build` (a ballast block beside the cube was weighed with it).
- bend / break: the two supports (the pin knife and the rocker block) must carry what the crosshead pushes, within 2%, over the read (a
  prop under the beam, bench or free, took 25-59%). Their settled load (beam + link weight, the 50 ms before the push) is taken off first.
- sit: each leg's push must stay under its Euler load, pi^2 E I / (K L)^2, K = 2 for legs with no stretchers (`test.braced` naming the
  stretcher parts the recipe builds gives K = 1; round 3: each named stretcher must be a built part, not a bench, not the seat, weight
  or a leg, and joined (weld or joint) to at least two legs, or K stays 2). ROUND 4: a stretcher braces a leg only along its own long axis
  (x or z) and only below it. Per leg and direction, Le = 2 (L - h), h = the highest good stretcher on that leg in that direction (centre
  height above the foot); none: Le = 2 L. The leg's Euler load is the worse direction. So K = 1 over the whole leg needs stretchers at
  mid-height both ways; stretchers at the feet buy nothing. K = 2 fixed-free is Timoshenko & Gere / AISC 360 Commentary C-A-7.1; the
  stretcher as a fixed point is OUR rule. Readout: `legLe_mm` [{x, z}] per leg, `K` = the worst Le / L. And the legs must carry the whole build within 2%. NOTE: this makes the sit KEY forced
  by the event: if the legs carry everything and there are four, their mean IS the build's weight over four. What sit really tests is
  that nothing else holds the build, nothing breaks, slides or buckles; the key is a bookkeeping check, not physics.
- tip / slide: no joint may break during the run (a glued block that tore loose and then fell was read as a tip).
- turn: engine self-test (above).

Traps (each one cost a run):
- A WEIGHING at a coarse step jitters (a cube on a pan at 600-1200 Hz rattles 8 mm/s): the stillness rule refuses it. weigh's minimum 2400 Hz.
- A TABLE ON ONE POST tips the post: one stub per post, each pushing on its own post.
- TIPPING read by the part turning 0.5 deg is late (+3.8%: the fall starts exponentially slow). Read the static criterion: the uphill
  edge goes light.
- SLIDING read by 0.3 mm of travel catches the engine's static-friction creep. Read slip SPEED.
- STATIC FRICTION GRIPS TOO HARD WITH FEW SUBSTEPS IN A FRAME (rigid.mjs anchors the grip once a frame): pine on pine slid at 23.8 deg with
  10 substeps a frame and 22.05 deg with 80 (key 21.80). Any slide or friction-held test needs 80+ substeps in its finest frame: slide's
  minimum is 19200 Hz. (Gap logged.)
- THE FLOOR IS TWO THINGS: the plane's frame contacts and the floor guard's every-substep push. Read both (sit read 4.9 N a leg, not 55.7).
- FOUR LEGS ON A RIGID FLOOR share any way that sums right (statically indeterminate): the engine split 50.7 / 58.2 / 59.2 / 54.5 N. Key
  the mean, not the split.
- A THIN BEAM PUSHED FAST reads its own wobble: the 40 x 10 bar's first mode is ~64 Hz; at 50 mm/s the sag read -5.7%, at 5 mm/s +0.2%.
- FREE BENCH POSTS AT A GEAR STALL slide, tip and lift (40 N on a 20 mm stop): use one housing for both stubs and a wide stop block.
- A TALL WEIGHT ON A NARROW BAR rocks sideways on it and knocks the bench pieces past the rule: a low wide weight on a flat bar.
- A CROSSHEAD SET WHERE THE RECIPE PUT THE POINT hits a part that moved as it settled (a lever tilted 0.06 mm: 600 N at t0): `load.touch`.
- A LOOSE KNIFE UNDER A TURNING LEVER carries it on its corner: the bench tip rule fails it (rightly: a loose 4 mm strip would fall over).
  It must be bolted to its block, and the shelf has no steel bolts yet (gap logged): lift's reference is NOT CLEAN for that reason.

### Test kinds that move: drop, roll, sway, float (the builder, test-kinds team, Dec 2 2026)
Code: `stock/testkinds-dynamics.mjs` (its own runner, registered by `loadTestKinds()`; `runRecipe` hands it a recipe whose `test.kind` is one of these).
A recipe with one of these has a `"test"` and NO `"load"` (no crosshead). Reference recipes, each keyed BEFORE its first run, in
`the studio's notes (not shipped)`. Every read is an EVENT that has to happen in the run; if it did not, the read is null and the run fails.

| kind | what it does (the real pieces) | what it reads (`answer.read`) | its reference and key |
|---|---|---|---|
| `drop` | the part starts still, its bottom h0 above the concrete floor, and falls (nothing holds it: a part with no load starts still) | `bounce.rebound_mm`: the top of the first rebound (a parabola through the three frames round it), after a real impact (falling turned to rising within a frame's travel of the floor). Also `bounce.drop_mm`, `ratio`, `speedIn_m_s`, `speedOut_m_s`, `tilt_deg` | `drop-rubber-ball.json`: 67 mm solid rubber ball from 2540 mm; h1 = e^2 h0 = 1409.8 mm, e 0.745 (ITF tennis-ball rebound band, touch.mjs concrete\|rubber) |
| `roll` | a ball (or a cylinder, see the trap) starts still on a ramp board laid at `ramp.angle` with its low end on the floor at `ramp.foot`; rolls toward +x | `roll.time_s`: from rest to `mark` mm down the board (interpolated to the substep). Also `roll.slip_share` (\|v - w r\| / v at the mark: 0 rolls, 1 slides), `speed_m_s`, `offBoard` | `roll-rubber-ball.json`: 15 deg, 1000 mm; a = (5/7) g sin(theta), t = 1.0501 s |
| `sway` | a `beam` part let into a `root` bench block (its -x end on the block's +x face: a clamped end, the beam's own weld half a piece long) stands in steady wind from the wind bench (`wind.mjs` windOn, steady, along `wind.dir`) pushing every piece every substep | `sway.tip_mm`: the tip's mean sideways place after `settle`; `sway.freq_Hz`: from the up-crossings of that mean. Also `cycles`, `U_m_s`, `dragPerM_N` | `sway-pine-strip.json`: 1000 x 40 x 10 mm pine, Beaufort 8 on its 40 mm face; w L^4 / 8EI = 14.899 mm, f1 = 7.4975 Hz |
| `float` | the part is let go level, at rest, with its bottom ON the still water of a tank (`tank.level` above the floor, `tank.inside`); the water pushes each of 8 x 8 columns by rho g x its wet length (Archimedes, with its moment) and drags its wet bottom (0.5 rho Cd A \|v\| v, flat plate) | `float.draft_mm`: the mean depth of its bottom below the surface after `settle`, once it has come to rest (bob under 2 mm and under a tenth of the draft) with its top dry. Also `tilt_deg`, `swing_mm`, `inTank` | `float-pine-block.json`: 200 x 50 x 200 mm pine; d = (571 / 998.2) x 50 = 28.601 mm |

Fields: `drop` { part, until }. `roll` { part, ramp: { material, angle {deg}, foot {mm: [x, z]}, length {mm}, width {mm} }, start {mm} (how far
up the board it starts; the part's `at` must be where it touches there: the loader says the place if not), mark {mm}, until }. `sway` { part,
root, wind: { beaufort {count} | mark, dir ("+z" etc., not y), terrain, Cd? }, settle {s}, until }. `float` { part, tank: { water: "clean",
level {mm}, inside {mm: [x, z]} }, settle {s}, until }. `answer` is { read, key {unit, is, src}, tolerance {share}, checks? (as above),
independent, notIndependent }.

Round parts (until recipe.mjs has them): `"shape": "ball"`, `"size"` {mm: [d, d, d]} (the engine's sphere, made with `rolls: true`), and
`"shape": "cylinder"`, `"size"` {mm: [d, length]}, `"axis"` "x"|"z" (the engine's disc). They are taken out of what recipe.mjs loads and
built by the test kind as the recipe's own parts (declared by name). A recipe with round parts must keep one part recipe.mjs builds (a stand,
a stop block).

The rig and the audit: a ramp's face, the fan, the water, a root block's grip are real pieces built by the kind. `kindAudit` takes
recipe.mjs's own `audit()` and accepts only what the kind DECLARED: each outside item by name (`rig: ...`), each outside force by the body it
pushed and the largest force the kind logged; energy is judged by the kind's own ledger, which adds the rig's work (force x speed, every
substep), at recipe.mjs's tolerance (1 J + 5% of the work). Everything else in the clean rule is kept as it is. The result says
`libraryClean` (recipe.mjs's verdict, which counts the rig as outside) and `clean` (with the rig declared), and `notClean` lists why.

Traps (each one cost a run):
- A FLAT BOX DROPPED ON ITS FACE comes off the floor spinning: the engine solves the bounce corner by corner (a 100 x 50 x 100 mm rubber
  block from 2540 mm spun at 46 rad/s and rose 462 mm, not 1410). Drop a ball. (Gap logged.)
- A ROLLING BALL needs `rolls: true` (rigid.mjs `_rollSpheres`, the builder): before it, its touch was found once a frame and its grip
  anchored there for the whole frame, so the ball was held back by a point that had already rolled up off the board: 5.9% slow at 30 Hz
  frames, 1.3% fast at 240. Now the contact follows the lowest point every substep and frame rate does not matter (0.000% spread).
- A CYLINDER does not roll honestly yet: the engine's disc rocks between its two rim edges on a tilted plane and wanders off the line
  (18% slow at 2,400 Hz, with free energy at 9,600). The kind accepts one; no reference uses one. (Gap logged.)
- A CANTILEVER of welded pieces is soft at coarse steps (the welds' give): the sway strip reads 398 mm at 600 Hz, 18.0 at 4,800, 14.84 at
  9,600, 14.82 at 19,200 (key 14.90). Its minimum is 19,200 Hz.
- A cube does not float level (a 0.57 cube floats on an edge): use a flat block, or read the tilt.
- Watch `c.r`, `c.off` in a kind: the run object and the engine's own slot names; a kind's custom joint must not use `off`.

Round 2 (the checker fooled all four; each hole closed in testkinds-dynamics.mjs):
- **Event reads only.** Each kind lists the reads that are events (`drop`: `bounce.rebound_mm`, `bounce.ratio`; `roll`: `roll.time_s`;
  `sway`: `sway.tip_mm`, `sway.freq_Hz`; `float`: `float.draft_mm`). Any other `answer.read` (the drop height the recipe wrote, the
  ball's mass) is refused before the run.
- **What the part may touch** (a meter on every substep's contacts, a push over 0.1 mN): `drop` the floor only, `roll` the ramp face
  only, `sway` nothing (held only by its root weld), `float` nothing but water. Anything else fails the event (a stop at the tip, a
  hidden shelf under steel).
- **A roll is a roll**: slip at the mark under 2% is part of the event, not an optional check.
- **sway at its own mode**: the kind works out f1 from the beam's material and section and the sway must cross within 15% of it.
- **Tolerance cap** `TOL_CAP` from recipe.mjs (5%), on the answer and every check; **sink** (`SINK_OK_MM`) on every free body every
  frame (benches, the ground, the rig's faces), as in runTest.

## Shelf gaps filled (the builder, shelf-gaps team "Stocked Drawers", Dec 2 2026)
Every number below is in the shelf files with its label and source; the recipe only names it.

### New BREAK rows (`stock/breaking.mjs`), and which reading each test kind uses
| row | what it is | `break` reads | `bend` reads | `pull` (beam) reads |
|---|---|---|---|---|
| `oak` | northern red oak, 12% moisture, Wood Handbook FPL-GTR-190 (2010) table 5-3a (RE-READ in the PDF): E 12.5 GPa, MOR 99 MPa, shear 12.3 MPa, crushing 46.6 MPa, tension across 5.5 MPa; G = 0.089 E (table 5-1) | `ft` = MOR (the peak when a weld snaps in tension) | `E` (apparent, as pine) | `ft` (MOR stands in for tension along the grain: a lower bound, as pine) |
| `concrete` | E and fc from `materials.mjs`; `ft` = `fs` = ACI 318 modulus of rupture 0.62 sqrt(fc') = 2.82 MPa; G = E/2.4 (nu 0.2, RECALLED); `kind: 'brittle'`, `apparentE: false` (true E, shear stiffness on) | `ft` (modulus of rupture) | `E` | `ft` |

- A rope is a `beam` with `"grade": "13mm"` (only the table's diameters; no 12 mm). Its box must be SQUARE with the area of the circle (side = d sqrt(pi)/2), within 1%, and its load must be a `pull` on it, or the loader refuses it. `ropeBreakN('hemp rope', d)` gives the break load in N (throws for a diameter not in the table, no interpolation).
- `breakOf('hemp rope')` with no grade lists the graded rows. beamRigid now takes a row's own `density` and `shearStiff` / `apparentE`.

### `screw` joint kind (`fasteners.screwRigid`)
| kind | fields | what it is in the engine | breaks how |
|---|---|---|---|
| `screw` | `size` (only `"#8 wood screw"`: the one with a sourced root diameter, `LATERAL.screwRoot`), `between` [head piece, holding piece], `at`, `driven` (as a nail) | the nail's rigid joint fed with SCREW numbers: grip `gripOf('screw', G, d, thread, endGrain)` = Wood Handbook 111.8 G^2 D L over the THREADED depth only (`SCREW_THREAD`, 2/3 of the screw, ASME B18.6.1); sideways at the EC5 (8.6) Johansen timber-to-timber load with d_ef = 1.1 x root, rope effect 100%, x 1/3 in end grain; combined by EC5 (8.28) (squares) | the THREADS STRIP: past its grip it is out at once (no slide-out); sideways past the lateral load it slips |

- Both pieces must be wood with a `GLUE_RATIOS` row (pine, oak). Room (EC5 table 8.2, for wood up to 420 kg/m3): 15 d from an end along the grain, 7 d from an edge; two screws in one piece 10 d apart along the grain or 5 d across. A screw too near is refused.
- (Round 2, Dec 3) The grip is the Wood Handbook's OWN eq 8-10a, p = 108.25 G^2 D L (FPL-GTR-190 p 8-10, read in the PDF; end grain 75%, same page). gripOf('screw')'s 111.8 is FITTED (Engineering ToolBox x the nail ratio) and stays only for the hinges, whose keys were written on it (GAP).
- (Round 2) The two pieces must TOUCH at the screw: their faces along `driven` meet within SINK_OK_MM (0.5 mm) and `at` lies on that face, else refused (the checker's 60 mm air gap). The screw's whole threaded part (2/3 of its length, ASME B18.6.1) must lie in the holding piece (Handbook: L is the penetration of the threaded part), else refused. (Round 3) Its tip may not come out of the holding piece's far face (the Handbook's equation is for an embedded screw): refused, naming the fix (a shorter screw or a thicker block).
- Reference `lib/recipes/screw-pull.json`: a #8 x 50 mm screw through a 16 mm pine board into a pine block, pulled straight out: key 3941.8 N (108.25 x 0.51^2 x 4.2 x 33.33).

### Glue between two different woods
`glueLine(glue, woodA, woodB)`: the line lets go in the WEAKER wood (Wood Handbook ch. 10: a bonded joint is a chain, the weakest link fails). fs and ft = the least of the glue and both woods; E and G from the softer wood; `failsIn` names it. Reference `lib/recipes/glue-oak-pine.json`: pine to oak lap, 1000 mm2, key = pine's shear 9.6 MPa x area = 9600 N.

### Threads (`sewing.mjs`)
- Names: `"T-24"` and `"T-24 core-spun"` both mean `T-24 core-spun polyester/cotton` (`THREAD_NAMES`, `threadOf(name)`).
- 100% cotton: `cotton tex 40 (soft)` 1.8 lb and `cotton tex 40 (mercerized)` 2.6 lb, A-A-52094 (US Commercial Item Description, Thread, Cotton) tables I / II minimum breaking strength. Seam strength per cm scales the sourced T-24 seam by thread strength (`seamPerCm` = A&E's rule SPI x lb x 1.5 per inch). Reference `lib/recipes/stitch-cotton-thread.json`: key 240.2 N.

### Steel bolts as bench joins (`benchcheck.mjs BOLTS`, `boltJoint`)
A bench part in a `group` may say `"joinedBy": {"kind": "bolt", "size": "M3".."M12", "count": n, "t1": mm (its own thickness at the bolt), "t2": mm (thread engaged in the mate, >= 1 d), "is", "why"}`. Both parts steel. Class 8.8 (ISO 898-1:2013: fub 800 MPa, proof load Fp table 5). Shear per bolt 0.6 fub As, bearing k1 ab fu d t (EN 1993-1-8 table 3.4, A36 plate fu 400 MPa, at the minimum distances), axial n Fp; combined Fv/FvRd + Ft/(1.4 FtRd) <= 1. The loader counts how many fit (edges 1.2 d0, pitch 2.2 d0 along / 2.4 d0 across, table 3.3; d0 = ISO 273 medium, RECALLED) and refuses more. A 4 mm strip fits none; a 10 mm bar fits M3s. (Round 2) REFUSED at load: a joinedBy field the shelf does not read, a `class` other than 8.8, a mate thinner than 1 d of thread, and more bolts than fit in the CONTACT PATCH (the overlap of the member and its mate), not the member's own footprint.
- The bench meter reads a bolted group's join by `J.combine` (shear and pull together) instead of the tip/lift/slide rules: a bolted knife may rock on its corner; it may not tear its bolts.
- References: `test-kinds/lift-steel-lever-bolted.json` (a 10 mm knife bar, 2 x M3), `lib/recipes/hemp-rope-pull.json` (the jaw's back plate, 4 x M6, to the table).

## Shelf gaps filled (the builder, shelf-gaps team, Dec 2-3 2026)
Code: `stock/testkinds-machines.mjs` (registered by `loadTestKinds()`, one line under the dynamics one). It must not import recipe.mjs.
References in `the studio's notes (not shipped)`, each keyed BEFORE its first run, each `VERDICT: PASS` on the full sweep.

| kind | what it does (the real pieces) | what it reads | its reference and key |
|---|---|---|---|
| `rate` | a coil spring of shelf wire (`music wire`: E, G, tauAllow, density, sourced) stands on a bench `base` (the lower platen); a free `top` platen rests on its last turn; a crosshead on the floor presses the top down at `speed` | `rate` N/mm: the least-squares line through every substep's (push, platen travel) between `from` and `to` N (k = 1/slope) | `rate-music-wire-spring.json`: 1.6 mm wire, D 16, 6 turns, pitch 5; k = G d^4/(8 D^3 n) = 2.643 N/mm; reads 2.6212 (-0.83%: the pitch angle and wire shear the formula leaves out, as its `how` says), 0.000% spread |
| `windlass` | a `drum` and a `wheel` (rods/discs on one axle line along z, glued) turn on two shaft stubs into two bench posts the kind builds; a rope wound on the drum lifts the `weight`; a rope wound the other way on the wheel goes down to a pull ring the crosshead draws | `windlass` N: the hauling rope's tension when the weight has risen `rise` (mean of 20 ms; the crosshead + the ring's weight must agree within 2%) | `windlass-pine-wheel-and-axle.json`: drum 60, wheel 400, 13 mm hemp, 4.02 kg steel; F = W (rd)/(rw) = 6.9692 N; reads 6.9692, 0.14% spread |
| `tackle` | sheaves (named, each `on` a part at a local centre, radius `r`, pin `pin`) on the weight and on an overhead bench; ONE rope from a `dead` end through the `reeve` list, the hauling end straight down to the pull ring | `tackle` N: as windlass. Also `fallsOnTheWeight` (counted from the reeving, not typed) | `tackle-four-fall.json`: 4 falls, 7.54 kg steel; F = W/4 = 18.482 N; reads +0.04%, spread 0.002% (round 2: the block's sheave pins 40 mm above its middle) |

Fields: `rate` { base, top, coil: { material, d {mm}, D {mm} mean, n {count} active turns, pitch {mm}, perTurn {count} >= 12 }, speed, start,
cell {N/mm}, until, from {N}, to {N} }. `windlass` { drum, wheel, turns? [parts on the axle], weight, loadSide "-x"|"+x", rope: { material,
d {mm} }, ringY {mm}, shaft {mm}, speed, start, cell, until, rise {mm} }. `tackle` { weight, sheaves [{ name, on, at {mm local}, r {mm},
pin {mm} }], dead { on, at }, reeve [names], haulSide, rope, ringY, speed, start, cell, until, rise }.

The pieces (exported, any kind may use them):
- `rope(R, nodes, o)`: one inextensible rope, taut only, through tied ends `{ body, at }`, sheaves `{ body, sheave: { at, r, pin } }` and drums
  `{ body, drum: { at, r, side } }` (a drum only at an end: it winds). Each run between two round things is their common tangent (signed
  radii: the side the rope passes), so the rope's length is the straight runs plus the arcs; one tension everywhere (no sheave friction).
  It breaks at the sourced FAO load (`ropeBreakN`) or when a sheave pin shears (EC3 pinShear, double shear). Its points come from
  `localOf(body, offset)`: a rod or disc is a TURNED body, an offset written in world terms must be turned into the body's own.
- `bearings(R, mounts, { shaft })`: ball joints on the axle line, each pushing back on its bench post; a stub shears past EC3 0.6 fu A.
  FRICTIONLESS.
- `coilWire(spec)` + `coilFlex(W, p)` + `coil(R, base, top, W, name, at, carry)`: the coil as N straight wire pieces welded end to end, each
  weld with rigid.weld's own formulas (L/EA, L/kGA, L/GJ, L/EI; a square face with the round wire's J), condensed to one 6 x 6 flexibility at
  point `at` on the upper body, solved as one compliant joint (XPBD, full matrix). Massless wire (quasi-static). `carry` = the wrench it
  holds at step 0 (the platen's weight): it starts squeezed by exactly its own give under it, so the platen starts at rest. The worst wire
  shear (16T/(pi d^3) + 4V/(3A)) is read every substep; past `tauAllow` the coil lets go (takes a set).

Refusals added (each one names the fix):
- A material named after a FORM (`playdough`, `solid`, `fabric`, `wire`) is refused by recipe.mjs and by the dynamics loader, listing the
  shelf materials of that form (a clay ball is `"material": "modelling clay"`).
- `tilt`-table kinds: the `on` part must start RESTING on the table (its bottom within 0.5 mm of the table top, wholly on it); the message
  gives the right centre y. (inclined-plane.2.B had the block 180 mm in the air: it fell, sank 13 mm into the board between two frames' contact
  searches, was thrown out at 29 m/s and spun the table: the "wobble".)
- `rate`: the platens on one axis, each wider than D + 2d, the top's bottom exactly on the last turn (it says where), pitch > 1.05 d.
- `windlass` / `tackle`: the weight's centre under the load rope (it says the x), the ring well below the wheel.

Weigh takes dough and cloth: `weigh-clay-ball.json` (50 mm modelling clay ball, rho 1500 inside the sourced 1.4-1.76 g/cm3 band of real
modelling clays: key = rho x pi d^3/6 = 98.175 g, PASS 0.000%); cloth already weighed (cotton.2.A / 2.B, gsm x area).

Traps (each one cost a run):
- A COIL OF WELDED LIGHT PIECES does not converge: 72 pieces of 0.066 g under a 75 g platen sagged 30 mm (24 passes) and 8 mm (1000) where
  the wire allows 0.28 mm. Condense it (above).
- The coil's flexibility must be taken at the platen's AXIS point, not at the wire's end: at the wire's end the push is off the axis and the
  rate reads half (1395 against 2643 N/m).
- A body's START pose is in `body.init`; `body.S` does not exist until the world is finished. Joints built before then use `atStart`.
- Sheave centres in one vertical line: no side to pass; the rope keeps the side of the sheave before.
- HANG THE MOVING BLOCK FROM ABOVE ITS WEIGHT. With the sheave pins at the block's middle it hung neutrally, tipped 18 deg and dragged a
  corner on the floor: the floor carried up to 17 N and the read wandered -1.4..+1.0% (round 1 blamed the rope). The touch watch caught it;
  pins 40 mm up: +0.04%, spread 0.002%.
- (Dec 2) `test-kinds/break-concrete-beam.json` does NOT pass yet: the snap reads its key at every rate, but after it the halves fold and jam, low-strength welds break in a cascade and gain energy (engine: a broken weld's pieces touch again while overlapped). The `concrete` row is sourced and stays; the reference waits for the engine fix (GAPS.md).

- (Round 2, Dec 3) THE TOLERANCE CAP COVERS PULL ANSWERS: `answer.tolerance` and every check's tolerance in a joint or beam recipe go through `capTolerance` (5%, refused over it), as the test kinds always did. `lib/recipes/glue.json` was 10%: now 5% (it reads -3.5..-4.2%).
- Round 2 (the checker, Dec 3): **touch watch** on the machine kinds (`touchWatch` in testkinds-machines.mjs; reads only, every substep,
  any push over 0.1 mN). `windlass` / `tackle`: the weight (and what rides on it) touches nothing from 0.5 mm off its rest until the read;
  the pull ring and the turning parts touch nothing at all (rope and bearings are joints). `rate`: the upper platen touches nothing (the
  coil and the crosshead are not contacts). A wall, prop or ledge fails the event (`readout.touch` names the first push). Probes
  `check-shelf/p/tackle-wall5.json`, `windlass-wall.json`, `rate-props.json` (level props both sides) all fail now.
- Round 2: the tilt-table rule now runs on the LOADED numbers (any unit, any shape) for EVERY free part: each rests on the table or on a
  free part that does (stacked). `p/tilt-metres.json` is refused at load.

### Round 3 (the builder, Dec 3): clay that does not bounce
- **Shelf row** `touch.mjs 'concrete|modelling clay'`: e = 0 (the studio: "modeling clay does not bounce"; clay as the usual e ~ 0 example,
  Wikipedia / Brilliant, found by search, not re-read in full). Friction 0.60 / 0.50 a PICK (GAP). Only modelling clay: the playdough FORM
  also holds rubber and silicone, which bounce.
- **A landing is a landing.** `drop` used to count a hit only when the ball rose again, so a clay ball "never hit the floor"
  (runs/modelling-clay.3.A/B: STUDIO side). Now a landing is the fall stopped by the floor within a frame's travel of it, rising or not.
- **A zero key.** New event read `bounce.rise_mm`: the highest the bottom gets after the landing, until the part has been still on the
  floor for 0.25 s. Its events: it fell and hit the floor; it came to rest on the floor; nothing but the floor touched it; nothing joins it.
  A key of 0 is read against the KIND's scale, never the recipe's: `drop` reads `rise_mm / h0` (`zeroKey`), so the bound is tolerance
  (<= TOL_CAP) x the drop height (1% = e under 0.1). Any other read with a key of 0 is refused and the message names `bounce.rise_mm`
  (e.g. modelling-clay.3.A's `bounce.rebound_mm` = 0). A rubber ball keyed 0 reads 553 mm (55%) and does not come to rest: FAIL; a pillar
  under the ball fails the touch watch.
- Reference `test-kinds/drop-modelling-clay.json`: 50 mm clay ball from 1000 mm, key rise 0 mm (tolerance 0.01 of h0), PASS, 0 mm at every
  rate and step. NOT independent (the engine uses the row's e = 0). The run's spread line prints "NaN% of the key" for a zero key
  (bin/recipe.mjs divides by the key; cosmetic, the verdict is right).
- NOT YET: the squash (a permanent flat spot) and cold-clay cracking: see SHELF-B.md Round 3 and GAPS.
- Round 4: `drop` needs an exact `<ball material>|<floor material>` row in touch.mjs carrying `bounce` (where its e comes from:
  `bounceRow`), whatever the key; a fallback e (pair()'s geometric-mean filler, most rows carry e 0 as friction filler) is refused at
  load as a STUDIO GAP. Rows with a bounce today: concrete|rubber, concrete|modelling clay. Adding one: a sourced restitution, labelled.

## Real clay test kinds: clay-press, clay-crack, clay-drop (clay team "Keeps The Dent", the builder, Dec 3 2026)
The squash and the crack the line above says NOT YET. `stock/testkinds-clay.mjs`, loaded by `loadTestKinds()` (one line in recipe.mjs).
These step REAL MPM clay (`stock/mpm.mjs`), not the rigid world: each kind has its own runner and needs `--pull`.
- **The clay part.** A part with `"form"` playdough (a shelf material such as `"modelling clay"`) and a `"clay"` block:
  `{ "row": "plasticine" | "plasticine (cold)" (mpm.mjs CLAY), "grid": { "mm": .. }, "slab": true? }`. The row's density must equal the
  material's. `"slab": true` = one grid cell thick, no motion along z (plane strain). `loadRecipe` REFUSES a clay part in a rigid build.
- **`test.floor`**: `{ "grip": "slip" | "stick", "why": ".." }`: the clay's floor is never the old sticky frame unless the recipe says so.
- **clay-press / clay-crack**: `"platen": { speed, to (the gap), hold, lift, grip }`, `"until"`. A slab between a hard platen and a hard
  board (both tools with the same contact). Reads: `press.p_kPa` (push / the slab's narrowest section, while it flows),
  `press.pMeanSection_kPa`, `press.kept_share` (the squash kept after lift), `press.recovery_mm`, `crack.height_share` (gap / start at the
  first crack), `crack.share`, `crack.where_mm`, `crack.along_mm`, `crack.first_s`. Zero key: `crack.share` (against all the clay).
- **clay-drop**: a `"ball"` part; it starts just above the floor at sqrt(2 g h0) (the fall is not stepped), a quarter ball stepped with two
  mirror planes. Reads: `bounce.rise_mm` (centre of mass, after its lowest point; zero key against h0), `squash.flat_mm`,
  `squash.plastic_share` / `elastic_share` / `moving_share` / `lost_share`, `squash.bandLow_mm` (c = 3) / `bandHigh_mm` (c = 1).
- **Audit**: energy never gained (<= 5% of the tool's work + 5% of the start's KE), no sinking through the floor, no lost points.
- **The sweep is inert for clay**: the MPM step is the clay's own CFL step (~3.3 us at dx 1.25 mm), far under any substep.
- **Traps** (CLAY-A.md, Findings): a tool's contact skin that holds a full cell makes a slick plate sticky (the skin now fades over one
  cell); a face lying ON a grid node row holds that row in full (the press board is a tool, the grid floor sits 3.37 cells lower); a slick
  squash picks one face to slide (read the narrowest section, not V / gap); E = 1 MPa is rubber (kept 0.64): the rows use 5 MPa (GAP).
- References: `test-kinds/press-clay-slab.json`, `crack-cold-clay-slab.json`, `crack-none-warm-clay.json`, `drop-squash-clay.json`.

### Step 3.7 (clay team "Keeps The Dent", the builder, Dec 3): shaping clay by words
- **`stock/shaping.mjs`**: `shape(text, { size, dx, clay, floor, skin })` takes a ball of A's MPM clay and a short list of everyday
  phrases, comma or full stop between them ("roll it flat, press a thumb dent in the top, pinch the edge, score two lines with the
  chopstick, lift a crumb with the tweezers"). `parse(text)` finds each phrase's motion (longest phrase first, then earliest), the tool
  (a "with the X" overrides), a place (top, edge...), a count ("two lines") and "flat". No per-shape code: a new shape is a new sentence.
- **Tools are bodies** (`TOOLS`, sizes sourced): fingertip, thumb pad, palm, hard maple rolling pin (2 in x 15 in), chopsticks (230 mm,
  1.8 mm tips), tweezers (Edmund #13908: 2.45 N at the tips), wire, knife, stamp. Each word drives its tool to a set TRAVEL on A's
  settled path (`sim.settle({tool, to})`), takes it away, lets the clay spring back, and reads it. A set FORCE on soft clay crept and
  rang in pseudo-time (a 20 N thumb sank 8 mm unsettled), a set travel settles clean, so travel it is and the force is read.
- **The bark** (`BARK`): every word has its formula, named source and a hand control worked before any run; `CLAY-B.md` has the
  tie-out table. Words with no MPM run (smooth, twist, grip, pluck, place, stretch/bend/cut on a lump) say why (`CLOSED`).
- **Test kind `clay-words`** (`stock/testkinds-shaping.mjs`, loaded by `loadTestKinds`): `"test": { "kind": "clay-words", "part": <a
  ball of "modelling clay" with a "clay" block>, "say": "<the words>", "floor": { "grip", "why" } }`. Reads: `roll.thicknessShare`,
  `roll.length_mm`, `press.dentKept_mm`, `pinch.wall_mm`, `pinch.cracked`, `score.grooveMin_mm`, `grip.lifted`, `end.*`. Checks take
  `atLeast` / `atMost` or `"equals": true | false`. Events: every tool reached its travel; no point left the grid.
- **The sweep on clay words is inert and says so**: the settled path has no time step, so the kind runs once per process and every sweep
  point carries `step.same`. The grid is what moves the answers; the grid check is listed in `untested` when it is too heavy to run.
- Reference: the studio's notes (not shipped) (keys by hand in the studio's notes (not shipped)).
- GAPs: twist (no turning tool), join (no adhesion), paint; finger pads are rigid; clay|wood, clay|steel friction; tips below the grid.
- Status Dec 3, 13:25: `words-shape-clay.json` FAILS, plainly: rolling a 3D ball flat on a 2.5 mm grid cracks a fifth of it (A's warm
  crackStrain 1.0 is a GUESS), loose cracked points spoil the bounds-based reads, and the settles run out of steps (GAP logged). The dent
  and the tweezers pass. The tools themselves tie out on slabs (CLAY-B.md): shapes match (pinch wall at the gap, roll at gap + springback,
  volume kept); forces read 16-56% low with the skin (named per word there).
- Round 2 (Dec 3, checker Hard Poke B1-B7): `parse` matches WHOLE words ("putty" is not "put"); a tool or place the sentence names is used
  ("press a dent with the palm" presses with the palm, "in the side" dents the side, "flatten it with a pin" rolls) or the step is
  REFUSED with why (`SPEC`); a recipe whose words are refused will not run. The tweezers are NOT a body: grip / pluck / place are closed
  form, touch no clay and read no lift (`grip.lifted` is null: the friction is a GAP). The wire and the knife are not wired. Each motion
  runs on the path its jump-vs-full comparison earned (`PATHS`; `scratch-cb/jf.jsonl`). Reads skip cracked (loose) points.
  Small reference: `test-kinds/words-dent-score-clay.json` (30 mm ball, "press a thumb dent in the top, score a line with the chopstick").
- **Round 2 (Hard Poke's check, Dec 3 afternoon):** the press also reads its SHAPE (`shape.rows_mm`, `shape.rectangle_mm`,
  `shape.spread_share`): not keyed, the MPM squash is a trapezoid/hourglass, not the textbook rectangle (GAP). A cracked point is rubble
  (no-tension split, no flow); the ledger counts `energy().fracture` once per crack and no longer gains energy after cracking (it loses
  some: the rubble). `sim.settle()` is good for the end HEIGHT and the plastic work only; its result says so (`goodFor`, `forceNotForKeys`).
  clay-drop's "it landed" is a real event now. The clay step sweep is inert: the half-CFL-step check lives in CLAY-A.md (+1.01% vs -1.06%).
- **Round 2b (Dec 3 evening):** CLAY row `'plasticine (hardening)'` (sigma = 135.6 (eps_p + 0.02)^0.25 kPa, K n from Khanaki 2025 by search excerpt, paper not read: GAP), per-point plastic strain `sim.plasticStrain(p)`; reference `test-kinds/press-clay-slab-hardening.json` (key 109.36 kPa, shape atMost 0.05): p -4.76%, shape 0.063 FAIL. Old rows bit-identical.
- **Round 5 (Dec 4): CONTACT ON THE POINTS** (coordinator decision, JOB-CLAY.md). With a skin set, mpm.mjs also stops each point's speed INTO a tool face in grid -> particle (phi = tool distance to the next centre - dx/4; v -= rel n when phi < 0 and rel < 0; never along, never pull, never sets x). The push joins the same tool's force/work (`t.forcePoints` is its part), the removed 1/2 m rel^2 is `energy().contact` (dissipation), `t.deepest` the most any point got inside. Stomakhin et al. 2013 (MPM snow), RECALLED. Overlap closed (no point past a face); plain press -1.37%; the hardening press still -5.26% (the clay's strain record is ~10% short: open). Trap: face rows crack first. Kind reads: press.pPoints_kPa, shape.innerSpread_share, reads.contact; optional platen.liftSpeed.
- **Round 4 (Dec 3 night): THE PAD IS OUT.** It did not close the overlap (12.85 mm on a 12 mm gap with pad 0 or dx/4, 12.72 with dx/2) and it nearly tripled warm face cracks; mpm.mjs is back to the round 2 contact (plus comments). The clay sitting ~dx/3 past each tool face is a GAP (gaps.py). (b), h0 from the points, stays.
- **Round 3 (Dec 3 night): the tool pad and the clay's own height.** (pad part superseded by round 4) (a) With a skin set, every tool holds grid nodes in full up to `pad` = dx/4 outside its face, then fades over the skin (`sim.pad`, `o.pad`; no skin = no pad = the old path, bit-identical). Clay points sat ~dx/4 into each face (overlap probe, CLAY-A.md 2c, confirmed by Hard Poke). Trap: a round tool now acts dx/4 bigger in radius, a tip under dx/2 acts dx/2 wide: key dents against r + dx/4. (b) clay-press / clay-crack take h0 from the clay's points (fill's half-cell lattice makes a 16 mm slab 16.25 mm of clay at dx 1.25 and 2.5); an off-lattice size prints a warning and `reads.press.sizeNote`; the shape rectangle is V / the clay's height / dx; the read window stays in recipe gaps. Hardening press re-keyed (KEY CORRECTION 2, written before the run) 111.35 kPa: reads 108.06 (-2.96%) PASS, shape 0.0467 PASS. Rubble after a crack loses 37-49% of the work unpaid and sprays: a GAP (gaps.py).

## Hang a dead weight on a rope: the `hang` test kind (recipe library 3.9, hang team "The Missing 400 Millimetres", the builder, Dec 4 2026)
Code: `stock/testkinds-hang.mjs` (registered when recipe.mjs is imported; see below). Reference: the studio's notes (not shipped). Notes:
the studio's notes (not shipped). The parked hemp-rope brief's other half: "the 1 kg hang (stretch = F L / E A)".
- **A part that hangs:** a `"beam"` part may say `"along": "y"`: its pieces are stacked up y (piece 0 at the bottom), `size` is
  [across x, LENGTH, across z] (a rope: the two sides equal, the square of its circle's area, as along x). Only a kind with `hangs: true`
  (today: `hang`) may build one; everywhere else a beam is along x, unchanged (breaking.mjs `beamRigid(R, {..., along: 'y'})`; the
  along-x path runs the old expressions). A rope under `hang` needs no pull.
- **The ties** (`tie(R, a, b, {la, lb, loop, limit})`, exported): a rope end tied round a hook: a link that only PULLS, back to its loop
  length; slack when shorter, swings sideways. It must have a limit (refused without one) and breaks past it:
  `"tie": "bowline"` on a rope = `KNOTS.bowline.share` (0.62, SOURCED: Simon, Dekys, Palcek, Acta Phys. Pol. A 138 (2020) 404, CC BY 4.0; nylon kernmantle, not hemp) `x ropeBreakN`; no splice yet (no free open table: a GAP), `"tie": "shackle", "pin": {mm}`
  on anything else = pin double shear (fasteners.mjs pinShear, A36). The top tie hangs the top piece's CENTRE from a hook on the `from`
  bench part's bottom face straight above (the rope's top face at least 1 mm under it); the bottom tie holds the bottom piece's centre to
  the weight's top-face centre (weight centred under the rope within 0.5 mm, 1 mm clear), its loop = that gap + `bottom.slack` (> 0).
- **THE GAUGE IS CENTRE TO CENTRE:** the rope that stretches is from the top piece's centre to the bottom piece's centre, (n - 1) pieces
  (the welds stand for the rope between piece centres; the half piece beyond each tie is the knot). 12 pieces of 100 mm = 1100 mm. Key
  F L / E A with that L. The readout prints `gaugeAtStart_mm` (measured).
- **The jack:** the kind adds a bench part `jack base` (steel, standing on world.floor, top `jack.stroke` under the weight) and a screw
  jack's ram under the weight (rigid.press, push only, `jack.cell` stiffness, preset by m g / k so the weight starts at rest on it). From
  `start` it lowers `jack.travel` (> the slack) at `jack.speed`, then stops. Its work (negative: it lets the weight down) goes into the
  energy ledger. Its push reacts on the world (the base is not metered: said in constraints).
- **The read (an EVENT, off the bodies):** stretch = the weight's height at `start` minus its mean height over the last `window` s, minus
  the bottom tie's slack at `start` (its loop minus the measured gap). `got` is null (fail) unless it is above 0. Readout also has
  `gaugeStretch_mm` (the rope's own centre-to-centre growth: key it as a check), `drop_mm`, `slackAtStart_mm`, the ties' and jack's
  forces, `swing_mm`, `touches`, `jointsOutside`, `breaks`.
- **The event's clauses (each named in voidedBy):** the run reached the window; the jack carried >= 99% of the weight's m g at the start;
  the bottom tie was slack at the start (it pulled nothing); the jack pushed NOTHING in the window; the bottom tie's mean pull in the
  window is within 1% of the weight's m g (nothing else shares the load: a glue line or a hidden hold would take some); the weight moved
  slower than SETTLE_V in the window; the weight and the rope touched nothing else (touch watch); nothing else joins them to anything
  (jointsOutside, the two ties excepted); no rope weld and no tie broke; the stretch is above 0. Every audit lock still applies (benches
  stand and hold, energy ledger, no unlimited, TOL_CAP).
- Test block: `"test": { "kind": "hang", "rope": <beam part along y>, "from": <bench part above>, "weight": <free part>,
  "top": {"tie"}, "bottom": {"tie", "slack": {mm}}, "jack": {"speed": {mm/s}, "travel": {mm}, "stroke": {mm}, "cell": {N/mm}},
  "start", "until", "window": {s} }`. The window must start after the lowering ends. `world.floor` is required.
- build(ctx) also gets `beams` (every beam part's `{pieces, welds, seg, len, at, along, numbers}`).
- `hang` is registered when recipe.mjs is imported (like the statics), so `loadRecipe` / `saveRecipe` load a hang recipe standalone
  (build-library's saveRecipe does); `loadTestKinds()` skips it. The paid run's `lib/recipes/steel-wire.json` is a hang (steel shackles).
- **A stiff part needs more joint passes:** the welds of a steel rope or bar under a light weight converge slowly, so too few `jointIters` read SOFT. the builder's steel fool (12 pieces, 1 kg, 4800 Hz) read +28% at 96 passes; the paid `steel-wire.json` reads right at 384 and +1.37% soft at 96 (checker Hung Still, HANG-CHECK.md). Give steel 384 or more and sweep it.


## The `bolt` joint: a steel bolt, nut and washers through the members (recipe library 3.10, bolt team "Through, Not Into", the builder: the steel and the words, Dec 4 2026)

**What a recipe writes.** The bolt is FOUR KINDS OF REAL PARTS plus ONE joint that names them:
```
parts: { "name": "bolt", "material": "steel", "shape": "rod", "axis": "y", "size": {"mm": [8, 25, 8], ...} }      the shank: d = the size's d, its length l under the head
       { "name": "bolt head", "material": "steel", "shape": "box", "size": {"mm": [13, 5.3, 13], ...} }          ON the shank's end: at least ISO 4014 s min across, k min high
       { "name": "nut", "material": "steel", "shape": "box", "size": {"mm": [13, 6.8, 13], ...} }               on the THREAD: at least ISO 4032 s min across, m min high
       { "name": "nut washer", "material": "steel", "shape": "box", "size": {"mm": [28, 3, 28], ...} }          at least as wide as the nut / head (timber: EC5 wants more, the builder)
joint: { "kind": "bolt", "name": "...", "rod": "bolt", "head": "bolt head", "nut": "nut", "washers": ["head washer", "nut washer"],
         "between": [members, head side first], "axis": "-y" (head -> nut), "size": "M8", "grade": "8.8",
         "hole": {"mm": 9, "is": ..., "src": ...} (the clearance hole's DIAMETER, more than d; NOT the oversize), "tighten": "by hand, to touch" (words; no preload is modelled) }
```
The shank's box overlaps its nut, its washers and every member in `between` (the hole): the loader allows exactly those pairs, nothing else. The head sits on the shank's end (touching, not overlapping).

**What the steel does** (`boltSteel`, every number a shelf row):
- **Head + shank are one forged piece**: a `rigid.weld` (E steel, area As) whose own check tears it only past As x Rm (ISO 898-1 table 3, Rm 800 MPa for 8.8; M8: 29,280 N).
- **The nut is on the thread**: a `rigid.weld` shank -> nut, stretch stiffness E As / clamp length (the bolt stretches between its bearing faces). Its check reads the TENSION THE BODIES PUT THROUGH IT each substep; past the **proof load Fp** (ISO 898-1:2013 table 5, `benchcheck.mjs BOLTS`: M5 8,230, M6 11,600, M8 21,200, M10 33,700, M12 48,900 N) comes the EVENT: tag `bolt` in the breaks (`event: true`), the run says "past its PROOF LOAD ... stretched for good, spent". The nut does NOT come off there: a real bolt at Fp is spent, not broken, and ISO 898-1's proof test holds it at Fp. A pull on the bolt's own steel (load `on` its rod, head or nut) STOPS its crosshead at the event and holds, as that test does (and stops pulling altogether if anything really breaks). The thread TEARS past As Rm (ISO 898-1 table 3; M8 29,280 N); between Fp and As Rm the bolt stays elastic here (its yield stretch is a GAP). That event is what a pull along the bolt reads (`lib/recipes/bolt-proof.json`). (Round 1 let the nut go at Fp: the freed bolt flew, and at 5,120 substeps a frame the engine's once-a-frame contact list made 265 J out of nothing: the ledger caught it.)
- **Across and bending** at the head and at the nut: shear past 0.6 fub As (EN 1993-1-8 table 3.4), bending past My = 0.3 fu d^2.6 (EN 1995-1-1 (8.30), RECALLED). Nothing about the steel is unlimited.
- **Washers** are free steel parts; the shank passes through them (they never touch it as boxes); they bear by contact.
- **Read-outs** (`end.bolt.<joint name>.`): `tension_N`, `mostTension_N`, `proof`, `proofAt_s`, `proof_N`, `mostShear_N`, `mostBend_Nm`, `out`, `how`.

**What the wood does** (`boltRigid`, the builder, Dec 5; notes the studio's notes (not shipped)):
- **The hole is a clearance hole right through** each board the shank crosses (read off the rod's box overlapping the board; a shank that stops inside a board, or runs out of its side, is refused). `hole` is its DIAMETER in mm, and must be more than d (EC5 10.4.3: at most 1 mm over, RECALLED). The rod and every holed board never touch as boxes (`apartPair`): the hole holds the bolt, not a box contact.
- **Each hole is held at two points** (the board's two faces on the shank's line). Inside the clearance the bolt is free; past it the hole pushes back, but never more than that board's CAP. Push past the cap and the bolt crushes on through the wood: the leftover becomes SLIP along the hole, kept in the board's own frame.
- **The cap is Johansen per shear plane** (EN 1995-1-1 8.6 single shear, modes a-f, `johansenTT`; 8.7 double shear, modes g, h, j, k, `johansenDS`; RECALLED, the form cross-checked in COST FP1402 2017, CC BY 4.0, pp 21-22). Embedment f_h,0 = 0.082 (1 - 0.01 d) rho (8.32) from the board's own density, turned by k90 to the angle between that board's LAST push and its grain, re-read every substep. My = 0.3 fu d^2.6 (8.30). The rope effect adds min(Fax / 4, 25% of the Johansen part), on the bending modes only (c-f, j, k), with Fax = min(washer bearing, proof Fp). A crushing-only mode caps only the board that crushes; a bending mode caps all of them together.
- **Washers** are held on the shank by the same rule (cap: the bolt's shear 0.6 fub As). Each must bear flat on its board's face (within the sink limit); bearing = 3 fc90 x (washer area - hole) (EC5 8.5.2(2), RECALLED; fc90 from `breaking.mjs BREAK`, oak 7.0 MPa, Wood Handbook table 5-3a). A washer pressed past it crushes into the wood: an event.
- **How it lets go**: at 15 mm of slip in any hole (EN 26891's slip limit, `LATERAL.slipOut`) the joint is OUT and says which EC5 mode governed, in words ("EC5 mode h+h: the bolt stayed straight and crushed its way through the middle board's wood; centre slipped 15.2 mm"). The holes keep holding at their caps after that (out is the READ, not a release: round 1 let them go and the loaded centre flew into the crosshead).
- **Read-outs** (`end.boltWood.<joint name>.`): `mode`, `yieldMode`, `holeCaps_N`, `mostPush_N`, `slips_mm`, `washerMost_N`, `out`.
- **Refused**: fewer than 2 or more than 3 boards (GAP), a steel member (steel-to-timber: GAP), a bolt along the grain (GAP), d over 30 mm, a hole not bigger than d, a board with no density or grain, a washer board with no fc90.

**Refused at load** (each is a fool the checker tried or would try): no nut (a bolt with no nut is a peg); no head; a class other than 8.8 (the shelf has no other proof load: a GAP); a size off M5..M12 (both ISO 898-1 table 5 and ISO 4032 table 1 read only there); any steel part that is not steel; a shank not along `axis` or not the size's d; a head or nut under its ISO size; a head not on the shank's end; a nut hanging off the tip; **a nut not wholly on the thread** (thread b from the tip: ISO 4014, M8 22 mm for l <= 125, 28 to 200, 41 over); **air or overlap in the clamp** (head, washers, members, nut must stack along the axis each touching the next within 0.5 mm; members side by side at one span count as one layer).

**Not modelled** (said in every run's constraints): the stretch from Fp up to As x Rm and the neck (the bolt is called spent at Fp: OURS); preload from a torque (hand-tight = touching; EC5 counts none, and timber shrinks it away); the helix (unscrewing, stripping: a class 8 nut is made so the bolt goes first, ISO 898-2, RECALLED); the hex corners (the boxes are the across-flats square).

**A bolt, a peg and a screw are three different things; a recipe cannot swap them:**
| | what holds it along its line | its hole | what lets go |
|---|---|---|---|
| `peg` | friction: the dowel is a little FATTER than a BLIND hole (press fit) | blind, press-fit, in each piece | it slides out past its grip, or its socket crushes / it snaps sideways |
| `screw` | its own thread cut INTO the wood (Wood Handbook grip over the threaded length) | none: it makes its own, ends inside the far piece | its thread strips out of the wood; sideways it bends and slips (EC5) |
| `bolt` | a NUT on the far side: steel threads on steel, the members squeezed between head and nut | a CLEARANCE hole right THROUGH every member (bigger than the bolt; EC5: at most 1 mm over) | along: the bolt itself, at its proof load (ISO 898-1); sideways: the wood crushing under it / the bolt bending (Johansen per shear plane, the builder); the washers crushing into the wood |
A peg cannot stand in for a bolt (steel has no MOR row for a peg, a peg's hole is blind and tight, and nothing holds it from the far side); a screw cannot (a bolt's hole is bigger than it, so its "thread grip" in the wood is zero); a bolt cannot stand in for either (it needs a far side for its nut).

**References**: `lib/recipes/bolt-proof.json` (the steel alone: an M8 8.8 pulled along its axis through a slot in a steel bench; key 21,200 N, ISO 898-1 Fp, by hand before the run); `lib/recipes/bolt-double-shear.json` (the wood: two oak cheeks and an oak centre on one M8 8.8 in double shear, the centre pushed down; key 8,690.7 N, EC5 mode h, by hand before the run).

## The `mortar` joint: a set lime bed bonded to a brick (recipe library 3.14, mortar bond team, Dec 5 2026: joint the builder, rows + words the builder)

**What a recipe writes.** The bed is a REAL PART: a box of `"lime mortar (set)"` (a solid, 1650 kg/m3), as thick as the joint (10 mm is usual), laid against the brick faces. Each face it touches is ONE joint:
```
parts: { "name": "bed L", "material": "lime mortar (set)", "shape": "box", "size": {"mm": [10, 215, 102.5], ...} }
joint: { "kind": "mortar", "name": "bed L | middle", "mortar": "lime mortar", "between": ["middle", "bed L"],
         "at": {"mm": [-32.5, 127.5, 0]}, "normal": "-x", "along": "+y", "face": {"mm": [215, 102.5]}, "stiffLength": {"mm": 5} }
```
A bed between two bricks is TWO joints (one per face), each `stiffLength` half the bed (5 + 5 for a 10 mm bed: the bed's give counted once).

**Expanded units (round 6, Dec 5; THE FUDGE that removes the light body).** A thin light bed squeezed between heavy bricks is a light box
between heavy boxes, and the rigid engine's touch solve does not hold it after the bond lets go: the broken bed lost its friction (0 to 88% of
it) and made energy from nothing (5,857 J at 76,800 Hz in the triplet; MORTAR-CHECK.md c5/c6/c8: it happens with NO mortar joint at all, plain
boxes). The standard way out is Lourenco's simplified micro-model (P.B. Lourenco, Computational strategies for masonry structures, PhD
thesis, TU Delft 1996; RECALLED): no bed body; each brick part is the brick plus HALF the bed on each bonded face; one mortar joint joins brick
to brick at the bed's middle line and carries the whole bed's give (`stiffLength` up to the bed's thickness).
```
joint: { "kind": "mortar", "name": "left bed", "mortar": "lime mortar", "between": ["left brick", "middle brick"], "bed": {"mm": 10, "is": "OURS"},
         "at": {"mm": [-37.5, 127.5, 0]}, "normal": "+x", "along": "+y", "face": {"mm": [215, 102.5]}, "stiffLength": {"mm": 10} }
```
- The bond's numbers still come from the bond row and its SET mortar (fv0, mu, ft; E, G, fc of `"lime mortar (set)"`), exactly as a bed part.
- Once broken, the two bricks touch on `brick|lime mortar (set)` friction (the cracked bed), not brick on brick.
- FUDGE, said: the half-beds weigh as brick (1900 kg/m3, not the set mortar's 1650): the triplet's middle unit is 3.0 N lighter than brick + two
  beds, so its own statics would read +3.0 N (+0.036%); the bed is rigid with the brick except in the joint's own give; no bed body can crush apart.
- Refused: `bed` with one part the set bed (pick one model); expanded units of two different materials (one row cannot speak for both);
  a unit with no bond row for the named mortar; `stiffLength` over the bed's thickness; no `mortar` named (as always).

**What it does.** The bond is `rigid.weld` with the shelf's rows; nothing is assumed about the load:
- **Shear (Coulomb).** It lets go when the shear on the face passes `fv0 + mu sigma_n`. `sigma_n` is the compression the BODIES put through the weld that substep (its own normal force over the bonded area), never a number the recipe states. Squeeze a bed and it holds more; pull it open and the friction part is zero.
- **Tension / flexure.** It lets go when `F/A + M/Z` passes `ft` (a bed is weak pulled: FEMA 356 says old lime work may have none).
- **Crush.** Past the set mortar's own `fc` (2 MPa, RECALLED; a FUDGE on the low side: a thin confined bed takes more).
- **After it lets go** the bed and the brick are two bodies that TOUCH (expanded units: the two bricks, on the bed's pair): the brick slides on the cracked bed at `touch.mjs` brick|lime mortar (set) friction 0.5 (a pick in the cracked interface's mean kinetic 0.4-0.6; static = kinetic). A broken bed never re-welds. That it still carries weight and drags at that friction is UNTESTED (round 7): two engine gaps stand in the way, the blind frame after a mid-frame break (contacts are found once a frame, so a freed piece touches nothing until the next search) and the light-under-heavy kinetic grip (`_pairKinetic` weighs only the light body, so its grip fades with the step); both logged in MORTAR-A.md M7.
- **Stiffness** from the set mortar's E (1.5 GPa) and G over `stiffLength`.

**The rows** (`breaking.mjs MORTAR_BOND['brick|lime mortar']`, every number with `is`, `src`, licence):
| | value | where from |
|---|---|---|
| fv0 (shear bond at zero squeeze) | 0.19 MPa | SOURCED: De Nardi et al., MATEC Web of Conf. 199, 02015 (2018) Table 3, fresh (28 d) NHL5 lime triplets, EN 1052-3 rig; CC BY 4.0 |
| mu (friction while bonded) | 0.29 | SOURCED: same row (SD 0.14, from two squeezes only: the weakest number here) |
| ft (tension / flexural bond) | 0.09 MPa | SOURCED: FEMA 356 (2000) Table 7-1 "fair" 10 psi x 1.3 (Table 7-2) to expected; public domain |
| residual friction (broken) | 0.5 | `touch.mjs`: a PICK in the mean kinetic friction 0.4-0.6 of cracked brick / lime-CEMENT interfaces, abstract of Esposito et al., Materials and Structures 59:201 (2026), CC BY. Their 0.69 is the BONDED Coulomb coefficient (material table, beside fv0 0.20), not the sliding friction (round 6 fix) |
| set bed E | 1.5 GPa | De Nardi et al. Table 4 (FE inputs 1.3-1.65 GPa) |
**Life is varied (the spread):** FEMA 356 Table 7-1 bed-joint shear poor / fair / good 0.090 / 0.138 / 0.186 MPa (lower bound; x 1.3 expected), tension 0 / 0.069 / 0.138 MPa; De Nardi's beds cured 3 months under water 0.41 MPa. The row is a FRESH lab bed. A 100-year-old wall is FEMA "poor": no tension, about half the shear. To build that, a recipe would need its own row (none today: the rows are one per pair).

**Refused at load:** a bed of WET `"lime mortar"` (playdough: it has not set, there is no bond); a pair with no bond row (`concrete|lime mortar`: no open source, a logged GAP; `cement-lime mortar`: no row); two beds in one joint, or two bricks without `bed` (expanded units name the bed's thickness); faces not touching (glue's check); `stiffLength` over half the bed (two-joint) or over the whole bed (expanded); with expanded units, a `bed` whose half is more than either unit along the bed's normal (each unit carries half the bed). A `bed` outside about 3-25 mm loads, and the run SAYS so.

**THE FUDGE (said plainly).** One weld per face stands for the whole bond line: no mortar mesh, no crack running along the face from one end, no dilatancy (a sheared bed does not push the bricks apart), no softening (the bond drops from fv0 + mu sigma to friction in one substep, where a real bed softens over a few tenths of a mm), no curing in time (`set` is a switch, not a month), no water (wetting the bricks before laying matters a lot in life: De Nardi wetted theirs 200 s), no brick suction. What it keeps: the peak at the real Coulomb numbers with the squeeze READ, the tension limit, and friction after.

**The honest test: EN 1052-3's TRIPLET** (cited, RECALLED: the standard is paywalled). Three bricks, two beds, the middle brick pushed down, the outer two on supports. `lib/recipes/mortar-triplet.json`: the key is by hand from the row before the run (see MORTAR-A.md).

## A limp rope: `"limp": true` (recipe library 3.13, swing team, the builder, Dec 5 2026)
`stock/breaking.mjs` `beamRigid(R, {..., limp: true})`, `stock/recipe.mjs` beam block. Notes and controls: the studio's notes (not shipped).
- **The word:** `"beam": { "segments": {...}, "along": "y", "grade": "16mm", "limp": true }`. Only a rope row may be limp (anything else
  is refused: a bar holds its bending). `"limp"` must be `true` or absent. Absent = the welded rope exactly as before (bit-identical:
  scratch-sw/a-samepath.sh, 14 recipes, same hash old and new).
- **What it is (a FUDGE, named):** the rope is still its rigid pieces, but each link between two pieces is a BALL JOINT at their faces
  instead of a weld: the three linear rows only, each with the axial give L / (E A) (L = one piece), so the stretch along the rope is
  F L / E A whichever way the rope points (the hang's 1 kg stretch reads the same limp or welded). No twist row, no bending rows: a limp
  rope carries NO moment. The row along the piece's axis PULLS ONLY: pushed end to end, the pieces slide into each other, so the rope
  carries NO compression, ever (even held perfectly straight, where a plain ball chain could stand as an unstable strut).
  WHAT IT LEAVES OUT: a real rope's tiny bending stiffness (its fibres; a laid hemp rope's EI is not on the shelf: zero is the limp
  limit), its twist, and the SHAPE
  of a slack rope (a pushed rope here telescopes through itself instead of snaking: the force is right, none; the picture is not). The
  pieces are rigid, so a bend is a kink at a face: cut finer for a smoother curve (10 links of a catenary sag 0.54% deeper than the
  continuous curve, worked in SWING-A.md K1).
- **Controls (SWING-A.md, keyed before the runs, 16 mm hemp, 9600 Hz):** hung between two points 1.6 m apart, 2 m of limp rope sags
  533.68 mm, still to +-0.14 mm, vs the catenary's 530.88 (+0.53%; S = 2a sinh(D/2a), Wikipedia "Catenary" CC BY-SA; OpenStax Calculus 1
  sec 6.9) and the 10-link chain's 533.73, and pulls the anchors in with 1.135 N vs q a = 1.141; a welded rope on the same path did not
  hang: it swung wildly and broke its knot (not understood: SWING-A.md). Held out from a vice,
  limp hangs straight down (268.0 vs 270 mm), welded droops 0.758 vs q L^4/8EI 0.756 mm. Stood up on a vice, limp falls over, welded stands.
  The 1 kg hang limp is keyed on the same 0.14392 mm (SWING-A.md K0: see there for its run). TRAP: the SAG alone cannot tell a stiff rope from a
  limp one (a weightless elastica with the same slack sags 532.6 mm): read the force at the ends if you need to know.
  TRAP 2: never push a limp rope END-ON fast (an end path that shortens the span from the first instant): its pull-only links let the
  pieces slide into each other and pieces that overlap their non-neighbours jam and break. Swing the end round first, then close in.
- **Reads:** a limp link's stress is |F| / A (its whole pull); it breaks in tension at the row's ft. No shear or crush rule (a rope has
  none of its own). Its velocity pass (the pieces move as one at the joint) acts only while the link is taut, and only on the joint point
  (it turns freely): a pendulum's swing loses nothing to it. Its own friction: the links' RELATIVE turning dies with `LIMP_BEND_TAU`
  (breaking.mjs, 0.1 s, a GUESS: no open number for a fibre rope's damping, GAP logged). Without it a tilted limp rope rang like a
  string forever (the swing proof caught it: "not still at the release"). A rope swinging straight turns all its pieces together, so the
  swing loses nothing to it; a kink or a buzz dies in a few tenths of a second.
- **Joints on a limp rope:** the same as a welded one (the hang kind's ties hold the end pieces' centres; the gauge is centre to centre).

## Time a swing: the `swing` test kind (a pendulum's PERIOD; recipe library 3.13, swing team, the builder, Dec 5 2026)
Code: `stock/testkinds-hang.mjs` (`swing`, beside `hang`; registered with it). Proof: the studio's notes (not shipped)
(a 20 kg steel stand-in child on 2 m of LIMP 16 mm hemp, 20 deg). Notes: the studio's notes (not shipped) (kind, keys, runs), `SWING-A.md` (the limp rope).
- **What hangs:** `"rope"` is a beam part `"along": "y"` (a rope, limp or welded: `"limp": true` is the builder's word) OR a plain free box,
  longest along y (a ROD: a rigid pendulum, e.g. a control). A rope needs a `"weight"` (a free box, centred under the rope within 0.5 mm:
  the rope's line goes through it); a rod may hang alone. Ties as `hang` (`top` / `bottom`: `bowline` on a rope, `shackle` + `pin` on a
  rod); the top tie holds the top piece's CENTRE (a rod: its top face's centre) from a hook on `from`'s bottom face; the bottom tie is TAUT
  at the start (no slack, no jack).
- **THE START POSE (written, not hidden):** the recipe writes everything HANGING PLUMB, and every loader check runs on that. The kind then
  turns the hanging set (rope pieces or rod, the weight, every weld between them: `at`, `n`, `e1`) RIGIDLY about the top hook by
  `release.angle` (deg, above 0 and at most 60) about z, toward +x. No part changes shape or moves against another. Refused if the turned
  set comes within 1 mm of a bench part. `readout.startPose_mm` prints every body's centre in it.
- **THE RELEASE (no push):** a release LINE (a `tie`: pulls only, limited: a knot `release.tie` on the same rope, or a `shackle` + `pin`
  for a rod) runs LEVEL from the swinging body's centre (the weight; a rod: its centre) to the -x face of `release.from` (a bench post on
  the +x side, at least 5 mm clear of the turned body). It holds the swing while the rope takes up its stretch, then at `release.at` (>= 0.1 s)
  it is CUT (its state set to broken: it stops pulling; it never pushed). That is the only thing that starts the swing.
- **STILL AIR (real damping):** every hanging body gets drag 0.5 rho Cd A |v| v against its motion each substep (rigid.mjs `b.ext`, named
  in the kind's `machine.forces`, its work paid into the energy ledger): wind.mjs `RHO_AIR` 1.204, `CD.cube` 1.05 on a box's area seen
  from its motion, `CD.cylinder` 1.2 (RECALLED) on a rope piece's diameter x length x sin(axis, motion). **FUDGE:** one force at each
  body's centre (a long rod's tip is under-dragged). Nothing else damps the swing on purpose: a limp rope's links damp only their RELATIVE turning (`LIMP_BEND_TAU`, above), and the swing checker (Dec 5) showed that takes nothing from a swing (bendTau 0.01 / 0.1 / 1 / 1e9 gave the same 0.0635 deg per swing to 5 places). Keep the release angle to 20-30 deg: at 60 deg the period still reads right (-0.16%) but the ties go slack for a substep and the run does not count.
- **THE STEADYING HAND (FUDGE, before the cut only):** while the line holds, every hanging body feels F = -m v / 0.05 s (a real rope's
  internal friction stills it; the limp rope's ball joints have none: the proof's first run rang at 157 mm/s after 0.5 s). Zero at rest (it
  can hold nothing), energy out only, off from the cut (its last value acts for one substep, on a body at rest). The swing never feels it.
- **The read (an EVENT, off the bodies):** the swinging body's centre crossing the plumb line under the hook going -x, interpolated
  inside the substep; `got` = (crossing N+1 - crossing 1) / N with N = `swings` {count, 2..20}. Fewer crossings = null = FAIL. The run
  stops when they are counted. Readout: `period_s`, `periods_s`, `crossings_s`, `releaseAngle_deg` (read at the cut),
  `pendulumLengthAtRelease_mm` (hook to the hanging set's CM, read), `halfSwingAmplitudes_deg`, `decayPerSwing_deg` / `_share`, the
  ties' least pulls, `outOfPlane_mm`, `startPose_mm`, `touches`, `jointsOutside`, `breaks`.
- **The event's clauses (named in voidedBy):** the release line pulled before the cut; it was cut at `release.at`; everything hanging was
  slower than SETTLE_V the substep before the cut; N full swings counted; the top tie (and the bottom tie) pulled EVERY substep of the
  swings (a rope that went slack is not this pendulum); the last half swing is no bigger than the first (it never gains); the last is at
  least half the first (not stopped dead); touch watch; jointsOutside (the kind's ties excepted); nothing broke.
- **Keying it:** T = 2 pi sqrt(I / (m g d)) about the HOOK, d = hook to the CENTRE OF MASS of everything that hangs (a physical pendulum:
  the rope's pieces count; OpenStax University Physics Vol. 1, 15.4, eq. 15.21; licence as the page states it: CC BY-NC-SA), times the
  arbitrary-amplitude factor 1 / AGM(1, cos(theta0/2)) (Wikipedia "Pendulum (mechanics)", CC BY-SA 4.0; series 1 + th^2/16 + 11 th^4/3072).
  The gauge is the hang's (end pieces' centres); add the rope's static stretch F L / E A to the length (0.08% of T for the proof). Say
  whether you keyed simple or physical (they differ by 0.11% for the proof, by 13% for a bare rod). A key that does not move when L moves
  is the fool: the rod control (`scratch-sw/b-rod-control.json`) and the proof differ by 1.76x.
- Test block: `"test": { "kind": "swing", "rope", "from", "weight"?, "top": {"tie"[, "pin"]}, "bottom"?: {"tie"}, "release": {"angle":
  {deg}, "from": <bench post>, "tie"[, "pin"], "at": {s}}, "swings": {count}, "until": {s} }`, answer key in `s`.

## Nail groups share by slip: the Wood Handbook slip stiffness (recipe library 3.16, nail group team, the builder, Dec 5 2026)
- WHAT CHANGED. A recipe with 2 or more `nail` joints gives every nail an elastic sideways slip stiffness k (fasteners.mjs `nailSlipK`,
  `NAIL_SLIP`): the pieces slip F / k sideways before the nail yields, so a group splits the pull by its nails' slips (statics +
  stiffness), not however the solver picks (the old exact row let one nail of four take 74%). Past the yield load the nail slips
  plastically, as before (the builder's plateau holds the load there).
- THE NUMBER (SOURCED, public domain): USDA Wood Handbook FPL-GTR-190 (2010) ch. 8 eq (8-2) p = K D^1.5, the load per bright common
  nail at 0.38 mm (0.015 in) joint slip, its "approximate proportional limit", table 8-4 K by species group and specific gravity.
  k = p / 0.381 mm (the secant: OURS). 8d in pine (G 0.51): 1203 N/mm. End grain: the same k (Handbook p 8-8: the average proportional
  limit loads are about the same in end and side grain; limited softwood data). A wood whose sg is outside table 8-4's ranges is REFUSED.
  Cross-check only (RECALLED, EN 1995-1-1 table 7.1): Kser = rho^1.5 d^0.8 / 30 = 410 N/mm; a share between EQUAL nails does not depend on k.
- READ-OUTS (`end.nailGroup.*`, any recipe with 2+ nails and an answer load): `atHalf` (the first frame the crosshead reaches half the
  answer load) and `atFirstYield` (the first frame any nail's plastic slip passes 0.001 mm), each { t, load_N, across_N[] (each nail's
  own sideways force, read off its constraint), sumAcross_N, shares[] (of the sum), minShare, maxShare, slips_mm[] } (+ `first`, the
  nail that yielded first). Key them in `answer.checks` with unit `share`.
- FUDGES (named): (1) a recipe with ONE nail keeps the exact (rigid) sideways row: a lone nail's load does not depend on k, only its
  ~1 mm of slip before yield, which no one-nail recipe reads; it keeps those recipes bit-identical. (2) The pieces are rigid, so the
  end nails of a long row do not take the extra share the members' own stretch gives them (Handbook "Multiple-Fastener Joints",
  eq (8-19)); for the proof lap the group factor is Cg 0.996 (0.4%), but a long row of many nails in thin members would be more uneven
  than the studio shows. (3) The load-slip line is straight to the yield load (the Handbook's curve bends over first).
- Screws and hinge screws (which ride the same nailRigid joint) do NOT get k: no sourced slip row for them here (open).
- Proof: `lib/recipes/nail-group-4.json` (four nails in a row along the pull; shares keyed at 0.25 each). Control (scratch): the same lap
  pulled 30 mm off the row, keyed by the elastic method for an eccentric group (end nails 0.2725, inner 0.2275 of the sum).

- (Dec 5 afternoon, A, after the first proof sweep peaked 7% low) PULL ALONG A GROUP'S NAILS: rigid along-rows holding one rigid piece
  on another leave a self-stress (+/- 100-250 N in the proof, summing to nothing), and the (8.27) check took it for a real pull. In a group
  (2+ nails, the same two pieces, parallel) the check now reads the ELASTIC-METHOD pull (`fasteners.nailGroupAxial`: the least-squares
  fit of the along-forces on {1, u, v} over the nails' places = F/n + M y / sum y^2): it keeps the resultant and both moments and drops
  only the self-stress. FUDGE: the real split along the nails follows each nail's withdrawal stiffness, which is not on the shelf.
- DAMPING on the group row: XPBD damping beta = 2 zeta sqrt(k m_red) (Macklin et al. 2016), zeta = NAIL_SLIP.zeta 0.07, a GUESS (Polensek's
  nailed-floor tests 7-11%, read only in a search summary). Without it a box of 20 compliant nails rang at a fine step.

- READ-OUT end.nailGroup.atFirstYield is the LAST 60 Hz FRAME BEFORE any nail slipped (.after = the frame after). A group that shares
  evenly yields all at once inside one frame. CORRECTED by the nails checker (Dec 5): the "block jumps ahead of the cell" A saw was
  NOT physics: the damping read each plastic slip as speed and threw the block. Fixed in solveElastic (the damping's rest point moves
  with the slip); the group now holds a flat plateau (~4206 N in nail-group-4) while the nails bend, and the peak comes at the end of it.

## Nail groups: slip stiffness and the yield plateau (recipe library 3.16, nail group team, Dec 5 2026)
Why: roof-truss.1 (runs/roof-truss.1.checker.md) could not reach n x the row with 2+ nails: the rigid nails split the pull any way the
solver liked (one took 74%), and a nail that reached its sideways yield was DELETED ("slipped 0.0 mm") instead of holding its load.

**The plateau (the builder).** A nail (or screw) loaded across itself that reaches its lateral yield load HOLDS it while it bends and the
pieces slip, and lets go at 15 mm of slip (`LATERAL.slipOut`, EN 26891, RECALLED). Sourced shape: Wood Handbook FPL-GTR-190 (2010) p 8-6
(public domain): the joint slip at the maximum lateral load is "more than 20 times 0.38 mm" (> 7.6 mm), and the yield model is a plastic
mechanism (hinges in the nail, crushed wood). What changed: with a pull ALONG the nail too, EC5 (8.27) (smooth nails: pull/grip +
across/lateral <= 1; screws (8.28), squares) is now the YIELD line, not a snap. On reaching it the nail latches onto it (`j.onLine`, state
slot off+7 = the share it holds) and from then holds across it `j.latCap` = lateral x (1 - pull/grip) (screws: x sqrt(1 - (pull/grip)^2)),
read again every substep, slipping there, out at 15 mm. Before the line, latCap = lateral exactly (old paths bit-identical).
- **FUDGE (named):** the share uses the pull of the substep just ended (one substep late). A nail on the line pulled right to its grip
  holds ~nothing across (that is what (8.27) says; a real nail sliding out still bears a little). No hardening past yield, no softening
  before 15 mm: the curve is flat from the yield load to the let-go (EN 26891 counts the maximum up to 15 mm; real curves still creep up).
- **A group's capacity** is then n x the row (each nail at its plateau at once: the static, lower-bound theorem of plasticity, as the gate
  checker used it, runs/gate.2.checker.md), whatever order the solver loads them in, as long as each nail can slip far enough before the
  first lets go (15 mm here; real joints are not that tidy when spacing is short and the wood splits: NOT modelled).
- **The rope effect of a smooth nail needs penetration.** `nailLateral` feeds the rope term Fax x (t_pen / 4d - 2), clamped 0..1: no rope
  below 8 d point-side penetration, full at 12 d (EN 1995-1-1 8.3.2, RECALLED: paywalled). The open Wood Handbook (p 8-6) carries no
  axial force in its yield model at all and wants 10-14 d for the full ultimate, so this is the cautious reading of both. The withdrawal
  GRIP is unchanged (Wood Handbook eq 8-1). Moved: nail-shear (28.5 mm = 8.64 d) 1231.2 -> 1108.2 N a nail; roof-truss.1 (25.5 mm =
  7.73 d) 1231.2 -> 1070.6 N. Not moved: nail.json, box, crate (44.5 mm = 13.5 d).

## Swing a gate shut: the `close` test kind (a hinged leaf that starts OPEN; recipe library 3.15, latch team, the builder, Dec 5 2026)
Code: `stock/testkinds-gate.mjs` (`close`; loaded by `loadTestKinds`). Proofs: the studio's notes (not shipped) (latches) and
`latch-gate-gentle.json` (pushed too gently: does not). Notes: the studio's notes (not shipped) (this kind, keys, runs), `LATCH-A.md` (the latch).
- **THE START POSE (written, not hidden):** the recipe writes the leaf SHUT and square like every part (a latch written latched), and every
  loader check runs on that. The kind then turns the GATE SET rigidly about the hinge's pin line by `open.angle` (deg, above 0, at most 90)
  toward `open.toward` (the way the leaf's far edge goes as it opens: square to the leaf's face). The gate set = the leaf + every free part
  joined to it by a recipe joint (a latch bar, glued ledges), not through the hinge it turns about, never into a bench part; each body's
  pose and every weld inside it (`at`, `n`, `e1`) turn with it. Only glue, nail, screw, hinge, latch and mortar may ride on the gate (all
  body-local from `b.init`); any other joint, or a joint from the gate to a bench part other than its hinge and a latch, is refused.
  Refused if the turned set comes within 1 mm of any other box (butt hinges on the front face line open to the front only). The pin must
  be UPRIGHT (`axis` "+y"/"-y"): the leaf's weight then has no turn about it, and what moves it is the hand, the pin's friction and the air.
  It stands open until `start` (>= 0.1 s): it must be still there (the settle check) and at the declared angle (+/- 0.5 deg, read).
- **THE HAND (a FUDGE, named):** from `start`, a constant push `push.force` (N) square INTO the leaf's face, at `push.at` (leaf-local mm,
  ON the face that leads as the gate opens: the hand stands on the open side), following the leaf as it turns, until that point has
  travelled `push.over` mm along its path (<= its whole path to shut), then it lets go. A real hand's push rises and falls; what the gate
  gets is the WORK, force x path = F d exactly (the force runs along the point's path). Rigid.mjs `b.ext` / `b.extT` on the leaf, named in
  the kind's `machine.forces`; its power F . v booked into the energy ledger every substep. Push at the CENTRE OF PERCUSSION
  (I_pin / (m a)) and the hinge feels no shove from the hand (the proofs do: their friction key stays clean).
- **STILL AIR (THEORY, by hand):** strip theory about the pin. A strip at r from the pin line moves face-on at w r: drag force
  -0.5 rho Cd90 H w|w| (r1^3 - r0^3)/3 square to the leaf, turn about the pin -0.5 rho Cd90 H w|w| (r1^4 - r0^4)/4; rho = wind.mjs RHO_AIR,
  Cd90 = wind.mjs CD['flat plate'] 1.17 (Hoerner, SOURCED there). Quasi-steady (no added mass, no wake memory: a FUDGE). Left out (said):
  the pin's offset from the leaf's mid-plane (half its thickness) in r; air on anything but the leaf (a latch bar, ledges behind it).
- **The read (an EVENT, off the bodies):** the leaf's far edge's CLOSING SPEED (m/s: the leaf's spin about the pin x r1, r1 = pin line
  to the far edge) the first time the leaf's angle from shut (read off its own pose) passes `readAt` (deg) on its way shut, interpolated
  inside the substep. Never passed = null = FAIL. Key unit `m/s`.
- **The OUTCOME (`expect`, said before the run) is part of the event:** `latched`: a `latch` joint on the gate set went latched (its own
  `latched`, read off the bar and the keeper), was still latched when the run ended `hold` s later (default 0.5), and the leaf never
  swung back past `readAt` after it latched. `bounced`: never latched; the latch's bar touched its keeper (or the leaf touched a
  `stops` part) and then the leaf came back OPEN by at least 1 deg from the shuttest it got (pushed back off the ramp). `stopped`: never
  latched, never came back 1 deg: it rested where its push ran out, or on its stop. (Also read, never expectable: "latched, then let go",
  "came back without reaching the keeper".) The run ends when latched + `hold`, or 0.3 s after the far edge slowed under SETTLE_V.
- **The event's clauses (named in voidedBy):** still at start; at the declared angle; the hand let go; the read angle was passed; nothing
  met the latch or a stop before the read (the speed is the swing alone); the outcome is `expect`; the gate touched nothing but its
  `stops` and its latch's post (touch watch); nothing but its hinge and its latch joins it to anything (jointsOutside); its hinge held;
  its latch did not break.
- **Keying it (by hand, before the run):** 1/2 I w^2 at `readAt` = F d - pin friction - air. I = about the pin line (the leaf's own
  m (w^2 + t^2)/12 + m (a^2 + c^2), a = arm along the leaf, c = the pin's offset off its mid-plane) + every part riding on it. Pin friction
  (the hinge's own, fasteners.mjs hingeRigid): mu_k (touch.mjs steel|steel 0.57) x pin radius (workshop.mjs 6.4 mm pin: 3.2 mm) x the
  knuckles' summed load; with an upright pin that is the weight's share and the couple W e / s, N = 2 sqrt((W/2)^2 + (W e/s)^2) for an even
  vertical split (all on one knuckle: sqrt(W^2 + (W e/s)^2) + W e/s; the solver picks, so key the even split and give the bound). The
  air's turn kM w^2 with kM above: integrate the swing (a few lines: the studio's notes (not shipped)). The readout prints the hand's
  work, the air's work and the pin friction's work (read off the hinge) up to the read: check each against your key's pieces.
- Not on the shelf (say so in `untested`): a sloped or rising hinge that closes the gate by its weight, a closing spring, a hand that
  pushes anywhere but square to the face, a gate that bounces off a hard stop (wood on wood e = 0 in touch.mjs: it thuds).
- Test block: `"test": { "kind": "close", "leaf", "hinge"? (if more than one), "open": {"angle": {deg}, "toward": "+z"}, "push": {"force":
  {N}, "over": {mm}, "at": {mm: [x,y,z] leaf-local}}, "readAt": {deg}, "expect": "latched" | "bounced" | "stopped", "stops"?: [bench parts],
  "hold"?: {s}, "start": {s}, "until": {s} }`, answer key in `m/s`.

## The `latch` joint: a gravity drop-bar thumb latch (recipe library 3.15, latch team, the builder, Dec 5 2026)
- **What it is:** a Suffolk-style thumb latch. The BAR is a real part (a free steel box with its own weight) lying on the gate's face,
  pivoted on it by one screw and running through a guide staple on it; its free end reaches past the gate's latch edge over a KEEPER
  screwed to the post: a ramp, a crest, then a notch. As the gate shuts, the bar's underside rides up the ramp (steel on steel friction,
  touch.mjs), over the crest, and drops into the notch under its own weight. The notch's front wall then holds the gate shut until the bar
  is lifted (not driven by any kind yet) or the weakest limit below is passed (then the latch is OUT and says which).
- **FUDGE (the studio, Dec 5: "we can fudge the mechanical stuff, but it should work correctly"):** the keeper is NOT a body and does not
  mesh with the bar. ONE catch point on the bar's underside, at its mid-thickness over the keeper's middle, is kept out of the keeper's
  side profile (back wall, notch floor, front wall, the crest's flat, the ramp) by one-way position pushes with Coulomb friction along the
  profile (static until it slips, then kinetic, like the hinge pin). Left out: the bar's corners and edges (the catch point alone touches
  the keeper), the keeper's sides (across its width the point slides free while it is over the keeper; off its width there is no keeper),
  friction at the pivot and in the staple, friction across the profile, the bar's elastic bending (rigid until its plastic moment, then
  OUT), the keeper's own steel. The bar's own box still touches everything else (floor, posts) as a box; its box contact with the GATE is
  switched off (R.apartPair): the pivot (a ball) and the guide hold it there, so it is a lever on two points (statically determinate).
  The staple holds the bar to the face at its bottom AND top edge (both ways), so the bar cannot roll about the pivot-guide line (fixed Dec 5
  after the first run: with one guide point it rolled like a pendulum under its own weight); guidePush / guidePull read the two together.
- **Recipe:** written SHUT and LATCHED (the bar resting on its guide, the catch inside the notch); the `close` kind turns it open.
  `{ "kind": "latch", "between": [gate, bar], "post": <bench part the keeper is on>, "pivot": {mm} (where the screw meets the gate's face,
  inside the bar), "guide": {mm} (the bar's underside on the staple), "catch": {mm} (the bar's underside over the keeper, mid-thickness),
  "out": "+z" (the gate face's outward normal under the bar), "closes": "-z" (the way the latch end moves as it shuts), "lift": {mm}
  (the staple's room above the bar), "keeper": { behind, front (the notch's room behind / in front of the bar's faces), below (floor under
  the bar's rest), crest (above rest), flat, ramp [run, rise], width, wallTop, seat (latched = within this of its rest), plate [w, h, t],
  screws {count}, screwLength }, "pivotScrewLength", "guideScrews" {count}, "guideScrewLength", "staple" {mm}, "seat" {mm} (the bar's
  bearing on the gate at the guide), "grade" (materials.mjs steel grade, default A36) }`. Pivot, guide, catch lie along the bar in that order.
- **Refused:** a bar that is not a steel box or does not lie on the gate's `out` face; catch / guide off the bar's underside or mid-thickness;
  a pivot not through bar and gate; a ramp whose foot is above the bar's rest (it would meet the nose, not the ramp); a staple too short for
  the bar to clear the crest; a keeper inside its post or off its edge; a ramp that JAMS (cos a - mk sin a <= 0.05 with steel|steel mk).
- **Limits (all screws `#8 wood screw`, fasteners.SIZES d 4.2; nothing unlimited):** keeper pulled off the post: n x gripOf('screw')
  (threaded length, post wood); keeper pushed across its screws: n x screwLateralSteel (EC5); keeper pushed into the post: fc90 (breaking.mjs
  BREAK) x plate; the BAR BENT out of the notch: |force across it at the catch| x (catch - guide) > Fy b t^2 / 4 (materials.mjs steel grade);
  the pivot: across > screwLateralSteel, off the face > gripOf; the guide: off the face > n x gripOf, up/down > n x screwLateralSteel, the bar
  crushing the gate's face at its seat > fc90 x bar width x seat.
- **Substep:** the catch is a positional push on one point; under a hard pull it needs small substeps. latch-hold's sweep: 4800 Hz and
  up bend at 0.1-0.17% of the key; 2400 Hz lets the keeper go across early on a one-substep spike. Declare minSubstepHz 4800 for a pulled latch.
- **The catch's spring (round 2, after the checker's slam):** the catch's pushes are compliant (XPBD alpha = 1/k), k = 3 E I / L^3: the bar
  as a cantilever from its guide to the catch, bent the thin way (E materials.mjs steel; I = b t^3 / 12; L = guide to catch). Before this,
  a knock's force was its impulse / h (it doubled with each halving of the substep, so a slam bent the bar only at fine steps). Static
  pulls are unchanged (the spring only sets how far the catch sinks: ~0.2 mm at 3.4 kN). Left out: the bar's deep-way stiffness for the
  floor / ramp pushes, the keeper's steel, the wood. After a let-go only the part that let go stops holding (a bent bar stays on its
  pivot and staple). Read-outs `missedKeeper` / `overCrest` (0/1) let a recipe check "stopped ON the keeper" with atMost 0.
- **Judged on 2 ms averages (round 2):** every let-go limit and every `most.*` read is the force averaged over the last 2 ms (benchcheck.mjs
  PERSIST.avg, OURS), because the pivot and staple are still rigid and take the gate's stop as impulse / h. `most.peakOneSubstep` keeps the
  raw one-substep peak for the record. The notch counts as "inside" up to 1 mm past its front wall (MARG, OURS: the compliant catch sinks
  into the wall it presses; at most ~0.44 mm at the biggest cap). Left out: a screw's real fatigue under repeated knocks.
  **The lag (latch checker, Dec 5):** the 2 ms average lets the latch hold about (load rate x 1 ms) past its limit: latch-hold read +1.1 / +2.1 / +4.4 / +7.5% at 5 / 10 / 20 / 40 mm/s pull (FAILS its 5% key at 40 mm/s). Key slow pulls only. The cleaner fix for later: make the pivot and staple compliant too (nailSlipK, Wood Handbook table 8-4), then drop the average.
- **Read-outs** (`o.latch`, `start.`/`end.` in checks; the engine object for test kinds): `latched` (now: the catch inside the notch and
  within `seat` of its rest), `latchedAt`, `touchedAt` (first push from the ramp / crest), `crestAt`, `out`, `when`, `how`, `maxLift_mm`
  (on the ramp), `lift_mm`, `s_mm` (now, from the shut rest), `region`, `most.{keeperPull, keeperAcross, keeperPush, barMoment, pivotPull,
  pivotAcross, guidePull, guidePush, guideAcross, frontWall}` (N; barMoment N m), `failForce` (at the let-go). A load recipe whose latch
  lets go reports it as the failure (`latch (name) let go: <how>`).
- **Hand energy to latch (key it before the run):** the catch carries W_c = m g x (CM - pivot) / (catch - pivot); quasi-static the ramp
  pushes the gate back with W_c tan(a + atan mk) over the run from first touch (s = front + flat + run x crest / rise) to the crest. The gate
  must bring more than that (plus its own pin friction) to the first touch, or it stops on the ramp (a ramp under atan ms keeps a stopped bar
  there). Proofs: the studio's notes (not shipped) (latches), latch-gate-gentle.json (stops on the ramp), latch-hold.json (pulled open
  until the bar bends at its guide: statics key).

