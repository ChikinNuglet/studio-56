# The four forms against real stuff

words: cloth paper card wire copper steel jelly playdough droop sag squash stiff stiffness real test forms fabric

Do the shelf's four forms (playdough, fabric, wire, solid) behave like the real thing at real size? Run the workshop's `lib/stock/real-test.mjs`.
Real targets come from published values and the standard beam and self-weight formulas. Typical values; real samples vary.

**Held out level by one end, how far the free end droops (share of its length)**

| thing | real | studio | can it match? |
|---|---|---|---|
| cotton cloth, 5 cm | 0.89 | about 1.0 | close enough: both just hang |
| printer paper, 10 cm | 0.28 | about 1.0 | **no** |
| card, 20 cm | 0.18 | 0.94 at the stiffest | **no** |
| copper wire 1 mm, 30 cm | 0.041 | wire dial about 0.87 | **yes** |
| steel wire 1 mm, 30 cm | 0.021 | wire dial about 0.9 | **yes** |

**A 5 cm cube sitting on a table, how much it squashes under its own weight:** jelly about 5% (studio 4.6%, yes); playdough about
0.2% (studio 0.7% at its firmest, close, not quite).

**What it tells the next builder**
- Wire works with real numbers at this length (not checked at other lengths).
- Fabric's stiffness does nothing at real size: paper and card that hold themselves out are thin SOLIDS, not fabric. Make a thing from
  what it has to DO: fabric only for the part that flops (`lib/stock/paper.mjs` makes paper this way).
- In the engine, clay softness is per shape, not per material: a 50 cm cube squashes LESS than a 5 cm one, the opposite of real life.
  Test clay at the size you use it.
