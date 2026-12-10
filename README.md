# Studio 56

> "i kind of see the studio as a central science library for everyone that an ai can use"
> — ChikinNuglet

Studio 56: it builds things and tests them like the real world.

A make-anything workshop for AI agents (and people). Free, local, Node (plus Python for the one box).

Everything shown here was made by one person on one Mac, with free tools. A larger team with more computing power could do much more with it.

**Two editions, one repository.** This is the picture edition, on branch `full`: every word, plan and book picture, plus
`AGENTS.md` for any AI that runs commands. The `main` branch holds the directory edition: every word and plan, books as text.

![Duck it: the starter shelf run whole under and over its nail line, drawn from where the physics put each piece](handbook/duck-it.png)

Pick **what a thing has to do**, say **what it's made of**, and Studio 56 gives it that material's real weight and behaviour.
A deterministic physics engine moves it, the laws (heat, water, wind, fire, light, breaking, electricity, bent and curved space)
act on it, and the test bench checks it against real numbers. One unit is one metre; things fall at real gravity; every number
carries its source or says it is a guess.

**Good things come in threes.** Every build or test runs as three agents, never one alone: two build and run it, and a third, the
checker, only tries to break it (every number against a real source, hidden pins, a rerun at other time steps) and says PASS or FAIL.
A build with no checker is not finished. The method: `skills/studio-56/SKILL.md`; the studio's rules in full: `rules/STUDIO-56-RULES.md`.

## What's inside

