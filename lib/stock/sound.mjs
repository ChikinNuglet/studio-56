

// library, no synth preset: physics -> air PRESSURE (pascals) at a listener -> a sample buffer the browser plays (Web Audio), or node writes
// to a WAV for checking. Self-contained (no imports) so any page can copy it unchanged into its lib/.
//
// THE THREE KINDS OF SOURCE (every later sound is one of these, or a sum):
//  (a) MODAL bodies: a struck solid rings in its own modes. You give the modes (frequency, how much the strike point moves in each, how much
//      the surface moves); strike() works out the contact (Hertz: a steel ball on brass touches for ~50 us, which is WHY a hard striker brings
//      out the high partials and a soft one doesn't), each mode's start velocity, how loud it radiates (the radiation efficiency of a sphere's
//      n-th order mode, Morse & Ingard) and how fast it dies (material loss factor + the energy it radiates). Bar/tube/plate formulas here;
//      any solid of revolution: axisym.mjs (finite elements).
//  (b) IMPULSIVE events: something changes the air's volume suddenly: a spark heats a thin channel of air (thermoacoustic: dV = (g-1) Q / (g p0)),
//      a glass tube at 1.3 kPa breaks and the room's air rushes in (a volume SINK, by isentropic orifice flow through the opening crack), a
//      bubble pulses. A small source of volume Vs(t) gives p(r, t) = rho0 Vs''(t - r/c) / (4 pi r) (a monopole; Kinsler & Frey, RECALLED).
//      kinneyGraham() is the blast cross-check for strong ones.
//  (c) STEADY sources driven by a physical signal: mainsHum() (magnetostriction: a core's length changes with B^2, so 60 Hz mains hums at 120 Hz
//      + harmonics), aeolian() (wind past a wire sheds vortices at f = 0.2 U / d), flowNoise() (turbulence, Lighthill's U^8), bubble() (Minnaert).
// Everything travels to the listener through AIR: 1/r spreading, delay r/c, ISO 9613-1 absorption (highs die first with distance).
//
//   import * as S from '../stock/sound.mjs';
//   const air = S.air({ T: 20, RH: 50 });
//   const buf = S.buffer(2.0);                                         // 2 s at 48 kHz, in pascals
//   S.addMonopole(buf, { t: 0.1, r: 2.2, air, Vs: S.volumeStep(S.heatToVolume(3e-4, air), 4e-6) });   // a 0.3 mJ spark, 2.2 m away
//   S.strike(buf, body, { t: 0.5, r: 1.25, air, striker: S.STRIKERS.steelBall(0.008), v0: 1.2, at: 'lip' });
//   const pcm = S.toSpeaker(buf);  S.wav(pcm) (node) | out.play(pcm) (browser)
//

//   LAVA LAMP hum:   mainsHum({ line: 60, kind: 'filament' }) (a lamp's filament in AC: force ~ I^2 -> 120 Hz) or the dimmer's core, mainsHum({ coreL ... })

//   MOOR wind:       aeolian({ U, d, L }) per grass stem / wire / fence rail + flowNoise({ U, D }) for gusts round the tor; U from wind.mjs
//   CYCLOTRON buzz:  mainsHum({ line: 60, ... }) for its magnet supply's transformer; the RF (MHz) is far above hearing: say so, don't fake it
// NUMBERS: each labelled SOURCED (looked up, cited) / RECALLED (from textbooks, not looked up this session) / GUESS / FITTED / OURS.

export const SR = 48000;   // OURS: the browser's usual rate

// ---------------- the air ----------------
/** air at temperature T (C), relative humidity RH (%), pressure p (Pa). rho = p / (287.05 T) (ideal gas, SOURCED constant);
 *  c = 331.3 sqrt(1 + T/273.15) m/s (RECALLED, the dry-air formula; humidity adds < 0.3 %); gamma 1.400 (diatomic, RECALLED) */
