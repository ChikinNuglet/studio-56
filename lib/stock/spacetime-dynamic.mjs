
// "poke the wormhole ... Duck it"). The blueprint is the textbook one: the ADM ("3+1") equations of general relativity, specialised to round

// wormhole's exotic matter). Nothing hand-tuned; the coded equations were checked by hand to keep the exact static wormhole still.
//
// Space: dl^2 = a(x)^2 dx^2 + R(x)^2 dOmega^2, x runs straight through a throat (R has a minimum, not a centre). Time: dt^2 alpha^2.
// Evolved: a, R, K1 = K^x_x, K2 = K^theta_theta, alpha (1+log slicing: d alpha/dt = -2 alpha K), and per field phi, Pi = (d phi/dt)/alpha.
//   da/dt  = -alpha a K1                     dR/dt = -alpha R K2
//   dK1/dt = -D^xD_x alpha + alpha (R^x_x + K K1) + 4 pi alpha [(S - rho) - 2 S^x_x]
//   dK2/dt = -D^thD_th alpha + alpha (R^th_th + K K2) + 4 pi alpha [(S - rho) - 2 S^th_th]
//   dPi/dt = (1/(a R^2)) d/dx(alpha R^2 phi' / a) + alpha K Pi,    dphi/dt = alpha Pi
// with R^x_x = -2 R_ss / R, R^th_th = (1 - R_s^2 - R R_ss)/R^2 (s = proper distance), rho = sum eps (Pi^2 + phi'^2/a^2)/2,
// S^x_x = sum eps (Pi^2 + phi'^2/a^2)/2, S^th_th = sum eps (Pi^2 - phi'^2/a^2)/2, S = S^x_x + 2 S^th_th, K = K1 + 2 K2. G = c = 1, metres.
// Numerics: centred differences, RK4, Kreiss-Oliger smoothing (sigma 0.2), dt = 0.25 dx. Edges: copied (runs stop before edge effects
// can reach the throat at light speed).
// slicing: '1+log' (default; keeps away from a collapse's centre) or 'geodesic' (lapse fixed at 1: a steadier clock for fast EXPANSION, where
// 1+log's lapse grows without bound). Both are standard; the physics (what happens to the throat) does not depend on the choice.
// RULES CHECK (Nov 25, wormhole-test): unstable-mode growth 1.181-1.184 vs published 1.182 per b0 (arXiv 0806.0608), all clocks; blow-open
// runs stop at throat ~3.5 b0 (zero shift: radial stretch collapses into a cliff at x ~ 3). Use dx <= 0.05; avoid geodesic at dx 0.1.
export function makeGrid({ X = 40, dx = 0.1, fields, slicing = '1+log' }) {
  const N = Math.round(2 * X / dx) + 1, x = Float64Array.from({ length: N }, (_, i) => -X + i * dx);
  const z = () => new Float64Array(N);
  return { N, dx, x, a: z().fill(1), R: z(), K1: z(), K2: z(), al: z().fill(1), F: fields.map((f) => ({ eps: f.eps, phi: z(), Pi: z(), name: f.name })), t: 0, slicing };
}
const d1 = (f, i, h) => (f[i + 1] - f[i - 1]) / (2 * h);
function rhs(G) {
  const { N, dx } = G, out = { a: new Float64Array(N), R: new Float64Array(N), K1: new Float64Array(N), K2: new Float64Array(N), al: new Float64Array(N),
    F: G.F.map(() => ({ phi: new Float64Array(N), Pi: new Float64Array(N) })) };
  const Rs = new Float64Array(N), As = new Float64Array(N), flux = G.F.map(() => new Float64Array(N));
  for (let i = 1; i < N - 1; i++) { Rs[i] = d1(G.R, i, dx) / G.a[i]; As[i] = d1(G.al, i, dx) / G.a[i];
    G.F.forEach((f, k) => { flux[k][i] = G.al[i] * G.R[i] ** 2 * d1(f.phi, i, dx) / G.a[i]; }); }
  for (let i = 2; i < N - 2; i++) {
    const a = G.a[i], R = G.R[i], al = G.al[i], K1 = G.K1[i], K2 = G.K2[i], K = K1 + 2 * K2;
    const Rss = d1(Rs, i, dx) / a, Ass = d1(As, i, dx) / a;
    const Rxx = -2 * Rss / R, Rtt = (1 - Rs[i] ** 2 - R * Rss) / R ** 2;
    let rho = 0, Sxx = 0, Stt = 0;
    G.F.forEach((f) => { const ps = d1(f.phi, i, dx) / a, P = f.Pi[i]; rho += f.eps * (P * P + ps * ps) / 2; Sxx += f.eps * (P * P + ps * ps) / 2; Stt += f.eps * (P * P - ps * ps) / 2; });
    const S = Sxx + 2 * Stt;
    out.a[i] = -al * a * K1; out.R[i] = -al * R * K2; out.al[i] = G.slicing === 'geodesic' ? 0 : G.slicing === 'harmonic' ? -al * al * K : -2 * al * K;
    out.K1[i] = -Ass + al * (Rxx + K * K1) + 4 * Math.PI * al * ((S - rho) - 2 * Sxx);
    out.K2[i] = -Rs[i] * As[i] / R + al * (Rtt + K * K2) + 4 * Math.PI * al * ((S - rho) - 2 * Stt);
    G.F.forEach((f, k) => { out.F[k].phi[i] = al * f.Pi[i]; out.F[k].Pi[i] = d1(flux[k], i, dx) / (a * R * R) + al * K * f.Pi[i]; });
  }
  // Kreiss-Oliger smoothing on every evolved quantity
  const ko = (f, o) => { for (let i = 2; i < N - 2; i++) o[i] -= 0.2 / (16 * dx) * (f[i + 2] - 4 * f[i + 1] + 6 * f[i] - 4 * f[i - 1] + f[i - 2]); };
  for (const k of ['a', 'R', 'K1', 'K2', 'al']) ko(G[k], out[k]);
  G.F.forEach((f, k) => { ko(f.phi, out.F[k].phi); ko(f.Pi, out.F[k].Pi); });
  return out;
}
const keys = ['a', 'R', 'K1', 'K2', 'al'];
function axpy(G, D, s) { const H = { ...G, F: G.F.map((f) => ({ ...f })) };
  for (const k of keys) { H[k] = G[k].map((v, i) => v + s * D[k][i]); }
  H.F = G.F.map((f, j) => ({ eps: f.eps, name: f.name, phi: f.phi.map((v, i) => v + s * D.F[j].phi[i]), Pi: f.Pi.map((v, i) => v + s * D.F[j].Pi[i]) }));
  return H; }
