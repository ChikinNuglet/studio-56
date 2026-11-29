// disc-test.mjs: the rigid DISC (a coin) on the shelf's rigid bodies (card-game-2 pass 2, Nov 27 2026). GENERIC.
//   node lib/stock/control/disc-test.mjs
// 1. a copper coin set rolling on its edge on pine: it ROLLS (no slip at the contact). Fast, it stays up (gyroscopic, as theory says);
//    slow, it leans, spirals and SPINS DOWN, and COMES TO REST FLAT.
// 2. a coin dropped flat rests flat (no creep); 3. eight coins dropped on one spot make a pile;
// 4. a coin dropped on a fixed pine box (a step) and a coin against a box wall stay outside it.
import { World } from '../../physics/src/index.mjs';
import { touchWorld } from '../touch.mjs';
const R0 = 0.0095, TH = 0.0018;   // a 19 mm copper coin, 1.8 mm thick (about a US penny's size)
const ok = (c, s) => { console.log((c ? 'PASS ' : 'FAIL ') + s); if (!c) process.exitCode = 1; };
const q = (ax, a) => { const s = Math.sin(a / 2), l = Math.hypot(...ax); return [ax[0] / l * s, ax[1] / l * s, ax[2] / l * s, Math.cos(a / 2)]; };
function world(build, sub = 8, rate = 240) { const w = new World({ seed: 1, gravity: [0, -9.81, 0], every: 1e9, rate }), T = touchWorld(w, { substeps: sub });
  T.R.mix = (a, b) => ({ ms: 0.5, mk: 0.35, e: 0.3 }); T.floor('pine'); const out = build(T); T.finish(); w.finalize(); w.begin(); return { w, T, ...out }; }
const tiltOf = b => Math.acos(Math.min(1, Math.abs(b.R[4]))) * 180 / Math.PI;   // angle of the coin's axis from vertical (90 = on edge)

// 1. rolling on its edge. THEORY (the rolling-disc stability result for a thin disc, Routh / any rigid-body text: RECALLED, not re-read):
//    upright rolling is stable when w^2 > g / (3 r). For r = 9.5 mm that is w > 18.6 rad/s, v = w r > 0.18 m/s. Set off leaning past the
//    angle it can stand at (atan(h / r) = 5.4 deg): FAST (0.25 m/s) it rights itself and rolls on; SLOW (0.12 m/s) it leans over, spirals
//    down and lies flat. No rolling resistance yet (a GAP): a fast coin here rolls on far longer than a real one.
function roll(v, lean, secs, crr = 0) { const { w, c } = world(T => ({ c: T.disc({ r: R0, thick: TH, material: 'copper', roll: crr, at: [0, R0, 0], quat: q([0, 0, 1], Math.PI / 2 - lean) }) }));
  const S = w.state, o = c.off; S[o + 9] = v; S[o + 10] = v / R0; c.sync();   // axis (local y) lies along world -x; roll forward along z
  let maxSlip = 0, dist = 0, last = [0, 0], edge = 0, t = 0, restT = -1, trail = [], minTilt = 90;
  for (let k = 0; k < 240 * secs; k++) { w.step(); t += 1 / 240; const p = c.position(); dist += Math.hypot(p[0] - last[0], p[2] - last[1]); last = [p[0], p[2]];
    if (k < 24) { const vv = c.velocity(), ww = c.spin(), rr = [0, -p[1], 0]; const vc = [vv[0] + ww[1] * rr[2] - ww[2] * rr[1], vv[2] + ww[0] * rr[1] - ww[1] * rr[0]]; maxSlip = Math.max(maxSlip, Math.hypot(...vc) / v); }
    const tl = tiltOf(c); if (tl > 60) edge = t; minTilt = Math.min(minTilt, tl);
    if (k % 48 === 0) trail.push(`${t.toFixed(1)}s ${tl.toFixed(0)}deg`);
    if (restT < 0 && tl < 1 && Math.hypot(...c.velocity()) < 1e-3 && Math.hypot(...c.spin()) < 0.05) restT = t; }
  console.log(`  ${v} m/s${crr ? ', Crr ' + crr : ''}: ` + trail.join(' | ')); return { c, dist, maxSlip, edge, restT, minTilt, end: tiltOf(c) }; }
{ const f = roll(0.25, 0.14, 4);
  ok(f.maxSlip < 0.2, `fast coin rolls, not slides: contact point speed <= ${(f.maxSlip * 100).toFixed(0)} % of the coin's`);
  ok(f.minTilt > 60 && f.end > 85 && f.dist > 0.8, `fast (above the theory's 0.18 m/s): it rights itself and rolls on its edge (${(f.dist * 100).toFixed(0)} cm in 4 s, ends at ${f.end.toFixed(0)} deg)`);
  const s2 = roll(0.12, 0.26, 4);
  ok(s2.edge > 0.05 && s2.dist > 0.01, `slow (below it): it rolls on its edge a little (${(s2.dist * 100).toFixed(1)} cm), leans over`);
  ok(s2.restT > 0 && Math.abs(s2.c.position()[1] - TH / 2) < 2e-4, `and spins down to rest FLAT at ${s2.restT.toFixed(2)} s (height ${(s2.c.position()[1] * 1000).toFixed(2)} mm = half its thickness)`); }