export function air({ T = 20, RH = 50, p = 101325 } = {}) {
  const TK = T + 273.15, rho = p / (287.05 * TK), c = 331.3 * Math.sqrt(1 + T / 273.15), gamma = 1.4;
  // ISO 9613-1:1993 pure-tone absorption (RECALLED formula; check value printed by control/sound-test.mjs vs the ISO table)
  const pr = 101325, T0 = 293.15, T01 = 273.16, pa = p / pr, tt = TK / T0;
  const psat = Math.pow(10, -6.8346 * Math.pow(T01 / TK, 1.261) + 4.6151), h = RH * psat / pa;   // molar water vapour, %
  const frO = pa * (24 + 4.04e4 * h * (0.02 + h) / (0.391 + h)), frN = pa / Math.sqrt(tt) * (9 + 280 * h * Math.exp(-4.170 * (Math.pow(tt, -1 / 3) - 1)));
  const alphaDB = f => 8.686 * f * f * (1.84e-11 / pa * Math.sqrt(tt) + Math.pow(tt, -2.5) * (0.01275 * Math.exp(-2239.1 / TK) / (frO + f * f / frO) + 0.1068 * Math.exp(-3352 / TK) / (frN + f * f / frN)));
  return { T, RH, p, TK, rho, c, gamma, z: rho * c, alphaDB, alphaNp: f => alphaDB(f) / 8.686 };
}
export const AIR = air();

// ---------------- buffers ----------------
export const buffer = (seconds, sr = SR) => Object.assign(new Float64Array(Math.ceil(seconds * sr)), { sr });
/** pascals -> speaker samples: ONE calibration (fullScalePa = the pressure that is a full-scale sample; OURS: 2 Pa = 100 dB peak) + a soft
 *  limiter above 0.7 (OURS: a spark at arm's length is louder than a laptop can play: we squash the top, never the rest). Returns Float32Array. */
export function toSpeaker(buf, { fullScalePa = 2, knee = 0.7 } = {}) { const o = new Float32Array(buf.length);
  for (let i = 0; i < buf.length; i++) { const x = buf[i] / fullScalePa, a = Math.abs(x); o[i] = a <= knee ? x : Math.sign(x) * (knee + (1 - knee) * Math.tanh((a - knee) / (1 - knee))); } return o; }
export const peakPa = buf => buf.reduce((m, v) => Math.max(m, Math.abs(v)), 0);
export const dB = pa => 20 * Math.log10(Math.max(1e-12, pa) / 20e-6);   // re 20 uPa

// ---------------- FFT (radix 2, in place) ----------------
export function fft(re, im, inv = false) { const n = re.length;
  for (let i = 1, j = 0; i < n; i++) { let b = n >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) { [re[i], re[j]] = [re[j], re[i]]; [im[i], im[j]] = [im[j], im[i]]; } }
  for (let len = 2; len <= n; len <<= 1) { const a = (inv ? 2 : -2) * Math.PI / len, wr = Math.cos(a), wi = Math.sin(a);
    for (let i = 0; i < n; i += len) { let cr = 1, ci = 0; for (let k = 0; k < len / 2; k++) { const p = i + k, q = p + len / 2, tr = re[q] * cr - im[q] * ci, ti = re[q] * ci + im[q] * cr;
        re[q] = re[p] - tr; im[q] = im[p] - ti; re[p] += tr; im[p] += ti; const t = cr * wr - ci * wi; ci = cr * wi + ci * wr; cr = t; } } }
  if (inv) for (let i = 0; i < n; i++) { re[i] /= n; im[i] /= n; } }
const pow2 = n => 1 << Math.ceil(Math.log2(Math.max(2, n)));
/** magnitude spectrum of buf[from .. from+N) with a Hann window: { f: Hz per bin, mag: Float64Array (N/2) in Pa (peak-amplitude scale) } */
export function spectrum(buf, { from = 0, N = 16384, sr = buf.sr || SR } = {}) { const re = new Float64Array(N), im = new Float64Array(N);
  for (let i = 0; i < N; i++) { const w = 0.5 - 0.5 * Math.cos(2 * Math.PI * i / (N - 1)); re[i] = (buf[from + i] || 0) * w; } fft(re, im);
  const mag = new Float64Array(N / 2); for (let i = 0; i < N / 2; i++) mag[i] = 4 * Math.hypot(re[i], im[i]) / N; return { df: sr / N, mag }; }

