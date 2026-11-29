// gas.mjs: GASES, Studio 56's fifth form: AIR that moves by its heat, SMOKE that rides it, STEAM that turns to cloud

//
// WHAT IT DOES
//   air2d({ box, dx, T0, rh, vents, wallH }) : a room cut in half, seen from the side (the camera's plane, like water's fluid2d).
//   Each cell carries the air's velocity, temperature, soot (smoke), water vapour and fog (tiny drops: the visible "steam").
//   Hot air is lighter (ideal gas: rho = P M / R T), so it RISES with accel g (T - T0) / T0; cool air sinks. Walls stop it and take heat
//   (h W/m2K); vents (an open doorway) let it in and out. Heat goes in with .heat(), smoke with .add('soot'), steam with .add('vap').
//   Every step: sources -> buoyancy -> move everything with the flow (semi-Lagrangian) -> make the flow fit (pressure projection) ->
//   vapour over saturation condenses to fog (giving its latent heat to the air), fog in dry air evaporates.
//
//   import { air2d, satDensity, linePlume } from '../stock/gas.mjs';
//   const room = air2d({ box: [0, 0, 2, 1.6], dx: 0.02, vents: [{ side: 'left', y0: 0, y1: 1.0 }] });
//   room.heat(i, j, watts_per_m)  (each step)  ;  room.step(dt)  ;  room.T[i + nx * j] (K)  room.u, room.v (m/s)  room.soot (kg/m3)
//
// THE SLICE: the sim is one slab of the room, `depth` m thick, with no flow front-to-back. Heat and mass are per metre of depth

// The flow is Boussinesq-like (density changes only drive buoyancy; the gas does not swell when heated): fine for plumes and layers,
// it under-states how a fire pushes air out of a room (logged).
export const G0 = 9.81;
export const AIR = { cp: 1005, R: 287.05, P: 101325, rho20: 1.204, k: 0.026, source: 'standard dry air (textbook, from memory)' };
export const GAS_SOURCE = 'the studio research notes (not shipped)';
const C2K = 273.15, MW = 0.018015, RU = 8.314462, LV = 2256e3;
/** air density at T (K), 1 atm */
export const airDensity = TK => AIR.P / (AIR.R * TK);
/** saturation vapour pressure of water, Pa, at T C: Antoine (water 1-100 C, the constants temperature.mjs already uses) */
export function satPressure(Tc) { const t = Math.min(Math.max(Tc, -20), 100); return 133.322 * Math.pow(10, 8.07131 - 1730.63 / (233.426 + t)); }
/** the same by the WMO Magnus form (-45..60 C), for the cross-check */
export function magnus(Tc) { return 611.2 * Math.exp(17.62 * Tc / (243.12 + Tc)); }
/** most water vapour the air can hold at T C (kg/m3): above this it condenses into fog */
export function satDensity(Tc) { return satPressure(Tc) * MW / (RU * (Tc + C2K)); }
/** a line plume's rise speed (theory, Rouse-Yih-Humphreys): w = 1.8 F^(1/3), F = g Q' / (rho cp T) (Q' in W per metre of depth) */
export function linePlume(Qw_per_m, T0c = 20) { const T = T0c + C2K, F = G0 * Qw_per_m / (airDensity(T) * AIR.cp * T); return { F, w: 1.8 * Math.cbrt(F) }; }
/** smoke you can see through: fraction of light passing a path L (m) of soot density rho_s (kg/m3); Km = 8000 m2/kg (Choi, Mulholland et al. 1995: 8.0 m2/g) */
export const SOOT_KM = 8000;
export function seeThrough(rhoSoot, L = 0.5) { return Math.exp(-SOOT_KM * rhoSoot * L); }

