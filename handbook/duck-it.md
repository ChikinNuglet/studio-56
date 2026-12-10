# Duck it

words: duck method approach build look make work improvise picture run whole dunk test watch time dial

**In plain words:** look at what you already have and make it work with what is in front of you, then put the whole thing in the
real world and watch what happens.

1. **Look first.** Search the shelf before you build (`bin/find.mjs`). The thing you need, or most of it, is often already there under
   another name: a shelf is a board on a cleat, a rope bridge is wire and planks. Hard, blank-page jobs are where looking matters most.
2. **Make it from what's there.** Build it from the shelf's materials and pieces, the way a person in a workshop would: cut, nail,
   glue, sew. Put in the real law and the real numbers (a density, a nail's grip formula), never a value that just looks right.
3. **Dunk it in the substance.** Build it, fill it, light it, picture it, and let the physics run it WHOLE: the shelf with its load,
   the boat in the water, the tree in the wind, the lamp in the room. Not one part at a time on a bench.
4. **Look at the picture.** Take a new picture of the current build and look at it. The picture tells you what you need: what is
   missing, what is wrong, what is next. Fix that piece, then run it whole again.
5. **Don't turn knobs one at a time.** Nudging one number until a result looks right is faking it. If the answer is wrong, a piece
   or a law is wrong or missing: find it.
6. **Slow things: use the time dial.** Rust, weathering, drying, ageing are too slow to watch. The time dial (`lib/stock/timedial.mjs`,
   `lib/stock/rust.mjs`, `wet.mjs` drying) runs them fast with the same laws.

A measured table of results is a shortcut, not a duck. Build the physics that makes the result; the measured table is the answer key
you check it against.

![Duck it, made in the studio](duck-it.png)

The picture above was made in the studio, not drawn: `node handbook/duck-it-picture.mjs` (run from a project, it writes a fresh copy to
`./studio56/handbook/`) builds the starter wall shelf from shelf
pieces, runs it whole under two loads, and draws each piece where the physics put it. Under the Wood Handbook line it holds; over it
the nails let go. Nothing was tuned between the two runs.
