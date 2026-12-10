

import * as MPM from './mpm.mjs';
import { MATERIALS } from './materials.mjs';

const lab = (v, unit, is, src) => ({ v, unit, is, src });
const mm = x => x / 1000;
const G = 9.80665;

// ============================================================================================ THE TOOLS (real bodies)
// Hand sizes: a hand-anthropometry handout (Fall 2012 course notes, found by web search Dec 3 2026; its source study is not named in it):
// index finger breadth 16 / 18 / 20 mm (5th / 50th / 95th percentile), thumb breadth 17 / 19 / 21 mm. A fingertip pad is modelled as a RIGID
// sphere of half the breadth (OURS; a real pad is soft: GAP logged, "finger pad compliance"). Pinch strength ceiling: an average maximum
// fingertip pinch of 65 N for young healthy adults (cited in a CDC/NIOSH-hosted study found by web search Dec 3 2026; not re-read).
export const HAND = {
  finger: lab([16, 18, 20], 'mm breadth (5/50/95 pct)', 'SOURCED', 'hand-anthropometry handout (Fall 2012), via web search Dec 3 2026; source study not named'),
  thumb: lab([17, 19, 21], 'mm breadth (5/50/95 pct)', 'SOURCED', 'same handout'),
  palm: lab([76, 85, 95], 'mm hand breadth (5/50/95 pct)', 'RECALLED', 'adult hand breadth at the metacarpals, typical anthropometry tables (ANSUR-style), not re-read'),
  pinchMax: lab(65, 'N', 'SOURCED', 'average maximum fingertip pinch force, young healthy adults: cited in a CDC-hosted study (stacks.cdc.gov 153551), via web search Dec 3 2026, not re-read'),
};
export const TOOLS = {
  fingertip: { what: 'the pad of an index finger: pokes, dimples, rubs smooth', material: 'skin (rigid here: GAP)',
    body: { shape: 'sphere', r: lab(9, 'mm', 'SOURCED', 'half the 50th-percentile index finger breadth 18 mm (HAND.finger); range 8-10') },
    push: lab(10, 'N', 'OURS', 'a firm poke; any push up to HAND.pinchMax'), speed: lab(10, 'mm/s', 'OURS', 'a slow hand') },
  thumb: { what: 'the pad of a thumb: presses a thumb dent, pinches against a finger', material: 'skin (rigid here: GAP)',
    body: { shape: 'sphere', r: lab(9.5, 'mm', 'SOURCED', 'half the 50th-percentile thumb breadth 19 mm (HAND.thumb); range 8.5-10.5') },
    push: lab(20, 'N', 'OURS', 'a firm thumb press'), speed: lab(10, 'mm/s', 'OURS', 'a slow hand') },
  palm: { what: 'a flat palm: squashes, flattens, pats', material: 'skin (rigid here: GAP)',
    body: { shape: 'box', size: lab([85, 10, 85], 'mm', 'RECALLED', 'square of the 50th-percentile hand breadth 85 mm (HAND.palm)') },
    push: lab(60, 'N', 'OURS', 'leaning on a palm'), speed: lab(20, 'mm/s', 'OURS', 'a slow hand') },
  'rolling pin': { what: 'a hard maple cylinder rolled over the clay at a set gap: flattens it and spreads it out, the volume kept',
    material: 'hard maple', // on the shelf: materials.mjs 'hard maple' 705 kg/m3 (Wood Handbook SG 0.63)
    body: { shape: 'cylinder', r: lab(25.4, 'mm', 'SOURCED', 'a 2 in barrel: home pins run 2-2.5 in (BestReviews), e.g. a 15 in x 2 in maple pin and a 10 x 2 in wood pin (retail listings), pro pins to 3.25 in (Ateco 18 x 3 1/4); web search Dec 3 2026'),
      len: lab(380, 'mm', 'SOURCED', 'a 15 in barrel: "for most tasks 15 to 16 inches" (BestReviews via search, Dec 3 2026); range 10-19 in') },
    gap: lab(5, 'mm', 'OURS', 'a common sheet thickness for modelling; any gap the word asks'), speed: lab(50, 'mm/s', 'OURS', 'a slow roll'),
    kg() { const r = this.body.r.v / 1000, L = this.body.len.v / 1000; return MATERIALS['hard maple'].density * Math.PI * r * r * L; } },
  chopsticks: { what: 'two thin tapered wooden sticks: pick up, poke, score a line, pinch a small bit between the tips',
    material: 'hard maple', // bamboo is not on the shelf (GAP logged): a wooden pair in hard maple stands in
    body: { shape: 'cylinder', len: lab(230, 'mm', 'SOURCED', 'Japanese adult standard 230 mm (retailer: "At 230mm they are the standard Japanese adult length"); Chinese 250-280 mm; web search Dec 3 2026'),
      tip: lab(1.8, 'mm', 'SOURCED', 'a bamboo pair\'s listed tip 1.8 mm (product spec via web search Dec 3 2026); a Japanese design 1.5 mm; Chinese tips blunter (no mm found)'),
      butt: lab(7, 'mm', 'GUESS', 'no butt diameter found') },
    squeeze: lab(1, 'N', 'OURS (GAP: not sourced)', 'a light chopstick grip; no measured chopstick squeeze found'), speed: lab(10, 'mm/s', 'OURS', 'a slow hand') },
  tweezers: { what: 'two spring steel arms joined at one end, fine tips: pinch, pluck small bits, place them', material: 'steel',
    body: { shape: 'none (closed form only)', len: lab(120, 'mm', 'SOURCED', 'Edmund Optics stainless tweezers #13908: length 120 mm'),
      tip: lab(0.5, 'mm', 'SOURCED', 'Edmund #13908: tip width 0.5 mm'), open: lab(10, 'mm', 'SOURCED', 'Edmund #13908: tip to tip open 10 mm'),
      armWidth: lab(8, 'mm', 'GUESS', 'not listed') },   /* round 2 (B3): the arm thickness was FITTED to the tip force; dropped. The tip force below is used as sourced, no spring row */
    tipForce: lab(2.4517, 'N', 'SOURCED', 'Edmund #13908 "holding strength 250 g" = 0.250 x 9.80665 N at the tips, closed'),
    closedFormOnly: 'NOT a body: grip, pluck and place are closed form; no tweezer tip touches the MPM clay (round 2, B2)',
    speed: lab(5, 'mm/s', 'OURS', 'a careful hand') },
  wire: { what: 'a clay cutter: a thin steel wire pulled taut and drawn through the clay', material: 'steel',
    body: { shape: 'cylinder', r: lab(0.25, 'mm', 'RECALLED', 'clay cutting wires are about 0.3-0.6 mm (potters\' supply listings as remembered, not looked up)') },
    speed: lab(20, 'mm/s', 'OURS', 'a steady draw'),
    note: 'NOT WIRED to the words: a 0.5 mm wire is far below the MPM grid; the tie-out draws a 5 mm rod through a block (GAP logged)' },
  knife: { what: 'the workbench scalpel (workshop.mjs TOOLS.scalpel): cuts a line exactly', material: 'steel', from: 'workshop.mjs TOOLS.scalpel',
    body: { shape: 'box', size: lab([0.5, 30, 20], 'mm', 'GUESS', 'a blade edge drawn as a thin plate') }, speed: lab(20, 'mm/s', 'OURS', ''), note: 'NOT WIRED: listed, no MPM motion uses the knife yet (a word that names it is refused)' },
  stamp: { what: 'a flat-faced stamp pressed in: leaves its face as a print (a disc here; any pattern of the same area pushes the same)', material: 'hard maple',
    body: { shape: 'cylinder', r: lab(10, 'mm', 'OURS', 'a 20 mm stamp'), len: lab(30, 'mm', 'OURS', '') }, depth: lab(2, 'mm', 'OURS', 'a print'), speed: lab(10, 'mm/s', 'OURS', '') },
};

