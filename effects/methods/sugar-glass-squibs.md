# Sugar glass and squibs  (sugar-glass-squibs, version 1, Dec 8 2026)
- Also called: breakaway glass, candy glass, breakaways, bullet hits (here: hidden pushes only).
- Batch / test status: 2 / NOT TESTED YET.

## What it does on camera
- A window or bottle shatters on a light hit, into safe pieces.
- A surface jumps or bursts from a hidden push behind it.

## Why it works
- Cooked sugar sets into a glass with no crystals. It breaks like glass but at a much lower strength.
- A squib in real film is a small charge. Here it is replaced by a hidden mechanical push. The explosions rule means this book has nothing about making anything go off.

## The template
- Breakaway (sugar) glass: stage and film practice, 20th century (RECALLED). The method only.
- Fracture at a material's strength: breaking.mjs (MIT, the studio's own), on rigid.mjs welds.

## Shelf pieces
- breaking.mjs `B.pane({ w, h, t, material })`, `B.R.breaks`, `B.cracks()`.
- For the hidden push: touch.mjs `T.box` (a ram) with a set starting speed, or workshop.mjs `part('spring', dial)`.
- GAP: sugar glass is not a material. Smallest way to make it: a new BREAK row 'sugar glass' with
  - density about 1580 kg/m3 (sucrose, RECALLED);
  - strength and stiffness from a named source, which must be found before use (unknown here);
  - until then the method uses 'glass' and says so.
- GAP: no squib that goes off, on purpose. Never made.

## Directions
1. Make the pane with breaking.mjs, in its frame.
2. Hit it with the testbox steel ball or a pine ram at a set energy, or push it from behind with a hidden spring.
3. The welds break only where their stress passes the material's strength. Nothing chooses where it cracks.
4. Hidden push: a box behind the surface, out of the camera's view, given one speed at one moment.
5. Record every shard's pose and the list of breaks.

## Dials and real numbers
- Material strength: breaking.mjs BREAK rows (glass ft 45 MPa on the shelf).
- Hit energy in joules.
- Pane thickness.

## Tells
- Shards too even. Fix: increase the cut (rings x spokes).
- The ram visible in shot. Fix: hide it behind the set.
- A break before the hit. Fix: a weld that was too weak, or the pane was pre-stressed.

## The test
- A glass pane hit at 0.5 J (above the shelf's 0.29 J) and at 0.15 J.
- Pass mark: it breaks at 0.5 J and holds at 0.15 J, like breaking.mjs's own test.
- For sugar glass, once it has sourced numbers: it breaks at the sugar threshold, which is lower, and the glass beside it holds.

## Receipt fields
- `pane_material` ("glass" or "sugar glass", with its source)
- `hit_J`
- `push` (kind, speed, time)
- `breaks`
