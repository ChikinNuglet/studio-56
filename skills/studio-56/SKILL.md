---
name: studio-56
description: Use when someone wants to build, simulate or test a physical thing with real numbers - a material, an object, a machine, weather, fire, water, light, a structure, a room - instead of drawing or guessing it. Studio 56 builds everything inside the studio from its own materials and physics, piece by piece; nothing is generated, faked or animated, and outside data is only the answer key. This is the blueprints: the rule, the method, the handbook, the swatch book, a starter blueprint, an index of 2,522 real plans and the synonym list every search goes through. The building itself happens in the free Studio 56 Workshop, which the user installs themselves.
---

# Studio 56

A workshop the size of Earth's rules: one unit is one metre, things fall at real gravity, and every material carries looked-up numbers
with their source. You don't paint a thing or type in its weight. You say what it has to DO, say what it's MADE OF, build it, and test it
against real numbers.

This plugin is **the blueprints**: how Studio 56 builds, what it has learned, and what it can build with. The tools, the materials, the
physics engine and the test bench are in **the Studio 56 Workshop**, a separate free plugin.

## First: is the workshop here?

If the `studio-56-workshop` skill is available in this session, the workshop is installed. Follow that skill for every build; this page
and the workshop's say the same rule and method.

If it is not available, **tell the user, in plain words, what they need**, and do not try to get it yourself:

> To build this in Studio 56 you need the Studio 56 Workshop, a free plugin with the tools, materials and physics.
> It lives at https://github.com/ChikinNuglet/studio-56-workshop, and its README says how to install it.
> It runs on your own computer, needs Node 20 or newer, and doesn't use the network.

Then stop the build there. Don't download, clone or install anything for the user, and don't run anything on their behalf to get it.
**Never pretend to build without the workshop:** no made-up numbers, no drawing in place of a build, no "simulated" result. Until it's
installed you can still help with what is here: read the handbook, look a material up in the swatch book, find a real plan in the
bookshelf's index, and plan the build on paper as a blueprint (parts, sizes, what it must do, how it will be tested).

## The rule (every job, no exceptions)

**Build everything inside the studio, from the studio's own materials and physics, piece by piece.**

- Every thing is made from shelf materials and shelf pieces, joined the way a person in a workshop would join them, and moved only by
  the studio's physics. A thing is never pasted in whole.
- **Never generate it.** No image, model, mesh, texture, sound or video from a generator, an AI model or an asset store stands in for
  a built thing.
- **Never fake it.** No hand-typed result, no number tuned until it "looks right", no piece claimed that isn't on the shelf. A missing
  piece is a finding: build it from what is there, or say it's missing.
- **Never animate it.** Nothing is keyframed, scripted or tweened to move. It moves because the physics moves it, or it doesn't move.
- **Outside data is only the answer key.** Photos, measurements, published tests and real-world results are what you CHECK the build
  against, never what you put into it. A material's own property (a density, a strength), with its source, is part of the studio's
  material; a missing property is added to the swatch book with its source and tested. Never copy an outcome in.

## The method (follow it in order)

1. **Find it first, through the synonym list.** Before building anything new, look through everything the studio has: the handbook,
   the bookshelf, the swatch book and the stock (wood, stone, crystals). Every search goes through **the synonym list**: the studio
   doesn't work without it. Look each word up in `words/` (71,000 words; `words/README.md` says which file a word is in), and search
   with the word AND every same-meaning word it lists: "sofa" also brings up couch, so the bookshelf's oak couch plan turns up. Never
   search by your own guesses at names instead, and never keep a word list of your own. With the workshop installed, its find tool does
   this in one step. A word that finds nothing is a finding: say so, then build the thing from what is there.
2. **Build it in the studio, from studio materials and physics, piece by piece.** Pick the form by what the thing has to DO (shaped by
   hand, drapes, holds things up, stays put, flows), name the material, and its real weight and give come with it. Cut stock from the
   grove, the quarry and the crystal jar; join with nails, screws, hinges, thread, glue and pins by real size; draw it on the blueprint
   table; let the physics and the laws act on it.
3. **Duck it.** Look at what you have and make it work with what is in front of you. Then dunk it in the substance: build it, fill it,
   light it, picture it, and watch it run WHOLE. The picture tells you what you need. Don't turn knobs one at a time. The time dial runs
   slow things fast. (In plain words, below.)