| Part | Files |
|---|---|
| Substances, one dial each: playdough, fabric, wire, solid, water, gas, oobleck | `lib/stock/stock.mjs`, `water.mjs`, `gas.mjs`, `oobleck.mjs`, `mpm.mjs`, `flow2d.mjs` |
| ~70 real materials (pine, oak, brick, granite, steel, copper, glass, rubber, wool, paper...) | `lib/stock/materials.mjs`, `elements.mjs` |
| Hands, workbench, fasteners, sewing machine, bindery | `stock.mjs`, `workshop.mjs`, `fasteners.mjs`, `sewing.mjs`, `bindery.mjs`, `paper.mjs` |
| Laws: heat, wet, wind, rain, fire, glow, breaking, light, sky, charge, rust, curved space | `temperature.mjs`, `wet.mjs`, `wind.mjs`, `fire.mjs`, `glow.mjs`, `breaking.mjs`, `optics.mjs`, `spectral.mjs`, `sky.mjs`, `charges.mjs`, `rust.mjs`, `gravity.mjs`, `portaldoor.mjs`, `spacetime*.mjs` |
| Made things: trees, groves, stone, ground, hair and fur, steel sections, lights, speakers | `tree.mjs`, `grove.mjs`, `stone.mjs`, `ground.mjs`, `strand.mjs`, `sections.mjs`, `electric.mjs`, `partylight.mjs`, `loudspeaker.mjs` |
| Energy: the power room, a small fusion generator, a silicon switch | `powerroom.mjs`, `generator.mjs`, `switch.mjs` |
| Time: age a brick wall over 500 years | `timedial.mjs` |
| Stars that make the elements: gas to stars to supernovas | `cosmos.mjs` |
| Stock: wood grown ring by ring and sawn into boards, quarried stone, grown crystals, steel by grade | `grove.mjs`, `tree.mjs`, `stone.mjs`, `crystal.mjs`, `steel.mjs` |
| Measuring: clay as the control (the steel-ball drop), the testing box, calculators, the test bench | `control/clay-control-test.mjs`, `testbox.mjs`, `frame2d.mjs`, `sweep.mjs`, `hoist.mjs`, `rubegoldberg.mjs`, `lib/stock/control/` |
| The swatch book: every material, its weight, colour and source | `bin/swatch.mjs` |
| The handbook: what the studio has learned (duck it, the clay control, the ruler, open findings) | `handbook/` |
| The bookshelf: 24 public-domain books of real plans with their teaching pictures, 2,522 plans indexed | `lib/bookshelf/` |
| The recipe library: 100 saved builds (joints, furniture, machines), each with its own real-world test, and the recipe engine | `lib/recipes/`, `bin/recipe.mjs`, `lib/stock/recipe.mjs` |
| The math library: laws as plain JSON formulas, run deterministically (example: Newton's cooling) | `lib/mathlib/` |
| The dresser: a word -> the nearest finished studio material and its colour; the sourced drawing log | `bin/dresser.mjs`, `lib/dresser/` |
| The practical effects book: 29 old film tricks done with studio materials, physics and camera | `effects/` |
| The one box: type a thing, the shelf answers (parts list, build, 3D preview, receipt) | `onebox/` |
| The rules: the studio's rules, the pieces sheet, the gaps list | `rules/` |
| Blueprint table | `lib/stock/blueprints/table.mjs` |
| Physics engine (XPBD cloth, rope, dough, props, rigid bodies that touch; deterministic) | `lib/physics/` |
| The synonym list: 71,056 words, 120,945 same-meaning links (every search goes through it) | `lib/words/` |
| three.js (for the tree piece's geometry) | `lib/vendor/` |

## Use it

Install it with Claude Code (from your shell):

```bash
claude plugin marketplace add ChikinNuglet/studio-56
claude plugin install studio-56@studio-56
```

Then ask Claude to build something with Studio 56, or run `/studio-56:starter`. The `studio-56` skill teaches the method.
<!-- any-ai -->

**Not using Claude?** Any AI agent (or person) that can run commands can use Studio 56 with Node and Python alone: `AGENTS.md`
has what to install, how to get it, and every command to copy.
<!-- /any-ai -->
By hand:

```bash
node bin/find.mjs rain hammer clamp
```

Put a new piece on your project's shelf and link it to the synonym list (Claude does this for every piece it makes):

```bash
node bin/add.mjs --name "stool (pine, 45 cm)" --file studio56/stool.mjs --how "stool(world, at)" --words "stool seat footstool chair furniture"
```

Your new pieces, materials, words, handbook pages and books are saved in YOUR project (`./studio56/`), never in the plugin.
Add a word to the synonym list, or see the swatch book:

```bash
node bin/words.mjs add kettle jug boiler
node bin/swatch.mjs
```

Re-test the project shelf:

```bash
node bin/add.mjs --check
```

Run a recipe, the math example, the dresser, the one box:

```bash
node bin/recipe.mjs --list
node bin/recipe.mjs glue --pull
node lib/mathlib/engine.mjs steel-ball-cooling ./studio56/math-out
node bin/dresser.mjs material oak tweed brass
python3 onebox/build.py "rustic chair"     # or python3 onebox/server.py for the page
```

Run the test bench:

```bash
node bin/bench.mjs
```

Check that it works on your computer (about a minute; one PASS, SKIP or FAIL line per check):

```bash
node bin/selftest.mjs
```

Needs Node 20 or newer; the one box also needs Python 3.8 or newer (standard library only). No packages to install, no accounts.
On Windows, load a piece from your own code with a file URL, not a plain `C:\...` path (an `import` refuses those):
`await import(pathToFileURL('<plugin folder>/lib/stock/materials.mjs').href)`, with `pathToFileURL` from `node:url`.
`node bin/find.mjs --root` prints the plugin folder.
Only the one box needs Python. It is written as `python3 ...`; on Windows that command is usually missing: type `python ...` or `py ...` instead.

The self-test prints PASS, SKIP or FAIL for each check. A FAIL marked KNOWN also fails on the Mac where the studio is made (it is listed
by name every run); it exits 1 only for a NEW failure. `node bin/selftest.mjs --strict` exits 1 for any failure.
The full bench takes a while: `break-test` about 10 minutes and `ground-test` well over an hour on an older laptop.

## Known open findings

Studio 56 does not tune numbers until a test passes. When a piece misses the real world, the test says so and the miss stays
on the record until the piece itself is built better. Right now one piece has open misses:

**Wind on trees** (`lib/stock/control/wind-test.mjs`, 3 of its checks fail):
1. With its leaves off, the tree as moulded sways only about 5% faster (ratio 1.052). Jackson et al. 2019 measured about 19% (±12%).
   Read with the trunk rule as a diameter, the same tree gives 19.4% and passes; only the as-moulded reading fails.
2. The wind force where things start to move does not match the Beaufort signs (small branches at force 4, large at 6, the whole
   tree at 7). Read as a diameter, the tree's twigs start at 5.5, its limbs at 10, and the trunk never moves up to force 12; as
   moulded, nothing on it moves up to force 12. (The order, small parts first, does pass.)
3. The trunk never snaps, in either reading. Storm-broken trees break near 42 m/s (Virot et al. 2016).

(Rerun Dec 2 2026, `node lib/stock/control/wind-test.mjs`: 15 PASS, these 3 FAIL; the studio's own wind.mjs and tree.mjs give the same.)

The wind itself and everything else on the bench pass. If you fix one of these, do it by building the tree better, not by
changing the test.

## What Studio 56 runs and touches

- It is plain JavaScript run by Node on your own machine: the skill tells Claude to run the scripts in `bin/` and to import modules from `lib/`.
  There are no hooks, no MCP servers, no packages to install, and no compiled or minified code of its own (three.js in `lib/vendor/` is
  the published build, MIT).
- It does not use the network, with one exception you have to ask for: `node bin/dresser.mjs page <piece> --fetch` looks the piece up
  once on en.wikipedia.org and keeps the page in `./studio56/drawn/` (never fetched again). Nothing is uploaded or sent anywhere. It
  reads no credentials and no environment secrets.
- The one box (`onebox/server.py`) serves a page on 127.0.0.1 only, while you run it; it writes only a lock file in the system's temp folder.
- It reads its own folder, and reads and writes only your project's `./studio56/` folder (or the folder you name in `S56_SHELF`): your new
  pieces, materials, words, handbook pages, blueprints and the swatch book. It never writes into the plugin folder.
- It keeps no personal data and is not meant to collect any.

## Licence

Every outside source and its rights: `SOURCES.md`.


Studio 56's code is MIT (see `LICENSE`). Parts of the physics engine are adapted from Matthias Müller's Ten Minute Physics (MIT);
see `lib/physics/NOTICE`. three.js is MIT (`lib/vendor/LICENSE-THREE.txt`).
The synonym list keeps its own licence: the Wordset Dictionary by Wordset, Inc., Creative Commons Attribution-ShareAlike 4.0, with the
Princeton WordNet 3.0 notice (`lib/words/LICENSE-WORDSET.txt`, `lib/words/README.md`). Keep that file with any copy of the list.
