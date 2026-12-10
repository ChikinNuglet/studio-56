// recipe.mjs: A BUILD SAVED AS STEPS, replayed through the physics from nothing (Studio 56 shelf piece, Dec 1 2026).
// GENERIC (reuse anywhere). Read lib/recipes/FORMAT.md for the whole format with examples.
//
// A recipe is plain JSON: PARTS (each a piece of a real material with a shape and where it is at step 0), then JOINTS between them by kind
// and size (glue, nail), then the LOAD it carries (a pull until it fails). It is NOT a recording: no keyframes, no positions after step 0,
// nothing held to the world unless the recipe names a real piece that holds it (a part of kind 'bench' is the shop's bench: fixed, and the
// only kind that may be). Every number in it carries its label: { "mm": 25, "is": "OURS" } (SOURCED needs "src"; RECALLED, GUESS, FITTED,
// OURS). A bare number anywhere is refused. Directions are words ("+x", "-y"), never numbers.
//
//   import { loadRecipe, runRecipe, saveRecipe } from './recipe.mjs';
//   const r = loadRecipe(json, { hz: 60 });     // -> { world, R, parts: { name: body }, joints: [...], load, constraints, audit(), frame() }
//   r.frame();                                  // one frame at 1/hz (the World's fixed step); r.world.time
//   const out = runRecipe(json, { hz: 240 });   // settle, pull until it fails, compare with the recipe's answer key
//   saveRecipe(path, json);                     // writes the file and puts its words on the shelf (lib/stock/recipe-index.json -> the catalog)
//
// The physics: lib/physics/src/rigid.mjs (XPBD rigid bodies, face contact, welds that break, the press). Glue = rigid.weld with the glue line's
// numbers; nail = fasteners.mjs nailRigid (slides out at the Wood Handbook grip). The frame rate is only the step: the substep SIZE is the
// recipe's (world.substepHz), so 30, 60, 120 and 240 Hz run the same physics in more or fewer substeps per frame.


