# THE PRACTICAL EFFECTS METHOD BOOK (Studio 56)
Written in the studio, Dec 8 2026: how to make every effect the studio can make, with builders using only the methods in this book.

## 1. The rules of the book
1. **Only methods in this book are used.** An agent making an effect picks an entry here and follows its Directions. Nothing else.
2. **A new method is written, tested, then added. Only then is it used.**
   - Write the entry (section 4).
   - Run its test.
   - Put the result in the entry's "The test" heading.
   - Mark it TESTED. Then use it.
3. **Every method is written now. Testing comes in small bits.** All 29 entries are written. Testing goes easy ones first.
4. **A NOT TESTED YET method may be used only after its own small test.** Run that test, write the numbers into the entry, then use it.
5. **Every effect leaves a RECEIPT.** The format is in RECEIPT.md. An effect with no receipt is not finished.
6. **Nothing is painted on a picture. Nothing is generated.** Every pixel comes from studio stuff, under studio physics, through the studio camera:
   - stuff: lib/stock/materials.mjs;
   - physics: the shelf, e.g. touch.mjs on rigid.mjs, gas.mjs, water.mjs, wind.mjs, fire.mjs, temperature.mjs, breaking.mjs;
   - camera: camera.mjs plus a three.js camera on the stage.
   - A flat background colour is not a set. Backdrops are prop meshes made of a shelf material.
   - Paint is allowed only as a PROP in the scene, made with the workshop's paint tools (paint.mjs, workshop.mjs), e.g. on a pane of glass. Paint is never laid over the finished frame.
7. **Templates are free published methods only.** A template is a paper, a public-domain law, or open-source code under a named licence.
   - Each entry gives its template: who, year, where, version or edition, and licence.
   - Anything from memory is marked **RECALLED**. An unknown version is written "version: not known, RECALLED".
   - Nothing paid.
   - **Take the METHOD, never the thing someone made.** "We just looked at the pieces."
8. **A character is never remade.** Any double, puppet or miniature of a character is a separate PROP, never the character itself changed.
9. **A missing shelf piece is a GAP.** Name it in the entry and log it (in your project's gap list; `rules/GAPS.md` shows the form). Never fake it.
10. **Rule of Three.** Every test has two builders and a checker. The checker looks for:
    - hidden pins (a body with mass 0 that should fall: read the body's inverse mass, not what was passed);
    - steered falls;
    - answers that change with the step size (for chaotic events, compare statistics, not single pieces);
    - numbers with no source.

## 2. How an agent picks a method
1. First try to make the thing directly in the sim (a real fall, real smoke, real water).
2. If the sim cannot do it, find the entry here that does it the way an old film team would. Reasons the sim cannot do it:
   - too big (a galaxy, a city);
   - too slow;
   - impossible (a person turning into blocks);
3. Prefer a TESTED entry. If only a NOT TESTED YET one fits, run its test first (rule 4).
4. Several methods may be stacked, for example stop trick + crumble + reverse. Each method in the stack is named on the receipt.
5. If nothing fits, write a new entry (section 4). Do not improvise.

## 3. Contents (29 entries, all written Dec 8 2026)
- "Seat" is the seat that wrote the entry. W = WRITER, B = BUILDER.
- The batch-1 methods used in the first test (stop-motion-go-motion, crumble, reverse-footage) become TESTED when that test passes its checker.

| # | name | slug | version | batch | seat | written | test status |
|---|---|---|---|---|---|---|---|
| 1 | Reverse footage | reverse-footage | 1 | 1 | W | yes | NOT TESTED YET (first test) |
| 2 | Miniatures and forced perspective | miniatures-forced-perspective | 1 | 1 | W | yes | NOT TESTED YET |
| 3 | Haze and light beams | haze-light-beams | 1 | 1 | W | yes | NOT TESTED YET |
| 4 | Stop motion and go-motion (stop trick) | stop-motion-go-motion | 1 | 1 | W | yes | NOT TESTED YET (first test) |
| 5 | Crumble (blocks blown apart) | crumble | 1 | 1 | W | yes | NOT TESTED YET (first test) |
| 6 | Matte painting on glass (glass shot) | glass-matte | 1 | 1 | W | yes | NOT TESTED YET |
| 7 | Cloud tank | cloud-tank | 1 | 2 | W | yes | NOT TESTED YET |
| 8 | Melt | melt | 1 | 2 | W | yes | NOT TESTED YET |
| 9 | Sugar glass and squibs | sugar-glass-squibs | 1 | 2 | W | yes | NOT TESTED YET |
| 10 | Pyro with miniatures | pyro-miniatures | 1 | 2 | W | yes | NOT TESTED YET |
| 11 | Rain and snow machines | rain-snow-machines | 1 | 2 | W | yes | NOT TESTED YET |
| 12 | Pepper's ghost | peppers-ghost | 1 | 2 | W | yes | NOT TESTED YET |
| 13 | Rear and front projection | rear-front-projection | 1 | 2 | W | yes | NOT TESTED YET |
| 14 | Animatronics and puppetry | animatronics-puppetry | 1 | 2 | W | yes | NOT TESTED YET |
| 15 | Slit-scan | slit-scan | 1 | 2 | W | yes | NOT TESTED YET |
| 16 | Schufftan mirror | schufftan-mirror | 1 | 2 | W | yes | NOT TESTED YET |
| 17 | Oil and dye light shows | oil-dye-light-show | 1 | 2 | B | yes | NOT TESTED YET |
| 18 | Bigatures | bigatures | 1 | 2 | B | yes | NOT TESTED YET |
| 19 | Dry-for-wet | dry-for-wet | 1 | 2 | B | yes | NOT TESTED YET |
| 20 | Starfield on black velvet | starfield-velvet | 1 | 2 | B | yes | NOT TESTED YET |
| 21 | Kitbashing | kitbashing | 1 | 2 | B | yes | NOT TESTED YET |
| 22 | Practical lens flares | practical-lens-flares | 1 | 2 | B | yes | NOT TESTED YET |
| 23 | Rotating room | rotating-room | 1 | 2 | B | yes | NOT TESTED YET |
| 24 | Claymation | claymation | 1 | 2 | B | yes | NOT TESTED YET |
| 25 | Pinscreen | pinscreen | 1 | 2 | B | yes | NOT TESTED YET |
| 26 | Multiplane camera | multiplane-camera | 1 | 2 | B | yes | NOT TESTED YET |
| 27 | Silhouette puppets | silhouette-puppets | 1 | 2 | B | yes | NOT TESTED YET |
| 28 | Hanging miniatures | hanging-miniatures | 1 | 2 | B | yes | NOT TESTED YET |
| 29 | Vortex rings | vortex-rings | 1 | 2 | B | yes | NOT TESTED YET |

## 4. How to add a method
1. Check this table first. A trick may already be here under another name; each entry lists its "Also called" names.
2. Copy the entry format: methods/reverse-footage.md is the model. Put the headings in the same order.
3. Name the template, with RECALLED where it is from memory.
4. List the shelf pieces by file and call. Mark every missing piece as a GAP, with the smallest way to make it from the substances.
5. Write the Directions as numbered steps that someone could follow with only the shelf.
6. Write the smallest test that proves the method, with one measurement and a pass mark. Work the predicted number by hand first.
7. Run the test under the Rule of Three. Write the result into the entry and mark it TESTED.
8. Add a row to the table in section 3, with its version. A change to the method gives a new version number; a receipt names the version it used.