// 1b. WITH rolling resistance (roll: Crr 0.02, a GUESS for copper on pine, logged as a GAP): a coin set rolling at 0.4 m/s slows and STOPS
//     (without it, it rolls on for ever). Found: it slows to a stop still upright (a coin can stand on its 1.8 mm edge), a real coin wobbles
//     over on the table's bumps first; this table is perfectly flat. The fall-and-spin-down is case 1 (slow) above.
{ const f = roll(0.4, 0.14, 12, 0.02);
  ok(f.dist > 0.2 && f.dist < 1.2 && Math.hypot(...f.c.velocity()) < 0.01, `with rolling resistance it rolls ${(f.dist * 100).toFixed(0)} cm on its edge and stops`); }
// 2. dropped flat: rests flat, no creep
{ const { w, c } = world(T => ({ c: T.disc({ r: R0, thick: TH, material: 'copper', at: [0, 0.03, 0] }) }));
  for (let k = 0; k < 240; k++) w.step(); const p0 = Array.from(c.position()); for (let k = 0; k < 480; k++) w.step(); const p1 = c.position();
  ok(Math.abs(p1[1] - TH / 2) < 1e-4 && Math.hypot(p1[0] - p0[0], p1[2] - p0[2]) < 1e-4, `a dropped coin rests flat (h ${(p1[1] * 1000).toFixed(3)} mm), creep ${(Math.hypot(p1[0] - p0[0], p1[2] - p0[2]) * 1e6).toFixed(1)} um in 2 s`); }
