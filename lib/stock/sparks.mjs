// sparks.mjs: HOT LITTLE THINGS FLYING AND COOLING (team Lit From Inside, Nov 27 2026; GENERIC, reuse anywhere: sparks off a strike, embers,
// grit thrown from a hot vein, a hot chip tossed to a jar). Each particle is a small sphere of a real material with a temperature:
//   gravity (9.81) + air drag 0.5 rho Cd A |v| v (sphere Cd 0.47, RHO_AIR from wind.mjs: SOURCED, textbook) move it;
//   it cools by radiation eps sigma (T^4 - Ta^4) and by the air h (T - Ta) over its surface, lumped (one temperature: fine for a small chip, Biot << 1);
//   its colour is glow.mjs glow(T) (Planck x CIE 1931), so it shows its heat: yellow-white leaving, orange, cherry, then dark below 525 C.
//   It bounces off a floor plane (restitution e, sliding friction mu: GUESSES).
// Numbers: quartz rho 2650 kg/m3, c 750 J/kg K (RECALLED); emissivity 0.9 (GUESS, a hot oxide is 0.8-0.95); h = Nu k / d with Nu ~ 2 + 0.6 Re^0.5 Pr^0.33
// (Ranz-Marshall, RECALLED), k of hot air 0.05 W/m K (RECALLED, film ~600 C).
//   import { burst, Spark, stepAll, aimThrow } from '../stock/sparks.mjs';
//   const S = burst({ at: [0, 1, 0], n: 60, speed: [2, 5], up: 0.6, T: 1250, d: [0.3e-3, 1e-3], seed: 7 });
//   for (let i = 0; i < 240 * 0.4; i++) stepAll(S, 1 / 240);         // 0.4 s of real flight
//   S.forEach(p => draw(p.x, p.glow.hex));                           // p.trail: its last positions (for a streak: say it is the camera's shutter)
import { RHO_AIR } from './wind.mjs';
import { glow } from './glow.mjs';

export const SPARK = { g: 9.81, Cd: 0.47, sigma: 5.670e-8, Ta: 25, quartz: { rho: 2650, c: 750, eps: 0.9 },
  // (Nov 28, the fort game: sparks off metal and stone) steel rho 7850 (materials.mjs), c 490 J/kg K (RECALLED, textbook carbon steel), eps 0.8 (GUESS: hot oxidised);
  // brass rho 8530 (materials.mjs, C26000), c 380 (RECALLED), eps 0.6 (GUESS); granite rho 2700 (materials.mjs), c 790 (RECALLED), eps 0.9 (GUESS)
  steel: { rho: 7850, c: 490, eps: 0.8 }, brass: { rho: 8530, c: 380, eps: 0.6 }, granite: { rho: 2700, c: 790, eps: 0.9 }, kAir: 0.05, nuAir: 6e-5, e: 0.3, mu: 0.4,
  why: 'Cd sphere 0.47 SOURCED (textbook); quartz rho/c RECALLED; eps 0.9 GUESS; kAir 0.05 / nuAir 6e-5 m2/s at ~600 C RECALLED; floor e 0.3, mu 0.4 GUESS' };

const rng = seed => () => { seed = (seed * 1664525 + 1013904223) >>> 0; return seed / 4294967296; };

export class Spark {
  constructor({ x, v, T, d, mat = 'quartz' }) { const M = SPARK[mat]; this.x = [...x]; this.v = [...v]; this.T = T; this.d = d; this.M = M;
    this.m = M.rho * Math.PI * d ** 3 / 6; this.A = Math.PI * d * d / 4; this.S = Math.PI * d * d; this.trail = []; this.age = 0; this.landed = false; this.glow = glow(T); }
  step(dt, floorY = 0) {
    const v = this.v, sp = Math.hypot(...v), k = 0.5 * RHO_AIR * SPARK.Cd * this.A * sp / this.m;
    v[0] -= k * v[0] * dt; v[1] -= (SPARK.g + k * v[1]) * dt; v[2] -= k * v[2] * dt;
    for (let i = 0; i < 3; i++) this.x[i] += v[i] * dt;
    if (this.x[1] < floorY + this.d / 2) { this.x[1] = floorY + this.d / 2; if (v[1] < 0) { v[1] = -SPARK.e * v[1]; v[0] *= 1 - SPARK.mu; v[2] *= 1 - SPARK.mu; this.landed = true; } }
    const TK = this.T + 273.15, TaK = SPARK.Ta + 273.15, Re = sp * this.d / SPARK.nuAir, h = (2 + 0.6 * Math.sqrt(Re) * 0.89) * SPARK.kAir / this.d;
    const q = this.S * (this.M.eps * SPARK.sigma * (TK ** 4 - TaK ** 4) + h * (this.T - SPARK.Ta));
    this.T -= q / (this.m * this.M.c) * dt; this.age += dt; this.glow = glow(this.T);
    this.trail.push([...this.x]); if (this.trail.length > 64) this.trail.shift();
    return this;
  }
}
export const stepAll = (S, dt, floorY = 0) => { for (const p of S) p.step(dt, floorY); return S; };

/** a burst of n sparks from `at`: speeds in [lo, hi] m/s, directions over a cone (up = 1: straight up only; 0: a whole hemisphere; dir: the cone's axis) */
export function burst({ at, n = 40, speed = [2, 5], up = 0.4, dir = [0, 1, 0], T = 1200, d = [0.3e-3, 1e-3], seed = 1, mat = 'quartz' }) {
  const r = rng(seed), out = [], a = dir.map(v => v / Math.hypot(...dir)), u = Math.abs(a[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const e1 = norm(cross(a, u)), e2 = cross(a, e1);
  for (let i = 0; i < n; i++) { const ct = up + (1 - up) * r(), st = Math.sqrt(1 - ct * ct), ph = r() * 2 * Math.PI, s = speed[0] + (speed[1] - speed[0]) * r();
    const w = [0, 1, 2].map(k => a[k] * ct + (e1[k] * Math.cos(ph) + e2[k] * Math.sin(ph)) * st);
    out.push(new Spark({ x: at, v: w.map(c => c * s), T: T * (0.92 + 0.08 * r()), d: d[0] + (d[1] - d[0]) * r(), mat })); }
  return out;
}
/** aim a throw from p0 to land at p1 after flight time tf, WITH drag: start from the no-drag answer and correct it by trial flights */
export function aimThrow(p0, p1, tf, { d = 6e-3, T = 1200, mat = 'quartz', dt = 1 / 240, tries = 6 } = {}) {
  let v = [0, 1, 2].map(k => (p1[k] - p0[k]) / tf + (k === 1 ? 0.5 * SPARK.g * tf : 0));
  for (let t = 0; t < tries; t++) { const s = new Spark({ x: p0, v, T, d, mat }); for (let i = 0; i < Math.round(tf / dt); i++) s.step(dt, -1e9);
    v = v.map((c, k) => c + (p1[k] - s.x[k]) / tf); }
  return v;
}
function cross(a, b) { return [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]]; }
function norm(a) { const l = Math.hypot(...a); return a.map(v => v / l); }
