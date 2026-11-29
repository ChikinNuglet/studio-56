// spectrace.mjs: A SPECTRAL PATH TRACER for stills and film (team Oxbow, Nov 27 2026; home: rust-and-colour; GENERIC, reuse anywhere).

// render, or 3 bands for a side-by-side with the old 3-band look ('bands' mode: the same physics, fewer samples; the camera then reads the
// 3 bands straight as linear sRGB, which is what the page does). No dispersion, so one geometric path serves every wavelength at once
// (no colour noise). Colour exists only at the camera (spectral.mjs camera()).
//
//   const S = scene({ channels: 'spectral' | 'bands' });
//   S.capsules(points, r, mat) / S.plane({ p, n, u, v, hu, hv, mat, holes, matAt(u, v) -> mat | null }) / S.rectLight({ c, u, v, L }) / S.spotLight({ p, dir, lobe, I })
//   S.env = radiance per channel (uniform surroundings).  mat = S.diffuse(R) | S.metal(nk, rough) | S.coated(nk, rough, { nf, alpha, d, top })
//   render(S, cam, { w, h, spp, depth, seed }) -> Float32Array radiance (channels per pixel)
// Physics: GGX microfacets + Smith (Walter et al. 2007), metals with the EXACT conductor Fresnel per wavelength, Lambert diffuse, a clear or
// tinted film over a metal as Weidlich & Wilkie 2007 layers (top Fresnel; Snell-refracted base lobe; Beer absorption on the way down and up;
// RECALLED method; internal re-bounces inside the film left out: said). Next-event estimation to every lamp, multiple importance sampling
// (power heuristic) for area lamps, Russian roulette after 3 bounces. Units: radiance in W m^-2 sr^-1 per 10 nm bin (or per band).
import { WLS, NW, fresnelConductor, fresnelDielectric } from './spectral.mjs';
import { WL as BAND_WL } from './optics.mjs';

const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const add = (a, b) => [a[0] + b[0], a[1] + b[1], a[2] + b[2]], mul = (a, s) => [a[0] * s, a[1] * s, a[2] * s];
const cross = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = a => mul(a, 1 / Math.hypot(a[0], a[1], a[2]));
function rng(seed) { let s = seed >>> 0 || 1; return () => { s ^= s << 13; s >>>= 0; s ^= s >>> 17; s ^= s << 5; s >>>= 0; return s / 4294967296; }; }
function frame(n) { const a = Math.abs(n[0]) > 0.9 ? [0, 1, 0] : [1, 0, 0], t = norm(cross(a, n)), b = cross(n, t); return [t, b, n]; }
const toWorld = ([t, b, n], v) => add(add(mul(t, v[0]), mul(b, v[1])), mul(n, v[2]));
const toLocal = ([t, b, n], v) => [dot(v, t), dot(v, b), dot(v, n)];

// ---------- microfacets ----------
const ggxD = (cosH, a2) => { const d = cosH * cosH * (a2 - 1) + 1; return a2 / (Math.PI * d * d); };
const G1 = (c, a2) => 2 * c / (c + Math.sqrt(a2 + (1 - a2) * c * c));
function sampleGGX(a2, u1, u2) { const ct = Math.sqrt((1 - u1) / (1 + (a2 - 1) * u1)), st = Math.sqrt(1 - ct * ct), ph = 2 * Math.PI * u2; return [st * Math.cos(ph), st * Math.sin(ph), ct]; }
const reflectL = (v, h) => { const d = 2 * dot(v, h); return [d * h[0] - v[0], d * h[1] - v[1], d * h[2] - v[2]]; };
/** refract a LOCAL direction (z up) from index n1 into n2 through a flat interface; null on total internal reflection */
function refractZ(v, n1, n2) { const eta = n1 / n2, c = v[2], s2 = eta * eta * (1 - c * c); if (s2 >= 1) return null; const ct = Math.sqrt(1 - s2);
  return [-eta * v[0], -eta * v[1], -ct * Math.sign(c)]; }   // v points away from the surface; result points INTO the far side

