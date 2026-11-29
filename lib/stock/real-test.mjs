// real-test.mjs: the four forms (cloth, paper, card, wire; a squashing cube) at real size, measured in the studio. Sizes are metres,
// gravity 9.81 m/s2. The REAL targets they are compared with, and their sources, are in handbook/real-stuff-test.md.
import { World, Collider, PLANE } from '../physics/src/index.mjs';
import { STOCK } from './stock.mjs';
const G = [0, -9.81, 0];
function sheet(L, W, nx = 16, nz = 3, t = 0.0004) { const P = [], I = [];
  for (const y of [0, -t]) for (let j = 0; j <= nz; j++) for (let i = 0; i <= nx; i++) P.push(i / nx * L, y, j / nz * W - W / 2);
  const id = (s, i, j) => s * (nx + 1) * (nz + 1) + j * (nx + 1) + i;
  for (let s = 0; s < 2; s++) for (let j = 0; j < nz; j++) for (let i = 0; i < nx; i++) { const a = id(s, i, j), b = id(s, i + 1, j), c = id(s, i, j + 1), d = id(s, i + 1, j + 1); I.push(a, b, d, a, d, c); }
  return { positions: new Float64Array(P), index: new Uint32Array(I) }; }
function cloth(L, o) { const w = new World({ seed: 3, gravity: G }); const f = STOCK.fabric(w, sheet(L, 0.03), { pin: x => x < L * 0.04, coarse: [16, 3], radius: 0.001, ...o });
  w.finalize(); w.begin(() => {}); const tip = () => { let y = 0, x = 0, n = 0; const b = f.body; for (let i = 0; i < b.n; i++) if (b.rest[3 * i] > L * 0.97) { const k = 3 * (b.p0 + i); y += w.x[k + 1]; x += w.x[k]; n++; } return [x / n / L, -y / n / L]; };
  w.simulateTo(3, () => {}); const a = tip(); w.simulateTo(4, () => {}); const b = tip();
  return { droop: +b[1].toFixed(3), reach: +b[0].toFixed(3), still: Math.abs(a[1] - b[1]) < 0.01 }; }
function rod(L, o) { const n = 13, J = []; for (let i = 0; i < n; i++) J.push([i / (n - 1) * L, 0, 0]);
  const w = new World({ seed: 3, gravity: G }); const c = STOCK.wire(w, J, { radius: 0.0005, ...o }); w.finalize(); w.begin(() => {}); w.simulateTo(3, () => {});
  const k = 3 * (c.body.p0 + n - 1); return { droop: +(-w.x[k + 1] / L).toFixed(3) }; }
function cube(h, o) { const s = h / 2, V = [[-s,0,-s],[s,0,-s],[s,0,s],[-s,0,s],[-s,h,-s],[s,h,-s],[s,h,s],[-s,h,s]].flat();
  const I = [0,2,1,0,3,2,4,5,6,4,6,7,0,1,5,0,5,4,1,2,6,1,6,5,2,3,7,2,7,6,3,0,4,3,4,7];
  const w = new World({ seed: 3, gravity: G }); const floor = new Collider(PLANE, { n: [0, 1, 0], d: 0, friction: 0.6 });
  const d = STOCK.playdough(w, { positions: new Float32Array(V), index: new Uint32Array(I) }, { colliders: [floor], at: [0, 0.0005, 0], radius: 0.0005, ...o });
  w.finalize(); w.begin(() => {}); w.simulateTo(3, () => {}); const b = d.body; let top = -1e9, bot = 1e9;
  let rt = -1e9, rb = 1e9; for (let i = 0; i < b.n; i++) { const y = w.x[3 * (b.p0 + i) + 1]; top = Math.max(top, y); bot = Math.min(bot, y); rt = Math.max(rt, b.rest[3 * i + 1]); rb = Math.min(rb, b.rest[3 * i + 1]); }
  return { sag: +((1 - (top - bot) / (rt - rb)) * 100).toFixed(2), restH: +(rt - rb).toFixed(4), nodes: b.n }; }
const R = { cloth: {}, wire: {}, clay: {} };
const dial = [0, 0.2, 0.35, 0.5, 0.7, 0.85, 1];
for (const L of [0.05, 0.10, 0.20]) for (const k of dial) R.cloth[`${L * 100}cm@${k}`] = cloth(L, { dial: k });
for (const bend of [0.01, 0.002, 0.0005]) R.cloth[`20cm bend=${bend} (past the dial)`] = cloth(0.2, { bend });
for (const k of dial) R.wire[`30cm@${k}`] = rod(0.3, { dial: k });
for (const k of dial) R.clay[`5cm@${k}`] = cube(0.05, { dial: k });
for (const k of [0, 0.35, 1]) R.clay[`50cm@${k}`] = cube(0.5, { dial: k });
console.log(JSON.stringify(R, null, 0));
