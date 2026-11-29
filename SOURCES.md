# Sources and rights

Studio 56 is built from free material only. This page lists every outside thing the plugin carries or leans on, where it came from,
and what you may do with it. Outside data is the answer key: it is what builds are checked against, or a material's own looked-up
property with its source. It is never pasted in as a finished thing.

## Copied into the plugin (whole files)

| what | where in the plugin | source | rights |
|---|---|---|---|
| The synonym list (71,056 words) | `lib/words/` | Wordset Dictionary, Wordset, Inc. (github.com/wordset/wordset-dictionary) | Creative Commons Attribution-ShareAlike 4.0, with the Princeton WordNet 3.0 notice (`lib/words/LICENSE-WORDSET.txt`). Keep the licence with any copy. |
| The bookshelf (24 books of real plans) | `lib/bookshelf/` | Project Gutenberg editions (numbers in `lib/bookshelf/README.md`) | Public domain in the USA (published 1838-1934, or a US government work). The full Project Gutenberg licence is inside each file and in `lib/bookshelf/LICENSE-GUTENBERG.txt` (13 copies had been saved without it; it was put back). This is the text edition: every word and plan, with each picture marked where it stood; the pictures are in the original books at Project Gutenberg. Outside the USA, check your own country's rules. |
| three.js | `lib/vendor/` | three.js authors (threejs.org) | MIT (`lib/vendor/LICENSE-THREE.txt`) |
| Parts of the physics engine | `lib/physics/` | adapted from Matthias Müller, Ten Minute Physics | MIT (`lib/physics/NOTICE`) |

## Facts and numbers the studio uses (named in the piece that uses them)

Facts and measured numbers are not copyrighted; each is cited where it is used, so you can check it.

| source | what the studio takes from it | rights |
|---|---|---|
| USDA Forest Products Laboratory, *Wood Handbook: Wood as an Engineering Material* (FPL-GTR-282, 2021; FPL-GTR-190, 2010) | nail and screw withdrawal formulas (`fasteners.mjs`, the starter shelf), wood specific gravity, swelling with moisture (`wet.mjs`), green-wood values (`tree.mjs`, marked RECALLED where from memory) | A US government work: public domain. |
| NIJ Standard 0101.06, *Ballistic Resistance of Body Armor* (US Department of Justice, National Institute of Justice, 2008; published at ojp.gov, NCJ 223054) | the clay control: a 63.5 mm, 1,043 g steel ball dropped 2.0 m into Roma Plastilina No. 1 must leave a 22-28 mm dent (`testbox.mjs`, `clay-control-test.mjs`) | A US government work, published for public use: public domain. |
| US Army, Aberdeen Test Center, "ATC experiment looks at how clay performs in body armor testing" (army.mil/article/55957, 2010) | background for the clay control: the Army uses the same drop calibration; 1,452 drops found the centre dent stays near 25 mm | A public army.mil news article, released to the public with no distribution limit (checked Nov 28 2026). Its drop weight (1.75 in, 2.2 lb, from 6.5 ft) is not NIJ 0101.06's sphere; the studio uses NIJ's numbers. |
| Every other material and law | densities, strengths, colours, laws: each entry in `lib/stock/materials.mjs`, `optics.mjs`, `wet.mjs`, `wind.mjs` and the rest carries its own `source` line, or says RECALLED / ESTIMATE / GUESS | Facts, cited. `node bin/swatch.mjs` lists every material's source. |

## Army and Library of Congress material: what was checked

- **Army:** the studio uses one Army item, the public army.mil article above. No Army technical report, field manual or other document
  with a distribution statement is in the studio or the plugin, so none needed swapping.
- **Library of Congress:** the studio used public-domain Historic American Buildings Survey / Historic American Engineering Record
  drawings (US government records, no known restrictions) only as a one-time look while drawing two blueprints that are not part of
  the plugin. No Library of Congress file is in the plugin.

## The studio's own work

Studio 56's code, handbook pages and starter are MIT (`LICENSE`).