export function air2d(o = {}) {
  const B = o.box || [0, 0, 2, 1.6], dx = o.dx ?? 0.02, depth = o.depth ?? 1;
  const nx = Math.round((B[2] - B[0]) / dx), ny = Math.round((B[3] - B[1]) / dx), N = nx * ny, id = (i, j) => i + nx * j;
  const T0 = (o.T0 ?? 20) + C2K, rh = o.rh ?? 0.5, wallH = o.wallH ?? 8, iters = o.iters ?? 60;
  const F = () => new Float64Array(N);
  // MAC grid (staggered): u on the vertical faces ((nx+1) x ny), v on the horizontal faces (nx x (ny+1)); scalars at cell centres
  const U = new Float64Array((nx + 1) * ny), V = new Float64Array(nx * (ny + 1)), iu = (i, j) => i + (nx + 1) * j, iv = (i, j) => i + nx * j;
  const u = F(), v = F();                                    // cell-centre copies for reading (drawing, tests)
  const T = F().fill(T0), soot = F(), vap = F().fill(rh * satDensity(T0 - C2K)), fog = F(), fuel = F(), o2 = F().fill(0.233 * airDensity(T0));
  const p = F(), div = F(), tmp = F(), q = F();             // q: heat source this step (W/m3)
  const fields = { T, soot, vap, fog, fuel, o2 };
  const ambient = { T: T0, soot: 0, vap: rh * satDensity(T0 - C2K), fog: 0, fuel: 0, o2: 0.233 * airDensity(T0) };
  // vents: open stretches of wall (pressure 0 outside; air flows in at room conditions or out)
  const openL = new Uint8Array(ny), openR = new Uint8Array(ny), openT = new Uint8Array(nx); const vents = o.vents || [];
  for (const vt of vents) { for (let j = 0; j < ny; j++) { const y = B[1] + (j + 0.5) * dx; if (vt.side === 'left' && y >= vt.y0 && y <= vt.y1) openL[j] = 1; if (vt.side === 'right' && y >= vt.y0 && y <= vt.y1) openR[j] = 1; }
    for (let i = 0; i < nx; i++) { const x = B[0] + (i + 0.5) * dx; if (vt.side === 'top' && x >= vt.x0 && x <= vt.x1) openT[i] = 1; } }
  const open = new Uint8Array(N); for (let j = 0; j < ny; j++) { if (openL[j]) open[id(0, j)] = 1; if (openR[j]) open[id(nx - 1, j)] = 1; } for (let i = 0; i < nx; i++) if (openT[i]) open[id(i, ny - 1)] = 1;
  const solid = new Uint8Array(N); for (const s of o.solids || []) for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const x = B[0] + (i + 0.5) * dx, y = B[1] + (j + 0.5) * dx; if (x >= s[0] && x <= s[2] && y >= s[1] && y <= s[3]) solid[id(i, j)] = 1; }
  const ledger = { vapIn: 0, vapOut: 0, sootIn: 0, sootOut: 0, heatIn: 0, heatWalls: 0, heatOut: 0, condensed: 0 };
  // sample a grid stored with origin offset (ox, oy) in cell units and size (w, h)
  function samp(f, w, h, ox, oy, x, y) { let fx = x - ox, fy = y - oy; fx = Math.min(Math.max(fx, 0), w - 1.0001); fy = Math.min(Math.max(fy, 0), h - 1.0001);
    const i = fx | 0, j = fy | 0, a = fx - i, b = fy - j, n = i + w * j; return (f[n] * (1 - a) + f[n + 1] * a) * (1 - b) + (f[n + w] * (1 - a) + f[n + w + 1] * a) * b; }
  const sample = (f, x, y) => samp(f, nx, ny, 0.5, 0.5, x, y);
  const velAt = (x, y) => [samp(U, nx + 1, ny, 0, 0.5, x, y), samp(V, nx, ny + 1, 0.5, 0, x, y)];
  const outside = (x, y) => (x < 0 && openL[Math.min(ny - 1, Math.max(0, y | 0))]) || (x > nx && openR[Math.min(ny - 1, Math.max(0, y | 0))]) || (y > ny && openT[Math.min(nx - 1, Math.max(0, x | 0))]);
  function advect(f, dt, amb) { const s = dt / dx;
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const n = id(i, j); if (solid[n]) { tmp[n] = f[n]; continue; }
      const [a, b] = velAt(i + 0.5, j + 0.5); const x = i + 0.5 - s * a, y = j + 0.5 - s * b;
      tmp[n] = (amb != null && outside(x, y)) ? amb : sample(f, x, y); }
    f.set(tmp); }
  function project(dt) {
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) div[id(i, j)] = (U[iu(i + 1, j)] - U[iu(i, j)] + V[iv(i, j + 1)] - V[iv(i, j)]) / dx;
    const w = 1.85, h2 = dx * dx, c = dx / dt;
    for (let it = 0; it < iters; it++) for (let rb = 0; rb < 2; rb++) for (let j = 0; j < ny; j++) for (let i = (j + rb) & 1; i < nx; i += 2) { const n = id(i, j);
      if (solid[n]) continue; let s = 0, k = 0;
      if (i > 0) { if (!solid[n - 1]) { s += p[n - 1]; k++; } } else if (openL[j]) k++;
      if (i < nx - 1) { if (!solid[n + 1]) { s += p[n + 1]; k++; } } else if (openR[j]) k++;
      if (j > 0) { if (!solid[n - nx]) { s += p[n - nx]; k++; } }
      if (j < ny - 1) { if (!solid[n + nx]) { s += p[n + nx]; k++; } } else if (openT[i]) k++;
      if (!k) continue; p[n] += w * ((s - h2 * div[n] / dt) / k - p[n]); }
    // p here is (pressure / rho); subtract its gradient on every face
    for (let j = 0; j < ny; j++) for (let i = 0; i <= nx; i++) { const f = iu(i, j);
      if (i === 0) { U[f] = openL[j] ? U[f] - dt * (p[id(0, j)] - 0) / dx : 0; continue; }
      if (i === nx) { U[f] = openR[j] ? U[f] - dt * (0 - p[id(nx - 1, j)]) / dx : 0; continue; }
      if (solid[id(i - 1, j)] || solid[id(i, j)]) { U[f] = 0; continue; }
      U[f] -= dt * (p[id(i, j)] - p[id(i - 1, j)]) / dx; }
    for (let j = 0; j <= ny; j++) for (let i = 0; i < nx; i++) { const f = iv(i, j);
      if (j === 0) { V[f] = 0; continue; }
      if (j === ny) { V[f] = openT[i] ? V[f] - dt * (0 - p[id(i, ny - 1)]) / dx : 0; continue; }
      if (solid[id(i, j - 1)] || solid[id(i, j)]) { V[f] = 0; continue; }
      V[f] -= dt * (p[id(i, j)] - p[id(i, j - 1)]) / dx; } }
  // TURBULENT MIXING (the duck's dial): a coarse side-on grid cannot resolve the eddies that make a real plume entrain room air and
  // spread (a real line plume widens ~0.1-0.2 per metre up). A mixing-length eddy viscosity stands in for them (Prandtl's mixing length,
  // like Smagorinsky in fire codes): nu_t = (mixLen)^2 |strain|, heat and smoke mix with nu_t / Pr_t (Pr_t 0.5, the fire-code default,
  // from memory). mixLen is set ONCE so a line plume rises at Rouse-Yih-Humphreys' speed; the test then checks the speed at OTHER heats.
  const mixLen = o.mixLen ?? 0.028, prT = 0.5, nuT = F();
  function mix(dt) {
    for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const n = id(i, j);
      const dudx = (U[iu(i + 1, j)] - U[iu(i, j)]) / dx, dvdy = (V[iv(i, j + 1)] - V[iv(i, j)]) / dx;
      const dudy = (samp(U, nx + 1, ny, 0, 0.5, i + 0.5, j + 1.5) - samp(U, nx + 1, ny, 0, 0.5, i + 0.5, j - 0.5)) / (2 * dx);
      const dvdx = (samp(V, nx, ny + 1, 0.5, 0, i + 1.5, j + 0.5) - samp(V, nx, ny + 1, 0.5, 0, i - 0.5, j + 0.5)) / (2 * dx);
      const S = Math.sqrt(2 * dudx * dudx + 2 * dvdy * dvdy + (dudy + dvdx) ** 2);
      nuT[n] = mixLen * mixLen * S; }
    let mx = 0; for (let n = 0; n < N; n++) mx = Math.max(mx, nuT[n]); const subs = Math.min(40, Math.max(1, Math.ceil(mx * dt / (0.1 * dx * dx)))), h = dt / subs;
    const cap = subs * 0.1 * dx * dx / dt; for (let n = 0; n < N; n++) if (nuT[n] > cap) nuT[n] = cap;
    for (let sI = 0; sI < subs; sI++) diffuse(h); }
  function diffuse(dt) {
    const lap = (f, w, h, i, j) => { const n = i + w * j; return (f[Math.max(0, i - 1) + w * j] + f[Math.min(w - 1, i + 1) + w * j] + f[i + w * Math.max(0, j - 1)] + f[i + w * Math.min(h - 1, j + 1)] - 4 * f[n]); };
    const U1 = Float64Array.from(U), V1 = Float64Array.from(V);
    for (let j = 0; j < ny; j++) for (let i = 1; i < nx; i++) { const nu = (nuT[id(i - 1, j)] + nuT[id(i, j)]) / 2; U[iu(i, j)] += dt * nu * lap(U1, nx + 1, ny, i, j) / (dx * dx); }
    for (let j = 1; j < ny; j++) for (let i = 0; i < nx; i++) { const nu = (nuT[id(i, j - 1)] + nuT[id(i, j)]) / 2; V[iv(i, j)] += dt * nu * lap(V1, nx, ny + 1, i, j) / (dx * dx); }
    for (const f of [T, soot, vap, fog, fuel, o2]) { tmp.set(f);
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const n = id(i, j); if (solid[n]) continue; const k = nuT[n] / prT;
        if (k > 0) f[n] += dt * k * lap(tmp, nx, ny, i, j) / (dx * dx); } } }
  function centres() { for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const n = id(i, j); u[n] = (U[iu(i, j)] + U[iu(i + 1, j)]) / 2; v[n] = (V[iv(i, j)] + V[iv(i, j + 1)]) / 2; } }
  const room = { nx, ny, dx, box: B, depth, T0, u, v, p, T, soot, vap, fog, fuel, o2, q, open, solid, fields, ledger, t: 0, id,
    /** cell (i, j) of a point (m) */
    cell(x, y) { return [Math.min(nx - 1, Math.max(0, Math.floor((x - B[0]) / dx))), Math.min(ny - 1, Math.max(0, Math.floor((y - B[1]) / dx)))]; },
    /** add heat to a cell this step: W per metre of depth (the slice) */
    heat(i, j, Wpm) { q[id(i, j)] += Wpm / (dx * dx); },
    /** add a scalar (kg per metre of depth per second) to a cell this step: 'soot' | 'vap' | 'fuel' */
    add(name, i, j, kgps_per_m, dt) { const n = id(i, j), d = kgps_per_m * dt / (dx * dx); fields[name][n] += d; if (name === 'vap') ledger.vapIn += kgps_per_m * dt; if (name === 'soot') ledger.sootIn += kgps_per_m * dt; },
    /** push the air at a cell (a jet: m/s) */
    blow(i, j, a, b) { if (a) { U[iu(i, j)] = a; U[iu(i + 1, j)] = a; } if (b) { V[iv(i, j)] = b; V[iv(i, j + 1)] = b; } },
    U, V, velAt(x, y) { return velAt((x - B[0]) / dx, (y - B[1]) / dx); },
    tempC(i, j) { return T[id(i, j)] - C2K; },
    /** one step. dt in s. */
    step(dt) {
      // 1. heat in (sources), and walls taking heat (a film h W/m2K to walls held at the start temperature)
      for (let n = 0; n < N; n++) { if (q[n]) { const rho = airDensity(T[n]); T[n] += q[n] * dt / (rho * AIR.cp); ledger.heatIn += q[n] * dt * dx * dx; } }
      for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) { const n = id(i, j); let faces = 0;
        if ((i === 0 || i === nx - 1) && !open[n]) faces++; if (j === 0 || (j === ny - 1 && !open[n])) faces++; if (!faces) continue;
        const rho = airDensity(T[n]), dT = wallH * faces * (T[n] - T0) * dt / (rho * AIR.cp * dx); T[n] -= dT; ledger.heatWalls += dT * rho * AIR.cp * dx * dx; }
      q.fill(0);
      // 2. buoyancy on the horizontal faces: hot air is lighter, accel = g (T - T0) / T0 (ideal gas, Boussinesq-style)
      for (let j = 1; j < ny; j++) for (let i = 0; i < nx; i++) V[iv(i, j)] += dt * G0 * ((T[id(i, j)] + T[id(i, j - 1)]) / 2 - T0) / T0;
      // 3. move the flow along itself (semi-Lagrangian on each face), make it fit (no squeezing), then carry everything along it
      { const s = dt / dx, U0 = Float64Array.from(U), V0 = Float64Array.from(V);
        const vel0 = (x, y) => [samp(U0, nx + 1, ny, 0, 0.5, x, y), samp(V0, nx, ny + 1, 0.5, 0, x, y)];
        for (let j = 0; j < ny; j++) for (let i = 1; i < nx; i++) { const [a, b] = vel0(i, j + 0.5); U[iu(i, j)] = samp(U0, nx + 1, ny, 0, 0.5, i - s * a, j + 0.5 - s * b); }
        for (let j = 1; j < ny; j++) for (let i = 0; i < nx; i++) { const [a, b] = vel0(i + 0.5, j); V[iv(i, j)] = samp(V0, nx, ny + 1, 0.5, 0, i + 0.5 - s * a, j - s * b); } }
      mix(dt); project(dt); centres();
      // what leaves through vents (for the ledgers)
      for (let j = 0; j < ny; j++) { if (openL[j]) out(id(0, j), -U[iu(0, j)]); if (openR[j]) out(id(nx - 1, j), U[iu(nx, j)]); }
      for (let i = 0; i < nx; i++) if (openT[i]) out(id(i, ny - 1), V[iv(i, ny)]);
      function out(n, w) { if (w <= 0) { ledger.vapAmbIn = (ledger.vapAmbIn || 0) - w * dt * dx * ambient.vap; return; } const flux = w * dt * dx; ledger.vapOut += (vap[n] + fog[n]) * flux; ledger.sootOut += soot[n] * flux; ledger.heatOut += airDensity(T[n]) * AIR.cp * (T[n] - T0) * flux; }
      advect(T, dt, T0); advect(soot, dt, 0); advect(vap, dt, ambient.vap); advect(fog, dt, 0); advect(fuel, dt, 0); advect(o2, dt, ambient.o2);
      // 4. steam: vapour above saturation condenses to fog (latent heat to the air); fog in dry air evaporates
      for (let n = 0; n < N; n++) { const Tc = T[n] - C2K, sat = satDensity(Tc); let d = 0;
        if (vap[n] > sat) d = (vap[n] - sat) * Math.min(1, dt / 0.02); else if (fog[n] > 0) d = -Math.min(fog[n], (sat - vap[n]) * Math.min(1, dt / 0.05));
        if (d) { vap[n] -= d; fog[n] += d; T[n] += d * LV / (airDensity(T[n]) * AIR.cp); if (d > 0) ledger.condensed += d * dx * dx; } }
      room.t += dt; },
    /** the hot layer: mean temperature (C) of the top and bottom fifths, and how fast air moves along the floor toward x (m/s, + = rightward) */
    layers() { let top = 0, bot = 0, kt = 0, kb = 0; const f = Math.max(1, Math.round(ny / 5));
      for (let i = 0; i < nx; i++) { for (let j = ny - f; j < ny; j++) { top += T[id(i, j)]; kt++; } for (let j = 0; j < f; j++) { bot += T[id(i, j)]; kb++; } }
      return { topC: top / kt - C2K, bottomC: bot / kb - C2K }; },
    totalOf(name) { let s = 0; const f = fields[name]; for (let n = 0; n < N; n++) s += f[n]; return s * dx * dx; },   // kg per metre of depth
  };
  return room;
}
