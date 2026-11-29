# Blueprint: Wall shelf (pine cleat, nailed board)

**Category:** furniture · **GENERIC** (a stock piece or tool: reuse anywhere) · **Home:** any wall
Drawn by the Studio 56 Workshop's starter on its blueprint table. In the workshop: `/studio-56-workshop:starter` builds it, tests it and puts it on your shelf.

## What it is
A 600 mm shelf: a cleat held to the wall, a board nailed up under it, books on top.

## Parts (stock, by their shelf names)
- pine (material list: real density, specific gravity)
- rigid props (physics engine pile)
- 8d nail x2 (workshop fasteners, Wood Handbook grip)
- hand pin (holds the cleat to the wall)

## Sizes
- cleat 600 x 19 x 45 mm
- board 600 x 19 x 200 mm
- 8d common nails, 3.3 x 63.5 mm, driven up through the board into the cleat

## How it is made, step by step
1. Hold the cleat to the wall (level, 1.2 m up).
2. Lay the board under it, front edges flush.
3. Drive two 8d nails up through the board into the cleat, 500 mm apart.
4. Load the books slowly.

## Sketch
![Wall shelf (pine cleat, nailed board): side and front](wall-shelf.png)

## How it works
The nails hold the board up by friction: the wood fibres they pushed aside squeeze their shanks. Their grip is the Wood Handbook pull-out formula, so it comes from the wood: oak grips harder than pine.

## Its test (numbers)
- PASS  pine, 2 nails, 101.7 kg of books (under the 127.1 kg the nails should hold): held; nails grip 1260 N, load 1010.4 N
- PASS  pine, 2 nails, 158.9 kg of books (over the 127.1 kg the nails should hold): the nails pulled out and it fell; nails grip 1260 N, load 1571.6 N
- PASS  oak, 2 nails, 173 kg of books (under the 216.3 kg the nails should hold): held; nails grip 2138 N, load 1713.2 N
- PASS  oak, 2 nails, 270.4 kg of books (over the 216.3 kg the nails should hold): the nails pulled out and it fell; nails grip 2138 N, load 2668.7 N
- pine: about 127.1 kg of books is the most two nails should hold

## Sources
- USDA Forest Products Laboratory, Wood Handbook (FPL-GTR-282), nail withdrawal: p = 54.12 G^2.5 D L

## NOT checked
- the board bending or splitting (only the nails letting go is tested)
- how the cleat is fixed to a real wall (the wall here just holds it)
