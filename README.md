# Studio 56

Studio 56: it builds things and tests them like the real world.

A make-anything workshop for Claude agents. Free, local, Node only.

Everything shown here was made by one person on one Mac, with free tools. A larger team with more computing power could do much more with it.

![Duck it: the starter shelf run whole under and over its nail line, drawn from where the physics put each piece](handbook/duck-it.png)

Pick **what a thing has to do**, say **what it's made of**, and Studio 56 gives it that material's real weight and behaviour.
A deterministic physics engine moves it, the laws (heat, water, wind, fire, light, breaking, electricity, bent and curved space)
act on it, and the test bench checks it against real numbers. One unit is one metre; things fall at real gravity; every number
carries its source or says it is a guess.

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
| The bookshelf: 24 public-domain books of real plans (text edition), 2,522 plans indexed | `lib/bookshelf/` |
| Blueprint table | `lib/stock/blueprints/table.mjs` |
| Physics engine (XPBD cloth, rope, dough, props, rigid bodies that touch; deterministic) | `lib/physics/` |
| The synonym list: 71,056 words, 120,945 same-meaning links (every search goes through it) | `lib/words/` |
| three.js (for the tree piece's geometry) | `lib/vendor/` |

## Use it

Install the plugin, then ask Claude to build something with Studio 56. The `studio-56` skill teaches the method.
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

Run the test bench:

```bash
node bin/bench.mjs
```

Needs Node 20 or newer. No packages to install, no network, no accounts.
The full bench takes a while: `break-test` about 10 minutes and `ground-test` well over an hour on an older laptop.

## Known open findings

Studio 56 does not tune numbers until a test passes. When a piece misses the real world, the test says so and the miss stays
on the record until the piece itself is built better. Right now one piece has open misses:

**Wind on trees** (`lib/stock/control/wind-test.mjs`, 3 of its checks fail):
1. With its leaves off, the tree sways about 5% faster. Jackson et al. 2019 measured about 19% (±12%).
2. The wind force where things start to move does not match the Beaufort signs (small branches at force 4, large at 6, the whole
   tree at 7). The tree's twigs start at 5.5, its limbs at 10, and the trunk never moves up to force 12.
3. The trunk never snaps. Storm-broken trees break near 42 m/s (Virot et al. 2016).

The wind itself and everything else on the bench pass. If you fix one of these, do it by building the tree better, not by
changing the test.

## What Studio 56 runs and touches

- It is plain JavaScript run by Node on your own machine: the skill tells Claude to run the scripts in `bin/` and to import modules from `lib/`.
  There are no hooks, no MCP servers, no packages to install, and no compiled or minified code of its own (three.js in `lib/vendor/` is
  the published build, MIT).
- It never uses the network: nothing is fetched, uploaded or sent anywhere. It reads no credentials and no environment secrets.
- It reads its own folder, and reads and writes only your project's `./studio56/` folder (or the folder you name in `S56_SHELF`): your new
  pieces, materials, words, handbook pages, blueprints and the swatch book. It never writes into the plugin folder.
- It keeps no personal data and is not meant to collect any.

## Licence

Every outside source and its rights: `SOURCES.md`.


Studio 56's code is MIT (see `LICENSE`). Parts of the physics engine are adapted from Matthias Müller's Ten Minute Physics (MIT);
see `lib/physics/NOTICE`. three.js is MIT (`lib/vendor/LICENSE-THREE.txt`).
The synonym list keeps its own licence: the Wordset Dictionary by Wordset, Inc., Creative Commons Attribution-ShareAlike 4.0, with the
Princeton WordNet 3.0 notice (`lib/words/LICENSE-WORDSET.txt`, `lib/words/README.md`). Keep that file with any copy of the list.