// ---------------- (b) IMPULSIVE: monopole volume sources ----------------
/** thermoacoustics: heat Q (J) released fast in a small volume of air expands it by dV = (gamma - 1) Q / (gamma p0) (RECALLED, ideal gas at ~const p) */
export const heatToVolume = (Q, a = AIR) => (a.gamma - 1) * Q / (a.gamma * a.p);
/** blast length R0 = (E / p0)^(1/3): the size of a point energy release; R0 / c is its own time scale (Sachs scaling, RECALLED) */
export const blastLength = (E, a = AIR) => Math.cbrt(E / a.p);
/** a step in source volume dV, smoothed over tau (erf): returns { hiSr, Vs: Float64Array } at a rate high enough for tau */
export function volumeStep(dV, tau, { hiSr = 8 * SR } = {}) { const n = Math.max(64, Math.ceil(12 * tau * hiSr) + 64), Vs = new Float64Array(n), t0 = n / 2 / hiSr;
  for (let i = 0; i < n; i++) Vs[i] = dV * 0.5 * (1 + erf((i / hiSr - t0) / Math.max(tau, 0.5 / hiSr))); return { hiSr, Vs, lead: t0 }; }
/** a monopole: adds p(r,t) = rho0 Vs''(t - r/c) / (4 pi r) into buf (Pa), air absorption over r, band-limited to the buffer's Nyquist.
 *  src = { hiSr, Vs, lead } (lead: seconds into Vs that count as the event time t). baffle: 2 for a source on a hard wall/floor (image), else 1 */
export function addMonopole(buf, { t, r = 1, air: a = AIR, src, Vs, baffle = 1, gain = 1 }) {
  src = src || Vs; const sr = buf.sr || SR, hi = src.hiSr, os = Math.max(1, Math.round(hi / sr)), V = src.Vs, tArr = t + r / a.c - (src.lead || 0);
  // volume flow q = Vs' (returns to zero at the ends, so the FFT's wrap is harmless)
  const pad = 512 * os, N = pow2(V.length + 2 * pad), re = new Float64Array(N), im = new Float64Array(N);
  const n0 = Math.floor(tArr * sr) - pad / os, off = Math.round((tArr - n0 / sr) * hi);
  for (let i = 1; i < V.length; i++) { const k = off + i; if (k >= 0 && k < N) re[k] = (V[i] - V[i - 1]) * hi; }
  fft(re, im); const fNy = sr / 2;
  for (let k = 0; k < N; k++) { const kk = k <= N / 2 ? k : k - N, f = Math.abs(kk) * hi / N, w = 2 * Math.PI * kk * hi / N;
    const lp = f < 0.42 * fNy ? 1 : f > 0.48 * fNy ? 0 : 0.5 + 0.5 * Math.cos(Math.PI * (f - 0.42 * fNy) / (0.06 * fNy));
    const g = gain * baffle * a.rho / (4 * Math.PI * r) * Math.exp(-a.alphaNp(f) * r) * lp;   // x i w (d/dt)
    const x = re[k], y = im[k]; re[k] = -w * y * g; im[k] = w * x * g; }
  fft(re, im, true);
  for (let j = 0; j * os < N; j++) { const n = n0 + j; if (n >= 0 && n < buf.length) buf[n] += re[j * os]; }
  return buf;
}
/** a volume history from a FLOW history: q(t) samples (m3/s) at hiSr -> Vs */
export const flowToVolume = (q, hiSr) => { const Vs = new Float64Array(q.length + 1); for (let i = 0; i < q.length; i++) Vs[i + 1] = Vs[i] + q[i] / hiSr; return { hiSr, Vs, lead: 0 }; };
/** the room's air rushing into a broken low-pressure vessel (a neon tube at ~1.3 kPa): isentropic orifice flow (RECALLED: choked while
 *  p_in/p0 < 0.528, mdot = Cd A p0 sqrt(g/(R T)) (2/(g+1))^((g+1)/(2(g-1))), else the subsonic formula) through an opening that grows as the
 *  pieces fly apart (A = perimeter x v_sep x t). Returns the OUTSIDE volume sink (Vs < 0) as a source for addMonopole. */