export function scene({ channels = 'spectral' } = {}) {
  const nc = channels === 'spectral' ? NW : 3, wl = channels === 'spectral' ? WLS : BAND_WL;
  const S = { nc, wl, channels, prims: [], lights: [], env: new Float64Array(nc) };
  S.diffuse = R => ({ kind: 'diffuse', R: Float64Array.from(R) });
  /** nk: array of {n,k} per channel; rough = perceptual roughness (alpha = rough^2) */
  S.metal = (nk, rough) => ({ kind: 'metal', nk, a2: rough ** 4 });
  /** a film (index nf, absorption alpha per um per channel, thickness d um, top roughness) over a metal */
  S.coated = (nk, rough, { nf = 1.65, alpha = new Float64Array(nc), d = 30, top = 0.08 } = {}) => ({ kind: 'coated', nk, a2: rough ** 4, nf, alpha: Float64Array.from(alpha), d, a2t: top ** 4 });
  S.capsules = (pts, r, mat) => { const n = pts.length / 3 - 1, segs = []; for (let i = 0; i < n; i++) segs.push(i);
    const P = i => [pts[3 * i], pts[3 * i + 1], pts[3 * i + 2]]; S.prims.push({ type: 'caps', P, r, mat, bvh: buildBVH(segs, i => box(P(i), P(i + 1), r)) }); };
  S.plane = o => S.prims.push({ type: 'plane', ...o, n: norm(o.n), u: norm(o.u), v: norm(o.v) });
  /** one-sided Lambertian rectangle lamp: centre c, half-edge vectors u, v (normal = u x v), radiance L per channel */
  S.rectLight = ({ c, u, v, L }) => { const n = norm(cross(u, v)), A = 4 * Math.hypot(...cross(u, v)); S.lights.push({ type: 'rect', c, u, v, n, A, L: Float64Array.from(L) }); };
  /** a point lamp with a cos^lobe beam: on-axis intensity I per channel (W/sr per bin) */
  S.spotLight = ({ p, dir, lobe, I }) => S.lights.push({ type: 'spot', p, dir: norm(dir), lobe, I: Float64Array.from(I) });
  return S;
}

// ---------- geometry ----------
function box(a, b, r) { return [Math.min(a[0], b[0]) - r, Math.min(a[1], b[1]) - r, Math.min(a[2], b[2]) - r, Math.max(a[0], b[0]) + r, Math.max(a[1], b[1]) + r, Math.max(a[2], b[2]) + r]; }
function buildBVH(items, bb) {
  const boxes = new Map(items.map(i => [i, bb(i)]));
  const mk = list => { const b = [1e9, 1e9, 1e9, -1e9, -1e9, -1e9]; for (const i of list) { const q = boxes.get(i); for (let j = 0; j < 3; j++) { b[j] = Math.min(b[j], q[j]); b[j + 3] = Math.max(b[j + 3], q[j + 3]); } }
    if (list.length <= 4) return { b, leaf: list }; const ax = [0, 1, 2].sort((x, y) => (b[y + 3] - b[y]) - (b[x + 3] - b[x]))[0];
    const s = list.slice().sort((x, y) => boxes.get(x)[ax] + boxes.get(x)[ax + 3] - boxes.get(y)[ax] - boxes.get(y)[ax + 3]), m = s.length >> 1;
    return { b, l: mk(s.slice(0, m)), r: mk(s.slice(m)) }; };
  return mk(items);
}
function hitBox(b, o, id, tmax) { let t0 = 1e-7, t1 = tmax; for (let j = 0; j < 3; j++) { let a = (b[j] - o[j]) * id[j], c = (b[j + 3] - o[j]) * id[j]; if (a > c) [a, c] = [c, a]; t0 = Math.max(t0, a); t1 = Math.min(t1, c); if (t0 > t1) return false; } return true; }
/** ray vs capsule (segment a-b, radius r): iq's closed form. Returns t or -1 */
function hitCapsule(o, d, a, b, r) {
  const ba = sub(b, a), oa = sub(o, a), baba = dot(ba, ba), bard = dot(ba, d), baoa = dot(ba, oa), rdoa = dot(d, oa), oaoa = dot(oa, oa);
  const A = baba - bard * bard, B = baba * rdoa - baoa * bard, C = baba * oaoa - baoa * baoa - r * r * baba, h = B * B - A * C;
  if (h >= 0) { const t = (-B - Math.sqrt(h)) / A, y = baoa + t * bard; if (y > 0 && y < baba && t > 1e-6) return t;
    const oc = y <= 0 ? oa : sub(o, b), b2 = dot(d, oc), c2 = dot(oc, oc) - r * r, h2 = b2 * b2 - c2; if (h2 > 0) { const t2 = -b2 - Math.sqrt(h2); if (t2 > 1e-6) return t2; } }
  return -1;
}
function intersect(S, o, d, tmax = 1e9) {
  let best = { t: tmax }; const id = d.map(v => 1 / (Math.abs(v) < 1e-12 ? 1e-12 : v));
  for (const p of S.prims) {
    if (p.type === 'plane') { const dn = dot(d, p.n); if (Math.abs(dn) < 1e-9) continue; const t = dot(sub(p.p, o), p.n) / dn; if (t < 1e-6 || t >= best.t) continue;
      const x = add(o, mul(d, t)), q = sub(x, p.p), su = dot(q, p.u), sv = dot(q, p.v); if (Math.abs(su) > p.hu || Math.abs(sv) > p.hv) continue;
      if (p.holes) { const { pitch, r, off = [0, 0] } = p.holes, fu = su - off[0] - pitch * Math.round((su - off[0]) / pitch), fv = sv - off[1] - pitch * Math.round((sv - off[1]) / pitch); if (fu * fu + fv * fv < r * r) continue; }
      let mat = p.mat; if (p.matAt) { mat = p.matAt(su, sv); if (!mat) continue; }   // matAt(u, v): a material per point (a map), or null = no surface here
      best = { t, x, n: p.n, mat }; }
    else if (p.type === 'caps') { const st = [p.bvh]; while (st.length) { const nd = st.pop(); if (!hitBox(nd.b, o, id, best.t)) continue;
        if (nd.leaf) { for (const i of nd.leaf) { const a = p.P(i), b = p.P(i + 1), t = hitCapsule(o, d, a, b, p.r); if (t > 0 && t < best.t) {
          const x = add(o, mul(d, t)), ba = sub(b, a), h = Math.max(0, Math.min(1, dot(sub(x, a), ba) / dot(ba, ba))); best = { t, x, n: norm(sub(x, add(a, mul(ba, h)))), mat: p.mat }; } } }
        else st.push(nd.l, nd.r); } }
  }
  for (const L of S.lights) if (L.type === 'rect') { const dn = dot(d, L.n); if (dn >= 0) continue; const t = dot(sub(L.c, o), L.n) / dn; if (t < 1e-6 || t >= best.t) continue;
    const q = sub(add(o, mul(d, t)), L.c), su = dot(q, L.u) / dot(L.u, L.u), sv = dot(q, L.v) / dot(L.v, L.v); if (Math.abs(su) <= 1 && Math.abs(sv) <= 1) best = { t, light: L, cosL: -dn }; }
  return best.t < tmax ? best : null;
}

