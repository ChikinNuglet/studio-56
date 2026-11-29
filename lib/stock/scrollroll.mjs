

// steps; this one is the whole roll, and it really unrolls when it is pushed.
//
// How it works (rolling, no slip, the outer end stuck to the floor where it was laid):
//   radius     R(Lr) = sqrt(r0^2 + t Lr / pi)       (paper of caliper t wound on a rod of radius r0; Lr = paper still on the roll)
//   mass       m = rod + gsm/1000 * w * Lr          (the roll gets lighter as it lays paper down)
//   inertia    I = 1/2 m_rod r0^2 + 1/2 m_paper (R^2 + r0^2)       (a rod, and a thick paper tube)
//   push       a = (F - Crr m g) / (m + I / R^2)    (rolling: the effective mass carries the spin); every metre it rolls lays 1 m of paper
//   the fine print   lines(): where the printed lines lie on the paper laid so far (a line every `lead` metres, in blocks of `para`)
// THE DIAL: the paper, by the shelf's own papers (materials.mjs): 'printer paper' 80 g/m2 0.10 mm .. 'endpaper' 140 g/m2 0.16 mm ..
// 'paperback card' 250 g/m2 0.28 mm. The rod is pine (materials.mjs 'pine', looked up there).
//   const S = scrollRoll({ len: 30, w: 0.9, dial: 'printer paper' }); S.step(dt, pushForceN); S.x (laid, m), S.R (radius), S.v
// Said straight: Crr (rolling resistance of a paper roll on a desk) is NOT sourced: 0.01, a typical hard-wheel-on-hard-floor figure; logged.
export const SCROLL_MARKS = {
  'printer paper': { at: 0, gsm: 80, cal: 0.0001, src: "materials.mjs 'printer paper' (80 g/m2, 0.1 mm)" },
  'endpaper': { at: 0.5, gsm: 140, cal: 0.00016, src: "materials.mjs 'endpaper' (140 g/m2, 0.16 mm)" },
  'paperback card': { at: 1, gsm: 250, cal: 0.00028, src: "materials.mjs 'paperback card' (250 g/m2, 0.28 mm)" },
};
const PINE = 510;   // kg/m3: materials.mjs 'pine' (Engineering ToolBox), the rod
export function scrollRoll({ len = 30, w = 0.9, dial = 'printer paper', r0 = 0.04, overhang = 0.08, Crr = 0.01, g = 9.81, lead = 0.045, para = 9, core = null } = {}) {

  // (paper, carpet) are wound: core = { gsm, layers } of board (greyboard: 1538 g/m2, materials.mjs). Then the roll can be fat and still light
  // enough to push: a solid 0.38 m pine rod would weigh ~480 kg, a two-layer greyboard tube ~15 kg. null = the old solid rod (unchanged).
  const M = typeof dial === 'string' ? SCROLL_MARKS[dial] : lerpMark(dial), t = M.cal, rodL = w + 2 * overhang,
    mRod = core ? core.gsm / 1000 * (core.layers || 1) * 2 * Math.PI * r0 * rodL : PINE * Math.PI * r0 * r0 * rodL, kRod = core ? 1 : 0.5;   // a thin tube: I = m r^2; a solid rod: 1/2 m r^2
  const S = { len, w, r0, t, gsm: M.gsm, mark: M, x: 0, v: 0, angle: 0, done: false, mRod, core,
    get Lr() { return Math.max(0, len - S.x); }, get R() { return Math.sqrt(r0 * r0 + t * S.Lr / Math.PI); },
    get mPaper() { return M.gsm / 1000 * w * S.Lr; }, get m() { return mRod + S.mPaper; },
    get I() { return kRod * mRod * r0 * r0 + 0.5 * S.mPaper * (S.R * S.R + r0 * r0); },
    /** one step: F = push along the roll's way (N, >= 0). Returns the paper laid this step (m). */
    step(dt, F = 0) { if (S.done) return 0; const R = S.R, Meff = S.m + S.I / (R * R), drag = Crr * S.m * g * (S.v > 1e-6 ? 1 : 0);
      let a = (F - drag) / Meff; if (S.v <= 1e-6 && F <= Crr * S.m * g) a = 0; S.v = Math.max(0, S.v + a * dt); const dx = Math.min(S.v * dt, S.Lr);
      S.x += dx; S.angle += dx / R; if (S.Lr <= 1e-6) { S.done = true; S.v = 0; } return dx; },
    /** push it at a walking speed (someone behind it): as much force as it takes to keep up, up to Fmax; returns the force used (N) */
    pushAt(dt, speed, Fmax = 45) { if (S.done) return 0; const R = S.R, Meff = S.m + S.I / (R * R), need = Math.min(Fmax, Math.max(0, (speed - S.v) / dt * Meff + Crr * S.m * g)); S.step(dt, need); return need; },
    /** the printed lines on the paper laid so far: [{ at (m from the start), w (m long) }]: the fine print running out across the floor */
    lines() { const out = []; for (let i = 0, s = 0.12; s < S.x; i++, s += lead) { if (i % (para + 1) === para) continue; out.push({ at: s, w: (i % (para + 1) === para - 1) ? w * 0.55 : w * 0.86 }); } return out; },
  };
  return S;
}
function lerpMark(k) { const m = Object.values(SCROLL_MARKS); k = Math.max(0, Math.min(1, k)); for (let i = 0; i < m.length - 1; i++) if (k <= m[i + 1].at) { const f = (k - m[i].at) / (m[i + 1].at - m[i].at); return { gsm: m[i].gsm + f * (m[i + 1].gsm - m[i].gsm), cal: m[i].cal + f * (m[i + 1].cal - m[i].cal), src: 'between ' + m[i].src + ' and ' + m[i + 1].src }; } return m[m.length - 1]; }
