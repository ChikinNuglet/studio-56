import { World, Collider, PLANE } from '../../physics/src/index.mjs';
import { STOCK } from '../stock.mjs';
// THE CONTROL by energy: press the NIJ ball slowly into studio clay, record force vs depth, find the depth where the work the clay
// absorbed equals the drop's energy m g (h + depth). Army/NIJ pass: 22-28 mm, and the dent must stay after the ball is lifted.
const G = 9.81, H = 2.0, R = 0.0635 / 2, M = 1.043, SPEED = +(process.env.SPEED || 0.05);
const BX = 0.16, BY = 0.10, N = +(process.env.N || 20);
function box(sx, sy, sz) { const a = sx / 2, c = sz / 2, V = [[-a,0,-c],[a,0,-c],[a,0,c],[-a,0,c],[-a,sy,-c],[a,sy,-c],[a,sy,c],[-a,sy,c]].flat();
  return { positions: new Float32Array(V), index: new Uint32Array([0,2,1,0,3,2,4,5,6,4,6,7,0,1,5,0,5,4,1,2,6,1,6,5,2,3,7,2,7,6,3,0,4,3,4,7]) }; }
function press(o) {
  const w = new World({ seed: 1, gravity: [0, -G, 0] }), floor = new Collider(PLANE, { n: [0, 1, 0], d: 0, friction: 0.8 });
  const clay = STOCK.playdough(w, box(BX, BY, BX), { colliders: [floor], cells: [N, Math.round(N * BY / BX), N], mass: 1500 * BX * BY * BX, edge: o.edge, volume: o.vol ?? 1e-5, radius: 0.001, substeps: +(process.env.SUB || 100), drag: 2 });
  const h = (BX + 0.008) / N, sub = +(process.env.SUB || 100); const give = o.scaled ? o.give * (0.0084 / h) ** 2 * (100 / sub) ** 2 : o.give; if (give) STOCK.dent(clay, { give });
  const b = clay.body; let top = -1e9; for (let i = 0; i < b.n; i++) top = Math.max(top, b.rest[3 * i + 1]);
  const T0 = 0.3, c = [0, top + R, 0], rec = []; let F = 0, on = true;   // the ball waits above while the clay settles, then comes down at SPEED
  b.groups.push({ type: 'press', name: 'press', solve(W) { if (!on) return; const x = W.x, wt = W.w, sdt = W.sdt; let imp = 0;
    for (let i = b.p0; i < b.p0 + b.n; i++) { const q = 3 * i, dx = x[q] - c[0], dy = x[q + 1] - c[1], dz = x[q + 2] - c[2], d = Math.hypot(dx, dy, dz), pen = R - d; if (pen <= 0 || d < 1e-12 || !wt[i]) continue;
      x[q] += dx / d * pen; x[q + 1] += dy / d * pen; x[q + 2] += dz / d * pen; imp += (1 / wt[i]) * pen * (-dy / d); }
    F += imp / (sdt * sdt); } });
  w.finalize(); w.begin(() => {});
  const fps = w.rate; let t = 0; const maxD = 0.06;
  w.simulateTo(T0, () => {});
  for (let k = 0; ; k++) { t = T0 + (k + 1) / fps; const depth = SPEED * (t - T0); if (depth > maxD) break; c[1] = top + R - depth; F = 0; w.simulateTo(t, () => {}); rec.push([depth, F / (b.substeps)]); }
  // lift the ball away and let it sit: does the dent stay?
  const deepest = top + R - SPEED * (t - T0); on = false; w.simulateTo(t + 0.5, () => {});
  const col = new Map(); for (let i = 0; i < b.n; i++) { const key = Math.round(b.rest[3 * i] * 1e4) + ',' + Math.round(b.rest[3 * i + 2] * 1e4), cur = col.get(key); if (cur === undefined || b.rest[3 * i + 1] > b.rest[3 * cur + 1]) col.set(key, i); }
  const surfIds = new Set(col.values());
  let low = 1e9, far = 0, nf = 0; for (let i = 0; i < b.n; i++) { const q = 3 * (b.p0 + i); if (!surfIds.has(i)) continue; const rr = Math.hypot(b.rest[3 * i], b.rest[3 * i + 2]); if (rr > BX / 2 - 0.005) continue; if (rr < 2 * R) low = Math.min(low, w.x[q + 1]); else if (rr > 3 * R && rr < 4 * R) { far += w.x[q + 1]; nf++; } }
  const surf = nf ? far / nf : top;
  // energy: work done by the clay vs the ball's energy m g (h + depth)
  const first = rec.findIndex(([, f]) => f > 0.5), touch = first < 0 ? 0 : rec[first][0]; for (const r of rec) r[0] -= touch;
  let work = 0, dent = null; for (let i = Math.max(1, first + 1); i < rec.length; i++) { const [d0, f0] = rec[i - 1], [d1, f1] = rec[i]; work += 0.5 * (f0 + f1) * (d1 - d0); if (dent === null && work >= M * G * (H + d1)) dent = d1; }
  let nanStep = null; for (let i = 0; i < rec.length; i++) if (!(rec[i][1] === rec[i][1])) { nanStep = rec[i][0]; break; }
  const fAt = d => { const r = rec.find(([dd]) => dd >= d); return r ? +r[1].toFixed(0) : null; };
  return { hash: w.hash(), edge: o.edge, give: o.give, dropDent_mm: dent === null ? '>' + maxD * 1000 : +(dent * 1000).toFixed(1), keptAfterLift_mm: +((surf - low) * 1000).toFixed(1), sagUnderOwnWeight_mm: +((top - surf) * 1000).toFixed(1), F_at_10mm_N: fAt(0.01), F_at_25mm_N: fAt(0.025), nan: !(low < 1e8), forceNaNatDepth_mm: nanStep === null ? null : +(nanStep * 1000).toFixed(1), events: (w.events || []).filter(e => e.type === 'nan').length };
}
// THE CONTROL, run by the bench: the measured modelling clay (stock.mjs REAL_CLAY, give 0.042 scaled to this grid), the cage's own edge.
const r = press({ edge: 1e-7, vol: 1e-5, give: 0.042, scaled: true }), d = typeof r.dropDent_mm === 'number' ? r.dropDent_mm : Infinity, kept = r.keptAfterLift_mm > 5;
console.log(`${d >= 22 && d <= 28 ? 'PASS' : 'FAIL'} the clay drop: a 63.5 mm, 1,043 g steel ball from 2.0 m leaves a ${r.dropDent_mm} mm dent (NIJ 0101.06 pass: 22-28 mm)`);
console.log(`${kept ? 'PASS' : 'FAIL'} the dent stays after the ball lifts (${r.keptAfterLift_mm} mm kept)`);
console.log(`world hash ${r.hash} (the clay world's state after the run)`);
if (!(d >= 22 && d <= 28 && kept)) process.exit(1);