export function implosion({ V, pIn = 1330, perim, vSep = 1, Cd = 0.6, air: a = AIR, hiSr = 4 * SR, maxT = 0.05 }) {
  const g = a.gamma, R = 287.05, T = a.TK, crit = Math.pow(2 / (g + 1), g / (g - 1)), q = [], dt = 1 / hiSr; let m = pIn * V / (R * T), t = 0;
  while (t < maxT) { const p = m * R * T / V, A = perim * vSep * t, pr = p / a.p; if (pr > 0.999) break;
    const md = pr <= crit ? Cd * A * a.p * Math.sqrt(g / (R * T)) * Math.pow(2 / (g + 1), (g + 1) / (2 * (g - 1)))
      : Cd * A * a.p * Math.sqrt(2 * g / ((g - 1) * R * T) * (Math.pow(pr, 2 / g) - Math.pow(pr, (g + 1) / g)));
    m += md * dt; q.push(-md / a.rho); t += dt; }   // isothermal inside (small vessel, slow fill: a call, said)
  q.push(0); const src = flowToVolume(q, hiSr); src.fillTime = t; return src;
}
/** Kinney & Graham (1985) free-air blast overpressure (RECALLED formula; TNT 4.184 MJ/kg) -> peak Pa at r for energy E (J). A cross-check
 *  for strong point releases; far out it falls as 1/r like the linear monopole. */
export function kinneyGraham(E, r, a = AIR) { const W = E / 4.184e6, Z = r / Math.cbrt(W);
  return a.p * 808 * (1 + (Z / 4.5) ** 2) / (Math.sqrt(1 + (Z / 0.048) ** 2) * Math.sqrt(1 + (Z / 0.32) ** 2) * Math.sqrt(1 + (Z / 1.35) ** 2)); }

// ---------------- (a) MODAL bodies ----------------
/** spherical Hankel h_n^(1)(x) as [re, im] (closed form, RECALLED) */
function hankel(n, x) { let re = 0, im = 0; const fact = k => { let f = 1; for (let i = 2; i <= k; i++) f *= i; return f; };
  for (let k = 0; k <= n; k++) { const c = fact(n + k) / (fact(k) * fact(n - k)) / Math.pow(2 * x, k), ph = k * Math.PI / 2; re += c * Math.cos(ph); im += c * Math.sin(ph); }
  // times (-i)^(n+1) e^{ix} / x
  const ph2 = x - (n + 1) * Math.PI / 2, cr = Math.cos(ph2) / x, ci = Math.sin(ph2) / x; return [re * cr - im * ci, re * ci + im * cr]; }
/** radiation efficiency of the n-th order mode of a sphere of radius a at wavenumber k: Re( i h_n(ka) / h_n'(ka) ) (Morse & Ingard, RECALLED).
 *  n = 0 breathing (ka^2 / (1 + ka^2)), n = 1 rocking/dipole, n = 2 the bell's hum family ... -> 1 when ka >> n. */
export function sphereSigma(n, ka) { const h = hankel(n, ka), hm = n > 0 ? hankel(n - 1, ka) : null, h1 = hankel(n + 1, ka);
  const d = n > 0 ? [hm[0] - (n + 1) / ka * h[0], hm[1] - (n + 1) / ka * h[1]] : [-h1[0], -h1[1]];   // h_n' = h_{n-1} - (n+1)/x h_n ; h_0' = -h_1
  const den = d[0] * d[0] + d[1] * d[1], qr = (h[0] * d[0] + h[1] * d[1]) / den, qi = (h[1] * d[0] - h[0] * d[1]) / den; return Math.max(0, -qi); }   // Re(i q) = -Im q
/** Hertz contact of a sphere (radius R, mass m, E, nu) on a big flat body (E2, nu2) at speed v: duration tau = 2.87 (m^2 / (R E*^2 v))^(1/5)
 *  (Johnson, Contact Mechanics 1985, RECALLED); impulse J = (1 + e) m v (e = coefficient of restitution, GUESS per pair) */
export function hertz({ R, m, E, nu }, { E: E2, nu: nu2 }, v, e = 0.8) { const Es = 1 / ((1 - nu * nu) / E + (1 - nu2 * nu2) / E2);
  return { tau: 2.87 * Math.pow(m * m / (R * Es * Es * v), 0.2), J: (1 + e) * m * v, Estar: Es }; }
/** |spectrum| of a half-sine force of duration tau, normalised to 1 at 0 Hz (quadrature) */
export function halfSine(w, tau) { let re = 0, im = 0; const N = 64; for (let i = 0; i < N; i++) { const t = (i + 0.5) / N * tau, f = Math.sin(Math.PI * t / tau); re += f * Math.cos(w * t); im -= f * Math.sin(w * t); }
  return Math.hypot(re, im) / (N * 2 / Math.PI); }