// ---------- materials: eval (f x cos), sample, pdf; wo, wi LOCAL (z = normal) ----------
function evalMat(S, m, wo, wi, out) {
  const nc = S.nc; out.fill(0); if (wi[2] <= 0 || wo[2] <= 0) return 0;
  if (m.kind === 'diffuse') { for (let c = 0; c < nc; c++) out[c] = m.R[c] / Math.PI * wi[2]; return wi[2] / Math.PI; }
  if (m.kind === 'metal') { const h = norm(add(wo, wi)), voh = dot(wo, h), D = ggxD(h[2], m.a2), G = G1(wo[2], m.a2) * G1(wi[2], m.a2), k = D * G / (4 * wo[2]);
    for (let c = 0; c < nc; c++) out[c] = fresnelConductor(m.nk[c].n, m.nk[c].k, voh) * k; return D * h[2] / (4 * voh); }
  // coated
  const h = norm(add(wo, wi)), voh = dot(wo, h), Ft = fresnelDielectric(1, m.nf, voh), Dt = ggxD(h[2], m.a2t), top = Ft * Dt * G1(wo[2], m.a2t) * G1(wi[2], m.a2t) / (4 * wo[2]);
  const pTop = fresnelDielectric(1, m.nf, wo[2]), pdfTop = Dt * h[2] / (4 * voh);
  const to = refractZ(wo, 1, m.nf), ti = refractZ(wi, 1, m.nf); let pdfBase = 0;
  for (let c = 0; c < nc; c++) out[c] = top;
  if (to && ti) { const uo = [-to[0], -to[1], -to[2]], ui = [-ti[0], -ti[1], -ti[2]];    // directions inside the film, pointing up (away from the metal)
    const hb = norm(add(uo, ui)), vb = dot(uo, hb), Db = ggxD(hb[2], m.a2), Gb = G1(uo[2], m.a2) * G1(ui[2], m.a2), T = (1 - fresnelDielectric(1, m.nf, wo[2])) * (1 - fresnelDielectric(1, m.nf, wi[2]));
    const jac = wi[2] / (m.nf * m.nf * ui[2]);                                          // d omega_inside / d omega_outside
    const kb = T * Db * Gb / (4 * uo[2] * ui[2]) * ui[2] * jac;                         // base lobe x cos inside, carried to the outside solid angle
    for (let c = 0; c < nc; c++) out[c] += kb * fresnelConductor(m.nk[c].n, m.nk[c].k, vb, m.nf) * Math.exp(-m.alpha[c] * m.d * (1 / uo[2] + 1 / ui[2]));
    pdfBase = Db * hb[2] / (4 * vb) * jac; }
  return pTop * pdfTop + (1 - pTop) * pdfBase;
}
function sampleDir(S, m, wo, r) {
  if (m.kind === 'diffuse') { const u = r(), ph = 2 * Math.PI * r(), s = Math.sqrt(u); return [s * Math.cos(ph), s * Math.sin(ph), Math.sqrt(1 - u)]; }
  if (m.kind === 'metal') return reflectL(wo, sampleGGX(m.a2, r(), r()));
  const pTop = fresnelDielectric(1, m.nf, wo[2]);
  if (r() < pTop) return reflectL(wo, sampleGGX(m.a2t, r(), r()));
  const to = refractZ(wo, 1, m.nf); if (!to) return null; const uo = [-to[0], -to[1], -to[2]], ui = reflectL(uo, sampleGGX(m.a2, r(), r())); if (ui[2] <= 0) return null;
  const out = refractZ(ui, m.nf, 1); return out ? [-out[0], -out[1], -out[2]] : null;   // leaves the top, pointing up (away)
}