function edges(G) { const N = G.N, fix = (f) => { f[0] = f[1] = f[2]; f[N - 1] = f[N - 2] = f[N - 3]; };
  for (const k of keys) fix(G[k]); G.F.forEach((f) => { fix(f.phi); fix(f.Pi); }); }
export function step(G) {
  const dt = 0.25 * G.dx, k1 = rhs(G), g2 = axpy(G, k1, dt / 2), k2 = rhs(g2), g3 = axpy(G, k2, dt / 2), k3 = rhs(g3), g4 = axpy(G, k3, dt), k4 = rhs(g4);
  for (const k of keys) for (let i = 0; i < G.N; i++) G[k][i] += dt / 6 * (k1[k][i] + 2 * k2[k][i] + 2 * k3[k][i] + k4[k][i]);
  G.F.forEach((f, j) => { for (let i = 0; i < G.N; i++) { f.phi[i] += dt / 6 * (k1.F[j].phi[i] + 2 * k2.F[j].phi[i] + 2 * k3.F[j].phi[i] + k4.F[j].phi[i]);
    f.Pi[i] += dt / 6 * (k1.F[j].Pi[i] + 2 * k2.F[j].Pi[i] + 2 * k3.F[j].Pi[i] + k4.F[j].Pi[i]); } });
  edges(G); G.t += dt;
}
// PROBES (read-only): throat size (smallest R), the Hamiltonian-constraint error near the throat, and trapped / anti-trapped surfaces:
// with s the outward direction, the two null expansions are proportional to (+R_s - R K2) and (-R_s - R K2); both negative = TRAPPED
// (a horizon is forming: collapse), both positive = ANTI-TRAPPED (expanding outward on both sides: blowing open).
export function probe(G, within = 10) {
  const { N, dx } = G; let rmin = Infinity, xmin = 0, H2 = 0, n = 0, trapped = -Infinity, anti = -Infinity;
  for (let i = 3; i < N - 3; i++) {
    if (G.R[i] < rmin) { rmin = G.R[i]; xmin = G.x[i]; }
    const a = G.a[i], R = G.R[i], Rs = d1(G.R, i, dx) / a, Rsp = d1(G.R, i + 1, dx) / G.a[i + 1], Rsm = d1(G.R, i - 1, dx) / G.a[i - 1], Rss = (Rsp - Rsm) / (2 * dx * a);
    const R3 = -2 * Rss / R + 2 * (1 - Rs * Rs - R * Rss) / (R * R), K1 = G.K1[i], K2 = G.K2[i], K = K1 + 2 * K2;
    let rho = 0; G.F.forEach((f) => { const ps = d1(f.phi, i, dx) / a; rho += f.eps * (f.Pi[i] ** 2 + ps * ps) / 2; });
    const H = R3 + K * K - (K1 * K1 + 2 * K2 * K2) - 16 * Math.PI * rho;
    if (Math.abs(G.x[i]) < within) { H2 += H * H; n++; }
    trapped = Math.max(trapped, R * K2 - Math.abs(Rs)); anti = Math.max(anti, -R * K2 - Math.abs(Rs));
  }
  return { t: G.t, throat_R: rmin, throat_x: xmin, H_rms: Math.sqrt(H2 / n), trapped_margin: trapped, antitrapped_margin: anti, lapse_at_throat: G.al[G.x.findIndex((v) => Math.abs(v - xmin) < G.dx / 2)] };
}
// START DATA, time-symmetric (K = 0, Pi = 0, alpha = 1, a = 1): R(x) solved outward from the throat from Einstein's constraint
//   R'' = (R/4) [2 (1 - R'^2)/R^2 - 16 pi sum eps phi'^2 / 2 ... ]  i.e.  R'' = (R/4)[2(1 - R'^2)/R^2 - 8 pi sum(eps phi'^2)],
// with R(0) = b0, R'(0) = 0; mirror for x < 0. For the exact ghost field phi' = b0/(2 sqrt(pi)(b0^2 + x^2)) this gives R = sqrt(b0^2 + x^2).
export function startData(G, b0, fieldProfiles) {
  const { N, x, dx } = G, dphi = (xx) => fieldProfiles.map((p) => p.dphi(xx));
  G.F.forEach((f, k) => { for (let i = 0; i < N; i++) f.phi[i] = fieldProfiles[k].phi(x[i]); });
  const acc = (xx, R, Rp) => { const s = G.F.reduce((m, f, k) => m + f.eps * dphi(xx)[k] ** 2, 0); return (R / 4) * (2 * (1 - Rp * Rp) / (R * R) - 8 * Math.PI * s); };
  const sub = 20, h = dx / sub, i0 = (N - 1) / 2; let R = b0, Rp = 0, xx = 0; G.R[i0] = b0;
  for (let i = i0 + 1; i < N; i++) { for (let s = 0; s < sub; s++) {
      const k1v = acc(xx, R, Rp), k1r = Rp, k2v = acc(xx + h / 2, R + h / 2 * k1r, Rp + h / 2 * k1v), k2r = Rp + h / 2 * k1v,
        k3v = acc(xx + h / 2, R + h / 2 * k2r, Rp + h / 2 * k2v), k3r = Rp + h / 2 * k2v, k4v = acc(xx + h, R + h * k3r, Rp + h * k3v), k4r = Rp + h * k3v;
      R += h / 6 * (k1r + 2 * k2r + 2 * k3r + k4r); Rp += h / 6 * (k1v + 2 * k2v + 2 * k3v + k4v); xx += h; }
    G.R[i] = R; G.R[2 * i0 - i] = R; }
}