/** strikers (OURS sizes; materials: steel E 200 GPa (materials.mjs), nu 0.29 (Engineering ToolBox, SOURCED), rho 7850) */
export const STRIKERS = {
  steelBall: (R = 0.008) => ({ name: `steel ball ${(2 * R * 1000).toFixed(0)} mm`, R, m: 7850 * 4 / 3 * Math.PI * R ** 3, E: 200e9, nu: 0.29 }),
  glassOnConcrete: (R = 0.006, m = 0.004) => ({ name: 'glass', R, m, E: 72e9, nu: 0.22 }),
};
/** strike a modal body. body = { E, nu, modes: [{ f, phi (mass-normalised normal motion at the strike point, 1/sqrt(kg)), w2 (surface mean
 *  square normal motion of the mass-normalised mode, 1/kg), n (multipole order for radiation), eta (material loss factor) }], S (radiating
 *  area, m2), a (radius of the equivalent sphere, m) }. Adds the ringing at the listener into buf; returns the per-mode table. */
export function strike(buf, body, { t = 0, r = 1, air: a = AIR, striker, v0 = 1, e = 0.8, fMax, maxT = 8, gain = 1 }) {
  const H = hertz(striker, body, v0, e), qd = body.modes.map(m => m.phi * H.J * halfSine(2 * Math.PI * m.f, H.tau));   // modal velocity jumps (sqrt(kg) m/s)
  return { contact: H, rows: ringModes(buf, body, { t, r, air: a, qd, ramp: H.tau, fMax, maxT, gain }) };
}
/** ring a modal body from given modal velocities qd[k] (sqrt(kg) m/s): radiated by each mode's sphere-equivalent efficiency, decaying by
 *  material + radiation loss. Used by strike(), and directly when energy is RELEASED into the modes (a crack lets a bent tube spring back). */
export function ringModes(buf, body, { t = 0, r = 1, air: a = AIR, qd, ramp = 1e-5, fMax = 0.45 * (buf.sr || SR), maxT = 8, gain = 1 }) {
  const sr = buf.sr || SR, tArr = t + r / a.c, rows = [];
  body.modes.forEach((m, i) => { const w = 2 * Math.PI * m.f, k = w / a.c, sig = sphereSigma(m.n ?? 2, k * body.a), q = qd[i] || 0;
    const etaRad = a.z * sig * body.S * m.w2 / w, eta = m.eta + etaRad, dec = Math.PI * m.f * eta;   // amplitude decay rate 1/s
    const pAmp = gain * a.z * Math.abs(q) * Math.sqrt(sig * body.S * m.w2 / (4 * Math.PI)) / r * Math.exp(-a.alphaNp(m.f) * r);
    rows.push({ f: m.f, name: m.name, sigma: sig, etaMat: m.eta, etaRad, T60: 6.91 / dec, pAmp, qd: q });
    if (m.f > fMax || pAmp <= 0) return;
    const n0 = Math.max(0, Math.floor(tArr * sr)), T = Math.min(maxT, 9.2 / dec), n1 = Math.min(buf.length, n0 + Math.ceil(T * sr)), rs = Math.max(1, ramp * sr), sg = Math.sign(q) || 1;
    for (let n = n0; n < n1; n++) { const tt = (n - tArr * sr) / sr; if (tt < 0) continue; buf[n] += sg * pAmp * Math.exp(-dec * tt) * Math.min(1, (n - n0 + 1) / rs) * Math.sin(w * tt); } });
  return rows;
}
/** free-free bar / tube bending modes (Euler-Bernoulli, beta_n L = 4.730, 7.853, 10.996, 14.137 (RECALLED, standard)); mass-normalised end value
 *  phi(end) = 2 / sqrt(m) (RECALLED: free-free modes normalised to L have |phi(end)| = 2) */
export function barModes({ L, E, rho, A, I, eta, count = 4 }) { const m = rho * A * L, BL = [4.730, 7.853, 10.996, 14.137, 17.279];
  return BL.slice(0, count).map(b => ({ f: b * b / (2 * Math.PI * L * L) * Math.sqrt(E * I / (rho * A)), phi: 2 / Math.sqrt(m), w2: 1 / (2 * m), n: 1, eta })); }