/** camera: { pos, look (point), up, fovY degrees } */
export function render(S, cam, { w = 200, h = 200, spp = 16, depth = 5, seed = 1, log = null, once = null } = {}) {   // once: a material whose SECOND hit on a path counts as black (to measure its self-reflection)
  const nc = S.nc, img = new Float32Array(w * h * nc), fwd = norm(sub(cam.look, cam.pos)), rt = norm(cross(fwd, cam.up || [0, 1, 0])), up = cross(rt, fwd), th = Math.tan(cam.fovY * Math.PI / 360);
  const f = new Float64Array(nc), T = new Float64Array(nc), Lp = new Float64Array(nc); const t0 = Date.now();
  for (let py = 0; py < h; py++) { const r = rng(seed * 7919 + py * 104729 + 1);
    for (let px = 0; px < w; px++) { Lp.fill(0);
      for (let s = 0; s < spp; s++) {
        const sx = (2 * (px + r()) / w - 1) * th * w / h, sy = (1 - 2 * (py + r()) / h) * th;
        let o = cam.pos, d = norm(add(add(fwd, mul(rt, sx)), mul(up, sy))); T.fill(1); let prevPdf = 0, specularPrev = true, seen = false;
        for (let b = 0; b < depth; b++) {
          const hit = intersect(S, o, d);
          if (!hit) { for (let c = 0; c < nc; c++) Lp[c] += T[c] * S.env[c]; break; }
          if (hit.light) { const L = hit.light, d2 = hit.t * hit.t, pl = d2 / (L.A * hit.cosL), wgt = specularPrev ? 1 : prevPdf * prevPdf / (prevPdf * prevPdf + pl * pl);
            for (let c = 0; c < nc; c++) Lp[c] += T[c] * L.L[c] * wgt; break; }
          if (once && hit.mat === once) { if (seen) break; seen = true; }
          let n = hit.n; if (dot(n, d) > 0) n = mul(n, -1); const F = frame(n), wo = toLocal(F, mul(d, -1)), x = add(hit.x, mul(n, 1e-5));
          // next-event estimation: every lamp
          for (const L of S.lights) {
            let lp, wi, dist, Le, pl = 0;
            if (L.type === 'rect') { const a = 2 * r() - 1, bb = 2 * r() - 1; lp = add(L.c, add(mul(L.u, a), mul(L.v, bb))); const v = sub(lp, x); dist = Math.hypot(...v); wi = mul(v, 1 / dist);
              const cl = -dot(wi, L.n); if (cl <= 0) continue; pl = dist * dist / (L.A * cl); Le = L.L; }
            else { const v = sub(L.p, x); dist = Math.hypot(...v); wi = mul(v, 1 / dist); const ca = -dot(wi, L.dir); if (ca <= 0) continue; Le = L.I.map(I => I * ca ** L.lobe / (dist * dist)); }
            const wiL = toLocal(F, wi); if (wiL[2] <= 0) continue; const pb = evalMat(S, hit.mat, wo, wiL, f); if (f.every(v => v === 0)) continue;
            if (intersect(S, x, wi, dist - 1e-4)) continue;
            const wgt = L.type === 'rect' ? 1 / pl * (pl * pl / (pl * pl + pb * pb)) : 1;
            for (let c = 0; c < nc; c++) Lp[c] += T[c] * f[c] * Le[c] * wgt;
          }
          // continue the path
          const wiL = sampleDir(S, hit.mat, wo, r); if (!wiL || wiL[2] <= 0) break;
          const pdf = evalMat(S, hit.mat, wo, wiL, f); if (!(pdf > 1e-9)) break;
          for (let c = 0; c < nc; c++) T[c] *= f[c] / pdf; prevPdf = pdf; specularPrev = false;
          if (b >= 3) { const q = Math.min(0.95, Math.max(...T)); if (r() > q) break; for (let c = 0; c < nc; c++) T[c] /= q; }
          o = x; d = toWorld(F, wiL);
        }
      }
      for (let c = 0; c < nc; c++) img[(py * w + px) * nc + c] = Lp[c] / spp;
    }
    if (log && py % 20 === 0) log(`row ${py}/${h}  ${((Date.now() - t0) / 1000).toFixed(0)} s`);
  }
  return img;
}