// ============================================================================================ THE BARK (formula, source, control)
// The control clay: sigma_y 100 kPa, rigid-perfectly plastic, frictionless contacts. Its answers were worked by hand at 11:15 Dec 3 2026
// (scratch-cb/hand.py) BEFORE any run. `band` is the honest spread of the formula's own constant (named), never a fudge for a miss.
export const CONTROL_CLAY = { flowStress: 1e5, why: 'a stated control value (inside the plasticine scatter, 76-670 kPa), not a material pick: the bark tests the solver' };
const SQ3 = Math.sqrt(3);
export const BARK = {
  press: { formula: 'F = c sigma_y A (flat punch; c = 3 Tabor; 2.85 Tresca .. 3.29 von Mises for a circular flat punch, Shield 1955: p = 5.69 k)',
    source: 'D. Tabor, The Hardness of Metals (Oxford 1951), H ~ 3 Y; R.T. Shield, "On the plastic flow of metals under conditions of axial symmetry", Proc. R. Soc. A 233 (1955): p = 5.69 k. RECALLED, not re-read',
    f: ({ sy, d, c = 3 }) => c * sy * Math.PI * (d / 2) ** 2,
    control: { given: 'a 20 mm flat punch kept moving into a deep block of the control clay', answer: 94.248, unit: 'N', band: [89.378, 103.201], bandWhy: 'c from Tresca 2.845 to von Mises 3.285 (Shield 1955); the MPM law is von Mises, so the band, not 3, is the honest ask' },
    path: 'settle', pathWhy: 'the end depth and the force at it are all the word needs' },
  poke: { formula: 'depth = F / (2 pi R c sigma_y)  (Meyer: F = c sigma_y pi a^2, a^2 = 2 R depth, no pile-up)',
    source: 'E. Meyer (1908) mean pressure over the projected contact; Tabor 1951 c ~ 3; RECALLED, not re-read',
    f: ({ sy, R, F, c = 3 }) => F / (2 * Math.PI * R * c * sy),
    control: { given: 'a 9 mm fingertip sphere pushed into a flat block of the control clay with 10 N', answer: 0.5895, unit: 'mm', band: [0.5383, 0.6216], bandWhy: 'c 3.285 .. 2.845 (as press)' },
    path: 'settle', pathWhy: 'a slow poke: the dent is the end state' },
  squash: { formula: 'h1 = sigma_y V / F  (frictionless homogeneous upsetting of a perfectly plastic cylinder: F = sigma_y A1, A1 h1 = V)',
    source: 'Kalpakjian & Schmid, Manufacturing Engineering and Technology, open-die forging (slab method, mu = 0); RECALLED, not re-read',
    f: ({ sy, V, F }) => sy * V / F,
    control: { given: 'a 40 mm x 40 mm cylinder of the control clay squashed by a frictionless palm with 200 N (it starts to flow at 125.66 N)', answer: 25.133, unit: 'mm', band: null, bandWhy: 'exact for a frictionless perfectly plastic cylinder' },
    path: 'settle', pathWhy: 'the flattened height is the end state' },
  roll: { formula: 't1 = gap; L1 = L0 t0 / t1 (plane strain, the volume kept, width kept); roll force P ~ (2/sqrt3) sigma_y w sqrt(R dh) reported, not keyed (valid for contact length / thickness > 1; a pin on a thick sheet is below that)',
    source: 'Kalpakjian & Schmid, flat rolling: roll force F = L w Y_avg, L = sqrt(R dh), plane-strain factor 1.15; RECALLED, not re-read',
    f: ({ t0, L0, gap }) => ({ t1: gap, L1: L0 * t0 / gap }),
    control: { given: 'a 20 mm thick, 50 wide, 80 long slab rolled once at a 15 mm gap with a 2 in pin (R 25.4 mm)', answer: { t1: 15, L1: 106.667 }, unit: 'mm', band: null, bandWhy: 'thickness and volume are geometry; width spread for w/L_c = 4.4 not keyed (reported)', force: { P: 65.06, unit: 'N', note: 'L_c/h = 0.64 < 1: a low bound only' } },
    path: 'settle', pathWhy: 'one pass is a moving contact, but its end (the sheet at the gap) is all the word needs; full path only for the control' },
  pinch: { formula: 'wall t1 = the pads\' gap (+ springback sigma_y/E of it); F >= sigma_y A_pad (uniaxial) .. (2/sqrt3) sigma_y A_pad (plane strain): a LOWER bound, overhang raises it. ALL ROUND (3.8, fix round Dec 4 eve): pinch, then TURN WITH THE PADS STILL CLOSED: thumb and finger held at the gap and walked round the rim in 5 deg steps (a sweep, no gaps between stations), then the wall read every 5 deg and the thickest spots out of band pinched again (at most 4 a round, 3 rounds). The old stations one pad radius apart (N = ceil(2 pi r_mid / r_pad)) left scallops: thin at the stations, untouched between (the checker, 2.6-5.8 mm round one ring)',
    source: 'von Mises plane-strain factor 2/sqrt3 (Hill, The Mathematical Theory of Plasticity, 1950); RECALLED. Station spacing one pad radius: OURS, FAILED (scallops). The sweep (pads kept closed while the pot turns): OURS, after the pinch pot\'s "pinch, turn, pinch" (RECALLED); a slick pad slides (clay-tool friction is the logged GAP, slick everywhere)',
    f: ({ sy, dPad, gap }) => ({ t1: gap, Fmin: sy * Math.PI * (dPad / 2) ** 2, Fps: 2 / SQ3 * sy * Math.PI * (dPad / 2) ** 2 }),
    stations: ({ rMid, rPad }) => Math.ceil(2 * Math.PI * rMid / rPad),
    control: { given: 'thumb and finger pads (18 mm) closed on a 10 mm wall to a 6 mm gap', answer: { t1: 6 }, unit: 'mm', band: null, force: { atLeast: 25.447, ps: 29.384, unit: 'N' }, bandWhy: 'the wall is the gap (geometry); the force is a lower bound and must be under HAND.pinchMax 65 N for a hand to do it',
      around: { given: 'a rim of mid radius 11 mm pinched with a 9 mm fingertip', answer: 8, unit: 'stations all round (5 on the half model: 0, 45, 90, 135, 180 deg)', wallBand: 'gap - h .. gap + (sigma_y/E) gap + h (h = dx/2, one point spacing)' } },
    path: 'full', pathWhy: 'two bodies (thumb inside, finger outside) move at once: sim.settle drives one tool; the old one-pad pinch on the jump path hit the 40,000-step cap (450 s, settled: false, Claude\'s pot Dec 4)' },
  round: { formula: 'rolling between two flat palms = squeezing to one width d from K directions Delta = 180/K apart: every squeezed width ends at d (+ springback eps_y d), and any width between two squeezed ones is at most d / cos(Delta/2) (the support function is sublinear: h(a u1 + b u2) <= a h(u1) + b h(u2)); K is the least with (d/2)(1/cos(Delta/2) - 1) <= h (one point spacing). The volume is kept: |dV/V| <= 3 sigma_y / K_bulk',
    source: 'convex geometry: the support function of a convex body is sublinear (any convex-bodies text, e.g. R. Schneider, Convex Bodies: The Brunn-Minkowski Theory, 1993); RECALLED, not re-read. Tabor 1951 mean contact pressure c sigma_y, c ~ 3 (as press); K_bulk = E / (3 (1 - 2 nu)) (linear elasticity)',
    f: ({ d, h, eY }) => { const K = Math.ceil(Math.PI / (2 * Math.acos(1 / (1 + 2 * h / d)))), D = Math.PI / K; return { K, deltaDeg: D * 180 / Math.PI, band: [d - h, d / Math.cos(D / 2) + eY * d + h] }; },
    control: { given: 'an ellipsoid lump 30 x 20 x 20 mm (long way along x) rounded with the palms, dx 2.5 mm (h 1.25), plasticine eps_y 0.02', answer: { d: 20, K: 4, band: [18.75, 23.298] }, unit: 'mm', band: null,
      bandWhy: 'd = the narrowest plan width; the band is the bound itself (d - h for the lattice .. d/cos 22.5 + eps_y d + h)', volume: { atMost: 0.018, why: '3 x 100 kPa / 16.67 MPa' } },
    path: 'full', pathWhy: 'two palms move at once (sim.settle drives one tool)' },
  stretch: { formula: 'F = sigma_y A0 at first flow (perfectly plastic: it necks at once); with hardening sigma = K eps^n it necks at eps = n (Considere)',
    source: 'A. Considere (1885) necking criterion d(sigma)/d(eps) = sigma; Hollomon fit of plasticine sigma = 135.6 eps^0.25 kPa (the ring-compression study a studio team found)',
    f: ({ sy, d }) => sy * Math.PI * (d / 2) ** 2,
    control: { given: 'a 20 mm rod of the control clay pulled at its ends', answer: 31.416, unit: 'N', band: null, bandWhy: 'exact for a perfectly plastic bar (the MPM law has no hardening: necking starts at once)' },
    path: 'full', pathWhy: 'a neck running down to a break is motion: the full path, once A\'s crack event is on' },
  bend: { formula: 'M_p = sigma_y d^3 / 6 (solid round, fully plastic); three-point load P = 4 M_p / L; outer strain d / (2 rho) (crack past A\'s limit)',
    source: 'plastic section modulus of a circle Z_p = d^3/6 (any plastic-design text, e.g. Neal, The Plastic Methods of Structural Analysis); RECALLED',
    f: ({ sy, d, L }) => 4 * (sy * d ** 3 / 6) / L,
    control: { given: 'a 20 mm rod of the control clay over two supports 100 mm apart, pushed at mid-span', answer: 5.333, unit: 'N', band: null, bandWhy: 'exact plastic collapse (gravity left out)' },
    path: 'settle', pathWhy: 'the bent end shape; full only if the word bends until it cracks' },
  cut: { formula: 'P = (2 + pi) (sigma_y / sqrt3) d w = 2.968 sigma_y d w (a wire of diameter d through a block w wide, as a plane-strain flat punch of width d)',
    source: 'L. Prandtl (1920) flat punch p = (2 + pi) k; Hill 1950; k = sigma_y / sqrt3 (von Mises). The wire as a flat punch of its width: OURS (a round wire sits within ~10% of a flat one in the classical slip-line results, RECALLED)',
    f: ({ sy, d, w }) => (2 + Math.PI) / SQ3 * sy * d * w,
    control: { given: 'a 5 mm rod drawn down through a 50 mm wide block of the control clay (the full path can\'t hold a 0.5 mm wire)', answer: 74.212, unit: 'N', band: null, bandWhy: 'a round wire vs a flat punch: reported, see source' },
    path: 'settle', pathWhy: 'a cut is the end state (two pieces); GAP: MPM rejoins clay behind the wire unless the crack law opens it' },
  stamp: { formula: 'as press: F = c sigma_y A_face; the print depth is the stamp\'s set depth', source: 'as press', f: ({ sy, A, c = 3 }) => c * sy * A,
    control: { given: 'as press (a 20 mm disc stamp IS the press control)', answer: 94.248, unit: 'N', band: [89.378, 103.201], bandWhy: 'as press' }, path: 'settle', pathWhy: 'as press' },
  smooth: { formula: 'a bump of contact radius a flattens under a rubbing pad when F > c sigma_y pi a^2', source: 'as press (Tabor 1951)',
    f: ({ sy, a, c = 3 }) => c * sy * Math.PI * a * a,
    control: { given: 'a 2 mm-radius bump under a fingertip', answer: 3.770, unit: 'N', band: [3.575, 4.128], bandWhy: 'c as press' },
    path: 'jump', pathWhy: 'bumps of a few mm are under the MPM grid: closed form only (GAP: smoothing below the grid)' },
  twist: { formula: 'T = (2 pi / 3) (sigma_y / sqrt3) r^3 (fully plastic torsion of a solid round bar)', source: 'Nadai / Hill 1950, fully plastic torque of a round bar; RECALLED',
    f: ({ sy, r }) => 2 * Math.PI / 3 * sy / SQ3 * r ** 3,
    control: { given: 'a 20 mm rod of the control clay twisted', answer: 0.12092, unit: 'N m', band: null, bandWhy: 'exact' },
    path: 'jump', pathWhy: 'GAP: no turning tool in mpm.mjs yet (sim.tool moves, does not spin)' },
  grip: { formula: 'two tips hold a piece when 2 mu N >= m g; the tips dent it when N > c sigma_y A_tip (else it lifts clean)', source: 'Coulomb friction; Tabor 1951 for the dent; mu clay|wood 0.60 is a PICK (GAP, not sourced); the chopsticks\' 1 N squeeze is OURS (GAP). So the grip is a GAP-bound formula, NOT a tie-out, and the words read no lift from it (round 2, B3/B4)',
    f: ({ sy, m, mu, dTip, c = 3 }) => ({ Nmin: m * G / (2 * mu), Ndent: c * sy * Math.PI * (dTip / 2) ** 2 }),
    control: { given: 'chopsticks (1.8 mm tips) lift a 2 g crumb of the control clay', answer: { Nmin: 0.01635, Ndent: 0.7634 }, unit: 'N', band: null, bandWhy: 'mu is a pick: the grip is a GAP-bound number; the dent limit is the material' },
    path: 'settle', pathWhy: 'a lift is a hold, not a motion' },
  score: { formula: 'a tip of width d dragged at depth h ploughs a groove: F ~ c sigma_y d h; the groove depth is the set depth', source: 'ploughing as a moving flat punch of the frontal area (OURS from Tabor 1951)',
    f: ({ sy, d, h, c = 3 }) => c * sy * d * h,
    control: { given: 'a chopstick tip (1.8 mm) dragged 1 mm deep', answer: 0.540, unit: 'N', band: [0.512, 0.591], bandWhy: 'c as press' },
    path: 'settle', pathWhy: 'the groove is the end state (a 1-2 mm groove needs a fine grid: the words run reads depth only where the grid can)' },
  pluck: { formula: 'tweezers hold with 2 mu F_tip; a bit comes off when sigma_y A_neck < 2 mu F_tip', source: 'Edmund #13908 tip force 2.45 N (SOURCED); tensile flow at the neck (perfect plasticity)',
    f: ({ sy, dNeck, Ftip, mu }) => ({ pull: sy * Math.PI * (dNeck / 2) ** 2, hold: 2 * mu * Ftip }),
    control: { given: 'tweezers pluck a bump with a 3 mm neck from the control clay', answer: { pull: 0.7069, hold: 2.9420 }, unit: 'N', band: null, bandWhy: 'mu a pick (as grip)' },
    path: 'full', pathWhy: 'a neck drawing out and letting go is motion' },
  place: { formula: 'a placed bit does not dent what it sits on while m g / A < c sigma_y', source: 'as press', f: ({ sy, m, A, c = 3 }) => ({ p: m * G / A, limit: c * sy }),
    control: { given: 'a 2 g crumb set on a 5 mm-wide contact', answer: { p: 998.8 }, unit: 'Pa', band: null, bandWhy: 'far under 300 kPa: no dent' }, path: 'jump', pathWhy: 'nothing flows' },
};

// ============================================================================================ THE WORDS (the synonym list for shaping)
// Each everyday word -> a motion and the tool that does it. `does` says what the clay does; GAP rows are honest about what can't be done
// physically yet. The word core (tools/wordcore.py) widens these further through the 71,000-word list when studio56.py looks them up.
export const WORDS = {
  squash: { tool: 'palm', words: 'flatten|squash|squish|mash|smash|splat|pat down|press flat|level', does: 'the palm comes down; the lump flows out sideways, the volume kept; height from sigma_y V / F' },
  roll: { tool: 'rolling pin', words: 'roll out|roll|roll flat|sheet|thin out|flatten with a pin|rolling pin', does: 'the pin rolls over at a set gap; the clay comes out at the gap and spreads along the roll' },
  poke: { tool: 'fingertip', words: 'poke|prod|dimple|jab|push a finger|finger dent', does: 'a fingertip pushes in with a set force; the dent depth comes from the clay\'s flow stress' },
  press: { tool: 'thumb', words: 'press|thumbprint|indent|push in|sink|dent|press a dent|thumb dent', does: 'a thumb pad pushes in; a deeper, wider dent than a fingertip' },
  pinch: { tool: 'thumb+finger', words: 'pinch|nip|thin the edge|pinch a rim|pinch a spout|lip|pinch around|pinch the wall|thin the wall', does: 'two pads close on a wall to a gap; the wall thins to the gap and the clay goes out and up ("around the rim", "the wall thin", "N mm thick": the builder\'s pinch all round, Dec 4)' },

  round: { tool: 'palm', words: 'round|round off|round out|round it off|roll it round|roll into a ball|roll it into a ball|roll a ball|ball up|ball it up|make a ball', does: 'two palms cup the lump and roll it between them: it comes out rounder, the volume kept (the builder, MOTIONS.round)' },
  stretch: { tool: 'two hands', words: 'stretch|pull|draw out|elongate|lengthen', does: 'pulled at both ends: it flows at sigma_y A0 and necks (cracks past A\'s limit)' },
  bend: { tool: 'two hands', words: 'bend|fold|curve|arch|kink', does: 'a rod bends at its plastic moment; too sharp a bend cracks the outside' },
  cut: { tool: 'wire', words: 'cut|slice|sever|trim|chop|divide|split|wire cut', does: 'CLOSED FORM on a lump (NOT WIRED: the wire is below the grid, the knife has no motion): a wire or blade goes through; two pieces (GAP: MPM rejoins behind the wire without A\'s crack)' },
  score: { tool: 'chopsticks', words: 'score|scratch|incise|groove|a line|lines|mark|engrave|a circle|a ring', does: 'a tip dragged at a set depth ploughs a groove: straight across, or along a path read off the lump\'s own surface ("around the rim", "around the middle", "a circle on the top", Dec 4)' },
  stamp: { tool: 'stamp', words: 'stamp|imprint|emboss|print|impress|seal', does: 'a flat face pressed to a set depth leaves its print' },
  smooth: { tool: 'fingertip', words: 'smooth|rub|polish|burnish|even out', does: 'a rubbing pad flattens every bump whose contact can\'t carry the push (closed form only: GAP below the grid)' },
  grip: { tool: 'tweezers', words: 'pick up|lift|grab|grip', does: 'CLOSED FORM, no tool touches the clay: two tips would squeeze a piece and lift it by friction (the friction and the chopsticks\' squeeze are GAPs, so whether it lifts is not said)' },
  pluck: { tool: 'tweezers', words: 'pluck|tweeze|pull off|nip off|pick off', does: 'CLOSED FORM, no tool touches the clay: tweezer tips (2.45 N, sourced) would hold a bit and pull until its neck flows apart' },
  place: { tool: 'tweezers', words: 'place|set down|put down|drop on|put on', does: 'CLOSED FORM, no tool touches the clay: a bit is set down; it does not dent what it sits on (sticking: GAP, no adhesion law)' },
  twist: { tool: 'two hands', words: 'twist|wring', does: 'GAP: no turning tool in the MPM yet; closed-form torque only' },
  join: { tool: 'thumb', words: 'join|stick|attach|merge|weld|blend', does: 'GAP: MPM clay merges wherever two pieces touch, at any push (no adhesion or seam law)' },
  paint: { tool: 'brush', words: 'paint|colour|color|tint', does: 'not shaping: the playdough lab\'s paint (colour only)' },
};
export const GAPS_HERE = ['finger pad compliance (tools are rigid)', 'bamboo not on the shelf (chopsticks in hard maple)', 'friction clay|wood and clay|steel are picks',
  'twist: no turning tool', 'join: clay merges on touch, no adhesion law', 'cut: clay rejoins behind the wire without the crack law', 'smoothing and scoring below the MPM grid', 'a 0.5 mm wire is below the grid (5 mm rod stands in)'];

