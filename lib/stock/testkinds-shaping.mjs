

import * as RECIPE from './recipe.mjs';
import { num, SINK_OK_MM } from './recipe.mjs';
import { MATERIALS } from './materials.mjs';
import { CLAY } from './mpm.mjs';
import { shape } from './shaping.mjs';

const TOL_CAP = typeof RECIPE.TOL_CAP === 'number' ? RECIPE.TOL_CAP : 0.05;
const get = (o, path) => path.split('.').reduce((q, k) => (q == null ? undefined : q[k]), o);
const MEMO = new Map();

function lumpOf(rc, name) {
  const p = (rc.parts || []).find(q => q.name === name); if (!p) throw new Error(`test: no part "${name}"`);
  const M = MATERIALS[p.material]; if (!M || M.form !== 'playdough') throw new Error(`test: "${name}" must be a playdough-form material, e.g. "modelling clay"`);
  if (!p.clay || !CLAY[p.clay.row]) throw new Error(`test: "${name}" needs "clay": { "row": one of ${Object.keys(CLAY).join(' / ')}, "grid": {mm} }`);
  if (p.shape !== 'ball') throw new Error('test: clay-words starts from a ball ("shape": "ball")');
  const size = num(p.size, name + '.size').si, D = Array.isArray(size) ? size[0] : size;
  return { row: p.clay.row, dx: num(p.clay.grid, name + '.clay.grid').si, D };
}
function readsOf(R) {
  const first = m => R.steps.find(s => s.motion === m), r = {};
  const ro = first('roll'); if (ro) r.roll = { thickness_mm: ro.read.thickness_mm, gap_mm: ro.gap_mm, thicknessShare: +(ro.read.thickness_mm / ro.gap_mm).toFixed(4), length_mm: ro.after.widthX_mm, width_mm: ro.after.widthZ_mm, ...(ro.read.mostForce_N != null ? { mostForce_N: ro.read.mostForce_N } : { mostForceNotForKeys_N: ro.read.mostForceNotForKeys_N }) };
  const pr = first('press') || first('poke'); if (pr) r.press = { dentKept_mm: pr.read.dentKept_mm, travel_mm: pr.depth_mm, ...(pr.read.force_N != null ? { force_N: pr.read.force_N } : { forceNotForKeys_N: pr.read.forceNotForKeys_N }) };
  const pi = first('pinch'); if (pi) { const before = R.steps[R.steps.indexOf(pi) - 1]; r.pinch = { wall_mm: pi.read.wallAtPinch_mm, ...(pi.read.padForce_N != null ? { padForce_N: pi.read.padForce_N } : { padForceNotForKeys_N: pi.read.padForceNotForKeys_N }), cracked: pi.after.cracked && !(before ? before.after.cracked && before.after.cracks.count >= pi.after.cracks.count : false), crackedPoints: pi.after.cracks ? pi.after.cracks.count : 0, crackAt_mm: pi.after.cracks ? pi.after.cracks.firstAt_mm : null }; }
  const sc = first('score'); if (sc) r.score = { grooveMin_mm: Math.min(...sc.read.lines.map(l => l.groove_mm)), lines: sc.read.lines };
  const gr = first('grip'); if (gr) r.grip = { lifted: gr.read.lifted, why: gr.why };   /* round 2 (B4): null, never a constant true: the lift is not computed (friction GAP) */
  r.end = { height_mm: R.end.height_mm, widthX_mm: R.end.widthX_mm, widthZ_mm: R.end.widthZ_mm, cracked: R.end.cracked, crackedPoints: R.end.cracks ? R.end.cracks.count : 0, points: R.end.points };
  r.refused = R.steps.filter(s => s.refused).map(s => s.said + ': ' + s.refused);
  return r;
}
function runWords(rc, o) {
  const T = rc.test, L = lumpOf(rc, T.part); if (typeof T.say !== 'string' || !T.say.trim()) throw new Error('test: "say": the words, e.g. "roll it flat, press a thumb dent in the top"');
  if (!T.floor || (T.floor.grip !== 'slip' && T.floor.grip !== 'stick') || !T.floor.why) throw new Error('test: "floor": { "grip": "slip" | "stick", "why": "..." }');
  const W0 = rc.world || {}, sub = o.substepHz ?? num(W0.substepHz, 'world.substepHz').si, minSub = num(W0.minSubstepHz, 'world.minSubstepHz').si, hz = o.hz ?? 60;
  const key = JSON.stringify([T, rc.parts]); let R = MEMO.get(key), same = !!R;
  if (!R) { const t0 = Date.now(); R = shape(T.say, { dx: L.dx, size: L.D, clay: L.row, floor: T.floor.grip }); R.wall_s = (Date.now() - t0) / 1000; MEMO.set(key, R); }
  if (R.steps.some(s => s.refused)) throw new Error('test: the words ask for something the tools can\'t do: ' + R.steps.filter(s => s.refused).map(s => s.refused).join('; '));
  const reads = readsOf(R), ans = rc.answer;
  const lost = R.steps.some(s => s.after && !isFinite(s.after.height_mm));
  // every step's own settled read (a roll, pinch or score: the tool reached its travel; a press or squash: reached AND came to rest)
  const settledAll = R.steps.filter(s => s.read && 'settled' in s.read).every(s => s.read.settled === true) && R.steps.filter(s => s.read && s.read.lines).every(s => s.read.lines.every(l => l.settled === true));
  const events = { 'every tool reached its set travel (a press: and the clay came to rest)': settledAll, 'the clay stayed on the board (no point left the grid)': !lost };
  const k = num(ans.key, 'answer.key'), keyV = k.unit === 'mm' ? k.raw : k.si, tol = num(ans.tolerance, 'answer.tolerance').si;
  if (!(tol > 0) || tol > TOL_CAP + 1e-12) throw new Error(`test: answer.tolerance ${tol} must be above 0 and at most the cap ${TOL_CAP}`);
  const got = get(reads, ans.read), err = got == null ? null : (got - keyV) / keyV;
  const val = (q, w) => { const n = num(q, w); return n.unit === 'mm' ? n.raw : n.si; };
  const checks = (ans.checks || []).map((c, i) => { const v = get(reads, c.read), w = 'answer.checks[' + i + ']';
    if (typeof c.equals === 'boolean') return { read: c.read, got: v, equals: c.equals, why: c.why || '', pass: v === c.equals };
    const lo = c.atLeast ? val(c.atLeast, w) : -Infinity, hi = c.atMost ? val(c.atMost, w) : Infinity; if (!c.atLeast && !c.atMost) throw new Error(`${w}: atLeast / atMost, or "equals": true | false`);
    return { read: c.read, got: v, ...(c.atLeast ? { atLeast: lo } : {}), ...(c.atMost ? { atMost: hi } : {}), why: c.why || '', pass: v != null && v >= lo && v <= hi }; });
  const notClean = lost ? ['clay points left the grid'] : [];
  const voidedBy = Object.entries(events).filter(([, ok]) => !ok).map(([n]) => n);
  const failedBy = [...voidedBy.map(v => 'event: ' + v), ...(got == null ? ['no reading'] : Math.abs(err) <= tol ? [] : ['off the key: ' + (err * 100).toFixed(3) + '% > ' + (tol * 100).toFixed(1) + '%']), ...checks.filter(c => !c.pass).map(c => 'check ' + c.read + ' (' + JSON.stringify(c.got) + ')'), ...notClean.map(n => 'audit: ' + n)];
  return { name: rc.name, kind: T.kind + (same ? ' [THE SAME ONE RUN again, not a new run]' : ' [ONE RUN: every row below repeats it; shape() takes no frame rate or substep]'), hz, substepHz: sub, substeps: 1, minSubstepHz: minSub, belowMinStep: sub < minSub - 1e-9,
    step: { path: 'settled (no time step)', same: same ? 'this sweep point is the same run as the first (the settled path has no step to vary)' : 'the run', wall_s: R.wall_s },
    grid_mm: L.dx * 1000, points: R.start.points, said: T.say, steps: R.steps.map(s => ({ said: s.said, motion: s.motion, tool: s.tool, read: s.read, path: s.path, after: s.after })),
    read: ans.read, got, key: keyV, error: err == null ? null : +(err * 100).toFixed(3) + '%', events, checks, reads,
    keyIndependent: ans.independent === true, keyNote: ans.independent === true ? 'the key is independent of the model' : 'NOT independent: ' + (ans.notIndependent || '(not said)'),
    untested: [...(rc.untested || []), 'NOT A SWEEP: the frame-rate and physics-step rows are ONE shape() run printed per row (shape() takes no frame rate or substep); the spread of 0% is that, not a convergence'], tolerance: tol, tolCap: TOL_CAP, deepestSink_mm: 0, voidedBy, failedBy,
    pass: got != null && voidedBy.length === 0 && Math.abs(err) <= tol && checks.every(c => c.pass) && !lost,
    audit: { clean: !lost, notClean, says: 'the clay is MPM points (stock/mpm.mjs); only the board and the words\' tools push it; nothing moves a point by hand. The settled path is damped pseudo-time: no energy ledger is kept on it (A\'s clay-press / clay-drop keep one on the full path)' } };
}
const clayWords = { words: 'words shape clay roll flatten press dent pinch score chopsticks tweezers rolling pin thumb modelling clay plasticine shaping by words',
  eventReads: ['roll.thicknessShare', 'press.dentKept_mm', 'pinch.wall_mm', 'score.grooveMin_mm'], run: (rc, o) => runWords(rc, o) };
export const KINDS = { 'clay-words': clayWords };
export const TESTKINDS_SHAPING = { KINDS };