import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { dirname, relative, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { World } from '../physics/src/world.mjs';
import { Rigid } from '../physics/src/rigid.mjs';
import { MATERIALS } from './materials.mjs';
import { BREAK, beamRigid } from './breaking.mjs';
import * as BREAKING from './breaking.mjs';
import { pair } from './touch.mjs';
import { nailSlipK, nailGroupAxial } from './fasteners.mjs';
import { SIZES, nailRigid, gripOf, pegFit, pegRigid, pegMate, threadIn, SCREW_THREAD, hingeRigid, latchRigid, pegLateral, screwLateralSteel, pinShear, LATERAL, screwRigid, WH_SCREW, pegSocket, PEG_SOCKET, PEG_MOR, pegSpan, localDir, boltRigid, BOLT_WOOD, boltSteel } from './fasteners.mjs';
import { benchStatic, benchMeter, floorGuard, energyLedger } from './benchcheck.mjs';
import { stitchRigid, seamStrengthPerCm, seamPerCm, threadOf } from './sewing.mjs';
import { part } from './workshop.mjs';
import { pathToFileURL } from 'node:url';
import { KINDS as STATICS_KINDS } from './testkinds-statics.mjs';
import { KINDS as HANG_KINDS } from './testkinds-hang.mjs';

export const FORMAT = 'studio56-recipe/1';
/** a free part may sit this far into a bench or the ground (contact give) and the run still pass; deeper = it went through (OURS, round 2) */
export const SINK_OK_MM = 0.5;

export const RELEASE_WINDOW_MIN = 0.1, RELEASE_WINDOW_MAX = 2;

export const SETTLE_S = 0.1, SETTLE_V = 0.005;
const HERE = dirname(fileURLToPath(import.meta.url));
export const INDEX = resolve(HERE, 'recipe-index.json');
const ROOT = resolve(HERE, '../..');   // the plugin's own folder (Dec 9 night, The Carry-On request 2)

export const OBSERVATIONS = {
  'clay-does-not-bounce': { by: 'the studio', date: '2026-12-03', said: 'modeling clay does not bounce', values: [{ mm: 0 }, { share: 0 }], at: ['recipe.answer.key', 'answer.key'],
    means: 'modelling clay dropped on concrete thuds and stays down: no rebound (e = 0; touch.mjs concrete|modelling clay)' },
};
const LABELS = new Set(['SOURCED', 'OBSERVED', 'RECALLED', 'GUESS', 'FITTED', 'OURS']);
// unit -> factor to SI
const UNITS = { 'mm': 1e-3, 'm': 1, 'N': 1, 'kN': 1e3, 's': 1, 'mm/s': 1e-3, 'N/mm': 1e3, 'Pa': 1, 'kPa': 1e3, 'MPa': 1e6, 'GPa': 1e9, 'Hz': 1, 'm/s2': 1, 'kg': 1, 'share': 1, 'count': 1, 'deg': Math.PI / 180,

  'g': 1e-3, 'deg/s': Math.PI / 180, 'rad/s': 1, 'N m': 1, 'ratio': 1, 'm/s': 1, 'kg/m3': 1, 'J': 1, '%': 0.01 };

export const FORM_NAMES = ['playdough', 'solid', 'fabric', 'wire'];
export const formNotMaterial = (w, f) => `recipe: ${w} material "${f}" is a FORM (materials.mjs has four: playdough, solid, fabric, wire), not a material: name a material of that form: ${Object.entries(MATERIALS).filter(([, m]) => m.form === f && (m.density || m.gsm)).map(([k]) => k).slice(0, 12).join(', ')}`;
const DIRS = { '+x': [1, 0, 0], '-x': [-1, 0, 0], '+y': [0, 1, 0], '-y': [0, -1, 0], '+z': [0, 0, 1], '-z': [0, 0, -1] };

/** read one labelled number { <unit>: value, is, src? } -> { si, unit, raw, is, src } ; refuses a bare number or a missing label */
export function num(x, where) {
  if (typeof x === 'number') throw new Error(`recipe: bare number ${x} at ${where}: write { "<unit>": ${x}, "is": "SOURCED|OBSERVED|RECALLED|GUESS|FITTED|OURS" }`);
  if (!x || typeof x !== 'object') throw new Error(`recipe: no number at ${where}`);
  const units = Object.keys(x).filter(k => k in UNITS); if (units.length !== 1) throw new Error(`recipe: ${where} needs exactly one unit key (${Object.keys(UNITS).join(', ')})`);
  if (!LABELS.has(x.is)) throw new Error(`recipe: ${where} has no label ("is": SOURCED / OBSERVED / RECALLED / GUESS / FITTED / OURS)`);
  if ((x.is === 'SOURCED' || x.is === 'OBSERVED') && !x.src) throw new Error(`recipe: ${where} is ${x.is} but names no source ("src")`);
  if (x.is === 'OBSERVED') { const ob = Object.hasOwn(OBSERVATIONS, x.obs) ? OBSERVATIONS[x.obs] : null, u0 = Object.keys(x).find(k => k in UNITS);
    if (!ob) throw new Error(`recipe: ${where} is OBSERVED but cites no entry in recipe.mjs OBSERVATIONS ("obs": ${Object.keys(OBSERVATIONS).map(k => '"' + k + '"').join(' / ')}); OBSERVED is only for what the studio itself saw: label your own number SOURCED / RECALLED / GUESS`);
    if (!ob.at.includes(where)) throw new Error(`recipe: ${where} is OBSERVED "${x.obs}" but that observation may only stand on ${ob.at.join(' / ')} (the studio saw one thing, not this number)`);
    if (!ob.values.some(v => u0 in v && v[u0] === x[u0])) throw new Error(`recipe: ${where} is OBSERVED "${x.obs}" but ${x[u0]} ${u0} is not what was observed (${ob.values.map(v => Object.entries(v).map(([a, b]) => b + ' ' + a).join('')).join(' or ')})`); }
  const u = units[0], raw = x[u], f = UNITS[u]; const sc = v => Array.isArray(v) ? v.map(sc) : v * f, si = sc(raw);
  return { si, unit: u, raw, is: x.is, src: x.src || '' };
}
const dir = (s, where) => { const d = DIRS[s]; if (!d) throw new Error(`recipe: ${where} must be one of ${Object.keys(DIRS).join(' ')}`); return d; };
/** scan the whole recipe: every number must sit inside a labelled { unit, is } (the checker's first test, run on every load) */
function noBareNumbers(o, path = 'recipe') {
  if (typeof o === 'number') { if (path !== 'recipe.version') throw new Error(`recipe: bare number at ${path}`); return; }
  if (Array.isArray(o)) { o.forEach((v, i) => noBareNumbers(v, path + '[' + i + ']')); return; }
  if (o && typeof o === 'object') { const u = Object.keys(o).filter(k => k in UNITS); if (u.length === 1 && 'is' in o) { num(o, path); return; }
    for (const [k, v] of Object.entries(o)) noBareNumbers(v, path + '.' + k); }
}

// ---- GLUES: what a glue line does between two pieces of a material. A good wood glue is stronger than the wood beside it, so the joint
// lets go IN THE WOOD: the line holds up to the weaker of the glue's own strength and the wood's along-grain shear / across-grain tension.
export const GLUES = {
  'PVA': { fs: { MPa: 24.8, is: 'RECALLED', src: 'yellow PVA wood glue, ASTM D905 block shear on hard maple ~3,600 psi (maker data sheets as remembered; not re-read)' },
    ft: { MPa: 24.8, is: 'GUESS', src: 'not found; set equal to its shear so the wood (3.2 MPa across the grain) is always the weaker' },
    made: 'polyvinyl acetate in water: soaks into the cut cell walls and dries to a tough film locked into the fibres on both sides' },
};

export const GLUE_RATIOS = {   // USDA Wood Handbook FPL-GTR-190 ch. 5 table 5-1 (re-read Dec 2 2026 in the 2010 PDF): E_R/E_L and G_LR/E_L
  pine: { ER: 0.113, GLR: 0.082, src: 'table 5-1 loblolly pine E_R/E_L 0.113, G_LR/E_L 0.082' },
  oak: { ER: 0.154, GLR: 0.089, src: 'table 5-1 red oak E_R/E_L 0.154, G_LR/E_L 0.089 (the shelf oak is northern red oak)' } };
export function glueLine(glue, wood, woodB = wood) {
  const g = GLUES[glue]; if (!g) throw new Error(`recipe: no glue "${glue}" on the shelf (GLUES: ${Object.keys(GLUES).join(', ')})`);
  const ws = [...new Set([wood, woodB])].map(n => { const w = BREAK[n]; if (!w || w.splitS == null) throw new Error(`recipe: no along-grain shear / across-grain tension for "${n}" in breaking.mjs BREAK`);
    const r = GLUE_RATIOS[n]; if (!r) throw new Error(`recipe: no elastic ratios for "${n}" (recipe.mjs GLUE_RATIOS: Wood Handbook table 5-1)`); return { n, w, r }; });
  const gs = num(g.fs, 'GLUES.' + glue + '.fs').si, gt = num(g.ft, 'GLUES.' + glue + '.ft').si;
  const wS = ws.reduce((m, q) => q.w.splitS < m.w.splitS ? q : m), wT = ws.reduce((m, q) => q.w.splitT < m.w.splitT ? q : m);
  const fs = Math.min(gs, wS.w.splitS), ft = Math.min(gt, wT.w.splitT), E = Math.min(...ws.map(q => q.w.E * q.r.ER)), G = Math.min(...ws.map(q => q.w.E * q.r.GLR));
  const two = ws.length > 1;
  return { fs, ft, failsIn: wS.w.splitS < gs ? 'the ' + (two ? 'weaker wood (' + wS.n + ')' : 'wood') + ' beside the line (shear along the grain)' : 'the glue', E, G, woods: ws.map(q => q.n),
    labels: { fs: wS.w.splitS < gs ? 'SOURCED (BREAK.' + wS.n + '.splitS: Wood Handbook table 5-3a shear parallel, re-read Dec 2 2026' + (two ? '; the weaker of ' + ws.map(q => q.n + ' ' + (q.w.splitS / 1e6).toFixed(1) + ' MPa').join(', ') + ': Wood Handbook ch. 10 weakest link' : '') + ')' : g.fs.is,
      ft: wT.w.splitT < gt ? 'SOURCED (BREAK.' + wT.n + '.splitT, table 5-3a tension perpendicular, re-read Dec 2 2026)' : g.ft.is,
      E: 'SOURCED ratios, the softer wood: ' + ws.map(q => q.r.src).join('; ') + ' (stiffness only, not strength)' } };
}

/** the words of a mortar bed's break (R.breaks entry, tag 'mortar'): which rule let go, with the numbers the weld read at that substep */
function mortarHow(br, r) { const j = r.joints.find(q => q.kind === 'mortar' && q.name === br.name), L = j ? j.limits : null, A = j ? j.area : NaN, sn = Math.max(0, -br.Fn) / A;
  if (!L) return 'mortar bed let go (' + br.why + ')';
  if (br.why === 'shear') return 'mortar bed SHEARED at ' + br.name + ': tau ' + (br.tau / 1e6).toFixed(4) + ' MPa reached fv0 ' + (L.fv0 / 1e6).toFixed(3) + ' + mu ' + L.mu + ' x sigma_n ' + (sn / 1e6).toFixed(4) + ' MPa = ' + ((L.fv0 + L.mu * sn) / 1e6).toFixed(4) + ' MPa (Coulomb; sigma_n read off the bed)';
  if (br.why === 'tension') return 'mortar bond let go in TENSION / FLEXURE at ' + br.name + ': F/A + M/Z = ' + (br.sigma / 1e6).toFixed(4) + ' MPa reached ft ' + (L.ft / 1e6).toFixed(3) + ' MPa';
  if (br.why === 'crush') return 'mortar bed CRUSHED at ' + br.name + ': ' + (sn / 1e6).toFixed(3) + ' MPa reached fc ' + (L.fc / 1e6).toFixed(2) + ' MPa';
  return 'mortar bed let go at ' + br.name + ' (' + br.why + ')'; }
export function mortarBond(mortar, unit) {
  const T = BREAKING.MORTAR_BOND, row = T && T[unit + '|' + mortar];
  if (!row) throw new Error(`recipe: no bond row for ${unit} to ${mortar} (breaking.mjs MORTAR_BOND["${unit}|${mortar}"]): a mortar joint needs a sourced fv0, mu and ft for that pair` + (T ? ` (rows: ${Object.keys(T).join(', ')})` : ' (no MORTAR_BOND table on the shelf yet)'));
  const set = row.set, S = BREAK[set], M = MATERIALS[set];
  if (!set || !S || !M || M.form !== 'solid' || !(S.E > 0) || !(S.G > 0)) throw new Error(`recipe: the bond row ${unit}|${mortar} names set mortar "${set}": it must be a solid on the shelf (materials.mjs form "solid") with BREAK E and G (the bed's stiffness)`);
  const fv0 = num(row.fv0, `MORTAR_BOND.${unit}|${mortar}.fv0`).si, ft = num(row.ft, `MORTAR_BOND.${unit}|${mortar}.ft`).si;
  const mu = row.mu && typeof row.mu.value === 'number' ? row.mu.value : NaN;
  if (!(fv0 > 0) || !(ft > 0) || !(mu > 0) || !(mu < 2)) throw new Error(`recipe: the bond row ${unit}|${mortar} needs fv0 > 0, ft > 0 and 0 < mu < 2 (got fv0 ${fv0}, ft ${ft}, mu ${mu})`);
  const fc = S.fc > 0 ? S.fc : NaN; if (!(fc > 0)) throw new Error(`recipe: BREAK["${set}"].fc is missing: a bed that cannot crush is unlimited`);
  const lab = q => (q && q.is ? q.is : '?') + (q && q.src ? ': ' + q.src : '');
  return { fv0, mu, ft, fc, E: S.E, G: S.G, set, spread: row.spread || '',
    labels: { fv0: lab(row.fv0), mu: lab(row.mu), ft: lab(row.ft), stiffness: 'BREAK["' + set + '"] E ' + (S.E / 1e9).toFixed(2) + ' GPa, G ' + (S.G / 1e9).toFixed(2) + ' GPa: ' + (S.source || S.src || '?'),
      crush: 'BREAK["' + set + '"].fc ' + (fc / 1e6).toFixed(2) + ' MPa: the bed crushes at the mortar\'s own unconfined strength (a FUDGE on the low side: a thin bed between bricks is confined and takes more)' } };
}

/** Build a recipe into a World + Rigid at a frame rate. Nothing moves until frame() / world.simulateTo(). */
export function loadRecipe(json, o = {}) {
  let rc = typeof json === 'string' ? JSON.parse(json) : json;
  if (rc.format !== FORMAT) throw new Error(`recipe: format must be "${FORMAT}"`);

  { const cp = (rc.parts || []).filter(p => p && p.clay); if (cp.length) throw new Error(`recipe: part "${cp[0].name}" is MPM clay (a "clay" block): it runs only under a clay test kind (clay-press, clay-crack, clay-drop) with --pull, not as a rigid build`); }

  const TK = rc.test && TEST_KINDS[rc.test.kind] && TEST_KINDS[rc.test.kind].build ? TEST_KINDS[rc.test.kind] : null;
  // round 2 (turn-13-52): a SELF-TEST kind checks the engine's own piece (turn: rigid.mjs R.gear holds any ratio it is given), not a build.
  // It runs only when the recipe says so, and its result says it can't be claimed for a build.
  if (TK && TK.selfTest && !(rc.test.selfTest === true)) throw new Error(`recipe: test "${rc.test.kind}" is an ${SELF_TEST}: set "test": { "selfTest": true } to run it as one; it can't stand for a build`);
  if (TK && rc.load) throw new Error('recipe: a recipe has a "test" or a "load", not both (a test kind that needs the crosshead adds its own load)');
  if (TK && TK.expand) rc = TK.expand(JSON.parse(JSON.stringify(rc)), { num, dir });
  if (!rc.words || !rc.name) throw new Error('recipe: needs a "name" and its own "words" (for the synonym list)');
  noBareNumbers(rc);

  const releaseWindow = rc.answer && rc.answer.releaseWindow !== undefined ? (() => { const v = num(rc.answer.releaseWindow, 'answer.releaseWindow');
    if (v.unit !== 's') throw new Error(`recipe: answer.releaseWindow is a time: write { "s": ..., "is": ... } (got unit "${v.unit}")`);
    if (!wantsRelease(rc.answer)) throw new Error('recipe: answer.releaseWindow is only for a recipe that reads the grip after release (an answer.checks read "end.release.<field>"): every other recipe keeps the 0.1 s after the failure');
    if (!(v.si >= RELEASE_WINDOW_MIN && v.si <= RELEASE_WINDOW_MAX)) throw new Error(`recipe: answer.releaseWindow ${v.si} s is outside ${RELEASE_WINDOW_MIN}-${RELEASE_WINDOW_MAX} s (the run reads that long after the let-go: under ${RELEASE_WINDOW_MIN} s hides the grip, over ${RELEASE_WINDOW_MAX} s only pads the run)`);
    return v.si; })() : null;
  const hz = o.hz ?? 60, W0 = rc.world || {};
  const g = W0.gravity ? num(W0.gravity, 'world.gravity').si : 9.81;
  // THE PHYSICS STEP (round 2): the recipe names its substep rate AND the coarsest one it honestly needs (minSubstepHz, with why). A sweep
  // may run it at any substep (o.substepHz); below the declared minimum it runs only with o.allowBelowMin and the result says so.
  const minSub = num(W0.minSubstepHz, 'world.minSubstepHz').si, ownSub = num(W0.substepHz, 'world.substepHz').si;
  if (ownSub < minSub) throw new Error(`recipe: world.substepHz ${ownSub} is below its own declared minimum ${minSub}`);
  const subHz = o.substepHz ?? ownSub, belowMin = subHz < minSub - 1e-9;
  if (belowMin && !o.allowBelowMin) throw new Error(`recipe: substep ${subHz} Hz is below the recipe's declared minimum ${minSub} Hz (sweeps pass allowBelowMin to see what breaks)`);
  const substeps = Math.max(1, Math.round(subHz / hz));
  const world = new World({ seed: 56, rate: hz, gravity: [0, -g, 0] });
  const pairOver = new Map();
  const R = new Rigid(world, { substeps, jointFriction: true, jointIters: W0.jointIters ? num(W0.jointIters, 'world.jointIters').si : 24,
    mix: (a, b) => { const ov = pairOver.size ? pairOver.get(a)?.get(b) : undefined; return ov || (a.material && b.material ? pair(a.material, b.material) : null); } });

  const parts = {}, specs = {}, constraints = [], joints = [], r0beams = {};
  // ---- STEP 0: the parts
  for (const [i, p] of (rc.parts || []).entries()) {
    const w = `parts[${i}] (${p.name})`;
    if (!p.name || parts[p.name]) throw new Error(`recipe: ${w} needs a unique name`);
    if (!MATERIALS[p.material] && FORM_NAMES.includes(p.material)) throw new Error(formNotMaterial(w, p.material));
    const M = MATERIALS[p.material]; if (!M || !(M.density || (M.form === 'fabric' && M.gsm))) throw new Error(`recipe: ${w} material "${p.material}" is not a solid or a cloth on the shelf (materials.mjs)`);
    if (!['box', 'rod', 'ball', 'disc'].includes(p.shape)) throw new Error(`recipe: ${w} shape "${p.shape}": "box", "rod", "ball" or "disc"`);
    const size = num(p.size, w + '.size').si, at = num(p.at, w + '.at').si;
    const bench = p.kind === 'bench';
    if (p.fixed && !bench) throw new Error(`recipe: ${w} is fixed but is not the bench: only a part of kind "bench" may be held to the world`);

    let mass, inertia = null, rodAxis = null;
    if (M.form === 'fabric' && !M.density) { const s3 = [...size].sort((x, y) => y - x); mass = M.gsm / 1000 * s3[0] * s3[1]; }
    else if (p.shape === 'rod') { rodAxis = dir('+' + p.axis, w + '.axis'); const ia = rodAxis.findIndex(v => v !== 0), o2 = [0, 1, 2].filter(k => k !== ia);
      if (Math.abs(size[o2[0]] - size[o2[1]]) > 1e-9) throw new Error(`recipe: ${w} is a rod: its two sides across "${p.axis}" must be equal (its diameter)`);
      const d = size[o2[0]], len = size[ia]; mass = M.density * Math.PI * d * d / 4 * len; const r = d / 2, ix = mass * (3 * r * r + len * len) / 12;
      inertia = [ix, ix, ix]; inertia[ia] = mass * r * r / 2; }
    // a BALL (Dec 2, for the test kinds): a sphere, its size the diameter three times; a DISC: a short solid cylinder that really rolls (rigid
    // disc), "axis" its axle, its size the diameter twice and the thickness along the axle. Both weigh their own volume x density.
    else if (p.shape === 'ball') { if (!(size[0] === size[1] && size[1] === size[2])) throw new Error(`recipe: ${w} is a ball: its size is its diameter three times`); mass = M.density * Math.PI * size[0] ** 3 / 6; }
    else if (p.shape === 'disc') { rodAxis = dir('+' + p.axis, w + '.axis'); const ia = rodAxis.findIndex(v => v !== 0), o2 = [0, 1, 2].filter(k => k !== ia);
      if (Math.abs(size[o2[0]] - size[o2[1]]) > 1e-9) throw new Error(`recipe: ${w} is a disc: its two sides across "${p.axis}" must be equal (its diameter)`); mass = M.density * Math.PI * size[o2[0]] ** 2 / 4 * size[ia]; }
    else mass = M.density * size[0] * size[1] * size[2];
    if (bench) mass = 0;

    let body;

    const hangs = !!(rc.test && TEST_KINDS[rc.test.kind] && TEST_KINDS[rc.test.kind].hangs), alongY = !!(p.beam && p.beam.along === 'y');
    if (p.beam) { if (bench || p.shape !== 'box' || !(p.beam.along === 'x' || (alongY && hangs))) throw new Error(`recipe: ${w}: a beam is a free box along x (depth y, width z)` + (alongY ? '; "along": "y" (a part that hangs) only under a test kind that hangs it ("test": {"kind": "hang"})' : ''));
      const nseg = num(p.beam.segments, w + '.beam.segments').si; if (nseg % 2) throw new Error(`recipe: ${w}: beam segments must be even (a weld at the middle, where the moment peaks)`);

      if (p.beam.limp !== undefined && p.beam.limp !== true) throw new Error(`recipe: ${w}.beam.limp: true or leave it out`);
      const lp = p.beam.limp === true ? { limp: true } : {};
      const bm = alongY ? beamRigid(R, { len: size[1], h: size[0], b: size[2], at, segs: nseg, material: p.material, grade: p.beam.grade, name: p.name, along: 'y', ...lp })
        : beamRigid(R, { len: size[0], h: size[1], b: size[2], at, segs: nseg, material: p.material, grade: p.beam.grade, name: p.name, ...lp });

      if (bm.numbers.kind === 'rope') { const d = bm.numbers.ropeD, A0 = Math.PI * d * d / 4;
        const s1 = alongY ? size[0] : size[1];   // the rope's two sides across its length (along y: x and z)
        if (Math.abs(s1 - size[2]) > 1e-9 || Math.abs(s1 * size[2] - A0) > 0.01 * A0) throw new Error(`recipe: ${w}: a ${p.material} of grade ${bm.numbers.grade} is the square of its circle's area: ${(Math.sqrt(A0) * 1000).toFixed(3)} x ${(Math.sqrt(A0) * 1000).toFixed(3)} mm (its strength is quoted on the gross circle, ${(A0 * 1e6).toFixed(1)} mm2)`);
        if (!(alongY && hangs) && (!rc.load || rc.load.kind !== 'pull' || rc.load.on !== p.name)) throw new Error(`recipe: ${w}: a rope holds only PULLED: load it with a "pull" on it, or hang it ("along": "y" under "test": {"kind": "hang"}) (no bend, no break kind, no push: it has no bending or pushing strength)`); }
      bm.readSagAt = p.beam.readSagAt ? num(p.beam.readSagAt, w + '.beam.readSagAt').si : []; (r0beams[p.name] = bm); body = bm.pieces[nseg / 2 - 1];
      mass = bm.pieces.reduce((m, q) => m + q.mass, 0);
      constraints.push({ kind: bm.limp ? 'limp rope (pieces joined by ball joints: pulled only, the stretch F L / E A; no bending, no twist, no push)' : 'beam (pieces welded with E, I; ' + (bm.ductile ? 'yields at Fy, plastic hinge to Fu, tears past its elongation' : 'snaps when M / Ze passes MOR') + ')', part: p.name, segments: nseg,
        E_GPa: bm.numbers.E / 1e9, strength_MPa: bm.ductile ? { Fy: bm.numbers.Fy / 1e6, Fu: bm.numbers.Fu / 1e6, elongation: bm.numbers.elong } : { MOR: bm.numbers.ft / 1e6 }, grade: bm.grade,
        shearStiff: bm.shearStiff, labels: bm.numbers.source }); }
    else if (p.shape === 'ball') body = R.sphere({ r: size[0] / 2, at, mass, material: p.material, name: p.name });
    else if (p.shape === 'disc') { const ia = rodAxis.findIndex(v => v !== 0), d = size[(ia + 1) % 3], S2 = Math.SQRT1_2;   // the engine's disc has its axle along local y: turned onto x or z
      body = R.disc({ r: d / 2, thick: size[ia], at, mass, material: p.material, name: p.name, quat: ia === 0 ? [0, 0, S2, S2] : ia === 2 ? [S2, 0, 0, S2] : [0, 0, 0, 1] }); }
    else body = R.box({ size, at, mass, material: p.material, name: p.name, ...(inertia && !bench ? { inertia } : {}) });
    parts[p.name] = body; specs[p.name] = { ...p, size, at, mass, rodAxis, grain: p.grain ? dir('+' + p.grain, w + '.grain') : null };
    if (bench) constraints.push({ kind: 'bench (fixed to the world)', part: p.name, why: p.why || 'the shop bench: it is the ground the work stands on', source: 'recipe part of kind "bench"' });
  }
  // ---- THE GROUND (round 2: "there is no floor"): a concrete floor under every recipe, at world.floor or under the lowest bench part.
  // Every bench part must STAND: its bottom on the floor, or on the top of a bench part that stands (footprints overlapping). A bench in
  // mid-air is refused: being fixed is only honest for a thing that really is the ground the work stands on.
  const benchNames = Object.keys(specs).filter(n => specs[n].kind === 'bench'), bot = n => specs[n].at[1] - specs[n].size[1] / 2, top = n => specs[n].at[1] + specs[n].size[1] / 2;
  const floorY = W0.floor ? num(W0.floor, 'world.floor').si : (benchNames.length ? Math.min(...benchNames.map(bot)) : null);
  if (floorY == null) throw new Error('recipe: no bench and no world.floor: say where the ground is');
  const ground = R.plane({ n: [0, 1, 0], d: floorY, material: 'concrete' }); ground.name = 'the ground (concrete floor)';
  constraints.push({ kind: 'the ground (a concrete floor plane; touches everything, holds nothing)', floor_mm: +(floorY * 1000).toFixed(3), source: W0.floor ? 'world.floor' : 'under the lowest bench part' });
  const overlapXZ = (a, b) => [0, 2].every(k => Math.abs(specs[a].at[k] - specs[b].at[k]) < (specs[a].size[k] + specs[b].size[k]) / 2 - 1e-6);
  const stands = {}; let grew = true;
  for (const n of benchNames) if (Math.abs(bot(n) - floorY) < 1e-5) stands[n] = 'on the ground';
  while (grew) { grew = false; for (const n of benchNames) if (!stands[n]) { const on = benchNames.find(m => stands[m] && Math.abs(top(m) - bot(n)) < 1e-5 && overlapXZ(n, m)); if (on) { stands[n] = 'on ' + on; grew = true; } } }
  const midAir = benchNames.filter(n => !stands[n]);
  if (midAir.length) throw new Error(`recipe: bench part(s) ${midAir.map(n => '"' + n + '"').join(', ')} stand on nothing (bottom not on the ground at ${(floorY * 1000).toFixed(1)} mm or on a standing bench part): a bench in mid-air is not a bench`);

  const benchSt = benchStatic(specs, floorY);
  if (benchSt.problems.length) throw new Error('recipe: the bench is not a bench: ' + benchSt.problems.join('; '));
  for (const c of constraints) if (c.part && stands[c.part]) c.stands = stands[c.part];

  const holes = new Set((rc.joints || []).filter(jn => jn.kind === 'peg' && jn.between).map(jn => [...jn.between].sort().join('|')));

  for (const jn of (rc.joints || [])) if (jn.kind === 'bolt') { const rod = jn.rod || jn.shank; if (!rod) continue;
    for (const o2 of [jn.nut, ...(jn.washers || []), ...(jn.between || [])]) if (o2) holes.add([rod, o2].sort().join('|')); }
  const names = Object.keys(specs);
  for (let i = 0; i < names.length; i++) for (let j = i + 1; j < names.length; j++) { const A = specs[names[i]], B = specs[names[j]];
    if (holes.has([names[i], names[j]].sort().join('|'))) continue;
    let pen = Infinity; for (let k = 0; k < 3; k++) pen = Math.min(pen, (A.size[k] + B.size[k]) / 2 - Math.abs(A.at[k] - B.at[k]));
    if (pen > 1e-6) throw new Error(`recipe: "${names[i]}" and "${names[j]}" overlap by ${(pen * 1000).toFixed(2)} mm at step 0`); }

  const pieceUnder = (nm, P) => { const bm = r0beams[nm]; if (!bm) return parts[nm]; let best = null, bd = Infinity;
    for (const pc of bm.pieces) { const d = Math.hypot(pc.init[0] - P[0], pc.init[1] - P[1], pc.init[2] - P[2]); if (d < bd) { bd = d; best = pc; } } return best; };
  const BEAM_AWARE = new Set(['jaw']);

  const GLUE_WORDS = { line: 'the glue line', at: 'the glue line\'s "at"', patch: 'the glued patch', air: 'glue holds wood pressed to wood, not across air', meet: 'glue holds only where the two faces meet' };
  const facesMeet = (w, na, nb, n, e1, face, at, W) => { const iu = n.findIndex(v => Math.abs(v) > 0.5), ie = e1.findIndex(v => Math.abs(v) > 0.5), tol = SINK_OK_MM / 1000, sa = specs[na], sb = specs[nb];
        if (iu < 0 || ie < 0 || iu === ie || n.some((v, k) => k !== iu && Math.abs(v) > 1e-9) || e1.some((v, k) => k !== ie && Math.abs(v) > 1e-9)) throw new Error(`recipe: ${w}: "normal" and "along" must be two different axes (+-x, +-y, +-z) for the touching-faces check`);
        const ic = 3 - iu - ie, fa = sa.at[iu] + n[iu] * sa.size[iu] / 2, fb = sb.at[iu] - n[iu] * sb.size[iu] / 2;
        if (Math.abs(fa - fb) > tol) throw new Error(`recipe: ${w}: "${na}" and "${nb}" do not touch at ${W.line}: along ${'xyz'[iu]} the face of "${na}" is at ${(fa * 1000).toFixed(2)} mm and the face of "${nb}" at ${(fb * 1000).toFixed(2)} mm (${(Math.abs(fa - fb) * 1000).toFixed(2)} mm apart; they must meet within ${SINK_OK_MM} mm): ${W.air}`);
        if (Math.abs(at[iu] - fa) > tol) throw new Error(`recipe: ${w}: ${W.at} (${'xyz'[iu]} ${(at[iu] * 1000).toFixed(2)} mm) is not on the faces it joins (${(fa * 1000).toFixed(2)} mm)`);
        for (const [s, nm] of [[sa, na], [sb, nb]]) for (const [k, half] of [[ie, face[0] / 2], [ic, face[1] / 2]]) {
          if (at[k] - half < s.at[k] - s.size[k] / 2 - tol || at[k] + half > s.at[k] + s.size[k] / 2 + tol) throw new Error(`recipe: ${w}: ${W.patch} (${(face[0] * 1000).toFixed(1)} x ${(face[1] * 1000).toFixed(1)} mm at ${at.map(v => (v * 1000).toFixed(1)).join(', ')} mm) runs past the face of "${nm}" along ${'xyz'[k]}: ${W.meet}`); }
        return iu; };
  for (const [i, jn] of (rc.joints || []).entries()) {
    const w = `joints[${i}] (${jn.kind})`, [na, nb] = jn.between || []; let a = parts[na], b = parts[nb];
    if (!a || !b) throw new Error(`recipe: ${w} joins unknown parts ${na} / ${nb}`);
    if (!BEAM_AWARE.has(jn.kind)) for (const nm of [na, nb, jn.front]) if (nm && r0beams[nm]) throw new Error(`recipe: ${w}: "${nm}" is a beam (welded pieces) and a ${jn.kind} joint does not yet find the piece under its point (it would hold the beam's middle piece from afar)`);
    if (jn.kind === 'glue') {
      const L = glueLine(jn.glue, specs[na].material, specs[nb].material), face = num(jn.face, w + '.face').si, at = num(jn.at, w + '.at').si;
      const n = dir(jn.normal, w + '.normal'), e1 = dir(jn.along, w + '.along');
      // round 3 (the checker's weigh-spring / float-spring: a "glue line" 83 m and 1.2 km long, a soft spring tuned to the key): the wood that
      // takes a glue line's stretch is at most the thinner glued part's own thickness across the line. More is refused, whatever its label.
      const sL = num(jn.stiffLength, w + '.stiffLength').si, thick = Math.min(...[specs[na], specs[nb]].map(q => Math.abs(q.size[0] * n[0]) + Math.abs(q.size[1] * n[1]) + Math.abs(q.size[2] * n[2])));
      if (!(sL > 0) || sL > thick + 1e-9) throw new Error(`recipe: ${w}.stiffLength ${(sL * 1000).toFixed(1)} mm: it must be above 0 and at most the thinner glued part's thickness across the line (${(thick * 1000).toFixed(1)} mm)`);

      facesMeet(w, na, nb, n, e1, face, at, GLUE_WORDS);
      const wd = R.weld(a, b, { at, normal: n, e1, face, E: L.E, G: L.G, ft: L.ft, fs: L.fs, shearPeak: 1, L: sL, name: jn.name || 'glue line', tag: 'glue' });
      joints.push({ kind: 'glue', name: wd.name, between: [na, nb], engine: wd, area: face[0] * face[1], limits: { fs: L.fs, ft: L.ft }, failsIn: L.failsIn });
      constraints.push({ kind: 'glue line (rigid.weld, breaks)', between: [na, nb], at, area_mm2: +(face[0] * face[1] * 1e6).toFixed(1), shear_MPa: L.fs / 1e6, tension_MPa: L.ft / 1e6, shearPeak: 1, labels: L.labels });
    } else if (jn.kind === 'mortar') {

      if (!jn.mortar) throw new Error(`recipe: ${w}: name the "mortar" the bed is laid in (e.g. "lime mortar": breaking.mjs MORTAR_BOND rows)`);
      for (const nm of [na, nb]) { const M2 = MATERIALS[specs[nm].material]; if (specs[nm].material === jn.mortar && M2 && M2.form !== 'solid') throw new Error(`recipe: ${w}: "${nm}" is ${jn.mortar} as laid (form "${M2.form}": wet, soft): wet mortar has no bond and no strength yet. The bed is its SET form (the bond row's "set" material)`); }
      const T = BREAKING.MORTAR_BOND || {}, opts = [[na, nb], [nb, na]].filter(([bd, un]) => { const row = T[specs[un].material + '|' + jn.mortar]; return row && row.set === specs[bd].material; });
      // EXPANDED UNITS (round 6, Dec 5; Lourenco 1996 "simplified micro-model", a FUDGE named in FORMAT.md): with "bed" (the bed's thickness)
      // the joint joins UNIT to UNIT at the bed's middle line: each unit part is the unit plus half the bed on each bonded face, no bed body
      // (a light bed squeezed between heavy units lost its friction and made energy after the break: MORTAR-CHECK.md c6/c8). Both parts must
      // be the same masonry unit with a bond row for the named mortar; the bond's numbers still come from that row and its SET mortar.
      const expanded = jn.bed != null;
      if (expanded) {
        if (opts.length) throw new Error(`recipe: ${w}: "bed" (expanded units) joins unit to unit; here one part IS the set bed: drop "bed", or drop the bed part and grow the units by half the bed`);
        const ua = specs[na].material, ub = specs[nb].material;
        if (!T[ua + '|' + jn.mortar] || !T[ub + '|' + jn.mortar]) throw new Error(`recipe: ${w}: expanded units are two masonry units with a bond row for "${jn.mortar}" (MORTAR_BOND["<unit>|${jn.mortar}"]): "${na}" is ${ua}, "${nb}" is ${ub}` + (Object.keys(T).length ? ` (rows: ${Object.keys(T).join('; ')})` : ''));
        if (ua !== ub) throw new Error(`recipe: ${w}: expanded units of two different materials (${ua} / ${ub}): one bond row cannot speak for both faces; use a bed part`);
      } else if (opts.length !== 1) throw new Error(`recipe: ${w}: a mortar joint joins a masonry unit's face to its SET mortar bed: one of "${na}" (${specs[na].material}) / "${nb}" (${specs[nb].material}) must be the bed (the "set" material of the bond row MORTAR_BOND["<unit>|${jn.mortar}"]) and the other the unit` + (Object.keys(T).length ? ` (rows: ${Object.keys(T).map(k => k + ' -> bed of ' + T[k].set).join('; ')})` : ' (no MORTAR_BOND table on the shelf yet)'));
      const [bedN, unitN] = expanded ? [null, na] : opts[0], B2 = mortarBond(jn.mortar, specs[unitN].material);
      const face = num(jn.face, w + '.face').si, at = num(jn.at, w + '.at').si, n = dir(jn.normal, w + '.normal'), e1 = dir(jn.along, w + '.along');
      const iu = facesMeet(w, na, nb, n, e1, face, at, { line: 'the bed face', at: 'the bed face\'s "at"', patch: 'the bonded patch', air: 'mortar bonds where it was laid against the brick, not across air', meet: 'mortar bonds only where the bed and the brick meet' });
      const bedT = expanded ? num(jn.bed, w + '.bed').si : specs[bedN].size[iu], sL = num(jn.stiffLength, w + '.stiffLength').si;
      // expanded: the whole bed's give sits in the one joint at its middle line (stiffLength at most the bed's thickness); a bed part: half per face
      if (expanded && (!(bedT > 0) || !(sL > 0) || sL > bedT + 1e-9)) throw new Error(`recipe: ${w}.stiffLength ${(sL * 1000).toFixed(1)} mm with expanded units: above 0 and at most the bed's thickness (${(bedT * 1000).toFixed(1)} mm): the one joint at the bed's middle line carries the whole bed's give`);
      // BOUND THE EXPANDED BED (Dec 6, From Elsewhere's fool r7-softbed: bed 1000 mm was accepted and read 8,366 N): each unit carries HALF
      // the bed, so half the bed must fit inside each unit along the bed's normal; outside ~3-25 mm (a laid bed, EN 1996-1-1 joints 6-15 mm
      // RECALLED) it is allowed but the run says so.
      let bedSays = null;
      if (expanded) { for (const nm of [na, nb]) if (bedT / 2 > specs[nm].size[iu] + 1e-9) throw new Error(`recipe: ${w}.bed ${(bedT * 1000).toFixed(1)} mm with expanded units: each unit carries half the bed (${(bedT * 500).toFixed(1)} mm), more than "${nm}" is along ${'xyz'[iu]} (${(specs[nm].size[iu] * 1000).toFixed(1)} mm): the unit cannot hold it`);
        if (bedT < 0.003 - 1e-9 || bedT > 0.025 + 1e-9) bedSays = `${w} bed ${(bedT * 1000).toFixed(1)} mm is outside a laid bed's ~3-25 mm: the bond row was measured on ordinary beds; this bed's give and its half-bed mass are read as written, not as a real joint`; }
      if (!expanded && (!(sL > 0) || sL > bedT / 2 + 1e-9)) throw new Error(`recipe: ${w}.stiffLength ${(sL * 1000).toFixed(1)} mm: it must be above 0 and at most HALF the bed's thickness across the line (${(bedT * 500).toFixed(1)} mm): the bed's give is shared by its two faces`);
      const wd = R.weld(parts[na], parts[nb], { at, normal: n, e1, face, E: B2.E, G: B2.G, ft: B2.ft, fs: B2.fv0, mu: B2.mu, fc: B2.fc, shearPeak: 1, L: sL, name: jn.name || 'mortar bed', tag: 'mortar' });
      joints.push({ kind: 'mortar', name: wd.name, between: [na, nb], bed: bedN, unit: unitN, engine: wd, area: face[0] * face[1], limits: { fv0: B2.fv0, mu: B2.mu, ft: B2.ft, fc: B2.fc } });
      const fr = pair(specs[unitN].material, B2.set);
      if (expanded) for (const [x, y] of [[parts[na], parts[nb]], [parts[nb], parts[na]]]) { if (!pairOver.has(x)) pairOver.set(x, new Map()); pairOver.get(x).set(y, fr); }   // broken: the units touch on the cracked bed's friction
      constraints.push({ kind: 'mortar bed bond (rigid.weld, breaks: Coulomb shear fv0 + mu sigma_n with sigma_n read off the weld, tension / flexural bond ft, crush fc; once broken the faces touch and slide on their friction)', between: [na, nb], bed: bedN, unit: unitN, mortar: jn.mortar, set: B2.set, at,
        area_mm2: +(face[0] * face[1] * 1e6).toFixed(1), fv0_MPa: B2.fv0 / 1e6, mu: B2.mu, ft_MPa: B2.ft / 1e6, fc_MPa: B2.fc / 1e6, E_GPa: B2.E / 1e9, stiffLength_mm: +(sL * 1000).toFixed(3), shearPeak: 1,
        afterBreak: { ms: fr.ms, mk: fr.mk, pair: specs[unitN].material + '|' + B2.set }, spread: B2.spread, labels: B2.labels,
        ...(expanded ? { expanded: { bed_mm: +(bedT * 1000).toFixed(3), fudge: 'EXPANDED UNITS (Lourenco 1996 simplified micro-model): no bed body; each unit carries half the bed at the unit\'s density; the joint sits at the bed\'s middle line' } } : {}), ...(bedSays ? { says: bedSays } : {}) });
    } else if (jn.kind === 'nail') {
      const sz = SIZES[jn.size]; if (!sz) throw new Error(`recipe: ${w} nail size "${jn.size}" not in fasteners.mjs SIZES`);
      const at = num(jn.at, w + '.at').si, d = dir(jn.driven, w + '.driven');
      const thick = (s, u) => Math.abs(u[0]) * s.size[0] + Math.abs(u[1]) * s.size[1] + Math.abs(u[2]) * s.size[2];
      const gb = specs[nb].grain; if (!gb) throw new Error(`recipe: ${w}: say which way the grain of "${nb}" runs ("grain": "x"|"y"|"z")`);
      const endGrain = Math.abs(gb[0] * d[0] + gb[1] * d[1] + gb[2] * d[2]) > 0.7, M = MATERIALS[specs[nb].material];

      const inGroup = (rc.joints || []).filter(x => x.kind === 'nail').length >= 2, slipK = inGroup ? nailSlipK(specs[nb].material, sz.d, endGrain) : null;
      const nl = nailRigid(R, a, b, { at, dir: d, d: sz.d, len: sz.len, thickA: thick(specs[na], d), thickB: thick(specs[nb], d), G: M.sg, endGrain, woodA: specs[na].material, woodB: specs[nb].material, name: jn.name || jn.size, ...(slipK ? { kser: slipK.k } : {}) });
      joints.push({ kind: 'nail', name: nl.name, between: [na, nb], engine: nl, grip: nl.grip, depth: nl.depth, lateral: nl.lateral, ...(slipK ? { slipK: slipK.k } : {}) });   // round 3: sideways limited (no 'unlimited')
      constraints.push({ kind: 'nail (slides out at its grip; sideways it holds up to its lateral yield load less the pull it carries (EC5 8.27), then slips, out at 15 mm)', between: [na, nb], at, ...(slipK ? { slipK_Nmm: +slipK.k.toFixed(1), slipKLabel: slipK.label } : {}), size: jn.size, d_mm: sz.d, len_mm: sz.len, depth_mm: +nl.depth.toFixed(2), G: M.sg, endGrain,
        grip_N: +nl.grip.toFixed(1), lateral_N: +nl.lateral.toFixed(1), lateralMode: nl.lateralInfo.mode, slipOut_mm: LATERAL.slipOut.mm, labels: { grip: 'SOURCED: USDA Wood Handbook p = 54.12 G^2.5 D L (fasteners.mjs gripOf)', G: 'SOURCED: materials.mjs ' + specs[nb].material + '.sg', lateral: 'SOURCED method: ' + nl.lateralInfo.label, slipOut: LATERAL.slipOut.is + ': ' + LATERAL.slipOut.src } });
    } else if (jn.kind === 'screw') {

      const sz = SIZES[jn.size]; if (!sz || !LATERAL.screwRoot[jn.size]) throw new Error(`recipe: ${w}: screw size "${jn.size}" has no sourced size and root diameter (fasteners.mjs SIZES + LATERAL.screwRoot: ${Object.keys(LATERAL.screwRoot).join(', ')})`);
      const at = num(jn.at, w + '.at').si, d = dir(jn.driven, w + '.driven'), dmm = sz.d, iu = d.findIndex(v => v !== 0);
      const thick = (s2, u) => Math.abs(u[0]) * s2.size[0] + Math.abs(u[1]) * s2.size[1] + Math.abs(u[2]) * s2.size[2];
      for (const nm of [na, nb]) { const sp = specs[nm], M = MATERIALS[sp.material];
        if (!sp.grain) throw new Error(`recipe: ${w}: say which way the grain of "${nm}" runs ("grain": "x"|"y"|"z"): a screw's room is measured along and across it`);
        if (!M || !M.sg || !GLUE_RATIOS[sp.material]) throw new Error(`recipe: ${w}: "${nm}" is ${sp.material}: a wood screw goes into wood with a specific gravity on the shelf (pine, oak)`);
        const ig = sp.grain.findIndex(v => v !== 0);
        for (const k of [0, 1, 2]) { if (k === iu) continue; const lo = at[k] - (sp.at[k] - sp.size[k] / 2), hi = (sp.at[k] + sp.size[k] / 2) - at[k], need = (k === ig ? 15 : 7) * dmm / 1000;
          if (Math.min(lo, hi) < need - 1e-9) throw new Error(`recipe: ${w}: the screw is ${(Math.min(lo, hi) * 1000).toFixed(1)} mm from ${k === ig ? 'an end' : 'an edge'} of "${nm}" (along ${'xyz'[k]}); EC5 table 8.2 wants ${(need * 1000).toFixed(1)} mm (${k === ig ? '15' : '7'} d): it would split the wood`); }
        for (const q of joints.filter(q => q.kind === 'screw' && q.between.includes(nm))) { const p2 = q.at, dl = [0, 1, 2].map(k => Math.abs(p2[k] - at[k]));
          const along = dl[ig], across = Math.max(...[0, 1, 2].filter(k => k !== ig && k !== iu).map(k => dl[k]), 0);
          if (along < 10 * dmm / 1000 - 1e-9 && across < 5 * dmm / 1000 - 1e-9) throw new Error(`recipe: ${w}: two screws in "${nm}" ${(along * 1000).toFixed(1)} mm apart along the grain and ${(across * 1000).toFixed(1)} mm across: EC5 table 8.2 wants 10 d (${(10 * dmm).toFixed(1)} mm) along or 5 d (${(5 * dmm).toFixed(1)} mm) across`); } }
      // ROUND 2 (the checker's air gap: a block hung 60 mm below the board "held" by a screw across nothing). THE TWO PIECES TOUCH AT THE SCREW:
      // a's face toward b and b's face toward a are one plane along `driven` (within SINK_OK_MM, the studio's touch give), `at` lies on it,
      // and `at` is inside both faces (the room rule above). THE THREAD IS IN THE BLOCK: the screw reaches through a, and its whole threaded
      // part (SCREW_THREAD, 2/3 of its length, ASME B18.6.1) lies in b and b is that thick: the Handbook's L is "penetration of the threaded
      // part"; a screw that only reaches b with its smooth shank, or not at all, is refused.
      { const sa = specs[na], sb = specs[nb], fa = sa.at[iu] + d[iu] * sa.size[iu] / 2, fb = sb.at[iu] - d[iu] * sb.size[iu] / 2, tol = SINK_OK_MM / 1000;
        if (Math.abs(fa - fb) > tol) throw new Error(`recipe: ${w}: "${na}" and "${nb}" do not touch at the screw: along ${'xyz'[iu]} the face of "${na}" is at ${(fa * 1000).toFixed(2)} mm and the face of "${nb}" at ${(fb * 1000).toFixed(2)} mm (${(Math.abs(fa - fb) * 1000).toFixed(2)} mm apart; they must meet within ${SINK_OK_MM} mm): a screw holds wood pressed to wood, not across air`);
        if (Math.abs(at[iu] - fa) > tol) throw new Error(`recipe: ${w}: "at" must lie on the faces where "${na}" meets "${nb}" (${'xyz'[iu]} = ${(fa * 1000).toFixed(2)} mm), not ${(at[iu] * 1000).toFixed(2)} mm`);
        const tA = thick(sa, d) * 1000, tB = thick(sb, d) * 1000, inB = sz.len - tA, th = sz.len * SCREW_THREAD.share;
        // ROUND 3 (the checker's screw-poke: a 50 mm screw through 10 mm into a 34 mm block, tip 6 mm out of the far face, all 33.3 mm of
        // thread counted). The Handbook's eq 8-10 is for a screw EMBEDDED in side grain ("length of penetration"); a tip out of the far
        // face is outside it: refused, with the fix named.
        if (inB > tB + 1e-6) throw new Error(`recipe: ${w}: the ${sz.len} mm screw goes through ${tA.toFixed(1)} mm of "${na}" and would reach ${inB.toFixed(1)} mm into "${nb}", which is only ${tB.toFixed(1)} mm thick: its tip pokes ${(inB - tB).toFixed(1)} mm out of the far face (Wood Handbook eq 8-10 is for a screw embedded in the wood). Use a shorter screw or a thicker "${nb}"`);
        if (inB < th - 1e-6 || tB < th - 1e-6) throw new Error(`recipe: ${w}: the ${sz.len} mm screw goes through ${tA.toFixed(1)} mm of "${na}" and ${Math.max(0, Math.min(inB, tB)).toFixed(1)} mm into "${nb}" (${tB.toFixed(1)} mm thick): its threaded part (${th.toFixed(1)} mm, 2/3 of it: ${SCREW_THREAD.src.slice(0, 40)}...) must lie wholly in "${nb}" (Wood Handbook eq 8-10: L is the penetration of the threaded part)`); }
      const gb = specs[nb].grain, endGrain = Math.abs(gb[0] * d[0] + gb[1] * d[1] + gb[2] * d[2]) > 0.7, M = MATERIALS[specs[nb].material];
      const sc = screwRigid(R, a, b, { at, dir: d, size: jn.size, thickA: thick(specs[na], d), thickB: thick(specs[nb], d), G: M.sg, endGrain, woodA: specs[na].material, woodB: specs[nb].material, name: jn.name || jn.size });
      joints.push({ kind: 'screw', name: sc.name, between: [na, nb], engine: sc, grip: sc.grip, depth: sc.depth, thread: sc.thread, lateral: sc.lateral, at });   // no 'unlimited': both ways limited
      constraints.push({ kind: 'screw (its threads STRIP at its grip; sideways it holds up to its EC5 lateral yield load, then slips, out at 15 mm; both together EC5 (8.28) squares)', between: [na, nb], at, size: jn.size, d_mm: dmm, len_mm: sz.len,
        depth_mm: +sc.depth.toFixed(2), thread_mm: +sc.thread.toFixed(2), G: M.sg, endGrain, grip_N: +sc.grip.toFixed(1), lateral_N: +sc.lateral.toFixed(1), lateralMode: sc.lateralInfo.mode, slipOut_mm: LATERAL.slipOut.mm,
        labels: { grip: 'SOURCED: p = 108.25 G^2 D L over the THREADED length (' + WH_SCREW.src.slice(0, 120) + '...; thread: ' + SCREW_THREAD.src.slice(0, 60) + '...)' + (endGrain ? ' x 0.75 end grain (same Handbook page)' : ''), G: 'SOURCED: materials.mjs ' + specs[nb].material + '.sg', lateral: 'SOURCED method: ' + sc.lateralInfo.label, room: 'EC5 table 8.2 (rho_k <= 420 column, loaded values; denser woods use the same: OURS, logged)', slipOut: LATERAL.slipOut.is + ': ' + LATERAL.slipOut.src } });
    } else if (jn.kind === 'clamp') {
      // A CLAMP (round 2) has two jaws: one on the part, one under the bench. Its screw is a stiff spring with a preload (the squeeze): it can
      // only PULL the jaws together, so its squeeze goes through the part INTO the bench by contact (the bench pushes back), and it holds
      // nothing the part is not pressed against. The part must lie on the bench under the jaw at step 0 (refused otherwise), and audit()
      // flags any clamp whose pull is not met by the part pressing on that bench (a clamp holding a part up in the air).
      if (!specs[nb] || specs[nb].kind !== 'bench') throw new Error(`recipe: ${w}: a clamp holds a part against the BENCH ("between": [part, bench part])`);
      const at = num(jn.at, w + '.at').si, F0 = num(jn.squeeze, w + '.squeeze').si, k = num(jn.stiffness, w + '.stiffness').si, u = dir(jn.pushes, w + '.pushes'), tighten = num(jn.tighten, w + '.tighten').si;
      const P = specs[na], B = specs[nb], ax = u.findIndex(v => v !== 0), sgn = u[ax];
      const th = P.size[ax], face = P.at[ax] + sgn * P.size[ax] / 2, benchFace = B.at[ax] - sgn * B.size[ax] / 2;   // the part's face on the bench side, the bench's face toward it
      if (Math.abs(face - benchFace) > 1e-5) throw new Error(`recipe: ${w}: "${na}" does not lie on "${nb}" along ${jn.pushes} (gap ${((benchFace - face) * sgn * 1000).toFixed(2)} mm): a clamp only presses a part onto a bench it touches`);
      const jawB = at.slice(); jawB[ax] = face;
      if (![0, 1, 2].filter(q => q !== ax).every(q => Math.abs(jawB[q] - B.at[q]) <= B.size[q] / 2 && Math.abs(jawB[q] - P.at[q]) <= P.size[q] / 2)) throw new Error(`recipe: ${w}: the jaw is not over both the part and the bench`);
      const jawP = at.slice(); jawP[ax] = P.at[ax] - sgn * P.size[ax] / 2;   // the jaw sits on the part's far face
      const locP = [jawP[0] - P.at[0], jawP[1] - P.at[1], jawP[2] - P.at[2]], locB = [jawB[0] - B.at[0], jawB[1] - B.at[1], jawB[2] - B.at[2]];
      const PA = new Float64Array(3), PB = new Float64Array(3);   // the screw is TURNED: its squeeze comes on over `tighten` seconds, as a hand does it (all at once yanked a 0.13 kg board 4 mm in one coarse substep)
      const cl = R.joint({ kind: 'clamp', name: jn.name || 'clamp', a, b, marks: [a], stateInit: [], lam: 0, force: 0, contact: 0, unmet: 0, worstUnmet: 0, airT: 0, worstAir: 0, F0, k,
        begin() { this.lam = 0; },
        solve(R2, h, t) { const rest = th - F0 * Math.min(1, t / tighten) / k; a.toWorld(locP, PA); b.toWorld(locB, PB); const S = a.S, oa = a.off, ob = b.off;
          const d = (PB[0] - PA[0]) * u[0] + (PB[1] - PA[1]) * u[1] + (PB[2] - PA[2]) * u[2], C = d - rest;   // C > 0: the jaws are further apart than the screw allows
          const rax = PA[0] - S[oa], ray = PA[1] - S[oa + 1], raz = PA[2] - S[oa + 2], rbx = PB[0] - S[ob], rby = PB[1] - S[ob + 1], rbz = PB[2] - S[ob + 2];
          const wsum = R2._w(a, rax, ray, raz, u[0], u[1], u[2]) + R2._w(b, rbx, rby, rbz, u[0], u[1], u[2]); if (wsum <= 0) return;
          const al = 1 / (k * h * h); let dl = (-C - al * this.lam) / (wsum + al), tot = this.lam + dl; if (tot > 0) { tot = 0; dl = -this.lam; }   // pulls the jaws together only
          this.lam = tot; R2._push(a, rax, ray, raz, u[0] * dl, u[1] * dl, u[2] * dl, -1); R2._push(b, rbx, rby, rbz, u[0] * dl, u[1] * dl, u[2] * dl, 1); },
        end(R2, h) { this.force = -this.lam / (h * h); let ln = 0; for (let i = 0; i < R2.nc; i++) { const c = R2.contacts[i]; if ((c.a === a && c.b === b) || (c.a === b && c.b === a)) ln += c.ln; }
          this.contact = ln / (h * h); const un = this.force - this.contact; this.unmet = un; if (un > this.worstUnmet) this.worstUnmet = un;
          // held up against nothing = pulling while the bench does not push back (less than half the pull), for longer than a jolt (0.05 s)
          if (this.force > 1 && this.contact < 0.5 * this.force) this.airT += h; else this.airT = 0; if (this.airT > this.worstAir) this.worstAir = this.airT; } });
      joints.push({ kind: 'clamp', name: cl.name, between: [na, nb], engine: cl, squeeze: F0 });
      constraints.push({ kind: 'clamp (two jaws and a preloaded screw: pulls the part onto the bench, the bench pushes back by contact; nothing pinned)', between: [na, nb], jawOnPart: jawP, jawUnderBench: jawB,
        pushes: jn.pushes, squeeze_N: F0, stiffness_N_per_mm: k / 1000, tightened_over_s: tighten, labels: { squeeze: jn.squeeze.is + (jn.squeeze.src ? ': ' + jn.squeeze.src : ''), stiffness: jn.stiffness.is + (jn.stiffness.src ? ': ' + jn.stiffness.src : '') } });
    } else if (jn.kind === 'peg') {

      const piece = specs[na], rod = specs[nb]; if (!rod.rodAxis) throw new Error(`recipe: ${w}: "${nb}" must be a part of shape "rod" (the peg)`);
      const ax = rod.rodAxis, ia = ax.findIndex(v => v !== 0);
      for (const k of [0, 1, 2]) if (k !== ia && (Math.abs(rod.at[k] - piece.at[k]) + rod.size[k] / 2 > piece.size[k] / 2 + 1e-9)) throw new Error(`recipe: ${w}: the hole for "${nb}" runs out of the side of "${na}"`);
      const lo = Math.max(rod.at[ia] - rod.size[ia] / 2, piece.at[ia] - piece.size[ia] / 2), hi = Math.min(rod.at[ia] + rod.size[ia] / 2, piece.at[ia] + piece.size[ia] / 2), depth = hi - lo;
      if (!(depth > 1e-6)) throw new Error(`recipe: ${w}: "${nb}" is not in "${na}"`);
      const sgn = rod.at[ia] > piece.at[ia] ? 1 : -1, out = [0, 0, 0]; out[ia] = sgn;   // the way the peg leaves this hole: toward the rest of the peg
      const mouth = rod.at.slice(); mouth[ia] = sgn > 0 ? hi : lo;
      const through = (sgn > 0 ? lo : hi) === (sgn > 0 ? piece.at[ia] - piece.size[ia] / 2 : piece.at[ia] + piece.size[ia] / 2);
      const d = rod.size[(ia + 1) % 3], fit = num(jn.fit, w + '.fit'), F = pegFit(piece.material, rod.material, d, fit.si), mu = pair(piece.material, rod.material);
      R.apartPair(a, b);
      const pg = pegRigid(R, a, b, { at: mouth, out, d, depth, p: F.p, ms: mu.ms, mk: mu.mk, name: jn.name || `${nb} in ${na}` });
      { const mate = joints.find(q => q.kind === 'peg' && q.between[1] === nb); if (mate) { pegMate(mate.engine, pg);

        const gapM = Math.abs(mate.engine.o.at[ia] - mouth[ia]);
        if (gapM <= SINK_OK_MM / 1000) { const L = pegLateral({ peg: rod.material, woodA: specs[mate.between[0]].material, woodB: piece.material, d: d * 1000, t1: mate.engine.depth, t2: depth * 1000 });
          for (const e of [mate.engine, pg]) { e.lateral = L.F; e.lateralInfo = L; } mate.lateral = L.F; delete mate.unlimited; }
        else { for (const e of [mate.engine, pg]) e.twoSockets = +(gapM * 1000).toFixed(3); mate.engine.span = pegSpan({ peg: rod.material, d: d * 1000 }); delete mate.unlimited; } } }   // round 2: one dowel, two holes: solved as one
      if (through) throw new Error(`recipe: ${w}: the hole goes right through "${na}": a through-peg is not on the shelf yet (only blind holes: the peg bottoms)`);
      joints.push({ kind: 'peg', name: pg.name, between: [na, nb], engine: pg, grip: pg.grip, lateral: pg.lateral, unlimited: pg.lateral == null ? 'sideways: a peg in ONE hole has no second piece to shear against (pegLateral needs two holes)' : undefined });
      constraints.push({ kind: 'peg in a blind hole (friction x fit pressure; slides out past its grip; held on its line at two points down the hole, so it cannot tilt; sideways it SNAPS past its lateral load (pegLateral, round 3))', between: [na, nb], mouth_mm: mouth.map(v => +(v * 1000).toFixed(3)), out: jn.out || ('+-'[sgn > 0 ? 0 : 1] + 'xyz'[ia]),
        d_mm: +(d * 1000).toFixed(2), depth_mm: +(depth * 1000).toFixed(2), fit_mm: fit.raw, p_MPa: +(F.p / 1e6).toFixed(3), pElastic_MPa: +(F.pElastic / 1e6).toFixed(3), crushed: F.crushed, ms: mu.ms, mk: mu.mk,
        grip_N: +pg.grip.toFixed(1), gripKinetic_N: +pg.gripKinetic.toFixed(1), contactOff: 'the peg and this piece do not touch as boxes (the hole)',
        labels: { fit: fit.is + (fit.src ? ': ' + fit.src : ''), p: F.labels.method + '; E ' + F.labels.E + '; crush ' + F.labels.crush, friction: 'touch.mjs pair(' + piece.material + ', ' + rod.material + ')' } });
    } else if (jn.kind === 'bolt') {

      const rn = jn.rod || jn.shank, rs = specs[rn], ax = dir(jn.axis, w + '.axis'), ia = ax.findIndex(v => v !== 0);
      if (!rs || !rs.rodAxis) throw new Error(`recipe: ${w}: "rod" must name a part of shape "rod" (the bolt's shank)`);
      const mem = (jn.between || []).map(m => { if (!specs[m]) throw new Error(`recipe: ${w}: unknown member "${m}"`); return specs[m]; }), wsp = (jn.washers || []).map(m => { if (!specs[m]) throw new Error(`recipe: ${w}: unknown washer "${m}"`); return specs[m]; });
      const steel = boltSteel(R, { rod: parts[rn], head: parts[jn.head], nut: parts[jn.nut], washers: (jn.washers || []).map(m => parts[m]), specs: { rod: rs, head: specs[jn.head], nut: specs[jn.nut], washers: wsp }, members: mem, axis: ax, size: jn.size, grade: jn.grade ?? '8.8', name: jn.name || 'bolt' });
      const o2 = [0, 1, 2].filter(k => k !== ia), lo = s2 => s2.at[ia] - s2.size[ia] / 2, hi = s2 => s2.at[ia] + s2.size[ia] / 2, tol = 1e-9;
      // THE HOLES: a member the shank's box overlaps has a hole; it must go right THROUGH it (a bolt is never blind) and lie inside it sideways
      const holed = mem.filter(m => o2.every(k => Math.abs(rs.at[k] - m.at[k]) < (rs.size[k] + m.size[k]) / 2 - tol) && Math.min(hi(rs), hi(m)) - Math.max(lo(rs), lo(m)) > tol);
      for (const m of holed) { if (lo(rs) > lo(m) + tol || hi(rs) < hi(m) - tol) throw new Error(`recipe: ${w}: the shank stops inside "${m.name}": a bolt goes right THROUGH every member (a hole that stops is a peg's)`);
        for (const k of o2) if (Math.abs(rs.at[k] - m.at[k]) + rs.size[k] / 2 > m.size[k] / 2 + tol) throw new Error(`recipe: ${w}: the hole for the shank runs out of the side of "${m.name}"`);
        if (!(MATERIALS[m.material] && MATERIALS[m.material].sg)) throw new Error(`recipe: ${w}: the shank goes through "${m.name}" (${m.material}): only a WOOD member has a bolt hole on the shelf (EC5 embedment); a bolt through steel plate is a GAP (no plate bearing wired), never wood embedment`);
        if (!m.grain) throw new Error(`recipe: ${w}: say which way the grain of "${m.name}" runs ("grain": "x"|"y"|"z"): its embedment depends on it`); }
      let wood = null;
      if (holed.length) {
        const hole = num(jn.hole, w + '.hole'), dm = rs.size[o2[0]];
        if (hole.unit !== 'mm') throw new Error(`recipe: ${w}.hole: the clearance hole's DIAMETER in mm`);
        if (!(hole.si > dm + 1e-9)) throw new Error(`recipe: ${w}.hole: ${hole.raw} mm is the hole's DIAMETER; it must be more than the bolt's ${(dm * 1000).toFixed(2)} mm (a bolt hole is drilled over-size: EC5 10.4.3 allows up to 1 mm over)`);
        const order = mem.filter(m => holed.includes(m)), line = k2 => { const p2 = rs.at.slice(); p2[ia] = k2; return p2; };
        for (const m of order) R.apartPair(parts[rn], parts[m.name]);   // the shank and the wood meet only at the hole wall (the joint)
        // the washers: each bears on the face of the wooden member it touches (within SINK_OK_MM); its area = its footprint on that face less the hole
        const ws = wsp.map((s2, i) => { const bi = order.findIndex(m => Math.abs(lo(m) - hi(s2)) <= SINK_OK_MM / 1000 || Math.abs(hi(m) - lo(s2)) <= SINK_OK_MM / 1000); if (bi < 0) return null; const m = order[bi];
          const disc = s2.shape === 'disc', D = s2.size[o2[0]], ov = o2.map(k => Math.max(0, Math.min(s2.at[k] + s2.size[k] / 2, m.at[k] + m.size[k] / 2) - Math.max(s2.at[k] - s2.size[k] / 2, m.at[k] - m.size[k] / 2)));
          if (disc && ov.some((v, q) => v < s2.size[o2[q]] - 1e-9)) throw new Error(`recipe: ${w}: washer "${s2.name}" hangs over the edge of "${m.name}"`);
          const area = (disc ? Math.PI * D * D / 4 : ov[0] * ov[1]) - Math.PI * hole.si * hole.si / 4;
          return { body: parts[s2.name], board: bi, area, centre: s2.at.slice(), name: s2.name }; }).filter(Boolean);
        wood = boltRigid(R, parts[rn], { d: dm, hole: hole.si, axis: ax, fu: steel.fub, proof: steel.Fp, washerShear: steel.Fv, name: jn.name || 'bolt',
          boards: order.map(m => ({ body: parts[m.name], name: m.name, wood: m.material, grain: m.grain, t: m.size[ia], faces: [line(lo(m)), line(hi(m))] })),
          washers: ws.length === 2 ? ws : [] });
        const at0 = wood.now;   // before any push: along the grain (the caps a test along the grain starts from)
        constraints.push({ kind: 'bolt, the wood side (a clearance hole right THROUGH each member, the shank held only past the clearance; each hole crushes at its share of the EC5 Johansen load per shear plane, read every substep from the push and the grain; slips, out at 15 mm; washers held on the shank, their bearing on the wood read from contact, crush past 3 fc90 x area)',
          between: order.map(m => m.name), hole_mm: hole.raw, d_mm: +(dm * 1000).toFixed(2), clearance_mm: +(wood.clearance * 1000).toFixed(3), My_Nmm: +wood.My.toFixed(0), Fax_N: +wood.Fax.toFixed(1), washerBearing_N: +wood.washerBear.toFixed(1),
          washers: ws.map(q => ({ name: q.name, on: order[q.board].name, area_mm2: +(q.area * 1e6).toFixed(1), crushes_N: +(3 * BREAK[order[q.board].material].fc90 * q.area).toFixed(1) })),
          alongGrain: { planes: at0.planes.map(p2 => ({ between: p2.between.map(i => order[i].name), F_N: +p2.F.toFixed(1), mode: p2.mode, modes: p2.modes })), holeCaps_N: at0.caps.map(v => +v.toFixed(1)), fh_MPa: at0.fh.map(v => +v.toFixed(3)) },
          labels: { johansen: BOLT_WOOD.johansen.is + ': ' + BOLT_WOOD.johansen.src, rope: BOLT_WOOD.rope.is + ': ' + BOLT_WOOD.rope.src, washer: BOLT_WOOD.washer.is + ': ' + BOLT_WOOD.washer.src, My: BOLT_WOOD.My.is + ': ' + BOLT_WOOD.My.src, fc90: order.map(m => m.name + ': ' + BREAK[m.material].fc90src).join('; '), mean: BOLT_WOOD.mean, hole: hole.is + (hole.src ? ': ' + hole.src : ''), slipOut: LATERAL.slipOut.is + ': ' + LATERAL.slipOut.src } });
        }
      joints.push({ kind: 'bolt', name: jn.name || 'bolt', between: jn.between, engine: wood || { out: false, how: '', when: -1 }, wood, steel });
      constraints.push(steel.constraint);
    } else if (jn.kind === 'stitch') {

      for (const nm of [na, nb]) if (MATERIALS[specs[nm].material].form !== 'fabric') throw new Error(`recipe: ${w}: "${nm}" is not a cloth (a seam sews cloth)`);
      const from = num(jn.from, w + '.from').si, to = num(jn.to, w + '.to').si, sl = num(jn.stitch, w + '.stitch'), nrm = dir(jn.normal, w + '.normal');
      if (!jn.thread) throw new Error(`recipe: ${w}: name the "thread" the seam is sewn with (sewing.mjs THREADS)`);
      const sm = stitchRigid(R, a, b, { from, to, normal: nrm, stitch: sl.si * 1000, thread: jn.thread, name: jn.name || 'seam' });
      joints.push({ kind: 'stitch', name: sm.name, between: [na, nb], engine: sm, strength: sm.strength });
      constraints.push({ kind: 'seam (301 lockstitch: one bond (rigid.weld) shared out to its stitches like a bolt row; each snaps at its share; breaks when the last goes)', between: [na, nb], from_mm: jn.from.mm, to_mm: jn.to.mm, stitch_mm: sl.raw, stitches: sm.n, thread: jn.thread,
        perStitch_N: +sm.perStitch.toFixed(2), seam_N: +sm.strength.toFixed(1), perCm_N: +seamPerCm(sl.raw, sm.thread).toFixed(2),
        labels: { strength: 'SOURCED: sewing.mjs seamPerCm = American & Efird 301 lockstitch table (T-24 core-spun thread 2.8 lb; ~SPI x 2.8 lb x 1.5 per inch) x this thread\'s strength / 2.8 lb (A&E\'s own SPI x lb x 1.5 rule): ' + sm.thread + ' = ' + sm.threadSrc, stitch: sl.is } });
    } else if (jn.kind === 'jaw') {

      const Fb = specs[nb], Ff = specs[jn.front], P = specs[na]; if (!Fb || Fb.kind !== 'bench' || !Ff || Ff.kind !== 'bench') throw new Error(`recipe: ${w}: a jaw is two bench plates ("between": [part, back plate], "front": front plate)`);
      const u = dir(jn.pushes, w + '.pushes'), ax = u.findIndex(v => v !== 0), sg = u[ax], F0 = num(jn.squeeze, w + '.squeeze').si;
      const pFront = P.at[ax] - sg * P.size[ax] / 2, pBack = P.at[ax] + sg * P.size[ax] / 2;
      if (Math.abs((Ff.at[ax] + sg * Ff.size[ax] / 2) - pFront) > 1e-6 || Math.abs((Fb.at[ax] - sg * Fb.size[ax] / 2) - pBack) > 1e-6) throw new Error(`recipe: ${w}: "${na}" is not squeezed between the two plates along ${jn.pushes} (both faces must touch)`);
      const lo = [0, 1, 2].map(q => Math.max(P.at[q] - P.size[q] / 2, Fb.at[q] - Fb.size[q] / 2, Ff.at[q] - Ff.size[q] / 2)), hi = [0, 1, 2].map(q => Math.min(P.at[q] + P.size[q] / 2, Fb.at[q] + Fb.size[q] / 2, Ff.at[q] + Ff.size[q] / 2));
      const oth = [0, 1, 2].filter(q => q !== ax); if (!oth.every(q => hi[q] - lo[q] > 1e-6)) throw new Error(`recipe: ${w}: the plates do not overlap "${na}"`);
      const at = [0, 1, 2].map(q => (lo[q] + hi[q]) / 2); at[ax] = pBack; const e1 = [0, 0, 0]; e1[oth[0]] = 1;
      // a beam (a rope) in the jaw: the jaw holds the piece its patch is on, and the patch must be on ONE piece (Dec 4, see pieceUnder)
      if (r0beams[na]) { const ins = 1e-6, ends = oth.map(q => [0, 1].map(e => { const P = at.slice(); P[q] = e ? hi[q] - ins : lo[q] + ins; return pieceUnder(na, P); }));
        a = pieceUnder(na, at); if (!ends.flat().every(pc => pc === a)) throw new Error(`recipe: ${w}: the jaw's patch on "${na}" spans more than one of its welded pieces: grip one piece (move the plates or cut the beam so a piece lies under the whole patch)`); }
      const mu = pair(P.material, 'steel'), hold = mu.ms * F0 * 2;
      R.apartPair(a, b); R.apartPair(a, parts[jn.front]);
      const jw = R.weld(a, b, { at, normal: u, e1, face: [hi[oth[0]] - lo[oth[0]], hi[oth[1]] - lo[oth[1]]], E: 2e9, G: 8e8, L: 0.001, ft: Infinity, fs: Infinity, shearPeak: 1, name: jn.name || 'jaw', tag: 'jaw',
        check: (wd) => { const s2 = Math.hypot(wd.force[1], wd.force[2]); if (s2 > hold) return `slipped in the jaw (${s2.toFixed(1)} N in its plane > ${hold.toFixed(1)} N of grip)`; return null; } });
      joints.push({ kind: 'jaw', name: jw.name, between: [na, nb], engine: jw, hold });
      constraints.push({ kind: 'jaw (two bench plates squeezing the part; one weld over the gripped patch; holds while the pull in its plane is under mu x squeeze x 2, then SLIPS: a void test)', between: [na, nb], front: jn.front, squeeze_N: F0, mu_s: mu.ms, hold_N: +hold.toFixed(1),
        patch_mm: [hi[oth[0]] - lo[oth[0]], hi[oth[1]] - lo[oth[1]]].map(v => +(v * 1000).toFixed(2)), labels: { squeeze: jn.squeeze.is + (jn.squeeze.src ? ': ' + jn.squeeze.src : ''), friction: 'touch.mjs pair(' + P.material + ', steel)' } });
    } else if (jn.kind === 'hinge') {

      const h = part('hinge', jn.size), ats = num(jn.at, w + '.at').si, ax = dir(jn.axis, w + '.axis'), pd = dir(jn.postScrews, w + '.postScrews'), ld = dir(jn.leafScrews, w + '.leafScrews');
      if (!Array.isArray(ats[0]) || ats.length < 1) throw new Error(`recipe: ${w}: "at" is a list of knuckle centres [[x,y,z], ...]`);
      if (h.leaf == null || h.pin == null) throw new Error(`recipe: ${w}: hinge "${jn.size}" has no leaf thickness / pin size in workshop.mjs`);
      for (const p2 of ats) { const dd = [0, 1, 2].map(k => p2[k] - ats[0][k]), al = dd[0] * ax[0] + dd[1] * ax[1] + dd[2] * ax[2]; if (Math.hypot(dd[0] - al * ax[0], dd[1] - al * ax[1], dd[2] - al * ax[2]) > 1e-9) throw new Error(`recipe: ${w}: the knuckles are not on one pin line along ${jn.axis}`); }
      const thick = (s, u) => Math.abs(u[0]) * s.size[0] + Math.abs(u[1]) * s.size[1] + Math.abs(u[2]) * s.size[2];
      const side = (nm, u) => { const sp = specs[nm]; if (!sp.grain) throw new Error(`recipe: ${w}: say which way the grain of "${nm}" runs`);
        const depth = Math.max(0, Math.min(h.screw.len - h.leaf, thick(sp, u) * 1000)), end = Math.abs(sp.grain[0] * u[0] + sp.grain[1] * u[1] + sp.grain[2] * u[2]) > 0.7, G = MATERIALS[sp.material].sg;
        if (!G) throw new Error(`recipe: ${w}: no specific gravity for "${sp.material}" (materials.mjs sg)`);
        const thread = threadIn(h.screw.len, depth); return { depth, thread, end, G, grip: h.screws * gripOf('screw', G, h.screw.d, thread, end) }; };   // round 2: only the THREADED mm grip (SCREW_THREAD)
      const sP = side(na, pd), sL = side(nb, ld), fr = pair('steel', 'steel');
      // the swing read-out's arm (round 2): from the pin line to the leaf's CENTRE OF MASS (so 'plumb' is where it really hangs at rest)
      const cmv = [0, 1, 2].map(q => specs[nb].at[q] - ats[0][q]), cma = cmv[0] * ax[0] + cmv[1] * ax[1] + cmv[2] * ax[2], armV = cmv.map((v, q) => v - cma * ax[q]);

      const latOf = (nm, sd) => { const per = screwLateralSteel({ wood: specs[nm].material, screw: '#8 wood screw', d: h.screw.d, t1: sd.depth, ts: h.leaf, Fax: sd.grip / h.screws }); return { F: per.F * h.screws, per }; };
      const lP = latOf(na, sP), lL = latOf(nb, sL), pinF = pinShear({ d: h.pin, planes: 2, fu: MATERIALS.steel.grades['A36 (angles, channels, plate)'].Fu / 1e6 });
      const hg = hingeRigid(R, a, b, { knuckles: ats, axis: ax, postDrive: pd, leafDrive: ld, arm: jn.arm ? dir(jn.arm, w + '.arm') : armV, gripPost: sP.grip, gripLeaf: sL.grip, latPost: lP.F, latLeaf: lL.F, pinShear: pinF,
        pin: { r: h.pin / 2000, ms: fr.ms, mk: fr.mk }, name: jn.name || jn.size });
      joints.push({ kind: 'hinge', name: hg.name, between: [na, nb], engine: hg, gripPost: sP.grip, gripLeaf: sL.grip, latPost: lP.F, latLeaf: lL.F, pinShear: pinF });   // round 3: no 'unlimited'
      constraints.push({ kind: 'hinge (knuckles = ball joints on one pin line: turns about the pin only; pin friction; each side strips along its screws (cut down by the sideways load, EC5 8.28); across the screws it holds up to the weaker side\'s lateral yield load, then slips, out at 15 mm; the pin snaps past its shear)', lateral: { post_N_per_knuckle: +lP.F.toFixed(1), leaf_N_per_knuckle: +lL.F.toFixed(1), perScrew: { post: +lP.per.F.toFixed(1), leaf: +lL.per.F.toFixed(1), plate: lP.per.plate, d_ef_mm: lP.per.def }, pinShear_N: +pinF.toFixed(0), labels: { screws: lP.per.label, pin: 'EN 1993-1-8 table 3.4 (0.6 fu per shear plane, 2 planes), fu = materials.mjs steel A36 Fu', slipOut: LATERAL.slipOut.is } }, between: [na, nb], size: jn.size, knuckles_mm: jn.at.mm, axis: jn.axis,
        screws: `${h.screws} x d ${h.screw.d} x ${h.screw.len} mm a leaf, ${h.leaf} mm leaf`, post: { G: sP.G, depth_mm: sP.depth, thread_mm: +sP.thread.toFixed(2), endGrain: sP.end, grip_N_per_knuckle: +sP.grip.toFixed(1) }, leaf: { G: sL.G, depth_mm: sL.depth, thread_mm: +sL.thread.toFixed(2), endGrain: sL.end, grip_N_per_knuckle: +sL.grip.toFixed(1) },
        pin: { r_mm: h.pin / 2, ms: fr.ms, mk: fr.mk },
        labels: { grip: 'SOURCED: fasteners.mjs gripOf screw p = 111.8 G^2 D L (Engineering ToolBox allowable x the Wood Handbook ratio; Wood Handbook itself 108.25), L = the THREADED length in the wood (' + SCREW_THREAD.src + ')', sizes: 'workshop.mjs hinge marks: common sizes, not sourced; leaf 2.5 mm and pin 6.4 mm GUESS', pin: 'touch.mjs steel|steel (RECALLED handbook pair, dry: a greased pin is far less)' } });
    } else if (jn.kind === 'latch') {

      const [ng, nbar] = jn.between, sg = specs[ng], sb = specs[nbar], sp = specs[jn.post], post = parts[jn.post];
      if (!sp || sp.kind !== 'bench') throw new Error(`recipe: ${w}: "post" must name the bench part the keeper is screwed to`);
      if (sg.kind === 'bench' || sb.kind === 'bench') throw new Error(`recipe: ${w}: the gate and the bar are free parts (the keeper's post is the bench)`);
      if (sb.material !== 'steel' || sb.shape !== 'box') throw new Error(`recipe: ${w}: the bar "${nbar}" must be a steel box (its plastic moment is read from materials.mjs steel)`);
      const out = dir(jn.out, w + '.out'), closes = dir(jn.closes, w + '.closes'), up = [0, 1, 0];
      if (Math.abs(out[1]) > 0 || Math.abs(closes[1]) > 0) throw new Error(`recipe: ${w}: "out" and "closes" are level (the gate's face is upright, the bar lifts straight up)`);
      const piv = num(jn.pivot, w + '.pivot').si, gd = num(jn.guide, w + '.guide').si, ca = num(jn.catch, w + '.catch').si, lift = num(jn.lift, w + '.lift').si;
      const lo = (s, k) => s.at[k] - s.size[k] / 2, hi = (s, k) => s.at[k] + s.size[k] / 2, tol = SINK_OK_MM / 1000, io = out.findIndex(v => v !== 0), ic = closes.findIndex(v => v !== 0);
      // the bar lies ON the gate's face (the face whose outward normal is "out"), and the catch / guide are on its underside
      const gFace = out[io] > 0 ? hi(sg, io) : lo(sg, io), bFace = out[io] > 0 ? lo(sb, io) : hi(sb, io);
      if (Math.abs(gFace - bFace) > tol) throw new Error(`recipe: ${w}: the bar does not lie on the gate's ${jn.out} face (${(gFace * 1000).toFixed(2)} vs ${(bFace * 1000).toFixed(2)} mm)`);
      const inBox = (p, s, k) => p[k] >= lo(s, k) - tol && p[k] <= hi(s, k) + tol;
      for (const [nm, p] of [['guide', gd], ['catch', ca]]) { if (Math.abs(p[1] - lo(sb, 1)) > tol || ![0, 2].every(k => inBox(p, sb, k))) throw new Error(`recipe: ${w}: the ${nm} point must be on the bar's underside`);
        if (Math.abs(p[io] - sb.at[io]) > tol) throw new Error(`recipe: ${w}: the ${nm} point must be at the bar's mid-thickness`); }
      if (Math.abs(piv[io] - gFace) > tol || ![0, 1, 2].every(k => inBox(piv, sb, k)) || ![0, 1, 2].filter(k => k !== io).every(k => inBox(piv, sg, k))) throw new Error(`recipe: ${w}: the pivot screw must go through the bar into the gate's face (the point where it meets the face, inside both)`);
      if (![0, 1, 2].filter(k => k !== io).every(k => inBox(gd, sg, k))) throw new Error(`recipe: ${w}: the guide staple must be on the gate`);
      const ia = sb.size.indexOf(Math.max(...sb.size)), lever = Math.abs(ca[ia] - gd[ia]), barT = sb.size[io], barB = sb.size[1];   // the bar's long axis; its lever from the guide to the catch
      if (ia === 1 || ia === io) throw new Error(`recipe: ${w}: the bar lies level along the gate's face`);
      if (!(Math.abs(piv[ia] - sb.at[ia]) < sb.size[ia] / 2 && (ca[ia] - piv[ia]) * (gd[ia] - piv[ia]) > 0 && Math.abs(ca[ia] - piv[ia]) > Math.abs(gd[ia] - piv[ia]))) throw new Error(`recipe: ${w}: pivot, guide, catch must lie along the bar in that order`);
      const K0 = jn.keeper || {}, mm = (x, nm) => num(x, w + '.keeper.' + nm).si, [run, rise] = mm(K0.ramp, 'ramp'), half = barT / 2;
      const K = { behind: mm(K0.behind, 'behind') + half, front: mm(K0.front, 'front') + half, below: mm(K0.below, 'below'), crest: mm(K0.crest, 'crest'), flat: mm(K0.flat, 'flat'), run, rise, width: mm(K0.width, 'width'), wallTop: mm(K0.wallTop, 'wallTop'), seat: mm(K0.seat, 'seat') };
      if (!(K.crest - K.rise < 0)) throw new Error(`recipe: ${w}: the ramp's foot (crest - rise) must be below the bar's rest, or the bar meets the keeper's front edge, not its ramp`);
      if (!(K.wallTop > K.crest && K.below > 0 && K.crest > K.seat && lift > K.crest * Math.abs(gd[ia] - piv[ia]) / Math.abs(ca[ia] - piv[ia]))) throw new Error(`recipe: ${w}: keeper / guide sizes do not make a latch (the back wall above the crest, a floor under the rest, room in the staple for the bar to clear the crest)`);
      const mk = pair('steel', 'steel'), al = Math.atan2(K.rise, K.run);
      if (!(Math.cos(al) - mk.mk * Math.sin(al) > 0.05)) throw new Error(`recipe: ${w}: a ${(al * 180 / Math.PI).toFixed(1)} deg ramp with steel on steel (mk ${mk.mk}) JAMS (cos a - mk sin a <= 0): the gate could never lift the bar`);
      // the keeper's plate stands on the post's face behind the notch: that face must be behind the back wall
      const sHat = closes.map(v => -v), pFace = closes[ic] < 0 ? hi(sp, ic) : lo(sp, ic), backAt = ca[ic] * sHat[ic] - K.behind;   // along s
      if (!(pFace * sHat[ic] <= backAt + tol)) throw new Error(`recipe: ${w}: the post's face is in front of the keeper's back wall (the notch would be inside the post)`);
      const iw = 3 - 1 - ic; if (!(Math.abs(ca[iw] - sp.at[iw]) <= sp.size[iw] / 2 - K.width / 2 + tol)) throw new Error(`recipe: ${w}: the keeper (${(K.width * 1000).toFixed(0)} mm wide under the catch) runs off the post`);
      // THE LIMITS (shelf numbers; no 'unlimited')
      const scr = SIZES['#8 wood screw'], G = n2 => { const g2 = MATERIALS[specs[n2].material].sg; if (!g2) throw new Error(`recipe: ${w}: no specific gravity for "${specs[n2].material}"`); return g2; };
      const end = (n2, u) => { const gr = specs[n2].grain; if (!gr) throw new Error(`recipe: ${w}: say which way the grain of "${n2}" runs`); return Math.abs(gr[0] * u[0] + gr[1] * u[1] + gr[2] * u[2]) > 0.7; };
      const L3 = (x, nm) => { const v = num(x, w + '.' + nm).si * 1000; if (!(v > 0)) throw new Error(`recipe: ${w}: ${nm} must be more than 0`); return v; };
      const kLen = L3(K0.screwLength, 'keeper.screwLength'), kN = num(K0.screws, w + '.keeper.screws').si, [pW, pH, pT] = num(K0.plate, w + '.keeper.plate').si.map(v => v * 1000);
      const pLen = L3(jn.pivotScrewLength, 'pivotScrewLength'), gN = num(jn.guideScrews, w + '.guideScrews').si, gLen = L3(jn.guideScrewLength, 'guideScrewLength'), gT = L3(jn.staple, 'staple'), seat = L3(jn.seat, 'seat');
      const grip = (n2, len, thru, u) => gripOf('screw', G(n2), scr.d, threadIn(len, Math.max(0, len - thru)), end(n2, u));
      const lat = (n2, len, thru, u) => screwLateralSteel({ wood: specs[n2].material, screw: '#8 wood screw', d: scr.d, t1: Math.max(0, len - thru), ts: thru, Fax: grip(n2, len, thru, u) }).F;
      const into = out.map(v => -v), fc90 = n2 => { const b2 = BREAK[specs[n2].material]; if (!b2 || !b2.fc90) throw new Error(`recipe: ${w}: no sourced fc90 for "${specs[n2].material}" (breaking.mjs BREAK)`); return b2.fc90; };
      const grade = jn.grade || 'A36 (angles, channels, plate)', Fy = MATERIALS.steel.grades[grade] && MATERIALS.steel.grades[grade].Fy; if (!Fy) throw new Error(`recipe: ${w}: steel grade "${grade}" not in materials.mjs`);
      const caps = { keeperPull: kN * grip(jn.post, kLen, pT, closes), keeperAcross: kN * lat(jn.post, kLen, pT, closes), keeperPush: fc90(jn.post) * pW * pH / 1e6,
        barMp: Fy * barB * barT * barT / 4, pivotPull: grip(ng, pLen, barT * 1000, into), pivotAcross: lat(ng, pLen, barT * 1000, into),
        guidePull: gN * grip(ng, gLen, gT, into), guideAcross: gN * lat(ng, gLen, gT, into), guidePush: fc90(ng) * barB * seat / 1000 };
      // the catch's spring (round 2, after the checker's slam): the bar as a cantilever from its guide to the catch, bent the thin way
      // (the way the keeper's walls push it): k = 3 E I / L^3, E materials.mjs steel (SOURCED), I = b t^3 / 12, L = the guide-catch lever
      const Es = MATERIALS.steel.E; if (!Es) throw new Error(`recipe: ${w}: no E for steel in materials.mjs`);
      const catchK = 3 * Es * (barB * barT ** 3 / 12) / lever ** 3;
      R.apartPair(parts[ng], parts[nbar]);   // the bar on the gate's face is held by the pivot and the guide only (statically determinate), not by box contact too
      const lt = latchRigid(R, parts[ng], parts[nbar], post, { pivot: piv, guide: gd, guideTop: [gd[0], gd[1] + barB, gd[2]], catch: ca, catchK, out, up, closes, lift, keeper: K, caps, levers: { guide: lever }, mu: { ms: mk.ms, mk: mk.mk }, name: jn.name || 'latch' });
      joints.push({ kind: 'latch', name: lt.name, between: [ng, nbar], post: jn.post, engine: lt, caps });
      constraints.push({ kind: 'latch (a drop-bar thumb latch: the bar a real steel part on a pivot (ball) + a guide staple on the gate; ONE catch point on its underside kept out of the keeper\'s side profile (back wall, notch floor, front wall, crest, ramp) by one-way position constraints with steel-on-steel friction; the keeper is geometry on the post, not a body (FUDGE, FORMAT.md); lets go when the weakest of its limits is passed)',
        between: [ng, nbar], post: jn.post, keeper_mm: Object.fromEntries(Object.entries(K).map(([k, v]) => [k, +(v * 1000).toFixed(3)])), ramp_deg: +(al * 180 / Math.PI).toFixed(3), catchK_N_per_m: +catchK.toPrecision(4), lift_mm: lift * 1000, lever_mm: +(lever * 1000).toFixed(3), mu: { ms: mk.ms, mk: mk.mk },
        caps_N: Object.fromEntries(Object.entries(caps).map(([k, v]) => [k, +v.toFixed(1)])), barMp_unit: 'N m',
        labels: { screws: '#8 wood screws (fasteners.mjs SIZES d 4.2 mm): along = gripOf screw (111.8 G^2 D L, L the THREADED length, ' + SCREW_THREAD.is + '); across = screwLateralSteel (EC5 8.2.3 steel-to-timber)', bar: 'plastic moment Fy b t^2 / 4, Fy = materials.mjs steel ' + grade + ' (AISC; SOURCED)', fc90: 'breaking.mjs BREAK fc90 (Wood Handbook table 5-3a)', friction: 'touch.mjs steel|steel (RECALLED handbook pair, dry)', note: 'the half bar thickness is added to the clearances: the catch point is at the bar\'s mid-plane' } });
    } else throw new Error(`recipe: ${w}: joint kind "${jn.kind}" not on the shelf (glue, mortar, nail, screw, clamp, peg, stitch, hinge, jaw, latch)`);
  }

  { const byPair = new Map(); for (const q of joints) if (q.kind === 'nail' && q.slipK) { const e = q.engine, key2 = q.between.join('|'); if (!byPair.has(key2)) byPair.set(key2, []); byPair.get(key2).push(e); }
    for (const es of byPair.values()) { const par = es.filter(e => { const x = e.lu, y = es[0].lu, c = (x[0] * y[0] + x[1] * y[1] + x[2] * y[2]) / (Math.hypot(...x) * Math.hypot(...y)); return Math.abs(c) > 0.999; });
      if (par.length >= 2) nailGroupAxial(par); } }

  for (const jq of joints.filter(q => q.kind === 'peg')) { const e = jq.engine, ps = specs[jq.between[0]], rs = specs[jq.between[1]], c = constraints.find(q => q.kind && q.kind.startsWith('peg in a blind hole') && q.between[0] === jq.between[0] && q.between[1] === jq.between[1]);
    const ia = rs.rodAxis.findIndex(v => v !== 0), dmm = e.d * 1000, area = Math.PI * e.d * e.d / 4, BR = BREAK[ps.material];
    const acrossGrain = !ps.grain || ps.grain.findIndex(v => v !== 0) !== ia;
    const fcB = !BR ? null : acrossGrain ? BR.fc90 : BR.fc;
    if (fcB == null) throw new Error(`recipe: peg "${jq.name}": no sourced crushing strength ${acrossGrain ? 'across' : 'along'} the grain of "${ps.material}" for the hole's bottom (breaking.mjs BREAK ${acrossGrain ? 'fc90' : 'fc'}): a GAP, refused`);
    e.bottomCap = fcB * area;
    if (c) { c.bottom_N = +e.bottomCap.toFixed(1); c.labels.bottom = `hole bottom: ${ps.material} ${acrossGrain ? 'fc90 (compression ACROSS the grain' + (ps.grain ? '' : ': no grain given, the weaker way') + ')' : 'fc (compression ALONG the grain)'} ${(fcB / 1e6).toFixed(2)} MPa x pi d^2/4 (breaking.mjs BREAK, ${BR.fc90src && acrossGrain ? BR.fc90src : 'Wood Handbook table 5-3a'}), past the wall's static grip`; }
    if (e.mate && !e.twoSockets) continue;   // round 2: a dowel whose two pieces are apart gets a socket in EACH hole (+ its span, set above)
    if (!ps.grain) throw new Error(`recipe: peg "${jq.name}" sits in ${e.twoSockets ? 'a hole of a dowel spanning ' + e.twoSockets + ' mm of air' : 'ONE hole'}: say which way the grain of "${jq.between[0]}" runs ("grain": "x"|"y"|"z"): its sideways limit depends on it (fasteners.mjs pegSocket)`);
    const S = pegSocket({ hole: ps.material, peg: rs.material, d: dmm, t: e.depth, gLocal: localDir(parts[jq.between[0]], ps.grain), hLocal: localDir(parts[jq.between[0]], rs.rodAxis) });
    S.lg = localDir(parts[jq.between[0]], ps.grain); e.socket = S; delete jq.unlimited; jq.socket = S;
    if (c && e.span) { c.span = { My_Nm: +e.span.My.toFixed(3), mouthToMouth_mm: e.twoSockets, label: e.span.label }; }
    if (c) { c.kind = c.kind.replace('sideways it SNAPS past its lateral load (pegLateral, round 3)', 'in ONE hole: sideways the socket holds shear + moment up to (F/Fp)^2 + |Mc|/Mp = 1 (the wall gives) or the peg\'s bending My (it snaps), pegSocket, Dec 3');
      c.socket = { Fp_across_N: +S.Fp90.toFixed(1), Fp_along_N: +S.Fp0.toFixed(1), Mp_across_Nm: +S.Mp90.toFixed(3), My_Nm: +S.My.toFixed(3), fh_across_MPa: +S.fh90.toFixed(3), fh_along_MPa: +S.fh0.toFixed(3), fhPeg_MPa: +S.fhPeg.toFixed(3), depth_mm: +e.depth.toFixed(2), d_mm: +dmm.toFixed(2) };
      c.labels.socket = S.label + '; fh EC5 EN 1995-1-1 (8.31)-(8.33) (SOURCED, read Dec 2: fasteners.mjs LATERAL); My from PEG_MOR (' + PEG_MOR[rs.material].is + ' Wood Handbook average' + '); d <= 30 mm ' + PEG_SOCKET.dMax.is; } }
  // ---- the load: a testing machine's crosshead (rigid.press) that only PULLS, through a load cell of stiffness k, starting after the settle
  let load = null;
  if (rc.load) { const L = rc.load, w = 'load'; let body = parts[L.on]; if (!body) throw new Error(`recipe: load on unknown part ${L.on}`);
    if (L.kind !== 'pull' && L.kind !== 'push') throw new Error('recipe: load kind must be "pull" or "push"');
    const push = L.kind === 'push', sign = push ? 1 : -1;   // push (recipe library, Dec 2): the crosshead pushes along `toward` (a bending test); reads + as load
    const bmOn = r0beams[L.on]; if (bmOn) { const lx = num(L.at, w + '.at').si[0], i = Math.min(bmOn.pieces.length - 1, Math.max(0, Math.floor((lx + bmOn.len / 2) / bmOn.seg - 1e-9))); body = bmOn.pieces[i]; }
    const local = num(L.at, w + '.at').si, toward = dir(L.toward, w + '.toward'), v = num(L.speed, w + '.speed').si, t0 = num(L.start, w + '.start').si, k = num(L.cell, w + '.cell').si;

    const pts = L.grip ? num(L.grip, w + '.grip').si : [local];

    const boltSteelPart = (rc.joints || []).some(q => q.kind === 'bolt' && [q.rod, q.shank, q.head, q.nut].includes(L.on));

    const boltSteelJ = boltSteelPart ? joints.find(j => j.kind === 'bolt' && j.steel && [j.steel.headWeld.a, j.steel.headWeld.b, j.steel.nutWeld.b].includes(body)) : null;
    const tHeld = t => boltSteelJ && boltSteelJ.steel.proofAt >= 0 ? Math.min(t, boltSteelJ.steel.proofAt) : t;
    const presses = pts.map(lp => { const p0 = [specs[L.on].at[0] + lp[0], specs[L.on].at[1] + lp[1], specs[L.on].at[2] + lp[2]], s0 = p0[0] * toward[0] + p0[1] * toward[1] + p0[2] * toward[2];
      // rigid.press keeps p.d <= to(t) in 'pull' mode with d = -toward: the point is kept at least s0 + v (t - t0) along `toward`
      // a beam: the point is on the piece under it, in that piece's own frame
      const lpb = bmOn ? [lp[0] - (body.init[0] - specs[L.on].at[0]), lp[1], lp[2]] : lp;

      let sT = null; const P0 = new Float64Array(3), sAt = t => { if (!L.touch || t < t0) return s0; if (sT === null) { body.toWorld(lpb, P0); sT = P0[0] * toward[0] + P0[1] * toward[1] + P0[2] * toward[2]; } return sT; };
      return push ? R.press(body, { at: lpb, dir: toward, to: t => sAt(t) + v * Math.max(0, t - t0), k: k / pts.length, mode: 'push', from: t0, stopOnBreak: !!bmOn })   // a beam: the crosshead stops when it snaps (no crushing the pieces after)
        : R.press(body, { at: lpb, dir: toward.map(x => -x), to: t => -(s0 + v * Math.max(0, tHeld(t) - t0)), k: k / pts.length, mode: 'pull', from: t0, ...(boltSteelPart ? { stopOnBreak: true } : {}) }); });
    const press = presses.length === 1 ? presses[0] : { get force() { let f = 0; for (const p of presses) f += p.force; return f; }, presses };
    load = { ...L, press, v, t0, k, toward, sign, until: num(L.until, w + '.until').si };
    // the load cell's reading every SUBSTEP (a meter: holds nothing, only reads; a break mid-frame is not missed by a frame-rate reading)
    load.meter = R.joint({ kind: 'meter', name: 'load cell', a: body, b: body, stateInit: [], peak: 0, peakT: -1, out: false,
      begin() {}, solve() {}, end(R2, h, t) { const F = sign * press.force; if (F > this.peak) { this.peak = F; this.peakT = t; }
        // a beam under the load: its sag at the loaded point (travel along `toward` since the start), first yield, the plastic hinge
        if (bmOn) { const bd = press.body || press.presses[0].body, pp = press.presses ? press.presses[0] : press, P3 = bd.toWorld(pp.at, new Float64Array(3)), d = P3[0] * toward[0] + P3[1] * toward[1] + P3[2] * toward[2];
          const B = bmOn.meter = bmOn.meter || { d0: null, sagAt: {}, firstYield: null, hinge: null, peakSag: 0 }; if (t < t0) { B.d0 = d; return; } if (B.d0 === null) B.d0 = d; const sag = d - B.d0; if (sag > B.peakSag) B.peakSag = sag;
          for (const Fk of bmOn.readSagAt) if (F >= 0.5 * Fk && F <= 1.5 * Fk && !B.broke) { const q = B.sagAt[Fk] = B.sagAt[Fk] || { n: 0, sF: 0, sS: 0, sFF: 0, sFS: 0 }; q.n++; q.sF += F; q.sS += sag; q.sFF += F * F; q.sFS += F * sag; }   // every substep between half and 1.5x the load: a straight-line fit (one substep's force is noisy)
          if (bmOn.welds.some(q => q.broken)) B.broke = true;
          if (bmOn.ductile) { if (!B.firstYield && bmOn.welds.some(q => q.yieldT >= 0)) B.firstYield = { F, sag };
            if (!B.hinge && bmOn.welds.some(q => Math.abs(q.hinge[0]) > 0.005 || Math.abs(q.hinge[1]) > 0.005)) B.hinge = { F, sag }; }
          B.lastF = F; B.lastS = sag; } } });
    if (bmOn) load.beam = bmOn;
    constraints.push({ kind: push ? 'press (testing machine crosshead: PUSHES only, from t0, through a load cell)' : 'press (testing machine crosshead: pulls only, from t0, through a load cell)', on: L.on, at_local: local, grip_local: L.grip ? pts : undefined, toward: L.toward, speed_mm_s: v * 1000, from_s: t0, cell_N_per_m: k });
  }
  // ---- the TEST (a test kind's machine and meters), built with the recipe so its pieces are the recipe's own (before the audit's count).
  // T.machine names every motor / gear / cable / plane / outside force the kind made (each a real piece, said in constraints); the audit
  // fails any the kind did not name. T.work(h, t) is the work its machine put in this substep (a motor, a fan): the energy ledger counts it.
  const test = TK ? TK.build({ rc, test: rc.test, R, world, parts, specs, joints, constraints, load, floorY, g, num, dir, SETTLE_S, SETTLE_V, beams: r0beams }) : null;
  if (test) { test.machine = test.machine || {}; test.kind = rc.test.kind;
    if (!(test.t0 >= SETTLE_S)) throw new Error(`recipe: test.start must be at least ${SETTLE_S} s: the build has to stand by itself before the test acts on it (OURS)`);
    if (!(test.until > test.t0)) throw new Error('recipe: test.until must come after test.start'); }

  const floor = floorGuard(R, floorY);
  // the testing machine's FRAME (load.reactsOn, a bench part): the crosshead's pull on the part is pushed back on that frame at the crosshead,
  // so a rig that is one frame (a bench-top tester) carries its own load. Without it the crosshead reacts on the world: said in audit().pressFrame
  if (rc.load && rc.load.reactsOn && rc.load.reactsOn !== 'floor' && (!specs[rc.load.reactsOn] || specs[rc.load.reactsOn].kind !== 'bench')) throw new Error(`recipe: load.reactsOn "${rc.load.reactsOn}" is not a bench part (or "floor": a machine standing on the floor)`);

  if (rc.load) { const L = rc.load;
    if (!(num(L.speed, 'load.speed').si > 0)) throw new Error('recipe: load.speed must be more than 0: a crosshead standing still tests nothing (it can only hold the part up: a skyhook)');
    if (!(num(L.start, 'load.start').si >= SETTLE_S)) throw new Error(`recipe: load.start must be at least ${SETTLE_S} s: the rig has to stand by itself before the machine takes hold (OURS)`);
    if (!Object.values(specs).some(sp => sp.kind === 'bench')) throw new Error('recipe: a load needs a rig: no bench part holds anything here (the part would hang from the crosshead)'); }
  const GP = new Float64Array(3), gripL = load ? num(rc.load.at, 'load.at').si : null;
  const benchM = benchMeter(R, specs, benchSt, { parts, reaction: load && rc.load.reactsOn ? () => { const F = Math.max(0, load.sign * load.press.force); parts[rc.load.on].toWorld(gripL, GP);
    return { on: rc.load.reactsOn, F: load.toward.map(v => -v * F), at: [GP[0], GP[1], GP[2]] }; } : null });
  // SETTLED (round 2): the free parts' fastest speed on the first substep of the load. A part still falling (or held only by the crosshead) is not a test.
  const settle = { maxSpeed: 0, body: '', t: -1, done: !load && !test }, tStart = test ? test.t0 : load ? load.t0 : 0;
  if (load || test) R.joint({ kind: 'meter', name: 'settle meter', a: R.bodies[0], b: R.bodies[0], stateInit: [], begin() {}, solve() {},
    end(R2, h, t) { if (settle.done || t < tStart) return; const V = new Float64Array(3);
      for (const b of R.bodies) if (!b.fixed) { b.velocity(V); const sp = Math.hypot(V[0], V[1], V[2]); if (sp > settle.maxSpeed) { settle.maxSpeed = sp; settle.body = b.name; } }
      settle.t = t; settle.done = true; } });
  const clampsE = joints.filter(q => q.kind === 'clamp');
  const ledger = energyLedger(R, g, [
    (h, t) => test && test.work ? test.work(h, t) : 0,   // a test kind's machine (a motor's torque x its turn)
    (h, t) => load && t > load.t0 ? Math.max(0, load.sign * load.press.force) * load.v * h : 0,   // the crosshead: its pull (or push, load.sign) x its speed
    (h, t) => clampsE.reduce((s2, c) => { const e = c.engine, tt = num(rc.joints.find(q => (q.name || 'clamp') === c.name && q.kind === 'clamp').tighten, 'clamp.tighten').si; return s2 + (t < tt ? Math.max(0, e.force) * (e.F0 / e.k) / tt * h : 0); }, 0) ]);   // a clamp being turned

  const KINDS = ['bodies', 'welds', 'presses', 'axles', 'motors', 'cables', 'gears', 'custom', 'planes'], own = Object.fromEntries(KINDS.map(k => [k, new Set(R[k] || [])]));
  if (o.extend) o.extend(world, R, parts);
  R.finish(); world.finalize();
  const r = { recipe: rc, hz, substeps, subHz, minSub, belowMin, floorY, world, R, parts, specs, joints, load, test, constraints, holes, releaseWindow,   // holes (Dec 3): peg|piece pairs that overlap by design (the drilled hole), skipped by the sink check
    frame() { world.simulateTo((world.k + 1) / hz); return r; },
    /** recount what the ENGINE holds (not what the recipe says): the checker compares this with `constraints` */
    audit() { const fixed = R.bodies.filter(b => b.fixed).map(b => b.name);
      const bad = fixed.filter(n => !specs[n] || specs[n].kind !== 'bench');
      const clamps = r.joints.filter(j => j.kind === 'clamp').map(j => ({ name: j.name, pull_N: +j.engine.force.toFixed(1), benchPushesBack_N: +j.engine.contact.toFixed(1), worstUnmet_N: +j.engine.worstUnmet.toFixed(1),
        // a clamp whose pull is not met by the part pressing on the bench is holding the part up against nothing (allow 5% + 1 N for the step's noise)
        worstUnbacked_s: +j.engine.worstAir.toFixed(4), inTheAir: j.engine.worstAir >= 0.05 }));
      const unlimited = [...r.joints.filter(j => j.unlimited).map(j => ({ joint: j.name, kind: j.kind, noLimit: j.unlimited })), ...(benchM && benchM.unlimited ? benchM.unlimited() : [])];   // round 2: a group with no joinedBy is unlimited too
      const frameSaid = !rc.load || !!rc.load.reactsOn, settled = settle.done && settle.maxSpeed <= SETTLE_V;
      // a test kind's machine (Dec 2, test kinds): every motor, gear, cable, extra plane and outside force must be one the kind named
      const M = test ? test.machine : {}, named = (k, q) => (M[k] || []).includes(q);
      const machineBad = [...R.motors.filter(m => !named('motors', m) || !(m.max < Infinity)).map(m => 'motor on ' + m.body.name + (m.max < Infinity ? ' (not the test\'s)' : ' (no torque limit)')),
        ...R.gears.filter(q => !named('gears', q)).map(q => 'gear mesh ' + q.a.name + ' / ' + q.b.name), ...R.cables.filter(q => !named('cables', q)).map(q => 'cable on ' + q.a.name),
        ...R.planes.filter(p => p !== ground && !named('planes', p)).map(p => 'plane ' + (p.name || '?'))];
      const benches = benchM ? benchM.report() : {}, energy = ledger.report(), floorWorst_mm = +floor.worstMm.toFixed(3);   // round 3

      const hold = world.holds();
      // ROUND 2 (after the Checker): judged by what things DO. Anything the recipe did not build (a pin joint, a weld, a press, a body added
      // by hand) is outside the recipe: not clean, whatever kind it says it is. Any outside force (b.ext / b.extT) a body felt: no piece of a
      // recipe gives one, so it is a hand from nowhere (holding a box up by m g does no work, so the energy ledger never sees it).
      const outside = KINDS.flatMap(k => (R[k] || []).filter(q => !own[k].has(q)).map(q => k + ': ' + (q.name || q.kind || (q.body && q.body.name) || '?')));
      const extForces = R.extUsed ? [...R.extUsed].filter(([b]) => !named('forces', b)).map(([b, F]) => ({ body: b.name, maxN: +F.toFixed(3) })) : [];   // a test's named piece (a fan's wind) may push a body it names

      const notClean = [...bad.map(n => 'fixed body that is not a bench part: ' + n), ...(R.planes.includes(ground) ? [] : ['the ground plane is missing']), ...machineBad.map(m => 'test machine not named by the kind: ' + m),
        ...clamps.filter(c => c.inTheAir).map(c => 'clamp in the air: ' + c.name), ...benchNames.filter(n => !stands[n]).map(n => 'bench stands on nothing: ' + n), ...(R.axles.length ? ['axles: ' + R.axles.length] : []),
        ...R.welds.filter(wd => !wd.b).map(wd => 'weld to THE WORLD: ' + (wd.name || wd.a.name)), ...(hold.clean ? [] : ['hidden hold (world.holds): ' + JSON.stringify(hold).slice(0, 200)]), ...outside.map(q => 'outside the recipe: ' + q),
        ...extForces.map(f => 'outside force on ' + f.body + ' (' + f.maxN + ' N)'), ...(test && test.clean && !test.clean() ? ['the test kind\'s own clean check failed (' + test.kind + ')'] : []),
        ...unlimited.map(u => 'no limit: ' + u.joint + ' (' + u.kind + '): ' + u.noLimit), ...(benchM && !benchM.clean() ? ['a bench part does not hold (benches)'] : []),
        ...(energy.clean ? [] : ['free energy: ' + energy.worstUnpaid_J + ' J unpaid at ' + energy.at_s + ' s']), ...(frameSaid ? [] : ['the crosshead frame is not said (load.reactsOn)']),
        ...(settled ? [] : ['did not settle: ' + (settle.maxSpeed * 1000).toFixed(3) + ' mm/s (' + (settle.body || '?') + ') > ' + (SETTLE_V * 1000) + ' mm/s'])];
      return { notClean, benches, benchesHold: !benchM || benchM.clean(), benchJoined: benchM ? benchM.joined() : [], pressFrame: !rc.load ? 'no load' : rc.load.reactsOn === 'floor' ? 'the machine stands on the floor beside the rig: its frame pushes back on the floor (said: load.reactsOn "floor")' : rc.load.reactsOn ? 'the crosshead reacts on bench part "' + rc.load.reactsOn + '" (checked with the benches)' : 'NOT CHECKED: the recipe does not say where the crosshead\'s frame pushes back (load.reactsOn): NOT CLEAN',
        settled: !rc.load && !test ? 'no load' : { maxSpeed_mm_s: +(settle.maxSpeed * 1000).toFixed(3), body: settle.body, at_s: +settle.t.toFixed(4), limit_mm_s: SETTLE_V * 1000, ok: settled }, energy, floorGuard: { worstBelow_mm: floorWorst_mm, pushes: floor.pushes }, holds: hold, ground: R.planes.map(p => p.name || 'a plane'), benchesStand: Object.fromEntries(benchNames.map(n => [n, stands[n] || 'NOTHING'])), clamps, unlimited, belowMinStep: belowMin,
        fixedBodies: fixed, fixedNotBench: bad, planes: R.planes.length, axles: R.axles.length, cables: R.cables.length, motors: R.motors.length, gears: R.gears.length,
        welds: R.welds.map(wd => ({ name: wd.name, a: wd.a.name, b: wd.b ? wd.b.name : 'THE WORLD', broken: wd.broken })), presses: R.presses.map(p => ({ on: p.body.name, mode: p.mode, from: p.from })),
        custom: R.custom.map(c => ({ kind: c.kind, a: c.a.name, b: c.b.name, out: c.out, holds: c.kind !== 'meter' })), worldPinnedWelds: R.welds.filter(wd => !wd.b).length,
        outsideTheRecipe: outside, outsideForces: extForces, test: test ? { kind: test.kind, machineNotNamed: machineBad, ...(test.report ? test.report() : {}) } : undefined,
        clean: bad.length === 0 && R.planes.includes(ground) && machineBad.length === 0 && clamps.every(c => !c.inTheAir) && benchNames.every(n => stands[n]) && R.axles.length === 0 && R.welds.every(wd => wd.b) && hold.clean && outside.length === 0 && extForces.length === 0
          && (!test || !test.clean || test.clean())
          && unlimited.length === 0 && (!benchM || benchM.clean()) && energy.clean && frameSaid && settled }; },   // round 3: nothing unlimited, the benches hold, no free energy
  };
  return r;
}

/** how deep any free part's corner sits inside a bench part or below the ground (the deepest so far), for the run report */
function sinkCheck(r, sink) { const { R, specs, floorY } = r; const benches = R.bodies.filter(b => b.fixed);
  const P = new Float64Array(3), Q = new Float64Array(3);
  for (const b of R.bodies) { if (b.fixed || b.shape !== 'box') continue; const h = b.h;
    for (let c = 0; c < 8; c++) { const l = [(c & 1 ? 1 : -1) * h[0], (c & 2 ? 1 : -1) * h[1], (c & 4 ? 1 : -1) * h[2]]; b.toWorld(l, P);
      const g = floorY - P[1]; if (g > sink.mm / 1000) { sink.mm = g * 1000; sink.part = b.name; sink.into = 'the ground'; sink.t = r.world.time; }
      for (const B of benches) { if (r.holes && r.holes.has([b.name, B.name].sort().join('|'))) continue;   // a peg in a hole drilled in a bench part is in its hole, not sunk (Dec 3)
        const S = B.S, o = B.off, d = [P[0] - S[o], P[1] - S[o + 1], P[2] - S[o + 2]];   // benches never turn: axis-aligned
        let dep = Infinity; for (let k = 0; k < 3; k++) dep = Math.min(dep, B.h[k] - Math.abs(d[k]));
        if (dep > sink.mm / 1000) { sink.mm = dep * 1000; sink.part = b.name; sink.into = B.name; sink.t = r.world.time; } } } } }

/** Replay a recipe: settle, pull until it fails (or until load.until), read the peak, compare with the answer key. */
export function runRecipe(json, o = {}) {
  { const rc0 = typeof json === 'string' ? JSON.parse(json) : json; if (rc0.test) { const K = TEST_KINDS[rc0.test.kind];
    if (!K) throw new Error(`recipe: test kind "${rc0.test.kind}" is not loaded (loaded: ${Object.keys(TEST_KINDS).join(', ')}): await loadTestKinds() first (it loads stock/testkinds-*.mjs)`);
    return K.run ? K.run(rc0, o) : runTest(rc0, o); } }
  const r = loadRecipe(json, o), { world, R, load, parts, specs, hz } = r;

  if (o.releaseMeter !== false && (o.releaseMeter === true || o.releaseControl || wantsRelease(r.recipe.answer))) r.release = releaseMeter(r, o.releaseControl);
  const startPos = Object.fromEntries(Object.keys(parts).map(n => [n, specs[n].beam ? [...parts[n].init.slice(0, 3)] : specs[n].at]));   // step 0, from the recipe (a beam: its middle piece's own start)
  const sink = { mm: 0, part: '', into: '', t: -1 }, sinkAfter = { mm: 0, part: '', into: '', t: -1 };
  let atStart = null, settleMove = null, peak = 0, peakT = -1, failT = -1, failWhy = '', curve = [];
  const nFrames = Math.ceil(load.until * hz);
  for (let f = 0; f < nFrames; f++) {
    r.frame(); const t = world.time;
    if (r.release) r.release.frame(t, 1 / hz);
    if (settleMove === null && t >= load.t0 - 1e-9) atStart = readOuts(r);
    if (settleMove === null && t >= load.t0 - 1e-9) settleMove = Object.fromEntries(Object.entries(parts).filter(([n]) => specs[n].kind !== 'bench').map(([n, b]) => { const p = b.position(), s = startPos[n]; return [n, +(Math.hypot(p[0] - s[0], p[1] - s[1], p[2] - s[2]) * 1000).toFixed(4)]; }));
    const F = load.sign * load.press.force; peak = load.meter.peak; peakT = load.meter.peakT;   // rigid.press reads a pull as negative
    if ((f % Math.max(1, Math.round(hz / 30))) === 0) curve.push([+t.toFixed(4), +F.toFixed(1)]);
    nailGroupMeter(r, F, t);
    if (failT < 0) { const br = R.breaks[0]; const nl = r.joints.find(j => (j.kind === 'nail' || j.kind === 'screw') && j.engine.out);
      if (br && br.tag === 'jaw') { failT = br.t; failWhy = 'TEST VOID: ' + br.why; } else if (br && br.tag === 'bolt') { failT = br.t; failWhy = br.why; }
      else if (br && (br.tag === 'wood' || br.tag === 'steel')) { failT = br.t; failWhy = (br.tag === 'wood' ? 'the beam SNAPPED at ' : 'the bar TORE at ') + br.name + ' (' + br.why + ')'; }
      else if (br && br.tag === 'mortar') { failT = br.t; failWhy = mortarHow(br, r); }
      else if (br && br.tag !== 'seam') { failT = br.t; failWhy = 'glue line broke (' + br.why + ')'; } else if (nl) { failT = nl.engine.when; failWhy = nl.engine.how === 'sideways' ? nl.kind + ' yielded SIDEWAYS (slipped ' + nl.engine.slip.toFixed(1) + ' mm at ' + nl.lateral.toFixed(0) + ' N)' : nl.kind === 'screw' ? 'screw threads STRIPPED (at its ' + nl.grip.toFixed(0) + ' N grip)' : 'nail pulled out (slid ' + nl.engine.slid.toFixed(1) + ' mm)'; }
      else if (r.joints.some(j => j.kind === 'latch' && j.engine.out)) { const lj = r.joints.find(j => j.kind === 'latch' && j.engine.out); failT = lj.engine.when; failWhy = 'latch (' + lj.name + ') let go: ' + lj.engine.how; }
      else if (r.joints.some(j => j.kind === 'bolt' && j.engine.out)) { const bj = r.joints.find(j => j.kind === 'bolt' && j.engine.out); failT = bj.engine.when; failWhy = 'bolt (' + bj.name + '): ' + bj.engine.how; }
      else { const o2 = r.joints.find(j => ['peg', 'stitch', 'hinge'].includes(j.kind) && j.engine.out);
        if (o2) { failT = o2.engine.when; failWhy = o2.kind === 'peg' ? (o2.engine.how ? `peg (${o2.name}): ${o2.engine.how}` : `peg pulled out of ${o2.between[0]} (slid ${o2.engine.slid.toFixed(1)} mm)`)   // round 2 (Dec 3): the engine's own words for the hole that went
          : o2.kind === 'stitch' ? `seam gone: all ${o2.engine.n} stitches snapped (the first at ${o2.engine.first.toFixed(4)} s)`
          : 'hinge let go: ' + o2.engine.knuckles.map((k, i) => { const ks = o2.engine.knuckleState(i); return ks.side === 'sheared sideways' || ks.side === 'pin sheared' ? `knuckle ${i + 1} ${ks.side} at ${ks.when.toFixed(4)} s` : `knuckle ${i + 1} ${ks.side} screws stripped at ${ks.when.toFixed(4)} s`; }).join(', '); } } }
    if (failT < 0) sinkCheck(r, sink); else sinkCheck(r, sinkAfter);   // judged after the failure check: the frame a joint breaks in already holds the fall, reported apart
    if (failT >= 0 && t > failT + (o.afterFail_s ?? r.releaseWindow ?? 0.1)) break;   // answer.releaseWindow (a release recipe only, see loadRecipe) or o.afterFail_s (a probe's run option); else 0.1 s, as always
  }
  const ans = r.recipe.answer, key = num(ans.load, 'answer.load').si, tol = capTolerance(ans.tolerance, 'answer.tolerance');   // round 2 (shelf check): the same 5% cap as the test kinds

  const evR = ans.read ? EVENT_READS[ans.read] : null;
  if (ans.read && !evR) throw new Error(`recipe: answer.read "${ans.read}" is not a failure event this library can see happen (EVENT_READS: ${Object.keys(EVENT_READS).join(', ')}): a key must read a failure that actually happens in the run`);
  const outsEndA = readOuts(r), gotRead = ans.read ? ans.read.split('.').slice(1).reduce((o2, k2) => (o2 == null ? undefined : o2[k2]), outsEndA) : null, evHappened = evR ? evR.happened(outsEndA, r) : null;
  // and a beam that breaks by being SHEARED or CRUSHED (not by its own bending rule) was broken by the rig jamming on it: the run fails
  const rigBreaks = r.load && r.load.beam ? r.R.breaks.filter(b => r.load.beam.welds.some(q => q.name === b.name) && (b.why === 'shear' || b.why === 'crush')).map(b => b.name + ' (' + b.why + ' at ' + b.t.toFixed(3) + ' s)') : [];
  const err = ((ans.read ? (gotRead ?? NaN) : peak) - key) / key;

  const outsEnd = readOuts(r), checks = (ans.checks || []).map((c, i) => { const [when, ...path] = c.read.split('.'), src = when === 'end' ? outsEnd : atStart;
    const v = path.reduce((o2, k) => (o2 == null ? undefined : o2[k]), src); const w2 = 'answer.checks[' + i + ']';
    if (c.key) { const k2 = num(c.key, w2 + '.key'), tl = capTolerance(c.tolerance, w2 + '.tolerance'), kv = (k2.unit === 'mm' || k2.unit === 'deg') ? k2.raw : k2.si;
      return { read: c.read, got: v, key: kv, error: v == null ? null : +(((v - kv) / kv) * 100).toFixed(3) + '%', pass: v != null && Math.abs((v - kv) / kv) <= tl, ...(c.converges ? { converges: c.converges } : {}) }; }   // converges: how near the model itself can get (round 2: a 0.0% can be two errors cancelling)
    const m2 = num(c.atMost, w2 + '.atMost'), mv = (m2.unit === 'mm' || m2.unit === 'deg') ? m2.raw : m2.si; return { read: c.read, got: v, atMost: mv, pass: v != null && v <= mv }; });
  const indep = ans.independent, auditEnd = r.audit();
  return { name: r.recipe.name, hz, substeps: r.substeps, substepHz: r.subHz, minSubstepHz: r.minSub, belowMinStep: r.belowMin,
    sinkAfterFailure_mm: +sinkAfter.mm.toFixed(3), deepestSink_mm: +sink.mm.toFixed(3), sinkPart: sink.part, sinkInto: sink.into, sinkAt_s: +sink.t.toFixed(4),
    keyIndependent: indep === true, keyNote: indep === true ? 'the key is independent of the model' : 'NOT independent: ' + (ans.notIndependent || 'the model uses the same number or formula as the key, so this run checks the replay, not the number'),
    untested: [...(r.recipe.untested || []), ...r.constraints.filter(c => c.says).map(c => 'SAYS: ' + c.says)], settleMove_mm: settleMove, peak_N: +peak.toFixed(1), peakAt_s: +peakT.toFixed(4), failed: failT >= 0, failAt_s: +failT.toFixed(4), how: failWhy,
    answer_N: key, answerRead: ans.read || 'the peak load', answerGot: ans.read ? gotRead : +peak.toFixed(1), answerSays: ans.how, error: +(err * 100).toFixed(2) + '%', answerEvent: evR ? evR.event : null, answerEventHappened: evHappened, rigBreaks, pass: (ans.read ? gotRead != null && evHappened === true : failT >= 0) && rigBreaks.length === 0 && Math.abs(err) <= tol && checks.every(c => c.pass) && auditEnd.clean && sink.mm <= SINK_OK_MM, checks, readOutsAtStart: atStart, readOutsEnd: outsEnd,
    joints: r.joints.map(j => j.kind === 'peg' ? { kind: 'peg', name: j.name, grip: +j.engine.grip.toFixed(1), pull: +j.engine.pull.toFixed(1), slid_mm: +j.engine.slid.toFixed(2), out: j.engine.out }
      : j.kind === 'stitch' ? { kind: 'stitch', strength: +j.engine.strength.toFixed(1), broken: j.engine.broken, of: j.engine.n, first: j.engine.first, most: +Math.max(...j.engine.stitches.map(x => x.most)).toFixed(2) }
      : j.kind === 'hinge' ? { kind: 'hinge', gripPost: +j.gripPost.toFixed(1), gripLeaf: +j.gripLeaf.toFixed(1), knuckles: j.engine.knuckles.map((k, i) => ({ ...j.engine.knuckleState(i), mostPost: +k.mostPost.toFixed(1), mostLeaf: +k.mostLeaf.toFixed(1) })) }
      : j.kind === 'nail' || j.kind === 'screw' ? { kind: j.kind, grip: +j.engine.grip.toFixed(1), pull: +j.engine.pull.toFixed(1), slid_mm: +j.engine.slid.toFixed(2), out: j.engine.out }
      : j.kind === 'bolt' ? { kind: 'bolt', name: j.name, out: j.engine.out, how: j.engine.how, ...(j.wood ? { yieldAt: j.wood.yieldAt, slips_mm: j.wood.slips.map(v => +v.toFixed(2)), mostPush_N: j.wood.most.map(v => +v.toFixed(1)), washerMost_N: j.wood.washerMost.map(v => +v.toFixed(1)), washerMostAt_s: j.wood.washerMostAt || null } : {}), steel: j.steel.state() }
      : j.kind === 'mortar' ? { kind: 'mortar', name: j.name, bed: j.bed, unit: j.unit, use: +j.engine.use.toFixed(4), broken: j.engine.broken, when: j.engine.when, sigmaMPa: +(j.engine.sigma / 1e6).toFixed(4), tauMPa: +(j.engine.tau / 1e6).toFixed(4), squeezeMPa: +(Math.max(0, -j.engine.force[0]) / j.area / 1e6).toFixed(4) }
      : j.kind === 'latch' ? { kind: 'latch', name: j.name, ...j.engine.state(), caps_N: Object.fromEntries(Object.entries(j.caps).map(([k, v]) => [k, +v.toFixed(1)])) }
      : j.kind === 'clamp' ? { kind: 'clamp', squeeze: j.squeeze } : { kind: 'glue', use: +j.engine.use.toFixed(4), broken: j.engine.broken, when: j.engine.when, sigmaMPa: +(j.engine.sigma / 1e6).toFixed(3), tauMPa: +(j.engine.tau / 1e6).toFixed(3) }),
    constraints: r.constraints, audit: auditEnd, curve, ...(o.stateHash ? { stateHash: stateHash(world) } : {}) };
}

export const EVENT_READS = {
  'end.beam.plasticHinge_N': { event: 'a full plastic hinge formed (the bar stopped carrying more moment at Fy and bent on)', happened: o => !!(o.beam && o.beam.plasticHinge_N > 0 && o.beam.deepestSag_mm > 0) },
  'end.beam.firstYield_N': { event: 'the outer fibre first reached Fy', happened: o => !!(o.beam && o.beam.firstYield_N > 0 && o.beam.deepestSag_mm > 0) },
};

function nailGroupMeter(r, F, t) {
  const ns = r.joints.filter(j => j.kind === 'nail'); if (ns.length < 2 || !r.recipe.answer || !r.recipe.answer.load) return;
  const g = r.nailGroup || (r.nailGroup = { n: ns.length, names: ns.map(j => j.name), atHalf: null, atFirstYield: null, half_N: 0.5 * num(r.recipe.answer.load, 'answer.load').si });
  const snap = () => { const a = ns.map(j => j.engine.latForce), sum = a.reduce((x, y) => x + y, 0), sh = a.map(v => sum > 0 ? v / sum : 0);
    return { t: +t.toFixed(4), load_N: +F.toFixed(1), sumAcross_N: +sum.toFixed(1), across_N: a.map(v => +v.toFixed(1)), shares: sh.map(v => +v.toFixed(4)), minShare: +Math.min(...sh).toFixed(4), maxShare: +Math.max(...sh).toFixed(4),
      slips_mm: ns.map(j => +j.engine.slip.toFixed(4)) }; };
  if (!g.atHalf && F >= g.half_N) g.atHalf = snap();
  // atFirstYield = the LAST FRAME BEFORE any nail slipped (A, Dec 5 after fix 2): a group that yields all at once does it inside one frame,
  // the block jumps ahead of the cell and the frame after reads only the leftovers (~20 N a nail); that frame is kept as atFirstYield.after
  if (!g.atFirstYield) { const y = ns.findIndex(j => j.engine.slip > 0.001);
    if (y >= 0) { g.atFirstYield = g.pre || snap(); g.atFirstYield.after = snap(); g.atFirstYield.first = ns[y].name; delete g.pre; } else g.pre = snap(); }
}

function wantsRelease(ans) { return !!ans && [ans.read, ...((ans.checks || []).map(c => c && c.read))].some(s => typeof s === 'string' && /^(end|start)\.release\./.test(s)); }
function releaseMeter(r, ctl) {
  const R = r.R, X = new Map();   // key "uidA:uidB" -> { ref (the body the grip is read ON), other, joints, ... }
  for (const c of R.custom) { if (!c || !c.b || !c.a || c.a === c.b || c.kind === 'meter') continue;
    const k = c.a.uid < c.b.uid ? c.a.uid + ':' + c.b.uid : c.b.uid + ':' + c.a.uid; let p = X.get(k);
    if (!p) X.set(k, p = { ref: c.a, other: c.b, joints: [], letGo: -1, letGoFrame: null, cur: null, frames: [], ms: null, pre: 0 }); p.joints.push(c); }
  // CONTROLS ONLY (a run option, o.releaseControl = { a, b, at_s }; a recipe file cannot set it): watch two parts that were NEVER joined as if
  // they let go at at_s, to read the meter's honest band on a plain slide (GRIP-A.md, the never-joined control)
  if (ctl) { const A = r.parts[ctl.a], B = r.parts[ctl.b]; if (!A || !B) throw new Error('releaseControl: no parts ' + ctl.a + ' / ' + ctl.b);
    X.set(A.uid < B.uid ? A.uid + ':' + B.uid : B.uid + ':' + A.uid, { ref: A, other: B, joints: [], ctlAt: ctl.at_s, letGo: -1, letGoFrame: null, cur: null, frames: [], ms: null, pre: 0 }); }
  const keyOf = P => P.b ? (P.a.uid < P.b.uid ? P.a.uid + ':' + P.b.uid : P.b.uid + ':' + P.a.uid) : null;
  let tLast = 0; const whenOf = (p, t) => { const w = p.joints.map(c => c.when).filter(v => typeof v === 'number' && v >= 0); return w.length ? Math.max(...w) : t; };
  const gone = (p, t) => p.ctlAt != null ? t >= p.ctlAt - 1e-9 : p.joints.every(c => !!c.out || !!c.broken);
  const acc = () => ({ sx: 0, sy: 0, sz: 0, kx: 0, ky: 0, kz: 0, lim: 0 });
  let cur = null, sg0 = 1, mode = 0;   // cur: the watched pair being solved now; sg0: +1 if its P.a is the ref body; mode 1 static, 2 kinetic
  const oStatic = R._pairStatic, oPush = R._push, oKin = R._pairKinetic, oImp = R._impulse;
  R._pairStatic = function (P) { const k = keyOf(P), p = k && X.get(k);
    if (!p || p.letGo < 0 || !p.cur) return oStatic.call(this, P);
    cur = p; sg0 = P.a === p.ref ? 1 : -1; mode = 1; try { return oStatic.call(this, P); } finally { cur = null; mode = 0; } };
  R._push = function (b, rx, ry, rz, px, py, pz, sg) { if (mode === 1 && cur && sg === 1) { const f = sg0 / this._h; cur.cur.sx += px * f; cur.cur.sy += py * f; cur.cur.sz += pz * f; }
    return oPush.call(this, b, rx, ry, rz, px, py, pz, sg); };
  R._pairKinetic = function (P, h) { const k = keyOf(P), p = k && X.get(k);
    if (p && p.letGo < 0) { if (!gone(p, tLast)) { if (!this._ksweep) p.pre += P.ms * (Math.max(P.ln > 0 ? P.ln : 0, P.lt > 0 ? P.lt : 0) / h + (P.lv > 0 ? P.lv : 0)); return oKin.call(this, P, h); }
      // let go in THIS substep (seen in its velocity pass, the first place a touching pair is read after the joint passes): count from here; the
      // rest of this frame is its "let-go frame": its grip from here on is read against the frame's WHOLE budget (mu_s x every push of the
      // frame, the held substeps' too: the engine's own frame budget lf), so the held part can only make the reading lower, never higher
      p.letGo = whenOf(p, tLast); p.cur = acc(); p.inLG = true; p.preLim = p.pre; }
    if (!p || p.letGo < 0 || !p.cur) return oKin.call(this, P, h);
    if (!this._ksweep) { const ln = P.ln > 0 ? P.ln : 0, lt = P.lt > 0 ? P.lt : 0, lv = P.lv > 0 ? P.lv : 0; p.cur.lim += P.ms * (Math.max(ln, lt) / h + lv); p.ms = P.ms; }
    cur = p; sg0 = P.a === p.ref ? 1 : -1; mode = 2; try { return oKin.call(this, P, h); } finally { cur = null; mode = 0; } };
  R._impulse = function (b, rx, ry, rz, px, py, pz, sg) { if (mode === 2 && cur && sg === 1) { cur.cur.kx += px * sg0; cur.cur.ky += py * sg0; cur.cur.kz += pz * sg0; }
    return oImp.call(this, b, rx, ry, rz, px, py, pz, sg); };
  const name = p => (p.ref.name || 'body ' + p.ref.uid) + ' / ' + (p.other.name || 'body ' + p.other.uid);
  const one = (p, a, dt) => { const gx = a.sx + a.kx, gy = a.sy + a.ky, gz = a.sz + a.kz, g = Math.sqrt(gx * gx + gy * gy + gz * gz);
    return { ratio: a.lim > 0 ? g / a.lim : (g > 0 ? Infinity : null), grip_N: g / dt, muSN_N: a.lim / dt, static_Ns: Math.hypot(a.sx, a.sy, a.sz), kinetic_Ns: Math.hypot(a.kx, a.ky, a.kz) }; };
  return {
    /** call once a frame, AFTER r.frame(): closes the frame just run, opens the next (t = world.time at the frame's end, dt = 1 / hz) */
    frame(t, dt) { for (const p of X.values()) {
        if (p.cur) { if (p.inLG) p.cur.lim += p.preLim;   // the let-go frame: its grip from the let-go on, against the WHOLE frame's budget (held part included)
          const q = one(p, p.cur, dt);
          if (p.inLG) { p.inLG = false; p.letGoFrame = t; p.lgRead = q.ratio === null ? null : { ...q, preLim_Ns: p.preLim, counted: true }; if (q.ratio !== null) p.frames.push({ t, ...q, letGoFrame: true }); }
          else if (q.ratio !== null) p.frames.push({ t, ...q }); p.cur = acc(); }
        else if (p.letGo < 0 && gone(p, t)) { p.letGo = whenOf(p, t); p.letGoFrame = t; p.lgRead = null; p.cur = acc(); }   // let go without touching after it this frame: counting starts with the next frame
        p.pre = 0; }
      tLast = t; },
    read() { const pairs = {}; let worst = null, n = 0;
      for (const p of X.values()) { if (p.letGo < 0) continue; n++; const fr = p.frames, rs = fr.map(f => f.ratio);
        let wi = -1; for (let i = 0; i < fr.length; i++) if (wi < 0 || rs[i] > rs[wi]) wi = i;
        const mean = xs => xs.length ? xs.reduce((s, v) => s + v, 0) / xs.length : null, r5 = v => v == null ? null : Number.isFinite(v) ? +v.toFixed(5) : v;
        const o = { pair: name(p), gripVsMuS: wi < 0 ? null : r5(rs[wi]), worstAt_s: wi < 0 ? null : +fr[wi].t.toFixed(4), meanGripVsMuS: r5(mean(rs)), meanGrip_N: r5(mean(fr.map(f => f.grip_N))), meanMuSN_N: r5(mean(fr.map(f => f.muSN_N))),
          frames: fr.length, letGo_s: +p.letGo.toFixed(4), letGoFrameEnd_s: p.letGoFrame === null ? null : +p.letGoFrame.toFixed(4), muS: p.ms,
          letGoFrame: p.lgRead ? { gripVsMuS: r5(p.lgRead.ratio), grip_N: r5(p.lgRead.grip_N), muSN_N: r5(p.lgRead.muSN_N), counted: p.lgRead.counted, pushBeforeLetGo_Ns: r5(p.lgRead.preLim_Ns) } : null,
          worstFrame: wi < 0 ? null : { static_Ns: r5(fr[wi].static_Ns), kinetic_Ns: r5(fr[wi].kinetic_Ns), grip_N: r5(fr[wi].grip_N), muSN_N: r5(fr[wi].muSN_N) } };
        pairs[o.pair] = o; if (o.gripVsMuS !== null && (!worst || o.gripVsMuS > worst.gripVsMuS)) worst = o; }
      return { letGoes: n, ...(worst || { pair: null, gripVsMuS: null, meanGripVsMuS: null, meanGrip_N: null, meanMuSN_N: null, frames: 0, letGo_s: null }), pairs }; },
  };
}
/** a hash of the whole world state (every body's pose and speed, every joint's state), for the meter's bit-identical proof (o.stateHash) */
function stateHash(world) { const u = new Uint8Array(world.state.buffer, world.state.byteOffset, world.state.byteLength); let h1 = 0x811c9dc5, h2 = 0x01000193 ^ 0x5bd1e995;
  for (let i = 0; i < u.length; i++) { h1 = Math.imul(h1 ^ u[i], 0x01000193) >>> 0; h2 = Math.imul(h2 ^ u[i], 0x5bd1e995) >>> 0; h2 = (h2 ^ (h2 >>> 13)) >>> 0; }
  return h1.toString(16).padStart(8, '0') + h2.toString(16).padStart(8, '0'); }
/** what the joints read out now (a snapshot; numbers only): the hinge's swing, the pegs' slide, the seam's stitches */
function readOuts(r) { const o = {}; if (r.nailGroup) o.nailGroup = JSON.parse(JSON.stringify(r.nailGroup));
  if (r.release) o.release = r.release.read();
  // beams (recipe library, Dec 2): sag at the named loads (a least-squares line through every substep from 0.5x to 1.5x the load), first yield, the plastic hinge, the deepest sag
  if (r.load && r.load.beam && r.load.beam.meter) { const B = r.load.beam.meter;
    const sagAt = Object.fromEntries(r.load.beam.readSagAt.map(Fk => { const q = B.sagAt[Fk]; if (!q) return [Fk + 'N_mm', null]; const den = q.n * q.sFF - q.sF * q.sF; if (q.n < 3 || den <= 0) return [Fk + 'N_mm', null]; const b = (q.n * q.sFS - q.sF * q.sS) / den, a0 = (q.sS - b * q.sF) / q.n, v = a0 + b * Fk; return [Fk + 'N_mm', +(v * 1000).toFixed(4)]; }));
    o.beam = { sagAt, firstYield_N: B.firstYield ? +B.firstYield.F.toFixed(1) : null, firstYield_mm: B.firstYield ? +(B.firstYield.sag * 1000).toFixed(3) : null,
      plasticHinge_N: B.hinge ? +B.hinge.F.toFixed(1) : null, plasticHinge_mm: B.hinge ? +(B.hinge.sag * 1000).toFixed(3) : null, deepestSag_mm: +(B.peakSag * 1000).toFixed(2),
      broken: r.load.beam.welds.filter(q => q.broken).map(q => q.name) }; }
  for (const j of r.joints) { const e = j.engine;
    if (j.kind === 'hinge') { const sw = e.swing, c = sw.crossings; o.swing = { quarter_s: c.length ? +c[0].toFixed(5) : null, period_s: c.length > 2 ? +(c[2] - c[0]).toFixed(5) : null, crossings: c.length,
      firstPeak_deg: sw.peaks.length > 1 ? +(sw.peaks[1] * 180 / Math.PI).toFixed(3) : null, theta_deg: +(sw.theta * 180 / Math.PI).toFixed(4), absTheta_deg: +(Math.abs(sw.theta) * 180 / Math.PI).toFixed(4), maxGap_mm: +sw.maxGap_mm.toFixed(5), maxSlide_mm: +sw.maxSlide_mm.toFixed(5), maxOff_mm: +sw.maxOff_mm.toFixed(5), t: +sw.t.toFixed(4) }; }
    if (j.kind === 'peg') (o.peg = o.peg || {})[j.between[0]] = { slid_mm: +e.slid.toFixed(4), out: e.out, tilt_deg: +e.tilt.toFixed(4), maxTilt_deg: +e.maxTilt.toFixed(4) };
    if (j.kind === 'stitch') o.seam = { broken: e.broken, of: e.n };
    if (j.kind === 'bolt' && j.steel) (o.bolt = o.bolt || {})[j.name] = j.steel.state();
    if (j.kind === 'bolt' && j.wood) { const e2 = j.wood; (o.boltWood = o.boltWood || {})[j.name] = { mode: e2.modeNow, yieldMode: e2.yieldAt ? e2.yieldAt.mode : null, holeCaps_N: e2.caps.map(v => +v.toFixed(1)), mostPush_N: e2.most.map(v => +v.toFixed(1)), slips_mm: e2.slips.map(v => +v.toFixed(3)), washerMost_N: e2.washerMost.map(v => +v.toFixed(1)), out: e2.out }; }

    if (j.kind === 'latch') o.latch = { ...e.state(), latchedNow: e.latched };
    if (j.kind === 'hinge') o.hinge = Object.fromEntries(e.knuckles.map((k, i) => [ 'k' + i, { withdrawPost_N: +k.loadPost.toFixed(2), withdrawLeaf_N: +k.loadLeaf.toFixed(2), across_N: +k.lat.toFixed(2), slip_mm: e.knuckleState(i).slip_mm, out: e.knuckleState(i).out } ]));
    if (j.kind === 'nail' || j.kind === 'screw') o[j.kind] = { across_N: +e.latForce.toFixed(2), mostAcross_N: +e.mostLat.toFixed(2), slip_mm: +e.slip.toFixed(3), lateral_N: +e.lateral.toFixed(1) }; }
  return o; }

/** Save a recipe file and put it on the shelf: its words go in stock/recipe-index.json, which catalog.mjs reads (so tools/studio56.py
 *  find <word> reaches it through the synonym list). Validates by loading it first. */
export function saveRecipe(path, json) {
  const rc = typeof json === 'string' ? JSON.parse(json) : json; loadRecipe(rc, { hz: 60 });
  writeFileSync(path, JSON.stringify(rc, null, 2) + '\n');
  const idx = existsSync(INDEX) ? JSON.parse(readFileSync(INDEX, 'utf8')) : [];
  const file = relative(ROOT, resolve(path)), row = { name: rc.name, file, words: rc.words, home: rc.home || '', generic: !!rc.generic };
  const i = idx.findIndex(x => x.file === file); if (i >= 0) idx[i] = row; else idx.push(row);
  writeFileSync(INDEX, JSON.stringify(idx, null, 2) + '\n'); return row;
}
export function readIndex() { return existsSync(INDEX) ? JSON.parse(readFileSync(INDEX, 'utf8')) : []; }
export const RECIPE = { FORMAT, GLUES, glueLine, num, loadRecipe, runRecipe, saveRecipe, readIndex };

export const TEST_KINDS = {};
/** THE TOLERANCE CAP (round 2, the checker's weigh-tolerance probe: a 50% tolerance passed a 20% miss). Any test's answer.tolerance (and its
 *  checks') may be at most TOL_CAP, unless it is a SOURCED scatter band ({share, is: "SOURCED", src}) wider than that: then the source is
 *  printed with it. Exported so the dynamics kinds use the same cap. Round 2 of the shelf check (Dec 3): joint and beam recipes (load answers and their checks) go through it too. */
export const TOL_CAP = 0.05;
export function capTolerance(t, where) { const v = num(t, where);   // round 3: no SOURCED door (the checker's "a feeling"), the same rule as the dynamics needTol
  if (!(v.si > 0)) throw new Error(`recipe: ${where} must be a share above 0`);
  if (v.si > TOL_CAP + 1e-12) throw new Error(`recipe: ${where} ${(v.si * 100).toFixed(1)}% is past the cap of ${TOL_CAP * 100}%: a wider band is a decision for the studio, not a recipe field`);
  return v.si; }
export const SELF_TEST = 'engine self-test: does not test a build';
RECIPE.TOL_CAP = TOL_CAP; RECIPE.capTolerance = capTolerance; RECIPE.SELF_TEST = SELF_TEST;   // the dynamics kinds read RECIPE.TOL_CAP
export function registerTestKinds(kinds, from = '', keep = false) { for (const [n, k] of Object.entries(kinds || {})) { if (TEST_KINDS[n]) { if (keep || TEST_KINDS[n].from === from) continue; throw new Error(`recipe: test kind "${n}" is registered twice (${TEST_KINDS[n].from}, ${from})`); } TEST_KINDS[n] = { ...k, from }; } }
registerTestKinds(STATICS_KINDS, 'testkinds-statics.mjs');
registerTestKinds(HANG_KINDS, 'testkinds-hang.mjs');   // loadTestKinds() below names the same file, so it skips it (same `from`)
export async function loadTestKinds() {
  const add = (mod, from, keep) => { if (mod.KINDS) registerTestKinds(mod.KINDS, from, keep); else if (mod.runTest && mod.kindsKnown) registerTestKinds(Object.fromEntries(mod.kindsKnown().map(k => [k, { run: mod.runTest }])), from, keep); };
  const dyn = resolve(HERE, 'testkinds-dynamics.mjs'); let D = null; if (existsSync(dyn)) add(D = await import(pathToFileURL(dyn).href), 'testkinds-dynamics.mjs');
  const mch = resolve(HERE, 'testkinds-machines.mjs'); if (existsSync(mch)) add(await import(pathToFileURL(mch).href), 'testkinds-machines.mjs');
  const cly = resolve(HERE, 'testkinds-clay.mjs'); if (existsSync(cly)) add(await import(pathToFileURL(cly).href), 'testkinds-clay.mjs');
  const shp = resolve(HERE, 'testkinds-shaping.mjs'); if (existsSync(shp)) add(await import(pathToFileURL(shp).href), 'testkinds-shaping.mjs');
  const hng = resolve(HERE, 'testkinds-hang.mjs'); if (existsSync(hng)) add(await import(pathToFileURL(hng).href), 'testkinds-hang.mjs');
  const gat = resolve(HERE, 'testkinds-gate.mjs'); if (existsSync(gat)) add(await import(pathToFileURL(gat).href), 'testkinds-gate.mjs');
  return Object.keys(TEST_KINDS);
}
const RAD = Math.PI / 180;
/** Run a recipe's TEST (a kind with build): frames until the kind says it is done (or test.until), then its reading against the answer key.
 *  The reading counts only if its EVENT happened in the run (the kind says how it knows), the audit is clean and nothing sank. */

export function voidReasons(res) { if (Array.isArray(res.voidedBy) && res.voidedBy.length) return res.voidedBy.map(String);
  if (res.readout && Array.isArray(res.readout.voidedBy) && res.readout.voidedBy.length) return res.readout.voidedBy.map(String);
  const R0 = res.readout || {}, out = [], nm = x => typeof x === 'string' ? x : x && (x.name || x.body || x.part) ? (x.name || x.body || x.part) + (x.between ? ' (' + x.between.join(' / ') + ')' : '') : JSON.stringify(x);
  for (const j of R0.jointsOutside || []) out.push(`jointsOutside: ${j.name} ${j.kind} (${j.between.join(' / ')})${j.broken ? ' [broken]' : ''}`);
  // only fields whose non-empty value VOIDS the event in every kind that has it (checked Dec 3 against testkinds-statics.mjs read()s); a
  // field that only reports (bend's 'broken' welds) is not read, so the message never names a rule that did not fire
  for (const x of (Array.isArray(R0.touchesOtherThanPan) ? R0.touchesOtherThanPan : [])) out.push('touch watch (touchesOtherThanPan): ' + nm(x));
  for (const k of ['breaks', 'rigBreaks']) for (const x of (Array.isArray(R0[k]) ? R0[k] : [])) out.push('broke (' + k + '): ' + nm(x));
  if (R0.bearingBroken === true) out.push('the table\'s bearing broke');
  if (out.length) out.push('(read off the readout: other clauses the kind does not name may also have failed)');
  if (!out.length) out.push('a clause of the ' + (res.kind || 'kind') + "'s event (the kind does not name which: give its read() a voidedBy list, benchcheck.mjs clauses())");
  return out; }
export function runTest(json, o = {}) {
  const r = loadRecipe(json, o), { world, hz, test } = r, rc = r.recipe, K0 = TEST_KINDS[rc.test.kind] || {};
  if (!test) throw new Error(`recipe: test kind "${(rc.test || {}).kind}" has no build here (a kind with its own runner runs through runRecipe)`);
  const sink = { mm: 0, part: '', into: '', t: -1 }, sinkAfter = { mm: 0, part: '', into: '', t: -1 }; let doneT = -1;
  const nFrames = Math.ceil(test.until * hz - 1e-9);
  for (let f = 0; f < nFrames; f++) { r.frame(); sinkCheck(r, doneT < 0 ? sink : sinkAfter);
    if (doneT < 0 && test.frame && test.frame(r) === 'done') doneT = world.time;
    if (doneT >= 0 && world.time >= doneT + (test.tail ?? 0.05) - 1e-9) break; }
  const res = test.read(r), ans = rc.answer || {}; if (!ans.key) throw new Error('recipe: a test\'s answer needs "key" { <unit>: value, is, src }: the textbook value, written before the first run');
  const k = num(ans.key, 'answer.key'), tol = capTolerance(ans.tolerance, 'answer.tolerance');
  const shown = v => v == null ? null : k.unit === 'mm' ? v * 1000 : k.unit === 'deg' ? v / RAD : k.unit === 'g' ? v * 1000 : k.unit === 'N/mm' ? v / 1000 : v;
  const err = res.got == null ? NaN : (res.got - k.si) / k.si;
  // extra checks: { read: "test.<readout field>" | "end.<joint read-out>", key {unit} + tolerance | atMost {unit} }: the read-out is in the key's unit
  const outs = { test: res.readout || {}, end: readOuts(r) }, checks = (ans.checks || []).map((c, i) => { const [when, ...path] = c.read.split('.'), w2 = 'answer.checks[' + i + ']';
    if (!(when in outs)) throw new Error(`recipe: ${w2}.read must start "test." or "end."`); const v = path.reduce((o2, q) => (o2 == null ? undefined : o2[q]), outs[when]);
    if (c.key) { const k2 = num(c.key, w2 + '.key'), tl = capTolerance(c.tolerance, w2 + '.tolerance'); return { read: c.read, got: v, key: k2.raw, error: v == null ? null : +(((v - k2.raw) / k2.raw) * 100).toFixed(3) + '%', pass: v != null && Math.abs((v - k2.raw) / k2.raw) <= tl, ...(c.converges ? { converges: c.converges } : {}) }; }
    const m2 = num(c.atMost, w2 + '.atMost'); return { read: c.read, got: v, atMost: m2.raw, pass: v != null && v <= m2.raw }; });
  const audit = r.audit(), ok = res.happened === true && res.got != null && Math.abs(err) <= tol && checks.every(c => c.pass) && audit.clean && sink.mm <= SINK_OK_MM;

  const voidedBy = res.happened === true ? [] : voidReasons(res), failedBy = [...voidedBy.map(v => 'event: ' + v), ...(res.got == null ? ['no reading'] : Math.abs(err) <= tol ? [] : ['off the key: ' + (err * 100).toFixed(3) + '% > ' + (tol * 100).toFixed(1) + '%']),
    ...checks.filter(c => !c.pass).map(c => 'check ' + c.read), ...(audit.clean ? [] : audit.notClean.map(n => 'audit: ' + n)), ...(sink.mm <= SINK_OK_MM ? [] : ['sank ' + sink.mm.toFixed(3) + ' mm (' + sink.part + ' into ' + sink.into + ')'])];
  const pass = K0.selfTest ? (ok ? 'self-test' : false) : ok;   // round 3: a self-test never counts as a pass (any tally counting pass === true skips it)
  return { name: rc.name, test: test.kind, hz, substeps: r.substeps, substepHz: r.subHz, minSubstepHz: r.minSub, belowMinStep: r.belowMin,
    got: shown(res.got) == null ? null : +shown(res.got).toFixed(6), key: k.raw, unit: k.unit, error: +(err * 100).toFixed(3) + '%', event: res.event, happened: res.happened === true, readout: res.readout,
    stoppedAt_s: +world.time.toFixed(4), doneAt_s: +doneT.toFixed(4), deepestSink_mm: +sink.mm.toFixed(3), sinkPart: sink.part, sinkInto: sink.into, sinkAfterDone_mm: +sinkAfter.mm.toFixed(3),
    keyIndependent: ans.independent === true, keyNote: ans.independent === true ? 'the key is independent of the model' : 'NOT independent: ' + (ans.notIndependent || 'the model uses the same number or formula as the key'),
    tolerance: +(tol * 100).toFixed(3) + '%', tolCap: +(TOL_CAP * 100).toFixed(1) + '% (or a SOURCED scatter band)', ...(K0.selfTest ? { selfTest: SELF_TEST } : {}),
    untested: rc.untested || [], pass, checks, audit, constraints: r.constraints, voidedBy, failedBy,
    peak_N: shown(res.got) == null ? null : +shown(res.got).toFixed(6), answer_N: k.raw };   // (peak_N / answer_N: the names run.mjs's spread reads)
}
