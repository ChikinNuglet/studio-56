
// "so we actually need a roll of paper then" / "it should be like fabric with a very thin layer of playdough right?" /
// "like woven" / "but not woven" / "like mushed" / "build it". And: "you should be able to make card stock from that and
// oragami paper, etc".
//
// How it is built (the way real paper is made: pulp mushed, spread thin, pressed): a sheet of points in TWO thin layers.
//   FIBRES   short links laid every which way between nearby points, inside each layer and across the two layers.
//            No pattern: a seeded random mat, like felt. They make it not stretch.
//   BINDER   the press: because the fibres hold the two layers a set distance apart, bending the sheet has to stretch one
//            layer and squash the other, and the fibres resist that. That is what lets it hold itself out.
// The dial is how much mush and how hard it is pressed: newsprint .. origami .. paper .. card .. cardboard.
// Real numbers: each mark is set so a strip held out level by one edge droops like the real thing (the beam formula, with
// published weights and stiffness, solved for big droops). See REAL-TEST.md. Weight per area is real (grams per square metre).
//
//     const P = paper(world, { size: [0.1, 0.03], dial: 'paper', pin: (x, y, z) => x < 0.004 });
//     // P.body (for hands, pins, glue), P.top(world) -> the top layer's points, row by row, for drawing
//
// Said straight: NOT tested in a browser. Creases (a fold that stays) are not in yet: the next step.
import { DistanceGroup } from '../physics/src/constraints/distance.mjs';
import { AttachGroup } from '../physics/src/constraints/attach.mjs';
import { mulberry32 } from '../physics/src/dmath.mjs';

// gsm = grams per square metre (real). stiff = how hard the fibres hold (an engine compliance, set by the droop test below).
export const PAPER_MARKS = {
  newsprint: { at: 0.0, gsm: 45 },
  origami:   { at: 0.25, gsm: 70 },
  paper:     { at: 0.5, gsm: 80 },
  card:      { at: 0.75, gsm: 300 },
  cardboard: { at: 1.0, gsm: 600 },
};
const lerp = (a, b, k) => a + (b - a) * k;
function markAt(d) { if (typeof d === 'string') { if (!(d in PAPER_MARKS)) throw new Error('paper: no mark called "' + d + '". Marks: ' + Object.keys(PAPER_MARKS).join(', ')); return PAPER_MARKS[d].at; } return Math.max(0, Math.min(1, d)); }
function between(k, key) { const m = Object.values(PAPER_MARKS); for (let i = 0; i < m.length - 1; i++) if (k <= m[i + 1].at) { const t = (k - m[i].at) / (m[i + 1].at - m[i].at); return [m[i][key], m[i + 1][key], t]; } return [m[m.length - 1][key], m[m.length - 1][key], 0]; }

/** A sheet off the paper roll, lying flat in x (length) and z (width) at height y = 0, before the world is finalized.
 *  o.size [length, width] metres, o.dial (mark or 0..1), o.pin (x,y,z) => true to hold that point still, o.res points per
 *  metre along the length (default about 30 along it), o.seed (the mat is different for every seed), o.compliance to override. */
export function paper(world, o = {}) {
  const [L, W] = o.size || [0.2, 0.15], k = markAt(o.dial ?? 'paper');
  const [g0, g1, tg] = between(k, 'gsm'), gsm = lerp(g0, g1, tg);
  const comp = o.compliance ?? PAPER_COMPLIANCE(k);
  const nx = o.nx || Math.max(6, Math.round(L / (o.cell || L / 24))), nz = o.nz || Math.max(2, Math.round(W / (L / nx)));
  const h = o.layer ?? 0.003;                                   // the gap between the two layers (the press), fixed in metres
  const per = (nx + 1) * (nz + 1), n = 2 * per, rest = new Float64Array(3 * n);
  const id = (s, i, j) => s * per + j * (nx + 1) + i;
  for (let s = 0; s < 2; s++) for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) { const q = 3 * id(s, i, j); rest[q] = i / nx * L; rest[q + 1] = s ? -h : 0; rest[q + 2] = j / nz * W - W / 2; }
  // real weight: the sheet's mass shared over its points; pinned points do not move
  const mass = (gsm / 1000) * L * W / n, invMass = new Float64Array(n).fill(1 / mass), pinned = [];
  if (o.pin) for (let i = 0; i < n; i++) if (o.pin(rest[3 * i], rest[3 * i + 1], rest[3 * i + 2])) { invMass[i] = 0; pinned.push(i); }
  const body = world.addBody({ kind: 'paper', name: o.name || 'paper', n, rest, invMass, radius: o.radius ?? 0.0005,
    substeps: o.substeps ?? 16, colliders: o.colliders || [], drag: o.drag ?? 0.8, gravity: 1 });
  const p0 = body.p0;
  // FIBRES: the mushed mat. Every point links to a seeded random handful of near neighbours, in its own layer and across.
  const rnd = mulberry32(o.seed ?? 7), reach = 2.2, pairs = new Set(), ids = [], len = [];
  const add = (a, b) => { if (a === b) return; const key = a < b ? a + ',' + b : b + ',' + a; if (pairs.has(key)) return; pairs.add(key); ids.push(p0 + a, p0 + b); len.push(Math.hypot(rest[3 * a] - rest[3 * b], rest[3 * a + 1] - rest[3 * b + 1], rest[3 * a + 2] - rest[3 * b + 2])); };
  for (let s = 0; s < 2; s++) for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) {
    const a = id(s, i, j);
    if (i < nx) add(a, id(s, i + 1, j)); if (j < nz) add(a, id(s, i, j + 1));          // every point is in the mat (no loose bits)
    add(a, id(1 - s, i, j));                                                            // pressed: top and bottom held together
    for (let f = 0; f < (o.fibres ?? 4); f++) {                                         // the mush: random short fibres, any direction
      const di = Math.round((rnd() * 2 - 1) * reach), dj = Math.round((rnd() * 2 - 1) * reach), ss = rnd() < 0.5 ? s : 1 - s;
      const ii = i + di, jj = j + dj; if (ii < 0 || ii > nx || jj < 0 || jj > nz) continue; add(a, id(ss, ii, jj));
    }
  }
  body.groups.push(new DistanceGroup(new Int32Array(ids), new Float64Array(len), comp, { name: 'fibres' }));
  if (pinned.length) body.groups.push(new AttachGroup(new Int32Array(pinned.map(i => p0 + i)), new Float64Array(pinned.flatMap(i => [rest[3 * i], rest[3 * i + 1], rest[3 * i + 2]])), null, 0));
  return { body, kind: 'paper', nx, nz, gsm, compliance: comp, fibres: ids.length / 2,
    /** The top layer's points now, row by row (nz+1 rows of nx+1), world places: for drawing the sheet. */
    top(w) { const out = new Float64Array(3 * per); for (let q = 0; q < per; q++) { const o3 = 3 * (p0 + q); out[3 * q] = w.x[o3]; out[3 * q + 1] = w.x[o3 + 1]; out[3 * q + 2] = w.x[o3 + 2]; } return out; } };
}
// The fibres' compliance along the dial: filled in from the droop test (paper-test.mjs). Soft end = newsprint.
let CAL = null;
export function PAPER_COMPLIANCE(k) { const c = CAL || { lo: 1e-3, hi: 1e-7 }; return Math.exp(lerp(Math.log(c.lo), Math.log(c.hi), k)); }
export function setPaperCalibration(c) { CAL = c; }