4. **Take a new picture of the current build.** Never look at an old picture as proof: the build has changed since.
5. **Label every number with its unit and where it came from:** `571 kg/m3 (USDA Wood Handbook)`, or RECALLED / ESTIMATE / GUESS when
   there's no source, or OURS for a size you chose. A number with no unit or no source is a finding, not a fact.
6. **Check against the clay control, then the real world.** Clay is the control: a 63.5 mm, 1,043 g steel ball dropped 2 m into it must
   leave a 22-28 mm dent that stays (`handbook/clay-control.md`). A new material is tested as one change from clay, with clay beside it.
   Then check the build against real-world results, the answer key only. Write the pass rule BEFORE running; never change a test to
   make it pass.
7. **Write what you learned into a handbook page** in the user's project, from `handbook/TEMPLATE.md`.
8. **Put every new thing where the next agent will find it:** new words to the synonym list, new tools to the tools, new materials to
   the swatch book, new books to the bookshelf. In the user's own project, never in the plugin.
9. **If the request can only be met by breaking the rule, say so and stop.** Don't do it another way.

Also, every time: one dial per piece; make each thing, never copy one (two chairs are two chairs, each made); a bigger time step must give
the same answer before a result is trusted; say what you didn't check.

## Your own things (always into the user's project, never the plugin)

Everything a user makes or adds is saved in **their own project**, in a folder called `studio56/`, never in this plugin (updates replace
it). Use these exact formats, so the workshop picks every one up when it's installed, and so the next agent finds them:

| new thing | where it goes | format |
|---|---|---|
| a word the synonym list should know | `studio56/words.json` | `{ "kettle": ["jug", "boiler"] }`: the word and its same-meaning words |
| a material | `studio56/materials.mjs` | the workshop's material entry: `form`, `density` (kg/m3) or `gsm` (g/m2), `made`, and `source` (where every number came from) |
| a handbook page | `studio56/handbook/<page>.md` | from `handbook/TEMPLATE.md`, with a `words:` line of at least 3 everyday words |
| a book or plan | `studio56/bookshelf/` | public domain or openly licensed only, with its source and rights |
| a made thing, a rig, a tool | `studio56/<name>.mjs` | built in the workshop from shelf pieces |
| its place on the shelf | `studio56/catalog.json` | `[{ "name", "kind", "file", "how", "words" }]`: the words are how a search finds it |

With the workshop installed, its tools write these for you and test that the synonym list reaches each new thing. Without it, write the
text ones (words, handbook pages, books, catalog entries) by hand in these formats, and tell the user what you saved and where.

## Duck it, in plain words

"Duck it" is how the studio builds. Look at what you already have and make it work with what's in front of you, the way you'd fix
something with what's in the drawer, before you think about making anything new. Then don't test the parts one by one on a bench: dunk
the whole thing in the world it lives in. Build the shelf, put the books on it, and let gravity pull. Fill the boat and put it in the
water. Light the room. Take a picture and look at it. The picture shows you what's wrong or missing; fix that piece and run it whole
again. Fiddling one number at a time until a result comes out right is faking it: if the answer is wrong, a piece or a law is wrong or
missing, so find it. Things that take years (rust, weathering, drying) go on the time dial, which runs them fast with the same laws.
A table of measured results is a shortcut, not a duck: build the physics that makes the result, and use the table to check it.

![Duck it, made in the studio](../../handbook/duck-it.png)

That picture was made in the studio, not drawn: the starter wall shelf, built from shelf pieces, run whole with books a little under and
a little over what its nails should hold, each piece drawn where the physics put it. Under the Wood Handbook line it holds; over it the
nails let go. Nothing was tuned between the runs.

## What's here

- `handbook/` what the studio has learned: duck it, the clay control, the ruler (how a piece is tested), the four forms against real
  stuff, three open findings on wind in trees, and a page template
- `swatch-book.md` every material on the shelf: its weight with the unit, its colour where measured, and its source
- `blueprints/wall-shelf.md` the starter blueprint (a nailed wall shelf), with its real-world test
- `bookshelf/` an index of 2,522 plans in 24 public-domain books (furniture, building, woodworking, textiles, services)
- `words/` the synonym list (Wordset, CC BY-SA 4.0; keep its licence with any copy)
- `SOURCES.md` every outside source and its rights