export const tubeSection = (Ro, Ri) => ({ A: Math.PI * (Ro * Ro - Ri * Ri), I: Math.PI * (Ro ** 4 - Ri ** 4) / 4 });

// ---------------- (c) STEADY sources ----------------
/** MAINS HUM by magnetostriction: B(t) = Bpk sin(w t) (a core's flux follows the applied voltage); the core's strain lambda(B) is even in B:
 *  lambda = lpp [ (1 - a4 - a6) b^2 + a4 b^4 + a6 b^6 ], b = B / Bpk, so it repeats twice per mains cycle: 120 Hz from 60 Hz + harmonics.
 *  The case radiates the core's ACCELERATION (a compact source: p ~ d2(lambda)/dt2), so the harmonics are weighted by f^2.
 *  lpp: peak-to-peak strain at Bpk (RECALLED: ~1-5 um/m for non-oriented silicon steel near 1.5 T); a4, a6: GUESS (the curve's shape; real
 *  hum also rattles loose laminations: not modelled). LEVEL: dBA1m, anchored to a standard instead of guessed through the case's radiation
 *  (RECALLED: NEMA ST 20 allows ~40 dB for 0-9 kVA dry transformers; an asphalt-potted neon transformer is quieter, OURS 32 dB at 1 m).
 *  Returns one second of a seamless loop (integer number of cycles) at the listener distance r. */
export function mainsHum({ line = 60, lpp = 3e-6, a4 = 0.25, a6 = 0.06, dBA1m = 32, r = 1, sr = SR, seconds = 1, air: a = AIR } = {}) {
  const n = Math.round(seconds * sr), out = Object.assign(new Float64Array(n), { sr }), w = 2 * Math.PI * line, H = [];
  // harmonics of lambda(t): expand by sampling one cycle and taking its Fourier series (exact for this even polynomial)
  const M = 256, lam = new Float64Array(M); for (let i = 0; i < M; i++) { const b = Math.sin(2 * Math.PI * i / M); lam[i] = lpp * ((1 - a4 - a6) * b * b + a4 * b ** 4 + a6 * b ** 6); }
  for (let h = 1; h <= 8; h++) { let c = 0, s = 0; for (let i = 0; i < M; i++) { c += lam[i] * Math.cos(2 * Math.PI * h * i / M); s += lam[i] * Math.sin(2 * Math.PI * h * i / M); }
    const amp = 2 * Math.hypot(c, s) / M; if (amp > lpp * 1e-6) H.push({ f: h * line, lam: amp, acc: amp * (h * w) ** 2, ph: Math.atan2(s, c) }); }
  // A-weighting (IEC 61672, RECALLED) to set the level
  const Aw = f => { const f2 = f * f, ra = 12194 ** 2 * f2 * f2 / ((f2 + 20.6 ** 2) * Math.sqrt((f2 + 107.7 ** 2) * (f2 + 737.9 ** 2)) * (f2 + 12194 ** 2)); return ra * Math.pow(10, 2.0 / 20); };
  const prmsA = Math.sqrt(H.reduce((s, x) => s + (x.acc * Aw(x.f)) ** 2 / 2, 0)), want = 20e-6 * Math.pow(10, dBA1m / 20) / r, k = want / prmsA;
  for (const x of H) { x.pAmp = x.acc * k * Math.exp(-a.alphaNp(x.f) * r); for (let i = 0; i < n; i++) out[i] += x.pAmp * Math.cos(2 * Math.PI * x.f * i / sr - x.ph); }
  out.harmonics = H; return out;
}
/** AEOLIAN tone: wind U past a cylinder of diameter d sheds vortices at f = St U / d, St ~ 0.2 for 300 < Re < 2e5 (SOURCED, textbook).
 *  Level by Curle's dipole (RECALLED): p ~ rho0 St Cl' U^3 sqrt(lc L) / (4 c r); Cl' ~ 0.5, lc ~ 3 d (GUESS). Returns { f, pAmp } (a hook). */
export function aeolian({ U, d, L = 1, r = 2, air: a = AIR }) { const St = 0.2, f = St * U / d, Cl = 0.5, lc = Math.min(L, 3 * d);
  return { f, Re: U * d / 1.5e-5, pAmp: a.rho * St * Cl * U ** 3 * Math.sqrt(lc * L) / (4 * a.c * r) }; }
