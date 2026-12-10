# The recipe library

100 builds saved as steps: parts of real materials, joints by kind and size, the load they carry, and the answer key written
BEFORE the first run. A recipe is a promise that the thing holds up again tomorrow, for a stranger, with nobody holding it.
The engine that replays them is `lib/stock/recipe.mjs` (on the physics in `lib/physics/src`, rigid bodies in `rigid.mjs`).
The format, with examples: `FORMAT.md` here.

    node bin/recipe.mjs --list                 every recipe, by its short name
    node bin/recipe.mjs glue                   load it: its constraints and audit (no run)
    node bin/recipe.mjs glue --pull            one run at 60 Hz frames: the reading against the answer key, PASS or FAIL per run
    node bin/recipe.mjs glue --sweep --pull    THE FULL TEST: frame rates and physics steps; the last line is VERDICT: PASS or FAIL
    node bin/recipe.mjs lib/recipes/glue.json --pull   a path works too (your own recipe, anywhere)

A build-only call (no --pull) builds and checks the parts, joints and labels and runs nothing: its audit says "did not settle"
(ok: false) because settling is read by a run. A lone --pull prints each run's PASS or FAIL and then ends "VERDICT: FAIL not a full
sweep" on purpose: one run is not the test. --sweep --pull is.
    node bin/find.mjs hinge                    find a recipe (or anything) by a word, through the synonym list

From code: `import { runRecipe, runTest, loadTestKinds } from './lib/stock/recipe.mjs'`; call `await loadTestKinds()` once, then
`runRecipe(json, { hz: 60 })`. `recipe-index.json` lists every recipe with its words (a copy sits in lib/stock/ for the engine's
`readIndex()`). A long sweep can take minutes: the slow ones are the clay and the beams.

Where they came from: the studio's own recipe library (built and checked under the rule of three: two builders, one checker who tries to
break it). The text in each file is its record (who wrote the key and when, what is NOT tested); only the studio's private names were
taken out. Nothing in a recipe needs a file outside this plugin.