// ============================================================================================ PARSE: words -> steps (no per-shape code)
// Round 2 (Dec 3, checker Hard Poke's B1): WHOLE words only ("putty" is not "put", "rubber" is not "rub"), a phrase is a run of whole
// words. A tool or place the sentence names is USED, or the step is REFUSED out loud (never parsed and dropped): see SPEC below.
const NUM = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10, twice: 2, pair: 2, couple: 2, both: 2, several: 3, few: 3, many: 3, dozen: 12 };
const UNITS = ['mm', 'cm', 'm', 'in', 'inch', 'inches', 'g', 'n', 'kg', 'percent', 'deg', 'degrees'];
// Round 3 (Hard Poke B1b-d): what the words cannot do is REFUSED out loud: a "not", hand-rolling a ball or a snake, a count a motion
// cannot make. COUNTED = the motions that do a count (score lays n lines side by side); every other motion makes one per step.
const NEGATE = ['not', 'never', 'dont', 'doesnt', 'cant', 'wont', 'shouldnt', 'mustnt', 'avoid', 'stop'];
const HANDROLL = ['ball', 'balls', 'sphere', 'snake', 'snakes', 'coil', 'coils', 'rope', 'log', 'logs', 'sausage', 'worm', 'bead', 'beads', 'noodle', 'cylinder', 'tube', 'egg'];
const COUNTED = { score: true };
// Round 4 (Hard Poke B9-B11): a size said and not understood, or out of the lump's reach, is REFUSED, never dropped to the default;
// a length or width is not a depth; a tool word that is not in TOOLS is refused by name, never swapped for the thumb or the palm.
const MMWORDS = [[/millimet(?:re|er)s?/g, 'mm'], [/centimet(?:re|er)s?/g, 'cm']];
const BADUNIT = /\d\s*(in|inch|inches|ft|foot|feet|m|metre|meter|metres|meters|yd|yard|yards|"|'')(?![a-z])|\b(inch|inches|foot|feet|metre|meter|metres|meters|yard|yards)\b/;
const SIZEWORDS = ['thick', 'thin', 'deep', 'depth', 'long', 'length', 'wide', 'width', 'across', 'diameter', 'tall', 'high'];
const SPANWORDS = ['long', 'length', 'wide', 'width', 'across', 'diameter'];
const FILLER = ['a', 'an', 'the', 'your', 'my', 'some', 'his', 'her', 'their', 'its', 'both', 'two', 'one', 'each', 'left', 'right', 'little', 'small', 'big',
  'fine', 'thin', 'sharp', 'clean', 'wet', 'dry', 'and', 'of', 'it', 'in', 'on', 'at', 'to', 'top', 'side', 'middle', 'centre', 'center', 'edge', 'rim', 'bottom', 'hard', 'gently', 'slowly', 'wall', 'outside', 'around', 'all'];
const MADE = ['line', 'lines', 'dent', 'dents', 'groove', 'grooves', 'hole', 'holes', 'print', 'mark', 'marks', 'dimple', 'thumbprint'];
const OBJECTS = ['fork', 'spoon', 'plate', 'book', 'cup', 'mug', 'glass', 'bottle', 'jar', 'hammer', 'mallet', 'pen', 'pencil', 'stick', 'rock', 'stone', 'brick',
  'coin', 'key', 'lid', 'fist', 'knuckle', 'elbow', 'foot', 'feet', 'toe', 'nail', 'fingernail', 'tooth', 'teeth', 'comb', 'straw', 'toothpick', 'skewer', 'needle', 'scissors',
  'nothing', 'phone', 'shoe', 'tin', 'ruler', 'card', 'screwdriver', 'chisel', 'spatula', 'whisk', 'ladle', 'pan', 'pot', 'bowl'];
/** a size against the lump (round 4, B9): depth must be > 0 and under the lump's height (a side dent: under its half width); a gap must be
 *  > 0 and under the lump's height (a roll) or width (a pinch). H, W in m. Returns the refusal, or null. Pure: tested with no MPM. */
export function sizeCheck(st, H, W, dx) { const mmS = v => +(v * 1000).toPrecision(3), least = dx ? dx / 2 : 0;
  /* round 5: under one point spacing (dx/2: the fill puts 2 points per cell each way) the grid cannot hold it and the read cannot see it */
  if (st.motion === 'score' && st.count > 1) { const n = st.count, zMax = 0.008 * (n % 2 ? Math.floor((n - 1) / 2) : n / 2 - 0.5), tip = Math.max(0.0009, dx || 0);
    if (zMax + tip >= W / 2) return `${n} lines 8 mm apart reach ${mmS(zMax)} mm from the middle; the lump is ${mmS(W / 2)} mm to its edge: more lines than fit, refused`; }
  for (const k of ['depth', 'gap']) if (st[k] != null && st[k] > 0 && st[k] < least) return `a ${mmS(st[k])} mm ${k} is under one point spacing (dx/2 = ${mmS(least)} mm at dx ${mmS(dx)}): the clay grid cannot hold it, refused`;
  if (st.depth != null) { const lim = st.at === 'side' ? W / 2 : H; if (!(st.depth > 0) || st.depth >= lim) return `a ${mmS(st.depth)} mm ${st.motion} is ${st.depth > 0 ? 'past' : 'not inside'} the lump (it is ${mmS(lim)} mm ${st.at === 'side' ? 'to its middle' : 'tall'}): refused, nothing run`; }
  if (st.gap != null) { const lim = st.motion === 'pinch' ? W : H; if (!(st.gap > 0) || st.gap >= lim) return `a ${mmS(st.gap)} mm gap ${st.gap > 0 ? 'is no thinner than the lump' : 'is no gap'} (it is ${mmS(lim)} mm ${st.motion === 'pinch' ? 'wide' : 'tall'}): refused, nothing run`; }
  return null; }
const PLACES = ['top', 'bottom', 'side', 'rim', 'edge', 'middle', 'centre', 'center', 'front', 'back', 'left', 'right', 'spout', 'wall', 'outside'];   /* wall, outside: Dec 4 (shaping 3.8) */
const TOOLWORDS = { chopstick: 'chopsticks', chopsticks: 'chopsticks', tweezer: 'tweezers', tweezers: 'tweezers', pin: 'rolling pin', rolling: 'rolling pin',
  thumb: 'thumb', finger: 'fingertip', fingertip: 'fingertip', palm: 'palm', palms: 'palm', hand: 'palm', hands: 'palm', wire: 'wire', knife: 'knife', blade: 'knife', stamp: 'stamp' };
/** what each motion can run with and where. tools: the bodies it can push with; route: a named tool that means another motion
 *  ("flatten it with a pin" is a roll); places: the places it can do (null = no place said); anything else is refused, said why. */
export const SPEC = {
  squash: { tools: ['palm'], route: { 'rolling pin': 'roll' }, places: [null, 'top', 'bottom'] },
  press: { tools: ['thumb', 'fingertip', 'palm', 'stamp'], places: [null, 'top', 'middle', 'centre', 'center', 'side'] },
  poke: { tools: ['fingertip', 'thumb', 'chopsticks'], places: [null, 'top', 'middle', 'centre', 'center', 'side'] },
  stamp: { tools: ['stamp'], route: { thumb: 'press', fingertip: 'poke' }, places: [null, 'top', 'middle', 'centre', 'center'] },
  roll: { tools: ['rolling pin'], places: [null, 'top'] },
  pinch: { tools: ['thumb+finger', 'thumb', 'fingertip'], places: [null, 'edge', 'rim', 'spout', 'side', 'wall'] },
  score: { tools: ['chopsticks'], places: [null, 'top', 'middle', 'centre', 'center', 'rim', 'edge', 'side', 'outside'] },   /* rim, edge, side, outside: only as a PATH (Dec 4; parse refuses a straight line there) */
  round: { tools: ['palm'], places: [null, 'outside'] },
  grip: { tools: ['tweezers', 'chopsticks'], places: null }, pluck: { tools: ['tweezers', 'chopsticks'], places: null }, place: { tools: ['tweezers', 'chopsticks'], places: null },
  smooth: { tools: ['fingertip', 'thumb', 'palm'], places: null }, twist: { tools: ['two hands'], places: null }, join: { tools: ['thumb'], places: null }, paint: { tools: ['brush'], places: null },
  stretch: { tools: ['two hands'], places: null }, bend: { tools: ['two hands'], places: null }, cut: { tools: ['wire', 'knife'], places: null },
};
export const NOT_WIRED = { knife: 'the knife is listed (TOOLS.knife) but not wired to any MPM motion yet', wire: 'the wire is below the grid (0.5 mm): only a closed-form cut' };
/** what a tool IS, for the catalog and the finder (round 3, B2a): a body, closed form only, or not wired */
export function toolStatus(n) { const T = TOOLS[n]; if (!T) return null; if (T.closedFormOnly) return 'CLOSED FORM ONLY, not a body: no tip touches the MPM clay (grip, pluck, place are formulas)';
  if (NOT_WIRED[n]) return 'NOT WIRED: ' + NOT_WIRED[n] + ' (a word that names it is refused)'; return 'a real body that pushes MPM clay; sourced size'; }
/** "roll it flat, press a thumb dent in the top, score two lines with the chopstick" -> [{ said, motion, tool, at, count, refused? }] */
export function parse(text) {
  const parts = String(text).toLowerCase().split(/,(?!\d)|;|\bthen\b|\.(?!\d)/).map(s => s.trim()).filter(Boolean);
  const hasWord = p => { const t = ' ' + p.split(/[^a-z0-9+]+/).filter(Boolean).join(' ') + ' '; return Object.values(WORDS).some(W => W.words.split('|').some(ph => t.includes(' ' + ph + ' '))); };
  /* Dec 4 fix round (checker Between The Stations): "press a dent and score a line" ran the press only (one motion dropped, silently).
     An "and" whose both sides carry a shaping word is two steps; any other "and" ("thumb and finger") stays inside its step. */
  for (let i = 0; i < parts.length; i++) { const bits = parts[i].split(/\band\b/).map(q => q.trim()).filter(Boolean);
    const motionOf = q => { const r = parse(q)[0] || {}; return [r.motion, r.path || '', r.at || ''].join('|'); };   /* fix round 2: a different PATH or PLACE is a different step ("score a line and score a ring") */
    if (bits.length > 1 && bits.every(hasWord) && new Set(bits.map(motionOf)).size === bits.length) { parts.splice(i, 1, ...bits); i += bits.length - 1; } }   /* two DIFFERENT motions only: "a 3 mm and a 4 mm dent" stays one step (and is refused whole) */
  for (let i = 1; i < parts.length; i++) if (!hasWord(parts[i]) && /\d|\b(one|two|three|four|five|six|seven|eight|nine|ten|zero|twice|deep|thick|wide|long|times)\b|\bx\s*\d/.test(parts[i])) {
    parts[i - 1] = parts[i - 1] + ' ' + parts[i]; parts.splice(i, 1); i--; }   /* round 6 (B14): it joins the step before; that step then reads or refuses it whole */
  for (let i = 0; i < parts.length; i++) if (/^(with|using)\b/.test(parts[i]) && parts.length > 1) {   /* round 5: a bare tool phrase joins its step */
    if (i + 1 < parts.length) { parts[i + 1] = parts[i] + ' ' + parts[i + 1]; } else { parts[i - 1] = parts[i - 1] + ' ' + parts[i]; } parts.splice(i, 1); i--; }
  return parts.map(said => {
    let sx = said; for (const [re, u] of MMWORDS) sx = sx.replace(re, u);
    sx = sx.replace(/(\d)\s*-\s*(mm|cm)\b/g, '$1 $2');   /* "3-mm" is 3 mm */
    sx = sx.replace(/(?:\bx|\u00d7)\s*(\d+)\b/g, ' $1 times ');   /* "x2" is a count */
    const SZ = /(\d*\.?\d+)\s*(mm|cm)\b/g, sizes = [...sx.matchAll(SZ)], szM = sizes[0], size = szM ? +szM[1] * (szM[2] === 'cm' ? 10 : 1) : null;   /* mm */
    /* round 5 (B13): any part of a size not understood refuses the WHOLE step, with that reason (never read as a count, never part-run) */
    const restT = sx.replace(SZ, ' # ').split(/[^a-z0-9.#]+/).filter(Boolean); let unread = null;
    if (sizes.length > 1) unread = `${sizes.length} sizes in one step (${sizes.map(m => m[0]).join(', ')}): one size per step`;
    else if (/\d,\d/.test(sx)) unread = 'a decimal comma (say 2.5, not 2,5)';
    else if (/\d\s*[-\u2013]\s*\d|\bbetween\b.*\band\b/.test(sx)) unread = 'a range (one size per step)';
    else if (/\b(half|halves|quarter|quarters|third|thirds|double|triple|percent)\b|%/.test(sx)) unread = 'a fraction or a share (say a size in mm)';
    else for (let i = 0; i < restT.length && !unread; i++) { const t = restT[i], nx = restT[i + 1] || '';
      if (/^\d/.test(t) && !/^(dents?|lines?|holes?|grooves?|prints?|marks?|dimples?|thumbprints?|times)$/.test(nx)) unread = `"${t}${nx ? ' ' + nx : ''}"`;
      else if (/^(mm|mms|cm|cms)$/.test(t)) unread = `"${restT[i - 1] ? restT[i - 1] + ' ' : ''}${t}"`;
      else if (NUM[t] && /^(mm|mms|cm|cms)$/.test(nx)) unread = `"${t} ${nx}"`; }
    if (unread && !/size|comma|range|fraction/.test(unread)) unread = `the size ${unread} was not understood (it reads a number then mm or cm: "3 mm", "0.6 cm")`;
    const approx = /~|\babout\b|\baround\b(?!\s+(?:the\s+|its\s+|a\s+)?(?:rim|middle|edge|top|outside|side|centre|center|wall|lump|pot|bowl|it)\b)|\bor so\b|\broughly\b|\bapprox/.test(sx) && /\d/.test(sx);   /* Dec 4: "around the rim" is a place, not "about" */
    const cntBad = /\b0\s+(lines?|dents?|holes?|grooves?|marks?|times)\b|\bzero\b|\bnone\b/.test(sx) ? 'a count of 0' : /\d\.\d+\s+(lines?|dents?|holes?|grooves?|marks?|times)\b/.test(sx) ? 'a count that is not a whole number' : null;
    const sheet = /\b(sheet|sheets|slab|layer|pancake|disc|disk|tile)\b/.test(sx);
    const sizeBad = /\d(?:\.\d+)?e[+-]?\d/.test(sx) ? 'an exponent' : /(^|[^a-z0-9.])[-\u2212\u2013]\s*\.?\d/.test(sx) ? 'a negative number' : (sx.match(BADUNIT) || [])[0] ? `a unit it does not know ("${sx.match(BADUNIT)[0].replace(/^[\d\s]+/, '')}"; it reads mm and cm)` : size === 0 && !/\d,\d/.test(sx) ? 'a size of 0' : approx ? 'an approximate size (say it exactly)' : cntBad;
    const toks = sx.replace(/\d*\.?\d+\s*(mm|cm|m|in|g|kg|n)\b/g, ' ').split(/[^a-z0-9+]+/).filter(Boolean);
    let best = null;   /* the longest whole-word phrase wins, then the earliest */
    for (const [motion, W] of Object.entries(WORDS)) for (const ph of W.words.split('|')) { const pt = ph.split(' ');
      for (let i = 0; i + pt.length <= toks.length; i++) if (pt.every((w, k) => toks[i + k] === w)) { const sc = (ph === 'rolling pin' ? 0 : pt.length * 100) - i; if (!best || sc > best.sc) best = { motion, ph, sc }; break; } }   /* fix round: "rolling pin" names the tool; it is the verb only when no other shaping word is said */
    if (!best) return { said, motion: null, why: 'no shaping word here (WORDS): log it with tools/gaps.py if it should be one', refused: `no shaping word in "${said}": not understood, nothing run (round 6: never skipped)` };
    const wi = toks.indexOf('with'), named = toks.map((t, i) => ({ t: TOOLWORDS[t], i })).filter(q => q.t);
    const pick = named.find(q => wi >= 0 && q.i > wi) || named[0];
    let motion = best.motion, tool = pick ? pick.t : WORDS[motion].tool, toolSaid = !!pick;
    const at = PLACES.find(p => toks.includes(p)) || null, count = toks.map((t, i) => (NUM[t] && !/^(hands|palms|thumbs)$/.test(toks[i + 1] || '') ? NUM[t] : null) || (/^\d+$/.test(t) && !UNITS.includes(toks[i + 1]) ? +t : null)).find(Boolean) || 1,   /* Dec 4: "both palms" names the tool, not a count */ flat = toks.includes('flat');
    if (motion === 'press' && flat && !toolSaid) { motion = 'squash'; tool = WORDS.squash.tool; }   /* "press it flat" is a squash, not a dent */
    if (motion === 'roll' && toks.some(t => t === 'ball' || t === 'sphere')) { motion = 'round'; if (!toolSaid) tool = WORDS.round.tool; }   /* Dec 4: "roll the clay into a ball" is a round (a pin can't: refused by SPEC.round) */
    const S0 = SPEC[motion]; if (toolSaid && S0.route && S0.route[tool]) motion = S0.route[tool];
    const S = SPEC[motion], out = { said, motion, matched: best.ph, tool, toolSaid, at, count, flat };
    if (motion !== best.motion) out.routedFrom = best.motion;
    if (tool === 'thumb' && motion === 'pinch') out.tool = 'thumb+finger';
    const tools = [...new Set(named.map(q => q.t))].filter(t => !(motion === 'pinch' && ['thumb', 'fingertip'].includes(t)));
    const SIZED = { press: 'depth', poke: 'depth', stamp: 'depth', score: 'depth', roll: 'gap', pinch: 'gap' };
    if (size != null && SIZED[motion]) out[SIZED[motion]] = size / 1000;
    const neg = toks.find((t, i) => NEGATE.includes(t) || (t === 't' && /n$/.test(toks[i - 1] || ''))), hr = motion === 'roll' && toks.find(t => HANDROLL.includes(t));
    /* Dec 4 (shaping 3.8): a ring word says the step goes ALL ROUND (a pinch walks the rim; a score follows a path off the lump's surface) */
    const around = toks.includes('around') || (motion !== 'round' && toks.includes('round')), circ = toks.some(t => ['circle', 'circles', 'ring', 'rings', 'loop'].includes(t));
    if (motion === 'pinch') { out.around = around; out.thin = size == null && toks.includes('thin'); }
    if (motion === 'round') out.ball = toks.some(t => t === 'ball' || t === 'sphere');   /* A (05:45): a ball adds the top palm; "round the outside" rounds the side only */
    if (motion === 'score') out.path = ['rim', 'edge'].includes(at) ? 'rim' : around && ['middle', 'centre', 'center', 'side', 'outside'].includes(at) ? 'middle' : (circ || around) && [null, 'top', 'middle', 'centre', 'center'].includes(at) ? 'circle' : null;
    const wi2 = toks.findIndex(t => t === 'with' || t === 'using'), tail = wi2 < 0 ? [] : toks.slice(wi2 + 1).filter(t => !FILLER.includes(t) && !MADE.includes(t) && !/^\d/.test(t));
    const obj = toks.find(t => OBJECTS.includes(t)), unknownTool = obj || (tail.length && !tail.some(t => TOOLWORDS[t]) ? tail.join(' ') : null);
    const span = size != null && (SPANWORDS.some(w => toks.includes(w)) || (motion === 'score' && !toks.includes('deep') && !toks.includes('depth')));
    const bare = size == null && toks.some(t => /^\d/.test(t)) && SIZEWORDS.some(w => toks.includes(w));
    if (sizeBad) out.refused = `${sizeBad} in "${said}": a size or count said and not understood is refused, never swapped for the default (nothing run)`;
    else if (unread) out.refused = `${unread} in "${said}": the whole step is refused, none of it run`;
    else if (unknownTool) out.refused = `"${unknownTool}" is not a shaping tool (TOOLS: ${Object.keys(TOOLS).join(', ')}): refused by name, never swapped for the ${WORDS[best.motion].tool}`;
    else if (sheet && !['roll', 'squash'].includes(motion)) out.refused = `"${best.ph}" into a sheet: a sheet is a thickness, not a ${motion}: say "roll it N mm thick" (nothing run)`;
    else if (span) out.refused = `"${best.ph}" with a ${size} mm ${motion === 'score' ? 'length' : 'span'}: a length or a width is NOT WIRED (${motion === 'score' ? 'a score runs the whole lump; say "N mm deep" for its depth' : 'only a depth or a gap can be set'})`;
    else if (bare) out.refused = `a size with no unit in "${said}": say mm or cm (nothing run)`;
    else if (neg) out.refused = `a "not" in "${said}": the words only run what is said to be done, never what not to do (nothing run; say what to do instead)`;
    else if (hr) out.refused = /^(balls|spheres)$/.test(hr) ? `"${best.ph}" into ${hr}: one ball per lump (dividing the lump first is NOT WIRED); "roll it into a ball" rounds the whole lump` : `"${best.ph}" into a ${hr}: rolling a ${hr} on the board is NOT WIRED (the palms round a lump into a ball; the rolling pin flattens it at a gap, which would make a sheet, not a ${hr})`;
    else if (motion === 'score' && out.path && count > 1) out.refused = `${count} lines ${out.path === 'circle' ? 'in circles' : 'around the ' + out.path}: one line per path step (lines side by side down a wall are NOT WIRED)`;
    else if (motion === 'score' && !out.path && ['side', 'outside'].includes(at)) out.refused = `"${best.ph}" straight across the ${at}: a straight line on the side is NOT WIRED (say "around the middle" for a line all round the side)`;
    else if (tools.length > 1) out.refused = `two tools named (${tools.join(', ')}) in "${said}": one tool per step; a tool pushing a tool is NOT WIRED`;
    else if (size != null && !SIZED[motion]) out.refused = `"${best.ph}" with a size (${size} mm): this motion has no size to set from the words yet (NOT WIRED)`;
    else if (count > 1 && !COUNTED[motion]) out.refused = `"${best.ph}" x${count}: this motion makes one, at one place, per step; ${count} of them is NOT WIRED (no spacing for more than one yet)`;
    else if (!S.tools.includes(out.tool)) out.refused = `"${best.ph}" can't be done with the ${out.tool} here (it runs with: ${S.tools.join(', ')})`;
    else if (NOT_WIRED[out.tool] && motion !== 'cut') out.refused = NOT_WIRED[out.tool];
    else if (S.places && !S.places.includes(at)) out.refused = `"${best.ph}" at the ${at}: not a place this motion can reach yet (it can: ${S.places.filter(Boolean).join(', ')})` + (at === 'bottom' ? '; the bottom is on the board, and there is no turning tool (GAP)' : '');
    else if (said.split(/\band\b/).filter(q => q.trim()).length > 1 && said.split(/\band\b/).every(q => hasWord(q))) out.refused = `"${said}" says the same motion twice joined by "and": one per step, never one run and one dropped (say it as two steps: "..., ...")`;   /* fix round: no silent drop */
    else if (!S.places && at) out.refused = `"${best.ph}" at the ${at}: this motion is closed form, it has no place`;
    return out;
  });
}
// ============================================================================================ SHAPE: words -> real pushes on MPM clay
// A lump of A's clay on a table (a half model: the plane z = 0 is a mirror, every move is made on or about it, so a line scored at z = s
// is two lines, one each side). Each step puts the word's tool in as a sim.tool body and drives it to the word's set travel, takes it
// away, lets the clay spring back, then reads what the clay did. Nothing here moves a clay point.
// TWO PATHS per motion (round 2, B6): 'jump' = A's settled path (damped pseudo-time) with a step budget big enough to come to rest;
// 'full' = real time: the tool driven at a hand's speed, held 5 ms, lifted, the clay watched 15 ms. PATHS says which each motion uses and
// why (from scratch-cb/jf.jsonl: where the jump and the full sim disagree past 5%, the motion uses the full path).
// jf.jsonl (Dec 3 round 2, 30 mm lump, dx 2.5): thumb dent JUMP kept 3.15 mm at 13.6 N, NOT calm after 40,000 steps a settle (854 s);
// FULL kept 2.55 mm at 24.4 N in 139 s: 19% apart, so press (and poke, stamp: the same push) run FULL. The jump is also the slower path here.
// Stamp (2 mm print, 20 mm disc): JUMP 2.16 mm at 68 N, FULL 1.54 mm at 81 N (29% apart): FULL. Chopstick score (3 mm deep): JUMP groove
// 0.48 mm at 23 N, FULL 0.81 mm at 9.5 N (apart): FULL. Squash and pinch agree on the slab (CLAY-B.md: 0.6%, 1-7%): JUMP. Roll: NOT
// compared on a lump (the full roll is ~40 min here): it jumps, and says it is unverified (PATHS_NOTE).
export const PATHS = { press: 'full', poke: 'full', stamp: 'full', score: 'full', roll: 'jump', squash: 'jump', pinch: 'full', round: 'full' };   /* 3.8: pinch all round and round move two bodies at once: full */
export const PATHS_NOTE = { roll: 'jump NOT checked against the full path on a lump (too heavy on this Mac); the slab roll ties out on the settled path (CLAY-B.md B5)' };
const num = q => q.v;
function lumpSim(o) {
  const dx = o.dx ?? 0.0025, D = o.size ?? 0.05, W = o.wall ?? 2, half = Math.max(0.09, 2.2 * D);
  const sim = MPM.mpm({ dx, clay: o.clay ?? 'plasticine', floor: o.floor ?? 'slip', sides: 'slip', mirror: ['z'], skin: o.skin ?? dx, box: [-half, 0, -W * dx, half, 0.08, half] });   /* skin: A's contact skin (one cell, fading): without it the clay sinks half a cell into a tool and carries ~0.65 of the push (CLAY-A.md) */
  const S = { maxSteps: o.maxSteps ?? 40000 };   /* each settle's budget: raised from 8000 (round 2, B6: the thumb dent was not calm at 8000); a push not at rest by then says settled: false */
  const y0 = sim.floorY; sim.fillBall([0, y0 + D / 2, 0], D / 2); sim.settle({ ...S });    // the ball sits on the table under its own weight
  return { sim, y0, dx, D, S, paths: { ...PATHS, ...(o.paths || {}) }, fullSpeed: o.fullSpeed ?? 0.1 };
}
// reads skip cracked points (loose bits must not stretch the bounds: run 2's lesson)
function bounds(L) { const s = L.sim, b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
  for (let p = 0; p < s.N; p++) { if (s.isCracked && s.isCracked(p)) continue; for (let k = 0; k < 3; k++) { const v = s.x[3 * p + k]; if (v < b[k]) b[k] = v; if (v > b[3 + k]) b[3 + k] = v; } } return b; }
function readShape(L) { const { sim, y0 } = L, b = bounds(L), c = sim.cracks();
  return { height_mm: +((b[4] - y0) * 1000).toFixed(2), widthX_mm: +((b[3] - b[0]) * 1000).toFixed(2), widthZ_mm: +(2 * b[5] * 1000).toFixed(2),
    points: sim.N, cracked: c.count > 0, cracks: c.count ? { count: c.count, share: +c.share.toFixed(4), firstAt_mm: c.firstAt.map(q => +(q * 1000).toFixed(1)), along_mm: +(c.along_m * 1000).toFixed(1) } : null }; }
const relax = L => L.sim.settle({ ...L.S });
function surfAt(L, x, z, r) { return L.sim.columnTop(x, z, r ?? L.dx); }
/* Round 6 (Hard Poke B17, B18): a FACE is read the same way everywhere, before and after: the highest point centre within one point
   spacing (h = dx/2) of the axis, plus dx/4 (a point stands for an h-cube, its outer face h/2 = dx/4 past its centre; point contact
   holds a centre dx/4 off a tool face, so where a tool pressed, the read face is the tool's face). Tools are driven from this face. */
const faceTop = (L, x, z) => surfAt(L, x, z, L.dx / 2) + L.dx / 4;
/* the same way from below (round 7): the lowest point centre within h of the vertical at (x, z), less dx/4 */
const faceBottom = (L, x, z) => { const s = L.sim, h = L.dx / 2; let m = Infinity;
  for (let p = 0; p < s.N; p++) if ((s.x[3 * p] - x) ** 2 + (s.x[3 * p + 2] - z) ** 2 <= h * h) m = Math.min(m, s.x[3 * p + 1]); return m - L.dx / 4; };
/** the clay's outer face along +x at height y (the largest x of uncracked points within r of (y, z)): a dent in the side */
function sideAt(L, y, z, r) { const s = L.sim; let m = -Infinity; r = r ?? L.dx;
  for (let p = 0; p < s.N; p++) { if (s.isCracked && s.isCracked(p)) continue; if (Math.hypot(s.x[3 * p + 1] - y, s.x[3 * p + 2] - z) <= r) m = Math.max(m, s.x[3 * p]); } return m; }
/* Round 3 (A2n): a force read on the jump path is the settle's damped pseudo-time force (mpm settle: forceNotForKeys), good for height
   and plastic work only: it is named <name>NotForKeys_N there, so no key can pick it up. The full path keeps <name>_N. */
const fk = (r, name, v) => ({ [r.path === 'jump' ? name.replace(/_N$/, 'NotForKeys_N') : name]: v });
/** drive tool t to `to` on the motion's path and return { settled, force (N, the half model's push on the tool, held), path } */
function drive(L, motion, t, to, speed) {
  if (L.paths[motion] === 'full') { const s = L.sim, dt = s.safeDt(), v = L.fullSpeed, d = to.map((q, i) => q - t.c[i]), len = Math.hypot(...d);
    t.v.set(d.map(q => q / len * v)); const n = Math.ceil(len / v / dt); for (let i = 0; i < n; i++) s.step(dt);
    t.v.fill(0); t.c.set(to); for (let i = 0; i < Math.round(0.005 / dt); i++) s.step(dt); const F = [...t.force];
    return { settled: true, force: F, path: 'full', lift: () => { t.away(); for (let i = 0; i < Math.round(0.015 / dt); i++) s.step(dt); } }; }
  const r = L.sim.settle({ ...L.S, tool: t, to, speed }); return { settled: !!(r.reached && r.calm), force: [...t.force], path: 'jump', steps: r.steps, lift: () => { t.away(); relax(L); } };
}
const pushBody = (T, name, L) => { const b = T.body; if (b.shape === 'cylinder' && !b.r) return { shape: 'cylinder', r: Math.max(mm(b.tip.v) / 2, L.dx), len: mm(30), axis: 'y', name, tipDrawn: true }; if (b.shape === 'sphere') return { shape: 'sphere', r: mm(b.r.v), name };
  if (b.shape === 'box') return { shape: 'box', size: b.size.v.map(mm), name }; if (b.shape === 'cylinder') return { shape: 'cylinder', r: mm(b.r.v), len: mm(b.len ? b.len.v : 30), axis: 'y', name }; return null; };
const reach = B => B.shape === 'sphere' ? B.r : B.shape === 'box' ? B.size[1] / 2 : B.len / 2;   /* from the drawn body (round 3) */

const radialOf = (s, p, th) => s.x[3 * p] * Math.cos(th) + s.x[3 * p + 2] * Math.sin(th);
const offRayOf = (s, p, th) => Math.abs(-s.x[3 * p] * Math.sin(th) + s.x[3 * p + 2] * Math.cos(th));
/** the rim at azimuth th: the uncracked points within h of the vertical half-plane at th; the highest of them; the rim station is the mean
 *  radius of those within h of that height (the middle of the wall's top edge). null if the wedge is empty. */
/* fix round 2 (checker's SECOND LOOK 5): every read here goes through A's nearRay (the live z >= 0 points WITH their mirror images; a
   wedge of h off the plane, dx on the 0 / 180 deg rays), so the rim reads the same way in both pieces. The z < 0 fillBall rows are not read. */
function rimAt(L, th) { const s = L.sim, h = L.dx / 2; let ym = -Infinity; const w = [];
  nearRay(L, 0, th, p => liveP(s, p), (p, a) => { w.push([s.x[3 * p + 1], a]); if (s.x[3 * p + 1] > ym) ym = s.x[3 * p + 1]; });
  let r = 0, n = 0; for (const [y, a] of w) if (y >= ym - h) { r += a; n++; } return n ? r / n : null; }
/** the top face over (x, z) read two-sided: the highest live point within h (dx on the mirror plane) of the vertical, counting the mirror images, + dx/4 (faceTop's read) */
function faceTopLive(L, x, z) { const s = L.sim, h = L.dx / 2, hz = Math.abs(z) < 1e-9 ? L.dx : h; let m = -Infinity;
  /* ON the plane the window reaches dx ACROSS the plane only (as A's wedgeOf: the shoved row sits 1.4-2.4 mm off it), h along it: a wider
     round window took in clay up a slope (a circle's end read 1.2 mm high on the ball's top, checked on R2's kept frames) */
  for (let p = 0; p < s.N; p++) { if (!liveP(s, p)) continue; const X = s.x[3 * p], z0 = s.x[3 * p + 2];
    for (const Z of (z0 > 0 ? [z0, -z0] : [z0])) if ((X - x) ** 2 / (h * h) + (Z - z) ** 2 / (hz * hz) <= 1 && s.x[3 * p + 1] > m) m = s.x[3 * p + 1]; }
  return m + L.dx / 4; }
/** the side's face at azimuth th and height y: the outermost uncracked point within h of that horizontal ray, + dx/4 (sideAt() turned to th) */
function radialFaceAt(L, th, y) { const s = L.sim, h = L.dx / 2; let m = -Infinity;
  nearRay(L, 0, th, p => liveP(s, p) && Math.abs(s.x[3 * p + 1] - y) <= h, (p, a) => { if (a > m) m = a; });
  return m + L.dx / 4; }
/** the path's stations, read off the surface as it is NOW. kind 'rim' | 'middle' | 'circle'. Returns { stations: [{ th, r, x, y, z, face }], refused? } */
export function scorePath(L, kind) { const h = L.dx / 2, b = bounds(L), W = b[3] - b[0], ym = L.y0 + (b[4] - L.y0) / 2;
  const ring = th => kind === 'rim' ? rimAt(L, th) : kind === 'middle' ? radialFaceAt(L, th, ym) : W / 4;   /* circle: W/4 about the axis (OURS: a circle half the lump across) */
  const probe = [...Array(9)].map((_, i) => ring(Math.PI * i / 8)).filter(r => r != null && isFinite(r)).sort((a, c) => a - c);
  if (!probe.length) return { refused: `no ${kind} to follow: no clay found round the axis` };
  const rm = probe[probe.length >> 1], n = Math.max(8, Math.ceil(Math.PI * rm / h)), st = [];
  for (let i = 0; i <= n; i++) { const th = Math.PI * i / n, r = ring(th); if (r == null || !isFinite(r)) return { refused: `the ${kind} has a gap at ${(th * 180 / Math.PI).toFixed(0)} deg (no clay there): no closed path to follow` };
    const x = r * Math.cos(th), z = r * Math.sin(th), y = kind === 'middle' ? ym : faceTopLive(L, x, z); st.push({ th, r, x, y, z, face: kind === 'middle' ? r : y }); }
  if (kind === 'rim') { const med = st.map(q => q.y).sort((a, c) => a - c)[st.length >> 1], axis = faceTopLive(L, 0, 0);
    if (!(rm >= L.dx)) return { refused: `no rim: the wall's top sits ${(rm * 1000).toFixed(1)} mm from the axis (under one grid cell): there is no ring to follow; say "a circle on the top", or press a dent first` };
    if (isFinite(axis) && !(axis < med - h)) return { refused: `no rim: the middle (${((axis - L.y0) * 1000).toFixed(1)} mm up) is not lower than the edge round it (${((med - L.y0) * 1000).toFixed(1)} mm) by one point spacing: no hollow, so no wall and no rim; press a dent first, or say "a circle on the top"` }; }
  return { stations: st, rMean_mm: +(st.reduce((a, q) => a + q.r, 0) / st.length * 1000).toFixed(2), ym }; }
/** drive tool t through the waypoints on the motion's path. full: at the hand speed, no hold between waypoints, 5 ms held at the end,
 *  15 ms watched after the lift (drive()'s numbers). jump: settles to each waypoint in turn (slow; says settled per waypoint). The tip's
 *  largest distance from the waypoint polyline is kept every step (full) or at each arrival (jump). */
function follow(L, motion, t, pts, speed) { const s = L.sim; let dev = 0, prev = Float64Array.from(t.c);
  const segDist = (a, c, q) => { const d = [0, 1, 2].map(i => c[i] - a[i]), ll = d[0] ** 2 + d[1] ** 2 + d[2] ** 2, u = ll > 0 ? Math.max(0, Math.min(1, ((q[0] - a[0]) * d[0] + (q[1] - a[1]) * d[1] + (q[2] - a[2]) * d[2]) / ll)) : 0;
    return Math.hypot(q[0] - a[0] - u * d[0], q[1] - a[1] - u * d[1], q[2] - a[2] - u * d[2]); };
  if (L.paths[motion] === 'full') { const dt = s.safeDt(), v = L.fullSpeed;
    for (const q of pts) { const d = q.map((c, i) => c - t.c[i]), len = Math.hypot(...d); if (len < 1e-12) continue;
      t.v.set(d.map(c => c / len * v)); const n = Math.ceil(len / v / dt); for (let i = 0; i < n; i++) { s.step(dt); dev = Math.max(dev, segDist(prev, q, t.c)); }
      t.c.set(q); prev = Float64Array.from(q); }
    t.v.fill(0); for (let i = 0; i < Math.round(0.005 / dt); i++) s.step(dt); const F = [...t.force];
    return { settled: true, force: F, path: 'full', dev, lift: () => { t.away(); for (let i = 0; i < Math.round(0.015 / dt); i++) s.step(dt); } }; }
  let ok = true; for (const q of pts) { const r = s.settle({ ...L.S, tool: t, to: q, speed }); ok = ok && !!(r.reached && r.calm); dev = Math.max(dev, segDist(prev, q, t.c)); prev = Float64Array.from(q); }
  return { settled: ok, force: [...t.force], path: 'jump', dev, lift: () => { t.away(); relax(L); } }; }

/** the live half: the half model is z >= 0 (fillBall keeps the whole ball, the z < 0 points are the logged fillBall GAP: never read) */
const liveP = (s, p) => s.x[3 * p + 2] >= 0 && !(s.isCracked && s.isCracked(p));
/** drive several tools together on the FULL path: each straight to its target, all arriving at once (the longest travel at L.fullSpeed),
 *  then held 5 ms (drive()'s numbers). Returns each tool's held force (N, half model). Taking them off is the caller's (t.away()). */
function driveMany(L, tools, targets, hold = 0.005) { const s = L.sim, dt = s.safeDt(), v = L.fullSpeed;
  const d = tools.map((t, k) => targets[k].map((q, i) => q - t.c[i])), T = Math.max(...d.map(q => Math.hypot(...q))) / v;
  if (T > 0) { tools.forEach((t, k) => t.v.set(d[k].map(q => q / T))); const n = Math.ceil(T / dt); for (let i = 0; i < n; i++) s.step(dt); }
  tools.forEach((t, k) => { t.v.fill(0); t.c.set(targets[k]); }); for (let i = 0; i < Math.round(hold / dt); i++) s.step(dt);
  return tools.map(t => [...t.force]); }
/** let the clay go on its own for `secs` (the 15 ms watch after a lift); returns the fastest live point's speed (m/s) at the end */
function watchFor(L, secs) { const s = L.sim, dt = s.safeDt(); for (let i = 0; i < Math.round(secs / dt); i++) s.step(dt); let vm = 0;
  for (let p = 0; p < s.N; p++) if (liveP(s, p)) vm = Math.max(vm, Math.hypot(s.v[3 * p], s.v[3 * p + 1], s.v[3 * p + 2])); return vm; }
/** SETTLED AS A READ (fix round, Dec 4 eve; the checker: "settled: true is a constant"): watch the clay in 15 ms looks, at most 4 (60 ms),
 *  until its fastest live point would move less than dx/4 (a point's stand-off from a face, the reads' own resolution) in one look:
 *  v < (dx/4) / 0.015 s (OURS). Returns { v, watched_ms, settled, key }. */
function watchSettle(L) { const key = (L.dx / 4) / 0.015; let v = Infinity, n = 0; while (n < 4 && !(v < key)) { v = watchFor(L, 0.015); n++; }
  return { v, watched_ms: 15 * n, settled: v < key, key }; }
/** the lump's support along unit u (the farthest live point centre, with its mirror image, + dx/4 to the point's face): width(u) = supp(u) + supp(-u) */
function supp(L, u) { const s = L.sim; let m = -Infinity; for (let p = 0; p < s.N; p++) { if (!liveP(s, p)) continue; const a = s.x[3 * p] * u[0] + s.x[3 * p + 1] * u[1], c = s.x[3 * p + 2] * u[2];
  const q = a + Math.abs(c); if (q > m) m = q; } return m + L.dx / 4; }
const uPlan = th => [Math.cos(th), 0, Math.sin(th)];
/** plan widths every `stepDeg` over 0..180 (support both ways, faces included): the roundness read */
function planWidths(L, stepDeg = 5) { const w = []; for (let a = 0; a < 180; a += stepDeg) { const u = uPlan(a * Math.PI / 180); w.push(+((supp(L, u) + supp(L, u.map(q => -q))) * 1000).toFixed(3)); }
  const mn = Math.min(...w), mx = Math.max(...w); return { widths_mm: w, stepDeg, min_mm: mn, max_mm: mx, spread_mm: +(mx - mn).toFixed(3), mean_mm: +(w.reduce((a, b) => a + b, 0) / w.length).toFixed(3) }; }
/** volume of a fixed set of points from det F (the clay law clamps only the twist, so det F is the whole volume change) */
function volOf(L, idx) { const F = L.sim.F; let V = 0; for (const p of idx) { const f = F.subarray(9 * p, 9 * p + 9);
  V += f[0] * (f[4] * f[8] - f[5] * f[7]) - f[1] * (f[3] * f[8] - f[5] * f[6]) + f[2] * (f[3] * f[7] - f[4] * f[6]); } return V * (L.dx / 2) ** 3; }
/** the thumb lowered on the vertical axis at (xc, 0) until it touches (uncracked live points; never below the board): its centre height */
function thumbRest(L, xc, R) { const s = L.sim, Rs = R + L.dx / 4; let y = L.y0 + R;
  for (let p = 0; p < s.N; p++) { if (!liveP(s, p)) continue; const rho = Math.hypot(s.x[3 * p] - xc, s.x[3 * p + 2]); if (rho < Rs) y = Math.max(y, s.x[3 * p + 1] + Math.sqrt(Rs * Rs - rho * rho)); } return y; }
/** the rim's top along the ray at plan angle th from (xc, 0): every point (cracked too: the crushed lining is still the rim) within h of
 *  the ray ahead of the axis, walked UP from the lowest while the next is within dx (a loose bit above an air gap is not the rim), + dx/4 */
/* TWO-SIDED (fix round, Dec 4 eve; the checker found the "low rim" on the plane is a read artifact): the half model's z < 0 points (the
   logged fillBall GAP) crush against the mirror and shove the nearest real row off the plane (z 1.4-2.4 mm), out of a one-sided wedge
   |z| <= h. Every z >= 0 point now counts with its mirror image, and a ray ON the plane (0 / 180 deg) reads a wedge of dx (the shoved row
   and its image sit at the same radius, so no blur); off the plane the wedge stays h. */
const wedgeOf = (L, sn) => (Math.abs(sn) < 1e-9 ? L.dx : L.dx / 2);
const nearRay = (L, xc, th, keep, use) => { const s = L.sim, c = Math.cos(th), sn = Math.sin(th), w = wedgeOf(L, sn);
  for (let p = 0; p < s.N; p++) { if (!keep(p)) continue; const X = s.x[3 * p] - xc, z0 = s.x[3 * p + 2];
    for (const Z of (z0 > 0 ? [z0, -z0] : [z0])) { const a = X * c + Z * sn; if (a > 0 && Math.abs(-X * sn + Z * c) <= w) use(p, a); } } };
function rimTop(L, xc, th) { const s = L.sim, ys = [];
  nearRay(L, xc, th, p => s.x[3 * p + 2] >= 0, p => ys.push(s.x[3 * p + 1]));
  if (!ys.length) return -Infinity; ys.sort((a, b) => a - b); let k = 0; while (k + 1 < ys.length && ys[k + 1] - ys[k] <= L.dx) k++; return ys[k] + L.dx / 4; }
/** the clay's LEVEL wall at height y along plan angle th (within h of the ray, h/2 of y; uncracked, or every point with all = true: crushed
 *  clay is still clay between the pads): the contiguous run (gaps <= dx) from the outside in, faces +-dx/4: { inner, outer } radii, or null */
function ringAt(L, xc, th, y, all = false) { const s = L.sim, h = L.dx / 2, rr = [];
  /* one row of points (h apart): a taller band let the floor under a hollow in */
  nearRay(L, xc, th, p => (all ? s.x[3 * p + 2] >= 0 : liveP(s, p)) && Math.abs(s.x[3 * p + 1] - y) <= h / 2, (p, a) => rr.push(a));
  if (!rr.length) return null; rr.sort((a, b) => b - a); let k = 0; while (k + 1 < rr.length && rr[k] - rr[k + 1] <= L.dx) k++; return { inner: rr[k] - L.dx / 4, outer: rr[0] + L.dx / 4 }; }
/** how far a sphere at c of radius r is clear of the live clay (m; < 0 = a point inside its stand-off) */
function clearOf(L, c, r) { const s = L.sim; let m = Infinity; for (let p = 0; p < s.N; p++) { if (!liveP(s, p)) continue; m = Math.min(m, Math.hypot(s.x[3 * p] - c[0], s.x[3 * p + 1] - c[1], s.x[3 * p + 2] - c[2]) - r - L.dx / 4); } return m; }
export const MOTIONS = {
  // squash: the palm DRIVEN to a set height (0.6 of the lump; 0.4 "flat"; "the bottom": 0.9, the base flattens on the board)
  squash(L, st) { const T = TOOLS.palm, b = bounds(L), h0 = b[4] - L.y0, share = st.share ?? (st.at === 'bottom' ? 0.9 : st.flat ? 0.4 : 0.6), sz = T.body.size.v.map(mm), h1 = h0 * share;
    const t = L.sim.tool({ shape: 'box', size: sz, at: [0, b[4] + sz[1] / 2 + L.dx, 0], name: 'palm' });
    const r = drive(L, 'squash', t, [0, L.y0 + h1 + sz[1] / 2, 0], 0.1); const F = 2 * r.force[1]; r.lift();
    const V = L.sim.N * (L.dx / 2) ** 3 * 2, sy = L.sim.law.flowStress, s = readShape(L);
    let foot = 0; for (let p = 0; p < L.sim.N; p++) if (L.sim.x[3 * p + 1] < L.y0 + L.dx) foot = Math.max(foot, Math.abs(L.sim.x[3 * p]));
    return { tool: 'palm', to_mm: +(h1 * 1000).toFixed(2), read: { ...fk(r, 'force_N', +F.toFixed(2)), heightKept_mm: s.height_mm, footWidth_mm: +(2 * foot * 1000).toFixed(2), settled: r.settled, path: r.path },
      bark: { formula: BARK.squash.formula + ' read the other way: F = sigma_y V / h1', cylinderForce_N: +(sy * V / h1).toFixed(2), underHandMax: F < 2 * HAND.pinchMax.v,
        note: 'a squashed lump is not yet a cylinder: its contact is smaller than V/h1, so the force stays BELOW sigma_y V / h1 until it is a pancake' } }; },
  // press: the named tool (thumb by default; fingertip, palm or stamp when said) driven `depth` into the top, the middle, or the +x side
  press(L, st, dflt = 'thumb') { const who = st.toolSaid ? st.tool : dflt, T = TOOLS[who], body = pushBody(T, who, L), R = reach(body);
    const d = st.depth ?? mm(who === 'stamp' ? num(TOOLS.stamp.depth) : who === 'fingertip' ? 3 : 4), side = st.at === 'side', motion = st.motion || 'press';
    let from, to, before, after; const b = bounds(L), ym = L.y0 + (b[4] - L.y0) * 0.5;
    if (side) { before = sideAt(L, ym, 0, L.dx / 2) + L.dx / 4; if (body.shape === 'cylinder') body.axis = 'x'; from = [before + R + L.dx, ym, 0]; to = [before + R - d, ym, 0]; }
    else { before = faceTop(L, 0, 0); from = [0, before + R + L.dx, 0]; to = [0, before + R - d, 0]; }
    const t = L.sim.tool({ ...body, at: from }); const r = drive(L, motion, t, to, 0.05); const F = 2 * Math.abs(side ? r.force[0] : r.force[1]); r.lift();
    after = side ? sideAt(L, ym, 0, L.dx / 2) + L.dx / 4 : faceTop(L, 0, 0); const kept = (before - after) * 1000, sy = L.sim.law.flowStress, sb = L.sim.law.E;
    const meyer = body.shape === 'sphere' ? [2.845, 3, 3.285].map(c => c * sy * Math.PI * 2 * R * d) : null, flat = body.shape !== 'sphere' ? BARK.stamp.f({ sy, A: body.shape === 'box' ? body.size[0] * body.size[2] : Math.PI * body.r * body.r }) : null;
    return { tool: who, at: side ? 'side' : 'top', depth_mm: +(d * 1000).toFixed(2), ...(body.tipDrawn ? { tipDrawn_mm: +(2 * body.r * 1000).toFixed(2), tipReal_mm: num(T.body.tip) } : {}), read: { ...fk(r, 'force_N', +F.toFixed(2)), dentKept_mm: +kept.toFixed(2), settled: r.settled, path: r.path },
      bark: { formula: body.shape === 'sphere' ? BARK.poke.formula + ' read the other way: F = c sigma_y pi 2 R depth' : BARK.stamp.formula,
        force_N: +(meyer ? meyer[1] : flat).toFixed(2), band_N: meyer ? [+meyer[0].toFixed(2), +meyer[2].toFixed(2)] : null, springback_mm: +(sy / sb * d * 1000).toFixed(3),
        note: 'flat-block formula: on a round lump the contact is smaller, so the force sits under it; the dent kept = the travel less sigma_y/E of it' } }; },
  poke(L, st) { return MOTIONS.press(L, { ...st, motion: 'poke' }, 'fingertip'); },
  stamp(L, st) { return MOTIONS.press(L, { ...st, motion: 'stamp', tool: 'stamp', toolSaid: true }, 'stamp'); },
  // roll: the pin comes DOWN on the middle to the gap, rolls out to one end, then back over to the other end (how hands roll)
  roll(L, st) { const T = TOOLS['rolling pin'], R = mm(T.body.r.v), b = bounds(L), gap = st.gap ?? (st.flat ? Math.max(mm(num(T.gap)), (b[4] - L.y0) * 0.4) : (b[4] - L.y0) * 0.7);
    const yC = L.y0 + gap + R, t = L.sim.tool({ shape: 'cylinder', r: R, len: 0.2, axis: 'z', at: [0, b[4] + R + L.dx, 0], name: 'rolling pin' });
    const r0 = drive(L, 'roll', t, [0, yC, 0], 0.1); let bb = bounds(L);
    const r1 = drive(L, 'roll', t, [bb[3] + R + 2 * L.dx, yC, 0], 0.2); bb = bounds(L);
    const r2 = drive(L, 'roll', t, [bb[0] - R - 2 * L.dx, yC, 0], 0.2); const most = t.mostForce * 2; r2.lift();
    const s = readShape(L), th = (faceTop(L, 0, 0) - faceBottom(L, 0, 0)) * 1000;   /* round 7: the sheet's faces at the middle, read as the dent's */
    return { tool: 'rolling pin', gap_mm: +(gap * 1000).toFixed(2), read: { thickness_mm: +th.toFixed(3), heightCentres_mm: s.height_mm, ...fk(r2, 'mostForce_N', +most.toFixed(1)), settled: r0.settled && r1.settled && r2.settled, path: r2.path },
      bark: { formula: BARK.roll.formula, thickness_mm: +(gap * 1000).toFixed(2), springback_mm: +(L.sim.law.flowStress / L.sim.law.E * gap * 1000).toFixed(2), note: 'thickness = the gap plus springback (sigma_y/E of it); the pin slides (slip grip), it does not spin; its length is 0.2 m here, not the sourced 0.38 m (the lump is under 0.1 m)' } }; },

  round(L, st) { const s = L.sim, h = L.dx / 2, RF = 1.0, sy = s.law.flowStress, eY = sy / s.law.E, ball = !!st.ball;
    const idx = []; for (let p = 0; p < s.N; p++) if (s.x[3 * p + 2] >= 0) idx.push(p);
    const V0 = volOf(L, idx), w0 = planWidths(L), H0 = supp(L, [0, 1, 0]) - L.y0, xc = (supp(L, [1, 0, 0]) - supp(L, [-1, 0, 0])) / 2;
    const d = ball ? Math.cbrt(6 * 2 * V0 / Math.PI) : w0.min_mm / 1000, c = [xc, L.y0 + d / 2, 0];
    const K = Math.ceil(Math.PI / (2 * Math.acos(1 / (1 + 2 * h / d)))), D = Math.PI / K, sets = [];
    const up = (u, e) => [u[0] * Math.cos(e), Math.sin(e), u[2] * Math.cos(e)];
    for (const e of ball ? [0, Math.PI / 4] : [0]) for (let k = 0; k < K; k++) { const th = k * D; if (th > Math.PI / 2 + 1e-9) break;
      sets.push(th < 1e-9 ? [up(uPlan(0), e), up(uPlan(Math.PI), e)] : Math.abs(th - Math.PI / 2) < 1e-9 ? [up(uPlan(th), e)] : [up(uPlan(th), e), up(uPlan(Math.PI - th), e)]); }
    if (ball) sets.push([[0, 1, 0]]);   /* the top palm; the board is the other one */
    const again = () => planWidths(L, D * 180 / Math.PI).max_mm / 1000 > d + eY * d + h || (ball && supp(L, [0, 1, 0]) - L.y0 > d + eY * d + h);
    let passes = 0, most = 0, touched = 0; const log = [];
    do { passes++;
      for (const set of sets) { const tools = [], to = [];
        for (const u of set) { const start = supp(L, u) + L.dx - (c[0] * u[0] + c[1] * u[1]), goal = d / 2; if (start - L.dx <= goal) continue;   /* this palm would not touch: left off */
          tools.push(s.tool({ shape: 'sphere', r: RF, at: c.map((q, i) => q + (start + RF) * u[i]), name: 'palm' })); to.push(c.map((q, i) => q + (goal + RF) * u[i])); }
        if (!tools.length) continue; touched++; const F = driveMany(L, tools, to); tools.forEach(t => t.away());
        const f = Math.max(...F.map(q => Math.hypot(...q))); most = Math.max(most, f); log.push({ pass: passes, palms: set.map(u => u.map(q => +q.toFixed(3))), heldForce_N: +f.toFixed(2) }); }
    } while (passes < 4 && again());
    const rest = watchSettle(L), vRest = rest.v, w1 = planWidths(L), V1 = volOf(L, idx), H1 = supp(L, [0, 1, 0]) - L.y0;
    const band = [d - h, d / Math.cos(D / 2) + eY * d + h].map(q => +(q * 1000).toFixed(3));
    return { tool: 'palm', palms: 'two (one where the mirror is the other)', ball, read: { d_mm: +(d * 1000).toFixed(3), K, deltaDeg: +(D * 180 / Math.PI).toFixed(2), passes, squeezes: touched,
        planBefore: { min_mm: w0.min_mm, max_mm: w0.max_mm, spread_mm: w0.spread_mm }, planAfter: { min_mm: w1.min_mm, max_mm: w1.max_mm, spread_mm: w1.spread_mm, widths_mm: w1.widths_mm },
        height_mm: [+(H0 * 1000).toFixed(2), +(H1 * 1000).toFixed(2)], volumeChange: +((V1 - V0) / V0).toFixed(5), mostPalmForce_N: +most.toFixed(2),
        fastestPointAfter_mps: +vRest.toFixed(4), watched_ms: rest.watched_ms, settled: rest.settled, settledWhy: `a READ: after the palms lifted the clay was watched in 15 ms looks (at most 4) until its fastest point moved under dx/4 per look (${rest.key.toFixed(3)} m/s, OURS): ${rest.settled ? 'it did' : 'it did NOT'}`, path: 'full', log },
      bark: { formula: BARK.round.formula, band_mm: band, volumeBand: +(3 * sy / (s.law.E / (3 * (1 - 2 * s.law.nu)))).toFixed(4), springback_mm: +(eY * d * 1000).toFixed(3),
        note: 'every plan width in band_mm after; the volume kept within 3 sigma_y / K (a Tabor contact pressure over the bulk modulus); cupping (a concave palm) is not a body: GAP' } }; },

  pinch(L, st) { const s = L.sim, h = L.dx / 2, RT = mm(TOOLS.thumb.body.r.v), RF = mm(TOOLS.fingertip.body.r.v), eY = s.law.flowStress / s.law.E;
    if (st.thin && st.gap == null) return { tool: 'thumb+finger', refused: 'pinch the wall thin: how thin? no thinnest pinch-pot wall is sourced here, so say a size ("pinch the wall 4 mm thick"); refused, nothing run' };
    const g = st.gap ?? mm(6), xc = (supp(L, [1, 0, 0]) - supp(L, [-1, 0, 0])) / 2, one = st.at === 'spout' || st.at === 'side';
    const AZ = []; for (let d = 0; d <= 180; d += 5) AZ.push(d * Math.PI / 180);
    const tops = AZ.map(th => rimTop(L, xc, th)).sort((a, b) => a - b), yTop = tops[tops.length >> 1], yc0 = thumbRest(L, xc, RT), yf0 = (yc0 - RT + yTop) / 2;
    const noHollow = why => ({ tool: 'thumb+finger', refused: `pinch: ${why}: a pinch needs the thumb INSIDE a hollow and a finger outside (press a thumb dent first); refused, nothing run`, read: { thumbBottom_mm: +((yc0 - RT - L.y0) * 1000).toFixed(2), pinchHeight_mm: +((yf0 - L.y0) * 1000).toFixed(2) } });
    if (!(yc0 - RT < yTop - 2 * h)) return noHollow(`no hollow: the thumb, lowered on the axis, rests with its bottom ${((yc0 - RT - L.y0) * 1000).toFixed(1)} mm up, not 2h (${(2 * h * 1000).toFixed(2)} mm) under the rim's top ${((yTop - L.y0) * 1000).toFixed(1)} mm`);
    /* the spots: every 5 deg (one for a spout), each with its pinch height, FIXED before anything moves (the reads after are at the same heights) */
    const spots = (one ? [0] : AZ).map(th => { const yt = rimTop(L, xc, th); return { th, deg: Math.round(th * 180 / Math.PI), yf: (yc0 - RT + yt) / 2, deep: yc0 - RT < yt - 2 * h }; });
    /* T6 (Dec 4 night): on the plane rays the pinch row holds 2-4 points (the z < 0 junk crushed there, the real rows from z 1.3 mm out);
       the pads cleared the junk and the plane read "thinned" while the real rows behind it did not move. The plane spots' WALL is read one
       point spacing in (theta = h / r_mid, pi - h / r_mid), as B's score reads its ends; the pads still act on the plane. */
    let rMid0 = 0; { const ws = spots.map(q => (q.deep ? ringAt(L, xc, q.th, q.yf, true) : null)).filter(Boolean); rMid0 = ws.length ? ws.reduce((a, w) => a + (w.inner + w.outer) / 2, 0) / ws.length : 0; }
    for (const q of spots) q.thRead = rMid0 > 0 && Math.abs(Math.sin(q.th)) < 1e-9 ? (Math.cos(q.th) > 0 ? h / rMid0 : Math.PI - h / rMid0) : q.th;
    const wallAt = q => (q.deep ? ringAt(L, xc, q.thRead, q.yf, true) : null), thick = w => (w ? w.outer - w.inner : null);
    const now = () => spots.map(q => thick(wallAt(q)));
    const W0 = spots.map(wallAt), before = W0.map(thick), got0 = before.filter(w => w != null);
    if (!got0.length) return noHollow('no wall at the pinch height anywhere round the rim');
    const rMid = W0.filter(Boolean).reduce((a, w) => a + (w.inner + w.outer) / 2, 0) / got0.length, hi = g + eY * g + h;
    const P3 = (th, r, y) => [xc + r * Math.cos(th), y, r * Math.sin(th)], chordAt = yf => Math.sqrt(Math.max(0, RT * RT - (yc0 - yf) ** 2));
    const aim = (q, w) => { const m = (w.inner + w.outer) / 2; return [P3(q.th, Math.max(0, m - g / 2 - chordAt(q.yf)), yc0), P3(q.th, m + g / 2 + RF, q.yf)]; };
    const pull = (F, th) => F.map(f => Math.abs(f[0] * Math.cos(th) + f[2] * Math.sin(th)) * (Math.abs(Math.sin(th)) < 1e-9 ? 2 : 1));   /* doubled on the mirror plane */
    const clearAny = (c, r) => { let m = Infinity; for (let p = 0; p < s.N; p++) m = Math.min(m, Math.hypot(s.x[3 * p] - c[0], s.x[3 * p + 1] - c[1], s.x[3 * p + 2] - c[2]) - r - L.dx / 4); return m; };
    const enter = (q, w) => { let sF = w.outer + L.dx + RF; while (clearAny(P3(q.th, sF, q.yf), RF) < 0 && sF < 0.2) sF += h;   /* the finger starts clear of every point, the z < 0 junk too (IDLE PROBE, Dec 5) */
      return [s.tool({ shape: 'sphere', r: RT, at: P3(q.th, 0, yc0), name: 'thumb' }), s.tool({ shape: 'sphere', r: RF, at: P3(q.th, sF, q.yf), name: 'fingertip' })]; };
    const squeezed = new Set(), log = []; let most = 0, rounds = 0;
    if (before.some(w => w != null && w > g)) {
      /* round 1: pinch, then turn (one spot for a spout). SECOND FIX ROUND (Dec 4 night; proof5 thinned 5 spots it never squeezed, to 2.02):
         the probe (scratch-sh/a2/probe6.cjs) found both pads touching clay AWAY from the pinch height at spots thinner than the gap: the
         thumb 0.1-0.7 mm, deepest 1.7-2.2 mm ABOVE the pinch height (a sphere whose centre sits above the rim reaches further out higher
         up), the finger up to 0.8 mm BELOW it (the pot's belly). Walked round closed, they dragged that clay. Now: the wall is read LIVE at
         each step (not the stale pre-sweep middle), and the pads close only where it is thicker than the gap; elsewhere they open just
         clear of the clay (the thumb drawn in, the finger out, h/2 at a time) and walk on open. */
      rounds = 1; let lastW = W0.find(Boolean);
      /* T6: "clear" must count CRACKED clay too (clearOf skips it, and the rim is mostly cracked points: the open finger still plowed 175 deg) */
      /* IDLE PROBE (Dec 5, a2/pot-idle.mjs): left alone 300 ms with no tool, the 0 / 175 / 180 walls did not move (2.73 / 4.10 / 2.93 held to
         0.01 mm), so the thinning there is the pads. Near the plane a pad sphere reaches into z < 0, where the crushed fillBall junk sits
         against the wall's outside (radii 7.3-10.3 mm at the pinch height); pushing it shoves the real rows through the shared grid. "Clear"
         now counts EVERY point, the junk too (the logged fillBall GAP, worked around here, not closed). */
      const clearAll = (c, r) => { let m = Infinity; for (let p = 0; p < s.N; p++) { m = Math.min(m, Math.hypot(s.x[3 * p] - c[0], s.x[3 * p + 1] - c[1], s.x[3 * p + 2] - c[2]) - r - L.dx / 4); } return m; };
      const open = (q, w) => { const m = (w.inner + w.outer) / 2; let rT = Math.max(0, m - g / 2 - chordAt(q.yf)), rF = m + g / 2 + RF;
        while (rT > 0 && clearAll(P3(q.th, rT, yc0), RT) < 0) rT = Math.max(0, rT - h / 2);
        while (rF < 0.2 && clearAll(P3(q.th, rF, q.yf), RF) < 0) rF += h / 2; return [P3(q.th, rT, yc0), P3(q.th, rF, q.yf)]; };
      const [thumb, finger] = enter(spots[0], W0[0] || lastW);
      for (let i = 0; i < spots.length; i++) { const q = spots[i], wl = wallAt(q), w = wl || lastW; if (wl) lastW = wl; const close = !!wl && wl.outer - wl.inner > g, last = i === spots.length - 1;
        const F = driveMany(L, [thumb, finger], close ? aim(q, w) : open(q, w), i === 0 || last ? 0.005 : 0), f = pull(F, q.th);
        most = Math.max(most, ...f); if (close) squeezed.add(i);
        log.push({ round: 1, deg: q.deg, sweep: !one, closed: close, thumbForce_N: +f[0].toFixed(2), fingerForce_N: +f[1].toFixed(2) }); }
      thumb.away(); finger.away();
      /* rounds 2-3: the thickest spots still over the band, pinched again (thickest first, at most 4 a round) */
      let cur = now();
      while (rounds < 3) { const out = cur.map((w, i) => (w != null && w > hi ? i : -1)).filter(i => i >= 0).sort((a, b) => cur[b] - cur[a]).slice(0, 4); if (!out.length) break; rounds++;
        for (const i of out) { const q = spots[i], w = wallAt(q); if (!w || w.outer - w.inner <= g) continue; const [t1, t2] = enter(q, w), F = driveMany(L, [t1, t2], aim(q, w)), f = pull(F, q.th); t1.away(); t2.away();
          most = Math.max(most, ...f); squeezed.add(i); log.push({ round: rounds, deg: q.deg, wallBefore_mm: +((w.outer - w.inner) * 1000).toFixed(3), thumbForce_N: +f[0].toFixed(2), fingerForce_N: +f[1].toFixed(2) }); }
        cur = now(); } }
    const rest = squeezed.size ? watchSettle(L) : { v: watchFor(L, 0), watched_ms: 0, settled: true, key: (L.dx / 4) / 0.015 }, after = now();
    const got = after.filter(w => w != null), r3 = w => (w == null ? null : +(w * 1000).toFixed(3));
    const sq = [...squeezed], inBand = sq.filter(i => after[i] != null && after[i] >= g - h && after[i] <= hi).length;
    const others = spots.map((q, i) => i).filter(i => !squeezed.has(i) && before[i] != null), held = others.filter(i => after[i] != null && Math.abs(after[i] - before[i]) <= h).length;
    return { tool: 'thumb+finger', gap_mm: +(g * 1000).toFixed(2), read: {
        pinched: `${squeezed.size} of ${spots.length} spots (${one ? 'one spot' : 'every 5 deg, 0-180 on the half model'}) were thicker than the gap and squeezed`, touched: squeezed.size > 0,
        ...(squeezed.size ? {} : { note: 'touched nothing: every wall read was already no thicker than the gap; the pads never closed' }),
        spots_deg: spots.map(q => q.deg), at_mm: spots.map(q => +((q.yf - L.y0) * 1000).toFixed(2)), wallBefore_mm: before.map(r3), wallAfter_mm: after.map(r3), squeezed_deg: sq.map(i => spots[i].deg),
        wallMin_mm: got.length ? r3(Math.min(...got)) : null, wallMax_mm: got.length ? r3(Math.max(...got)) : null, wallSpread_mm: got.length ? r3(Math.max(...got) - Math.min(...got)) : null,
        rMid_mm: +(rMid * 1000).toFixed(2), rounds, sweep: !one && rounds > 0, mostPadForce_N: +most.toFixed(2), fastestPointAfter_mps: +rest.v.toFixed(4), watched_ms: rest.watched_ms,
        settled: rest.settled, settledWhy: squeezed.size ? `a READ: after the pads lifted the clay was watched in 15 ms looks (at most 4) until its fastest point moved under dx/4 per look (${rest.key.toFixed(3)} m/s, OURS): ${rest.settled ? 'it did' : 'it did NOT'}` : 'nothing moved: the pads never closed',
        path: 'full', log },
      bark: { formula: BARK.pinch.formula, wall_band_mm: [+((g - h) * 1000).toFixed(3), +(hi * 1000).toFixed(3)], keyed: 'every squeezed spot (5 deg apart, at its own fixed height) ends in wall_band_mm; every spot not squeezed keeps its wall within h',
        squeezedInBand: `${inBand} of ${sq.length}`, othersHeld: `${held} of ${others.length}`, underFloor: spots.filter((q, i) => after[i] != null && after[i] < g - h).map(q => q.deg),
        squeezedSpread_mm: sq.length ? r3(Math.max(...sq.map(i => after[i] ?? -Infinity)) - Math.min(...sq.map(i => after[i] ?? Infinity))) : null, spreadAtMost_mm: +((h + eY * g) * 1000).toFixed(3),
        spreadWhy: 'the squeezed walls all sit at the same gap; what can differ is the read (one point spacing h: each face to dx/4) and the springback (sigma_y/E of the gap): spread <= h + eY g (OURS, stated Dec 4 night before the run)',
        underHandMax: most < HAND.pinchMax.v,
        note: 'the wall at each spot is the pads\' gap plus springback (sigma_y/E of it), read to one point spacing; reads two-sided on the mirror plane; forces are the half model\'s, doubled on the plane' } }; },
  score(L, st) { const T = TOOLS.chopsticks, rTip = Math.max(mm(T.body.tip.v) / 2, L.dx), depth = st.depth ?? mm(3), b = bounds(L), n = st.count ?? 1, out = [];
    if (st.path) return scoreAlong(L, st, rTip, depth);   /* Dec 4: around the rim / around the middle / a circle on the top */
    for (let k = 0; k < Math.ceil(n / 2); k++) { const z = n % 2 && k === 0 ? 0 : mm(8) * (k + (n % 2 ? 0 : 0.5)), x0 = b[0] - rTip - 2 * L.dx, x1 = b[3] + rTip + 2 * L.dx, top = faceTop(L, 0, z);
      const t = L.sim.tool({ shape: 'cylinder', r: rTip, len: 0.03, axis: 'y', at: [x0, top + 0.015 - depth, z], name: 'chopstick tip' });
      const r = drive(L, 'score', t, [x1, top + 0.015 - depth, z], 0.1); const most = t.mostForce * (z === 0 ? 2 : 1); r.lift();
      const after = faceTop(L, 0, z); out.push({ z_mm: +(z * 1000).toFixed(1), groove_mm: +((top - after) * 1000).toFixed(2), mostForce_N: +most.toFixed(2), settled: r.settled, path: r.path }); }
    const sy = L.sim.law.flowStress;
    return { tool: 'chopsticks', lines: n, depth_mm: depth * 1000, tipDrawn_mm: +(2 * rTip * 1000).toFixed(2), read: { lines: out },
      bark: { formula: BARK.score.formula, groove_mm: depth * 1000, drag_N: +BARK.score.f({ sy, d: 2 * rTip, h: depth }).toFixed(2), note: 'the tip is drawn at one grid cell wide (' + (2 * rTip * 1000).toFixed(1) + ' mm) when the real 1.8 mm tip is below the grid (GAP)' } }; },
  // closed form only: NO tool touches the clay in these (each says why: CLOSED below)
  grip: (L, st) => closed('grip', st), pluck: (L, st) => closed('pluck', st), place: (L, st) => closed('place', st), smooth: (L, st) => closed('smooth', st),
  twist: (L, st) => closed('twist', st), join: (L, st) => closed('join', st), paint: (L, st) => closed('paint', st),
  stretch: (L, st) => closed('stretch', st), bend: (L, st) => closed('bend', st), cut: (L, st) => closed('cut', st),
};

/* fix round 2: the round-1 band bump (+0.075 mm, the logged over-depth) is TAKEN OUT: one sample, adopted after the read was seen.
   The band is the straight score's again. A rim too thin for the tip is refused instead (below). */
function scoreAlong(L, st, rTip, depth) { const P = scorePath(L, st.path), h = L.dx / 2;
  if (P.refused) return { refused: P.refused };
  const S = P.stations, side = st.path === 'middle', len = 0.03;
  /* fix round 2 (checker's SECOND LOOK 1, proof5: grooves to 4.19, the crest moved 2-3 mm out): a LINE in a rim needs wall on both sides
     of the tip at the groove's floor: at least the drawn tip (2 rTip) plus one point (h) each side. The wall is read with A's ringAt at
     the floor's height (face - depth) at every station. If the median wall there is thinner, the tip would shave the rim's top off (a
     shoulder, not a line): REFUSED out loud, nothing run, until a finer grid draws a thinner tip. Median: one lattice-thin station must
     not refuse a thick rim; the stations thinner than that are counted in the refusal. */
  if (st.path === 'rim') { const need = 2 * rTip + 2 * h, wall = S.map(q => { const w = ringAt(L, 0, q.th, q.face - L.dx / 4 - depth); return w ? w.outer - w.inner : 0; });
    const med = [...wall].sort((a, c) => a - c)[wall.length >> 1], thin = wall.filter(w => w < need).length;
    if (med < need) return { refused: `the rim is too thin for the tip: ${depth * 1000} mm down, the wall is ${(med * 1000).toFixed(2)} mm thick (median of ${S.length} stations; ${thin} under) and a line needs the drawn tip ${(2 * rTip * 1000).toFixed(1)} mm plus a point of wall each side = ${(need * 1000).toFixed(2)} mm. At dx ${(L.dx * 1000).toFixed(2)} mm the tip would shave the rim's top off (a shoulder, not a line): refused, nothing run (a finer grid draws a thinner tip)` }; }
  const at = q => side ? [(q.r + rTip - depth) * Math.cos(q.th), q.y, (q.r + rTip - depth) * Math.sin(q.th)] : [q.x, q.face - depth + len / 2, q.z];
  const first = at(S[0]), start = side ? [(S[0].r + rTip + L.dx) * Math.cos(S[0].th), S[0].y, (S[0].r + rTip + L.dx) * Math.sin(S[0].th)] : [first[0], first[1] + depth + L.dx, first[2]];
  const t = L.sim.tool(side ? { shape: 'sphere', r: rTip, at: start, name: 'chopstick end' } : { shape: 'cylinder', r: rTip, len, axis: 'y', at: start, name: 'chopstick tip' });
  /* fix round (checker 5): the end stations sit ON the mirror plane, where a read is one-sided; read each end again one spacing inside
     the live half too (theta h/r and pi - h/r), before and after, and use both for "closes" */
  const endIn = [[S[0].th + h / S[0].r, S[0]], [S[S.length - 1].th - h / S[S.length - 1].r, S[S.length - 1]]], faceIn = ([th, q]) => side ? radialFaceAt(L, th, q.y) : faceTopLive(L, q.r * Math.cos(th), q.r * Math.sin(th));
  const inBefore = endIn.map(faceIn);
  const r = follow(L, 'score', t, [first, ...S.slice(1).map(at)], 0.1); const most = t.mostForce; r.lift();
  const inGroove = endIn.map((e, i) => +((inBefore[i] - faceIn(e)) * 1000).toFixed(2));
  /* fix round (checker 2): the tip's distance from its own waypoints cannot fail (it is driven along them): kept as a driver check only.
     The read that CAN fail: the rim read again after the run sits where the rim was (radius moved under one spacing at every station) */
  const moved = st.path === 'rim' ? Math.max(...S.map(q => { const ra = rimAt(L, q.th); return ra == null ? Infinity : Math.abs(ra - q.r); })) : null;
  const after = S.map(q => side ? radialFaceAt(L, q.th, q.y) : faceTopLive(L, q.x, q.z)), groove = S.map((q, i) => +((q.face - after[i]) * 1000).toFixed(2));
  const sy = L.sim.law.flowStress, ys = S.map(q => q.y - L.y0), rs = S.map(q => q.r);
  return { tool: 'chopsticks', path: r.path, along: st.path, lines: 1, depth_mm: depth * 1000, tipDrawn_mm: +(2 * rTip * 1000).toFixed(2),
    read: { along: st.path, stations: S.length, spacing_mm: +(Math.PI * P.rMean_mm / (S.length - 1)).toFixed(3), groove_mm: groove, grooveMin_mm: Math.min(...groove), grooveMax_mm: Math.max(...groove),
      ends: { first: { z_mm: +(S[0].z * 1000).toFixed(2), groove_mm: groove[0], grooveOneSpacingIn_mm: inGroove[0] }, last: { z_mm: +(S[S.length - 1].z * 1000).toFixed(2), groove_mm: groove[groove.length - 1], grooveOneSpacingIn_mm: inGroove[1] } },
      tipOffWaypoints_mm: +(r.dev * 1000).toFixed(4), ...(moved != null ? { rimMovedAfter_mm: +(moved * 1000).toFixed(2) } : {}), pathRadius_mm: [+(Math.min(...rs) * 1000).toFixed(2), +(Math.max(...rs) * 1000).toFixed(2)], pathHeight_mm: [+(Math.min(...ys) * 1000).toFixed(2), +(Math.max(...ys) * 1000).toFixed(2)],
      ...fk(r, 'mostForce_N', +most.toFixed(2)), settled: r.settled, path: r.path },
    bark: { formula: BARK.score.formula + '; along a path the plough is the same at every station (the groove follows the path, closed through the mirror)', groove_mm: depth * 1000,
      band_mm: [+(depth * 1000 - h * 500 - sy / L.sim.law.E * depth * 1000).toFixed(3), +(depth * 1000 + h * 500 + sy / L.sim.law.E * depth * 1000).toFixed(3)],
      drag_N: +BARK.score.f({ sy, d: 2 * rTip, h: depth }).toFixed(2), note: 'band = depth -/+ half a point spacing -/+ springback (the straight score\'s band, round 6); mostForce is the largest push on the tip anywhere along the path, the plunge included (the half model: where the tip is on the mirror plane it carries half the real push)' } }; }
// Round 2 (B3, B4): the grip is NOT a lift read. Its friction (clay on wood, clay on steel) and the chopsticks' squeeze are not sourced, so
// whether a crumb lifts is UNKNOWN here (null), said, never a constant true. The tweezers' 2.45 N tip force is sourced (Edmund #13908).
const CLOSED = {
  grip: st => { const who = st.tool === 'chopsticks' ? 'chopsticks' : 'tweezers', tipF = who === 'tweezers' ? num(TOOLS.tweezers.tipForce) : null;
    return { tool: who, read: { lifted: null, tipForce_N: tipF }, why: `closed form, NO tool touches the clay: a lift needs the crumb cut off first (no crack-opening cut yet) and a friction that is not sourced (clay|${who === 'tweezers' ? 'steel' : 'wood'} mu: GAP)` + (who === 'chopsticks' ? '; the chopsticks\' squeeze is not sourced either (GAP)' : '') }; },
  pluck: st => ({ tool: st.tool === 'chopsticks' ? 'chopsticks' : 'tweezers', read: { comesOff: null }, why: 'closed form, NO tool touches the clay: a 3 mm neck is about one grid cell, and the hold needs the unsourced friction (GAP)' }),
  place: st => ({ tool: st.tool === 'chopsticks' ? 'chopsticks' : 'tweezers', read: { dents: false }, why: 'closed form: a 2 g crumb on a 5 mm contact presses 1 kPa against 300 kPa, nothing flows; sticking it on is the join GAP' }),
  smooth: () => ({ tool: 'fingertip', read: {}, why: BARK.smooth.pathWhy }), twist: () => ({ tool: 'two hands', read: {}, why: BARK.twist.pathWhy }),
  join: () => ({ tool: 'thumb', read: {}, why: WORDS.join.does }), paint: () => ({ tool: 'brush', read: {}, why: WORDS.paint.does }),
  stretch: () => ({ tool: 'two hands', read: {}, why: 'pulling a lump needs two sticky grips on it: the bark is checked on a strip (tie-out)' }),
  bend: () => ({ tool: 'two hands', read: {}, why: 'a lump has nothing to bend: the bark is checked on a strip over two supports (tie-out)' }),
  cut: st => ({ tool: st.tool, read: {}, why: (NOT_WIRED[st.tool] || '') + '; the cut closes behind a blade without a crack-opening law (GAP); the bark is checked on a block (tie-out)' }),
};
function closed(m, st) { const r = CLOSED[m](st); return { ...r, path: 'closed form only', bark: { formula: BARK[m] ? BARK[m].formula : null } }; }

/** Shape a lump of clay by plain words. text: "roll it flat, press a thumb dent in the top, pinch a rim, score two lines with the chopstick".
 *  o: { clay, size (m, the ball), dx (m), floor, skin, maxSteps, paths: { motion: 'jump'|'full' } }. Returns every step's reads and the
 *  end shape. A refused step is listed with why and not run. No per-shape code. */
export function shape(text, o = {}) { const L = lumpSim(o), start = readShape(L), steps = [];
  for (const st of parse(text)) { if (!st.motion || st.refused) { steps.push({ ...st, done: false }); continue; }
    { const b = bounds(L), why = sizeCheck(st, b[4] - L.y0, b[3] - b[0], L.dx); if (why) { steps.push({ ...st, refused: why, done: false }); continue; } }
    const t0 = Date.now(), res = MOTIONS[st.motion](L, st); if (res && res.refused) { steps.push({ ...st, refused: res.refused, done: false }); continue; }   /* Dec 4: a motion that looks and can't (no rim, no hollow) refuses out loud */
    steps.push({ said: st.said, motion: st.motion, ...res, path: res.path || (res.read && res.read.path) || L.paths[st.motion], secs: (Date.now() - t0) / 1000, after: readShape(L) });
    if (typeof process !== 'undefined' && process.env && process.env.SHAPE_PROGRESS) console.error(`[shape progress] "${st.said}" (${st.motion}) done in ${((Date.now() - t0) / 1000).toFixed(1)} s`); }
  return { clay: L.sim.law, ball_mm: L.D * 1000, dx_mm: L.dx * 1000, start, steps, end: readShape(L) }; }

export const SHAPING = { TOOLS, WORDS, BARK, HAND, CONTROL_CLAY, GAPS_HERE, SPEC, NOT_WIRED, toolStatus, sizeCheck, PATHS, PATHS_NOTE, parse, shape, MOTIONS, MPM, scorePath, faceTopLive, radialFaceAt };
