# Studio 56: for any AI agent (or person) with a shell

Studio 56 is a workshop of plain code: real materials with their measured numbers, a deterministic physics engine, physical laws,
workshop tools, a recipe library, a test bench, a bookshelf of public-domain plans and a synonym list, so you build a thing from what it
is made of and test it against real numbers instead of drawing or guessing it. No account, no network, no API key; nothing here is
tied to one AI product: if you can run a command, you can use it.

**Every command on this page is bash.** Run them in a terminal on macOS or Linux; on Windows use **Git Bash** or **WSL** (the Windows
command prompt and PowerShell do not understand `mkdir -p`, `cat` or `#` comments). The tools themselves are plain Node and Python
and run anywhere; only the page's shell lines are bash.

## What you need
- **Node.js 20 or newer** (`node --version`). Everything in `bin/` and `lib/` is plain JavaScript modules. No `npm install`: there are no packages.
- **Python 3.8 or newer**, only for the one box (`onebox/`). Standard library only: no pip packages. (On Windows, type `python` or `py`
  where this page says `python3`.)
- **git**, to get it.

## Get it
```bash
git clone -b full https://github.com/ChikinNuglet/studio-56.git studio-56
cd studio-56
```
Every command below is run from that folder (the plugin folder). The tools read the plugin and write only into `./studio56/` in the
folder you run them from (or the folder named by the `S56_SHELF` environment variable), never into the plugin.

## Check it works here (about a minute)
```bash
node bin/selftest.mjs
```
It prints PASS, SKIP or FAIL for each check and ends with `RESULT: ALL PASSED, exit 0` (or names what failed). The checks: the
files are the reference files (sha256), every book page is there and not empty, the physics engine's fingerprint, the clay control,
three searches, the starter, the project shelf check, a blueprint, a recipe, the math library, the dresser and the one box (SKIP,
said, when there is no Python).

## Find anything (always first)
```bash
node bin/find.mjs hammer             # every word goes through the 71,056-word synonym list
node bin/find.mjs gum                # finds the glue: "gum" is a same-meaning word
node bin/find.mjs --in bookshelf chair
node bin/find.mjs --like sofa        # what the synonym list gives for a word
```
A word that finds nothing is a finding: build the thing from what is there, or log it as a gap.

## The starter (a whole worked example, in a project folder of your own)
```bash
mkdir -p ../my-project
cd ../my-project
node ../studio-56/bin/starter.mjs    # a nailed wall shelf, built from shelf pieces, tested against the Wood Handbook's nail line
node ../studio-56/bin/add.mjs --check   # every piece on your project's shelf is findable through the synonym list
cd ../studio-56
```
Your new pieces, words and pages go in `../my-project/studio56/`, never in the studio's folder.

## The test bench
```bash
node lib/stock/control/clay-control-test.mjs   # the control: a steel ball dropped into modelling clay (NIJ 0101.06, 22-28 mm), about 30 s
node bin/bench.mjs                             # every bench test (long: one test alone takes over an hour on an older laptop)
node bin/bench.mjs clay-control                # one test by name
```

## A recipe (a thing built from parts, joints and its own test)
```bash
node bin/recipe.mjs --list             # every recipe by its short name
node bin/recipe.mjs glue               # build it: its parts, joints and the loader's audit (no physics run)
node bin/recipe.mjs glue --pull        # run its own test once: the reading against the answer key, PASS or FAIL per run
# a single run ends "VERDICT: FAIL not a full sweep": the verdict needs the full check, --sweep --pull (minutes, several runs)
# the format and every option: lib/recipes/README.md
```

## The math library (laws as small deterministic programs)
```bash
node lib/mathlib/engine.mjs steel-ball-cooling ../my-project/math-out   # Newton's cooling of a 50 mm steel ball; writes run.json + books.json
node lib/stock/control/mathlib-test.mjs                                  # checks that run against the exact answer
# the format: lib/mathlib/FORMAT.md
```

## The dresser (a word -> the nearest finished studio material and its colour)
```bash
node bin/dresser.mjs material oak tweed brass   # each word -> the nearest finished studio material, how it was reached, its colour
node bin/dresser.mjs finished                    # every finished material and its colour
# the only network use in Studio 56, and only when asked: node bin/dresser.mjs page <piece> --fetch (one request to en.wikipedia.org)
```

## The one box (type a thing, the shelf answers)
```bash
python3 onebox/build.py "rustic chair"       # the answer as JSON: parts list, builder, build, preview, receipt
python3 onebox/server.py                     # a local page at http://127.0.0.1:8756/ (Ctrl-C stops it)
```
On a busy computer the box refuses rather than slow it down: `"error": "not built: this computer is busy ..."` and exit code 2. The
limit is the 1-minute load average, by default 1.5 x the CPU count (at least 6). Wait a minute, or raise it for one run:
`BOX_MAX_LOAD=24 python3 onebox/build.py "rustic chair"`. More in `onebox/README.md`.

## Read the books and the rules
```bash
cat rules/STUDIO-56-RULES.md       # the studio's rules: the rule of three, the four forms, duck it, clay is the control...
cat effects/BOOK.md                # the practical effects method book (29 methods in effects/methods/)
cat rules/PIECES-SHEET.md          # what is on the shelf, by what it is for
cat lib/bookshelf/README.md        # the 24 public-domain books (find a plan: node bin/find.mjs --in bookshelf <word>)
cat handbook/duck-it.md            # what the studio has learned
```

## Use a piece from your own code
```js
import { make, box } from './lib/stock/materials.mjs';   // relative paths work everywhere
```
On Windows, an absolute path must be a file URL: `await import(pathToFileURL('<plugin folder>/lib/stock/materials.mjs').href)`
(`pathToFileURL` from `node:url`). `node bin/find.mjs --root` prints the plugin folder.

## The method, in five lines
1. Find it first (`node bin/find.mjs`). 2. Build it from the shelf's materials and physics, piece by piece: never generate, fake or
animate it. 3. Label every number with its unit and source (or RECALLED / ESTIMATE / GUESS / OURS). 4. Test it against the clay control,
then the real world (outside data is only the answer key). 5. Three agents: two build, one checker tries to break it; no checker, not
finished. The whole method: `rules/STUDIO-56-RULES.md` and the handbook (`handbook/`). (The Claude plugin's skill page,
`skills/studio-56/SKILL.md`, says the same for Claude; you do not need it.)

Licences: code MIT (`LICENSE`); the synonym list CC BY-SA 4.0 (`lib/words/LICENSE-WORDSET.txt`); the books public domain in the USA
(`lib/bookshelf/LICENSE-GUTENBERG.txt`); three.js MIT; every outside source in `SOURCES.md`.