// HORIZON FINDER (added for the full poke test, Nov 25): an apparent horizon is where light trying to go outward stops making headway,
// i.e. the outward null expansion crosses zero AWAY from the throat. Right side (x > 0): theta+ ~ R_s - R K2; left side (x < 0, outward
// = -x): theta- ~ -R_s - R K2. Report the OUTERMOST crossing on each side (from trapped inside to untrapped outside) and its size R_h
// (a black hole's edge has mass M = R_h / 2). Also the Misner-Sharp (Hawking) mass m = (R/2)(1 - R_s^2 + R^2 K2^2) far out, at |x| = X/2.
export function horizons(G) {
  const { N, dx, x } = G, th = (i, side) => { const Rs = (G.R[i + 1] - G.R[i - 1]) / (2 * dx) / G.a[i]; return side * Rs - G.R[i] * G.K2[i]; };
  const find = (side) => { let best = null; const i0 = (N - 1) / 2;
    for (let i = i0 + 2; i < N - 4; i++) { const j = side > 0 ? i : 2 * i0 - i, jn = side > 0 ? i + 1 : j - 1;
      const a = th(j, side), b = th(jn, side); if (a < 0 && b >= 0) { const u = a / (a - b); best = { x: x[j] + (x[jn] - x[j]) * u, R: G.R[j] + (G.R[jn] - G.R[j]) * u }; } }
    return best; };
  const mass = (xx) => { const i = Math.round((xx - x[0]) / dx), Rs = (G.R[i + 1] - G.R[i - 1]) / (2 * dx) / G.a[i], R = G.R[i];
    return (R / 2) * (1 - Rs * Rs + R * R * G.K2[i] * G.K2[i]); };
  const X = -x[0];
  return { t: G.t, right: find(1), left: find(-1), mass_far_right: mass(X / 2), mass_far_left: mass(-X / 2) };
}
