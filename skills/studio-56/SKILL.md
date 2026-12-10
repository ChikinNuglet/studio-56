---
name: studio-56
description: Use when an agent needs to build, simulate or test a physical thing with real numbers - a material, an object, a machine, weather, fire, water, light, a structure, a room - instead of drawing or guessing it. Everything is built inside the studio from its own materials and physics, piece by piece; nothing is generated, faked or animated, and outside data is only the answer key. Studio 56 is a local Node library of real materials (the swatch book), a deterministic physics engine, physical laws, hands and workshop tools, stock wood, stone and crystals, a time dial, a recipe library, a math library, the dresser, a practical effects book, a handbook, a bookshelf of real plans, the synonym list, the one box, and a test bench with clay as the control.
---

# Studio 56

A workshop the size of Earth's rules: one unit is one metre, things fall at real gravity, and every material carries looked-up
numbers (with the source, or marked as a guess). You do not paint a thing or type in its weight. You say what it has to DO, say what it
is MADE OF, build it, and test it against real numbers.

Everything is plain JavaScript modules (Node 20+, no installs). The plugin folder is `${CLAUDE_PLUGIN_ROOT}`.

## The rule (every agent, every job, no exceptions)

**Build everything inside the studio, from the studio's own materials and physics, piece by piece.**

- Every thing is made from shelf materials and shelf pieces, joined the way a person in a workshop would join them, and moved only
  by the studio's physics. A thing is never pasted in whole.
- **Never generate it.** No image, model, mesh, texture, sound or video from a generator, an AI model or an asset store stands in for
  a built thing.
- **Never fake it.** No hand-typed result, no number tuned until it "looks right", no piece claimed that is not on the shelf. A missing
  piece is a finding: build it from what is there, or say it is missing.
- **Never animate it.** Nothing is keyframed, scripted or tweened to move. It moves because the physics moves it, or it does not move.
- **Outside data is only the answer key.** Photos, measurements, published tests and real-world results are what you CHECK the build
  against, never what you put into it. A material's own property on the shelf (a density, a strength), with its source, is part of
  the studio's material; if a property you need is missing, add it to the swatch book with its source and test it. Never copy an
  outcome in.

## The rule of three: "good things come in threes"

**Every build or test runs as three, never one agent alone.** Two build it and run it. The third is the **checker**, and its only
job is to break the other two:

- check every number against a real source;
- look for hidden pins or held points faking the result (a part that never moves from where it started is held, not standing);
- rerun at different time steps and see if the answer changes;
- say plainly **PASS** or **FAIL**. A fail goes back to the two builders.

**A build with no checker is not finished.** The checker never checks its own build. Working alone? Start a second agent to build
with you and a third to check, before you call it done.

Why: a seated teddy bear was built in the studio by one agent alone, with no checker. No seams broke, but a check found (1) the top
point of every part stayed exactly where it started, so it hung from hidden pins; (2) the results changed with the step size; (3) the
velvet sank 1 cm through the floor; (4) the stitch counts did not match real ones.

## The method (follow it in order)

