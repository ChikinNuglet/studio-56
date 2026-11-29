
// testing in studio 56". Every object Studio 56's tests use, in one box, each with its real size and weight, where that comes from, and
// which test uses it. A test takes its things OUT of this box (never types its own sizes), so every test measures with the same ruler,
// the way a lab keeps its standard weights in one drawer. Rule 14 (clay is the control) starts here.
//
//   import { TESTBOX, take } from './testbox.mjs';
//   const ball = take('army ball');        // { r: 0.03175, mass: 1.043, drop: 2.0, ... }
//
// Everything is in metres, kilograms, newtons, seconds. Earth gravity (9.81), as the whole studio is.
export const TESTBOX = {
  // ---- THE CONTROL (the Army / NIJ clay test). The standard: NIJ 0101.06, US National Institute of Justice body-armour standard; the Army uses it.
  'army ball': { what: 'a steel ball', r: 0.03175, diameter: 0.0635, mass: 1.043, drop: 2.0,
    source: 'NIJ 0101.06 clay calibration: steel sphere 63.5 mm, 1043 g, dropped 2.0 m', usedBy: ['real-test / control-test.mjs (the clay drop)', 'control/export*.mjs (the dent still)', 'control/oobleck-test.mjs (the press, slow and fast)', 'control/oobleck-export.mjs'] },
  'army clay block': { what: 'a block of modelling clay', size: [0.16, 0.10, 0.16], material: 'modelling clay',
    pass: { dentMin: 0.022, dentMax: 0.028 }, settings: { edge: 1e-7, volume: 1e-5, substeps: 100, dent: { real: 'modelling clay' } },
    source: 'NIJ 0101.06: Roma Plastilina No. 1 conditioned until the drop dent is 22-28 mm; our block is a piece of it (size ours)', usedBy: ['control-test.mjs', 'control/export.mjs', 'control/mpm-drop.mjs'],
    note: 'clay keeps its dent only on these firm settings; on the loose "clay" dial mark it springs most of the way back (found Nov 19, the oobleck still)' },

  // ---- FOR CLOTH, PAPER AND WIRE: held out level by one end, how far the free end droops (REAL-TEST.md)
  'cloth strip': { what: 'a strip of cotton held out flat by one end', length: 0.05, width: 0.03, material: 'cotton', realDroop: 0.89, source: 'REAL-TEST.md (droop as a share of length)', usedBy: ['real-test.mjs'] },
  'paper strip': { what: 'a strip of printer paper held out flat', length: 0.10, width: 0.03, material: 'printer paper', realDroop: 0.28, source: 'REAL-TEST.md', usedBy: ['real-test.mjs'], note: 'the studio cannot match it yet (fabric is too floppy)' },
  'card strip': { what: 'a strip of card held out flat', length: 0.20, width: 0.03, material: 'cardboard', realDroop: 0.18, source: 'REAL-TEST.md', usedBy: ['real-test.mjs'], note: 'cannot match yet' },
  'copper wire': { what: '1 mm copper wire held out', length: 0.30, d: 0.001, material: 'copper', realDroop: 0.041, source: 'REAL-TEST.md', usedBy: ['real-test.mjs'] },
  'steel wire': { what: '1 mm steel wire held out', length: 0.30, d: 0.001, material: 'steel wire', realDroop: 0.021, source: 'REAL-TEST.md', usedBy: ['real-test.mjs'] },

  // ---- FOR SOFT LUMPS: a cube sitting on a table, how much it squashes under its own weight
  'squash cube': { what: 'a 5 cm cube on a table', size: 0.05, real: { jelly: 0.05, playdough: 0.002 }, source: 'REAL-TEST.md (share of its height)', usedBy: ['real-test.mjs'] },

  // ---- FOR EVERY MATERIAL ON THE LIST: made once and dropped (weight and sanity)
  'material cube': { what: 'a 10 cm cube of any solid or moldable material', size: 0.10, usedBy: ['control/materials-test.mjs'] },
  'material sheet': { what: 'a 30 x 30 cm sheet of any cloth or paper', size: 0.30, usedBy: ['control/materials-test.mjs'] },
  'material wire': { what: 'a 30 cm length of any wire', length: 0.30, usedBy: ['control/materials-test.mjs'] },

  // ---- FOR FASTENERS: the workshop pull test and the hinge
  'pull rig': { what: 'a pine board held up (30 x 1.9 x 9 cm) and a pine block nailed or screwed under it (30 x 10 x 9 cm); the weight is let on slowly over 2 s',
    top: [0.3, 0.019, 0.09], block: [0.3, 0.1, 0.09], material: 'pine', ramp: 2.0, usedBy: ['control/fasten-test.mjs'],
    expect: { '8d nail': 1476, '#8 wood screw': 3786 }, source: 'grip from the USDA Wood Handbook formulas (fasteners.mjs)' },
  'hinge flap': { what: 'a post (7 x 140 x 7 cm) with a board (50 x 2 x 30 cm) hinged along its edge, let fall', post: [0.07, 1.4, 0.07], flap: [0.5, 0.02, 0.3], usedBy: ['control/fasten-test.mjs'] },

  // ---- FOR OOBLECK: a lump in a tub
  'oobleck tub': { what: 'a 14 cm square tub (four walls, a floor)', half: 0.07, usedBy: ['control/oobleck-test.mjs', 'control/oobleck-export.mjs'] },
  'test lump': { what: 'a 10 x 6 x 10 cm lump, made 1 cm off the floor', size: [0.10, 0.06, 0.10], lift: 0.01,
    note: 'made 1 cm up because the cage sticks out ~3 mm past the shape, and a cage born inside the floor is thrown out of it', usedBy: ['control/oobleck-test.mjs', 'control/oobleck-export.mjs'] },
  'press speeds': { what: 'how fast the army ball is pushed in', slow: 0.02, fast: 2.0, hold: 0.5, usedBy: ['control/oobleck-test.mjs'] },

  // ---- FOR WET (Nov 21, team The Wringer): a towel on the line and a strip of paper holding a filling cup
  'bath towel': { what: 'a cotton terry bath towel, pinned along its top edge', size: [0.7, 1.4], material: 'cotton terry', wind: 5, soakedHolds: 3.0, usedBy: ['control/wet-test.mjs'],
    source: '550 g/m2 (retail guides); holds 2.84-4.0 g/g (patents); wind 5 m/s square on, Cd 1.17 flat plate' },
  'tear strip': { what: 'a 15 mm x 10 cm strip of printer paper hung from its top, a cup at the bottom filling with water until it tears', width: 0.015, length: 0.10, material: 'printer paper',
    expect: { dryKg: 3.058, wetKg: 0.153 }, source: 'ISO 1924 tensile width 15 mm; 25 N m/g across the grain (bindery.mjs); wet 5% (wet.mjs)', usedBy: ['control/wet-test.mjs'] },
  // ---- FOR WHOLE THINGS: the bed's load test
  'mattress load': { what: '70 kg shared over the slats (a person, spread the way a mattress spreads them)', kg: 70, usedBy: ['a bed test'],
    note: 'a single 1.7 m box falls through the slats: the engine only feels contact at a box\'s corners' },
};

/** Take a thing out of the testing box (a copy: a test can never bend the box's own). */
export function take(name) { const t = TESTBOX[name]; if (!t) throw new Error('testbox: no "' + name + '" in the box. In it: ' + Object.keys(TESTBOX).join(', ')); return JSON.parse(JSON.stringify(t)); }