// 3. a pile, the card game's way: eight coins dropped one after another from 11 cm onto one spot, each tilted up to 34 deg and spinning
//    (seeded), with rolling resistance Crr 0.02. They bounce, rattle, some roll a little, and settle. Checked: still, nothing thrown off the spot, most lie flat, and no coin ends up INSIDE another
//    (a 7 x 7 grid of points through each coin tested against every other coin's solid: none deeper than 0.3 mm).
{ const { w, cs } = world(T => ({ cs: Array.from({ length: 8 }, (_, i) => T.disc({ r: R0, thick: TH, material: 'copper', roll: 0.02, at: [3 + 0.1 * i, 0.01, 3] })) }));
  let rs = 7; const rnd = () => ((rs = (rs * 16807) % 2147483647) / 2147483647);
  for (const c of cs) { const S = w.state, o = c.off, qq = q([rnd() - 0.5, 0, rnd() - 0.5], 0.6 * rnd());
    [S[o], S[o + 1], S[o + 2]] = [(rnd() - 0.5) * 0.012, 0.11, (rnd() - 0.5) * 0.012]; [S[o + 3], S[o + 4], S[o + 5], S[o + 6]] = qq;
    [S[o + 7], S[o + 8], S[o + 9]] = [(rnd() - 0.5) * 0.1, -0.3, (rnd() - 0.5) * 0.1]; [S[o + 10], S[o + 11], S[o + 12]] = [(rnd() - 0.5) * 14, (rnd() - 0.5) * 6, (rnd() - 0.5) * 14]; c.sync();
    for (let k = 0; k < 28; k++) w.step(); }
  for (let k = 0; k < 240 * 3; k++) w.step();
  const tilts = cs.map(tiltOf), spread = cs.map(c => Math.hypot(c.position()[0], c.position()[2]));
  console.log('  pile (height / tilt / from the spot):', cs.map((c, i) => `${(c.position()[1] * 1000).toFixed(1)}mm/${tilts[i].toFixed(0)}d/${(spread[i] * 1000).toFixed(0)}mm`).join('  '));
  let worst = 0, wpair = null; for (const A of cs) for (const B of cs) { if (A === B) continue;
    for (let i = 0; i < 7; i++) for (let j = 0; j < 7; j++) { const l = [(i / 3 - 1) * R0 * 0.7, 0, (j / 3 - 1) * R0 * 0.7], wp = [0, 0, 0]; A.toWorld(l, wp);
      const p = B.position(), m = B.R, d = [wp[0] - p[0], wp[1] - p[1], wp[2] - p[2]], lx = m[0] * d[0] + m[1] * d[1] + m[2] * d[2], ly = m[3] * d[0] + m[4] * d[1] + m[5] * d[2], lz = m[6] * d[0] + m[7] * d[1] + m[8] * d[2];
      const depth = Math.min(TH / 2 - Math.abs(ly), R0 - Math.hypot(lx, lz)); if (depth > worst) { worst = depth; wpair = [cs.indexOf(A), cs.indexOf(B), l.map(v => (v * 1000).toFixed(1)).join(',')]; } } }
  if (process.env.DBG) console.log('  worst pair', wpair, cs.map(c => Array.from(c.position()).map(v => (v * 1000).toFixed(1)).join(',')).join(' | '));
  ok(cs.every(c => Math.hypot(...c.velocity()) < 0.01 && Number.isFinite(c.position()[1])), 'the pile is still, nothing NaN');
  ok(Math.max(...spread) < 0.15, `nothing flung across the table: every coin within ${(Math.max(...spread) * 1000).toFixed(0)} mm of the spot`);
  ok(tilts.filter(t => t < 25).length >= 6, `most lie flat (${tilts.filter(t => t < 25).length} of 8 under 25 deg; a coin propped against the pile is allowed)`);
  ok(worst < 3e-4, `no coin inside another: deepest overlap ${(worst * 1000).toFixed(2)} mm`); }
// 4. a fixed pine step: a coin dropped on it rests on top; a coin rolled at a wall stops outside it
{ const { w, c, d } = world(T => { T.box({ size: [0.05, 0.01, 0.05], at: [0, 0.005, 0], mass: 0, material: 'pine' }); T.box({ size: [0.01, 0.03, 0.1], at: [0.08, 0.015, 0], mass: 0, material: 'pine' });
    return { c: T.disc({ r: R0, thick: TH, material: 'copper', at: [0.004, 0.03, 0], quat: q([1, 0, 0], 0.2) }), d: T.disc({ r: R0, thick: TH, material: 'copper', at: [0.04, TH / 2 + 0.0005, 0.03], v: [1.0, 0, 0] }) }; });
  for (let k = 0; k < 240 * 2; k++) w.step();
  ok(Math.abs(c.position()[1] - (0.01 + TH / 2)) < 3e-4, `a coin on a pine step rests on it (h ${(c.position()[1] * 1000).toFixed(2)} mm, step top 10 mm)`);
  ok(d.position()[0] + R0 <= 0.075 + 5e-4, `a coin slid at a wall stops outside it (its edge at ${((d.position()[0] + R0) * 1000).toFixed(1)} mm, wall face 75 mm)`); }