1. **Find it first.** Before building anything new, search everything the studio has: the synonym list, the handbook, the bookshelf,
   the swatch book and the stock (wood, stone, crystals). One command searches them all, every word going through the synonym list
   (71,056 words, so "sofa" reaches the bookshelf's oak couch plan and "clamp" reaches the bolt):
   `node ${CLAUDE_PLUGIN_ROOT}/bin/find.mjs <word> [<word> ...]`
   Look in one place with `--in pieces|materials|stock|handbook|bookshelf|project`; see what the list gives for a word with
   `--like <word>`. Never search the files by name instead, and never keep a word list of your own. A word that finds nothing is a
   finding: say so, then build the thing from what is there.
2. **Build it in the studio, from studio materials and physics, piece by piece.** Pick the form by what the thing has to DO, name the
   material, and the real weight and give come with the word: `make(world, 'oak', shape)` (`lib/stock/materials.mjs`). Shaped by hand:
   `playdough`; drapes: `fabric`; holds things up: `wire`; stays put: `solid`; flows: `water`, `gas.mjs`, `oobleck`. Cut stock from the
   grove (`grove.mjs`: trees grown ring by ring, sawn into boards), the quarry (`stone.mjs`) and the crystal jar (`crystal.mjs`). Join
   with nails, screws and hinges by real size (`fasteners.mjs`), the sewing machine, glue and pins; shape with the hands and the
   workbench (`stock.mjs`, `workshop.mjs`). Draw it on the blueprint table (`lib/stock/blueprints/table.mjs`). Let the physics engine
   (`lib/physics/src/index.mjs`) and the laws act on it: heat, wet, wind, water, fire, breaking, light, charge, curved space.
3. **Duck it.** Look at what you have and make it work with what is in front of you. Then dunk it in the substance: build it, fill it,
   light it, picture it, and watch it run WHOLE. The picture tells you what you need. Don't turn knobs one at a time. The time dial
   runs slow things fast. (In plain words, below.)
4. **Take a new picture of the current build.** Never look at an old picture as proof: the build has changed since. Every check is on a
   picture or a run made now.
5. **Label every number with its unit and where it came from**: `571 kg/m3 (USDA Wood Handbook)`, or RECALLED / ESTIMATE / GUESS
   when there is no source, or OURS when it is a size or setting you chose. A number with no unit or no source is a finding, not a fact.
6. **Check against the clay control, then the real world.** Clay is the control: it must pass the steel-ball drop
   (`node ${CLAUDE_PLUGIN_ROOT}/lib/stock/control/clay-control-test.mjs`, 22-28 mm), and a new material is tested as one change from clay,
   with clay beside it. Then check the build against real-world results, which are the answer key only. Things a test uses come
   from the testing box (`testbox.mjs`). Run the bench: `node ${CLAUDE_PLUGIN_ROOT}/bin/bench.mjs [name ...]`. Write the pass rule
   BEFORE running; never change a test to make it pass.
   Then **the checker** (the rule of three, above) tries to break it and says PASS or FAIL. No checker, not finished.
7. **Write what you learned into a handbook page**: `./studio56/handbook/<page>.md`, from `${CLAUDE_PLUGIN_ROOT}/handbook/TEMPLATE.md`
   (what happened, the numbers with units and sources, against the answer key, the lesson, what was not checked).
8. **Put every new thing where the next agent will find it**, the same day, without being asked (see "Saving new things" below):
   new words to the synonym list, new tools to the tools, new materials to the swatch book, new books to the bookshelf.
9. **If the request can only be met by breaking the rule, say so and stop.** Do not do it another way.

Also, every time: one dial per piece (a second dial is probably a second piece); make each thing, never copy one (two chairs are two
chairs, each made); a bigger time step must give the same answer before a result is trusted; say what you did not check.

## Duck it, in plain words

"Duck it" is how the studio builds. Look at what you already have and make it work with what is in front of you, the way you'd fix
something with what's in the drawer, before you think about making anything new. Then don't test the parts one by one on a bench:
dunk the whole thing in the world it lives in. Build the shelf, put the books on it, and let gravity pull. Fill the boat and put it in
the water. Light the room. Take a picture and look at it. The picture shows you what is wrong or missing; fix that piece and run it
whole again. Fiddling one number at a time until a result comes out right is faking it: if the answer is wrong, a piece or a law is
wrong or missing, so find it. Things that take years (rust, weathering, drying) go on the time dial (`timedial.mjs`, `rust.mjs`), which
runs them fast with the same laws. A table of measured results is a shortcut, not a duck: build the physics that makes the result, and
use the table to check it.

![Duck it, made in the studio](../../handbook/duck-it.png)

That picture was made in the studio, not drawn: `node ${CLAUDE_PLUGIN_ROOT}/handbook/duck-it-picture.mjs` (it writes a fresh copy to
`./studio56/handbook/duck-it.svg` in the project) builds the starter wall shelf
from shelf pieces, runs it whole with books a little under and a little over what its nails should hold, and draws each piece where
the physics put it. Under the Wood Handbook line it holds; over it the nails let go. Nothing was tuned between the runs. The page:
`${CLAUDE_PLUGIN_ROOT}/handbook/duck-it.md`.

## Loading a piece

Every piece is a plain ES module. Load it by its full path (get the plugin folder with `node ${CLAUDE_PLUGIN_ROOT}/bin/find.mjs --root`):

```js
import { make, box } from '<plugin folder>/lib/stock/materials.mjs';   // a plugin piece (macOS / Linux: the plain path works)
import { stool } from './studio56/stool.mjs';                            // a project piece
```

On Windows a plain path like `C:\Users\...\lib\stock\materials.mjs` does NOT work in an `import`: Node only takes it as a file URL
(`file:///C:/Users/.../lib/stock/materials.mjs`). Turn the path into one with `pathToFileURL`, which works on every system:

```js
import { pathToFileURL } from 'node:url';
const { make, box } = await import(pathToFileURL('<plugin folder>/lib/stock/materials.mjs').href);
```

A relative import (`./studio56/stool.mjs`, forward slashes) works everywhere as it is.

`find.mjs` prints each piece's file and its call, and each file's top comment says how to use it. Load only what you need; pieces
import their own neighbours.

## Saving new things (always into the project, never the plugin)

A user's new pieces, words, materials, handbook pages and books are saved in **their own project**, in `./studio56/` (or the folder
`S56_SHELF` names). Nothing is ever written into `${CLAUDE_PLUGIN_ROOT}`: plugin updates replace it, and `add.mjs` refuses a file
inside it. The plugin's own shelf is read-only; the project's shelf sits on top of it and every search reads both.