/** TURBULENT FLOW noise (a jet / a gust round an edge): Lighthill's eighth power law W = K rho0 U^8 D^2 / c^5, K ~ 1e-4 (RECALLED, order of
 */
export function flowNoise({ U, D, r = 2, air: a = AIR, K = 1e-4 }) { const W = K * a.rho * U ** 8 * D * D / a.c ** 5; return { W, prms: Math.sqrt(W * a.z / (4 * Math.PI * r * r)), fPeak: 0.2 * U / D }; }
/** a BUBBLE in water rings at Minnaert's f = (1 / 2 pi a) sqrt(3 g p / rho_w) (SOURCED: Wikipedia, Minnaert resonance), damping ~ 0.03-0.1
 */
export function bubble({ a = 1.5e-3, depth = 0.1, rhoW = 998, p0 = 101325, gamma = 1.4 }) { const p = p0 + rhoW * 9.81 * depth;
  return { f: Math.sqrt(3 * gamma * p / rhoW) / (2 * Math.PI * a), delta: 0.05, note: 'hook: Minnaert; radiate from the water surface (their call)' }; }

// ---------------- helpers ----------------
export function erf(x) { const s = Math.sign(x), t = 1 / (1 + 0.3275911 * Math.abs(x)); return s * (1 - (((((1.061405429 * t - 1.453152027) * t) + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x)); }   // Abramowitz & Stegun 7.1.26
export function rng(seed = 1) { let s = seed >>> 0; return () => { s = (s * 1664525 + 1013904223) >>> 0; return s / 4294967296; }; }
/** 16-bit PCM WAV bytes (node or browser) */
export function wav(samples, sr = SR) { const n = samples.length, b = new ArrayBuffer(44 + 2 * n), v = new DataView(b), w = (o, s) => { for (let i = 0; i < s.length; i++) v.setUint8(o + i, s.charCodeAt(i)); };
  w(0, 'RIFF'); v.setUint32(4, 36 + 2 * n, true); w(8, 'WAVE'); w(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, sr, true); v.setUint32(28, 2 * sr, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); w(36, 'data'); v.setUint32(40, 2 * n, true);
  for (let i = 0; i < n; i++) v.setInt16(44 + 2 * i, Math.max(-32767, Math.min(32767, Math.round(samples[i] * 32767))), true); return new Uint8Array(b); }

// ---------------- the browser's speaker ----------------
/** one per page. Browsers refuse sound before the visitor's first press: it waits for it (pointerdown / keydown) or call unlock() in your own handler.
 *  play(Float32Array samples, { when (ctx seconds), loop }) -> the source node (stop() it). mute(true|false). */
export function createSpeaker({ sr = SR } = {}) {
  let ctx = null, out = null, muted = false; const pending = [];
  const unlock = () => { if (ctx) { if (ctx.state === 'suspended') ctx.resume(); return ctx; } const AC = globalThis.AudioContext || globalThis.webkitAudioContext; if (!AC) return null;
    ctx = new AC({ sampleRate: sr }); out = ctx.createGain(); out.gain.value = muted ? 0 : 1; out.connect(ctx.destination); while (pending.length) pending.shift()(); return ctx; };
  if (globalThis.addEventListener) { globalThis.addEventListener('pointerdown', unlock); globalThis.addEventListener('keydown', unlock); }
  function play(samples, { when = 0, loop = false, gain = 1 } = {}) { if (!ctx) return null; const b = ctx.createBuffer(1, samples.length, sr); b.copyToChannel(samples, 0);
    const s = ctx.createBufferSource(); s.buffer = b; s.loop = loop; let node = s; if (gain !== 1) { const g = ctx.createGain(); g.gain.value = gain; s.connect(g); node = g; } node.connect(out);
    s.start(Math.max(ctx.currentTime, when || 0)); return s; }
  return { unlock, play, onReady: f => ctx ? f() : pending.push(f), mute(m) { muted = !!m; if (out) out.gain.setTargetAtTime(muted ? 0 : 1, ctx.currentTime, 0.02); },
    get muted() { return muted; }, get ctx() { return ctx; }, get ready() { return !!ctx && ctx.state === 'running'; }, now: () => ctx ? ctx.currentTime : 0, sr };
}
