# Rotating rooms  (rotating-room, version 2, 2026-12-08)
Also called: rotating set, tumble room, walking on the ceiling.
Batch / test status: 2 / NOT TESTED YET

## What it does on camera
The room seems to tip and things climb the wall. Really, the room turns with the camera bolted to it, and gravity stays down.

## Why it works
The camera turns with the room, so the room looks still. Gravity is true in the world, so loose things fall toward a wall in the picture.

## The template
- Newtonian gravity and rigid rotation: public-domain laws.
- Rotating-set film practice: RECALLED (a 1951 musical's ceiling dance), version not known, public-domain method.

## Shelf pieces
- `lib/stock/touch.mjs`.
- `lib/stock/breaking.mjs` welds.
- `physics/src/rigid.mjs` R.axle, R.motor.
- three.js camera parented to the room body.
- Not this method: `lib/stock/gravity.mjs` (per-surface gravity is the opposite trick).
- GAP: compound body. rigid.mjs bodies are single boxes. Smallest make: the four walls as boxes joined by breaking.mjs welds whose strength is far above the load. They are reported as WELDS with their peak force, never as pins. The axle and motor go on one wall.

## Directions
1. Build four pine wall boxes, welded at the corners. Put an axle on one wall about the room's centre along z.
2. Motor: set rpm, torque limit enough for the room.
3. Put loose touch boxes inside, all with mass.
4. Each frame, set the camera matrix from the axled wall's body.matrix. Side-on, the subject's place in the middle.
5. Run. Loose things slide by real gravity.
6. The subject only as itself, moved as a whole if at all, never deformed.

## Dials and real numbers
- 1-5 rpm (pick). Keep ω²r much less than g: 5 rpm at r = 2 m gives 0.55 m/s² (checked).

## Tells
| tell | fix |
|---|---|
| lamps and cloth swing "wrong" in frame | correct; keep it |
| camera shake the room does not share | bolt the camera |
| early slide | the TOUCH.pair friction |
| a weld that breaks | raise its strength; report it |

## The test
A 4 m welded pine room at 2 rpm with one loose pine box.
- Measure: (a) in world space, the box's angle from straight down, which stays under atan(μs) while it sticks, then the box falls to the low wall; (b) in camera space, the box's angle.
- Pass: (b) equals the room angle ±2°; no weld breaks; the only mass-0 thing is the axle's world anchor.

## Receipt fields
`dials.rpm`, `dials.torque`, `dials.welds` (count, peak force/strength), `dials.camera_parent`, `dials.loose_props`.