| new thing | where it goes | how it goes on the shelf |
|---|---|---|
| a made thing, a rig, a tool | `./studio56/<name>.mjs` | `add.mjs --kind "tool"` (or "made thing") |
| a material | `./studio56/materials.mjs` (see the top of `bin/swatch.mjs`) | `add.mjs --kind material`; `node bin/swatch.mjs` redraws the swatch book |
| a handbook page | `./studio56/handbook/<page>.md` | `add.mjs --kind "handbook page"` |
| a book or plan | `./studio56/bookshelf/` | `add.mjs --kind book` (public domain or openly licensed only, with its source and rights) |
| a word | `./studio56/words.json` | `node bin/words.mjs add <word> <same-meaning word> ...` |

Putting it on the shelf:

```bash
node ${CLAUDE_PLUGIN_ROOT}/bin/add.mjs --name "stool (pine, 45 cm)" --file studio56/stool.mjs \
  --how "stool(world, at)" --kind "made thing" --words "stool seat footstool chair furniture"
```

Pick the words a person would TYPE when they want it: everyday words first, then the trade words. `add.mjs` refuses fewer than 3 words
the synonym list knows, then searches each word's same-meaning words and shows whether each finds the piece. An everyday word that
MISSES means a word is missing: add it (to `--words`, or to the list with `words.mjs`) and run again. Before saying the work is done,
run `node ${CLAUDE_PLUGIN_ROOT}/bin/add.mjs --check` and tell the user what you put on the shelf.

## The starter blueprint (start here)

`node ${CLAUDE_PLUGIN_ROOT}/bin/starter.mjs` (or `/studio-56:starter`) loads a whole worked example into the project in one step: a wall
shelf made from shelf pieces (`studio56/wall-shelf.mjs`), its real-world test (holds just under the Wood Handbook's nail line, lets go
just over it), its blueprint, and its place on the shelf linked to the synonym list. Copy it when you make a new piece.

## Everything else on the shelf (how to run each)

Run these from the folder you are working in; `${CLAUDE_PLUGIN_ROOT}` is the plugin folder.

| piece | what it is | run it |
|---|---|---|
| the recipe library | 100 saved builds (joints, furniture, machines), each with its parts, joints and its own real-world test | `node ${CLAUDE_PLUGIN_ROOT}/bin/recipe.mjs --list`; `... recipe.mjs glue` (build it); `... recipe.mjs glue --pull` (run its test); `lib/recipes/README.md` |
| the math library | laws written as plain JSON formulas, run deterministically (example: Newton's cooling of a steel ball) | `node ${CLAUDE_PLUGIN_ROOT}/lib/mathlib/engine.mjs steel-ball-cooling ./studio56/math-out`; `lib/mathlib/FORMAT.md` |
| the dresser | a word -> the nearest finished studio material and its colour; the sourced drawing log | `node ${CLAUDE_PLUGIN_ROOT}/bin/dresser.mjs material oak tweed brass`; `lib/dresser/README.md` |
| the practical effects book | 29 old film tricks done with studio materials, physics and camera; every effect leaves a receipt | read `${CLAUDE_PLUGIN_ROOT}/effects/BOOK.md`, then one entry in `effects/methods/` |
| the one box | type a thing: the parts list, the builder, the build, a 3D preview and the receipt (Python 3.8+, no packages) | `python3 ${CLAUDE_PLUGIN_ROOT}/onebox/build.py "rustic chair"`; the page: `python3 ${CLAUDE_PLUGIN_ROOT}/onebox/server.py` |
| the rules | the studio's rules in full; the pieces sheet; the gaps list | `${CLAUDE_PLUGIN_ROOT}/rules/STUDIO-56-RULES.md`, `rules/PIECES-SHEET.md`, `rules/GAPS.md` |

The dresser looks a piece up online ONLY when asked with `--fetch` (one request to en.wikipedia.org, kept in `./studio56/drawn/`,
never fetched again); nothing else in Studio 56 uses the network.

## Where things are

- `lib/stock/` the shelf: substances, materials, laws, tools, calculators, stock wood (`grove.mjs`, `tree.mjs`), stone (`stone.mjs`),
  crystals (`crystal.mjs`), steel (`steel.mjs`), the time dial (`timedial.mjs`), the testing box (`testbox.mjs`)
- `lib/stock/control/` the test bench, one test per piece; `clay-control-test.mjs` is the control
- `handbook/` what the studio has learned (start with `duck-it.md`, `clay-control.md`, `the-ruler.md`)
- `lib/bookshelf/` 24 public-domain books of real plans (furniture, building, woodworking, textiles, services), 2,522 plans indexed
- `bin/swatch.mjs` the swatch book: every material, its weight, colour and source
- `lib/words/` the synonym list (Wordset, CC BY-SA 4.0; keep its licence with any copy)
- `lib/physics/` the physics engine (XPBD soft bodies, cloth, rope, props, rigid bodies that touch; MIT, see its NOTICE)
- `lib/recipes/` the recipe library; `lib/mathlib/` the math library; `lib/dresser/` the dresser
- `effects/` the practical effects book; `onebox/` the one box; `rules/` the studio's rules, pieces sheet and gaps
- `SOURCES.md` every outside source and its rights
