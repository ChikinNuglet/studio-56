

export const SCROLL_MARKS = {
  'printer paper': { at: 0, gsm: 80, cal: 0.0001, src: "materials.mjs 'printer paper' (80 g/m2, 0.1 mm)" },
  'endpaper': { at: 0.5, gsm: 140, cal: 0.00016, src: "materials.mjs 'endpaper' (140 g/m2, 0.16 mm)" },
  'paperback card': { at: 1, gsm: 250, cal: 0.00028, src: "materials.mjs 'paperback card' (250 g/m2, 0.28 mm)" },
};
const PINE = 510;   // kg/m3: materials.mjs 'pine' (Engineering ToolBox), the rod
export function scrollRoll({ len = 30, w = 0.9, dial = 'printer paper', r0 = 0.04, overhang = 0.08, Crr = 0.01, g = 9.81, lead = 0.045, para = 9, core = null } = {}) {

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
