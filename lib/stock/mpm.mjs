

const SQ15 = Math.sqrt(1.5);

export const CLAY = {
  'plasticine': { at: 'room temperature (about 20-25 C), slow pushes (hand speed, ~1/s strain rate or slower)',
    flowStress: 100e3, flowBand: { min: 51e3, typical: 100e3, max: 135.6e3 }, flowIs: 'SOURCED (band)',
    flowSrc: 'plasticine ring compression at 25 C, sigma = 135.6 eps^0.25 kPa (Khanaki et al., ring compression of lead and plasticine, found by web search Dec 3 2026, the equation quoted in the search result; not re-read); strain hardening negligible above a log strain of ~0.3 (Van Aken plasticine, 2008, same search, not re-read). Typical = that curve at eps 0.3 (100.4 kPa, rounded 100); min = at eps 0.02 (51 kPa, the first yield); max = at eps 1 (135.6 kPa). The colour/brand varies too (Sofuoglu & Rasty, Tribology Intl 33(8) 523-529, 2000: strength coefficient and hardening exponent "vary significantly" with colour, abstract read via search). One perfectly plastic flow stress stands in for the curve: said',
    E: 5.0e6, nu: 0.45, elasticIs: 'OURS (GAP: no plasticine modulus could be read; Huang, Lucas & Adams, J. Strain Anal. 37(2) 2002 measured one by indentation but the number was not reachable). E = sigma_y / eps_y with eps_y = 0.02, the strain where the sourced ring-compression curve is taken to start flowing (its band min is read there): 100 kPa / 0.02 = 5 MPa. A first try at 1 MPa (yield at 10% strain) was rubbery: the platen read 18% low before it ever flowed fully. nu 0.45: a paste of filler in oil/wax is nearly incompressible (OURS). The keys lean on E only through the spring-back',
    crackStrain: 1.0, crackIs: 'OURS (GAP): warm plasticine stretches a long way before it tears; 1.0 (the length x 2.7) is a pick that keeps ordinary pushes from cracking it',
    density: 1500, densityIs: 'materials.mjs "modelling clay" (inside the sourced 1.4-1.76 g/cm3 band)' },
  'plasticine (hardening)': { at: 'room temperature, as the plasticine row, but it gets STRONGER as it flows (round 2, A1, Dec 3)',
    flowStress: 51e3, hardening: { K: 135.6e3, n: 0.25, eps0: 0.02 },
    flowIs: 'SOURCED via search excerpt (paper not opened): sigma = K (eps_p + eps0)^n',
    flowSrc: 'Khanaki et al. 2025, "Ring compression test analysis on lead and plasticine materials", J. Modern Processes in Manufacturing and Production (IAU): Hollomon fit of plasticine compression, sigma = 135.6 eps^0.25 kPa (lead: 42.9 eps^0.23 MPa); talc lubricant. Read in TWO web search excerpts (Dec 3, 12:00 and 19:05); the paper PDF did not open (sanad.iau.ir redirect): treat K and n as RECALLED-grade, a GAP to read. eps0 = 0.02 is OURS (a Swift offset: first yield 135.6 x 0.02^0.25 = 51 kPa, the row band minimum; the Hollomon fit alone starts at zero strength). eps_p is the von Mises equivalent plastic strain. Why: a perfectly plastic law flows unevenly (the slick squash went trapezoid / hourglass, CLAY-A.md A1); hardening spreads the flow, as real plasticine does',
    E: 5.0e6, nu: 0.45, elasticIs: 'OURS (as the room row: a GAP)',
    crackStrain: 1.0, crackIs: 'OURS (GAP), as the room row',
    density: 1500, densityIs: 'as the room row' },
  'plasticine (cold)': { at: 'fridge-cold (about 5 C) or dried out: stiff, short, it cracks at the edges when squashed or bent',
    flowStress: 400e3, flowBand: { min: 135.6e3, typical: 400e3, max: 670e3 }, flowIs: 'GUESS inside a SOURCED band',
    flowSrc: 'band: room max (135.6 kPa, above) to 0.67 MPa (Wojcik et al., plasticine flow stress up to 0.67 MPa cold and fast, found by a studio team, not re-read). Plasticine is brittle below ~200 K and softens with heat (temperature study 103-353 K, found by web search Dec 3, not re-read). 400 kPa is a GUESS in the band',
    E: 5.0e6, nu: 0.45, elasticIs: 'OURS (as the room row: a GAP)',
    crackStrain: 0.15, crackIs: 'GUESS (GAP): cold plasticine cracks at the free edge of a squash after a short stretch; 0.15 (15%) is a pick, not a measurement',
    density: 1500, densityIs: 'as the room row' },
};
/** the hand formulas the clay keys use (the "jump": straight to the end from the math). Every one names where it comes from. */
export const clayMath = {
  /** plane-strain flat punch on a rigid-perfectly-plastic (von Mises) block: p = (2 + pi) k, k = sigma_y / sqrt(3)
   *  (Prandtl 1920; Hill, The Mathematical Theory of Plasticity, 1950, ch. 8; RECALLED, the textbook result) -> p / sigma_y = 2.968 */
  prandtl: sy => (2 + Math.PI) * sy / Math.sqrt(3),
  /** a plane-strain strip squashed between slick (frictionless) platens, volume kept: it stretches along x by h0/h, so its log strain
   *  along x is ln(h0 / h): it reaches the crack strain at h / h0 = exp(-eps_c) */
  crackHeightShare: eps => Math.exp(-eps),

  dropWork: (m, h, g = 9.81) => m * g * h,
  /** the brief's flat-spot estimate (contact pressure c sigma_y over a truncated sphere 2 pi R delta): delta = sqrt(m g h / (c pi R sigma_y)).
   *  c is NOT known for a flattening ball: c = 1 (free upsetting) to ~3 (Tabor's constrained indentation; Johnson, Contact Mechanics, 1985,
   *  ch. 11 plastic impact, RECALLED): a band of sqrt(3), too wide for a key: the run reads it, the key is the energy. */
  flatSpot: (m, h, R, sy, c = 1, g = 9.81) => Math.sqrt(m * g * h / (c * Math.PI * R * sy)),
};

export function mpm(o = {}) {
  const B = o.box || [-0.06, 0, -0.06, 0.06, 0.14, 0.06], dx = o.dx ?? 0.005, inv = 1 / dx;
  const nx = Math.round((B[3] - B[0]) * inv) + 1, ny = Math.round((B[4] - B[1]) * inv) + 1, nz = Math.round((B[5] - B[2]) * inv) + 1, NN = nx * ny * nz;
  const row = typeof o.clay === 'string' ? CLAY[o.clay] : o.clay || null;
  if (typeof o.clay === 'string' && !row) throw new Error(`mpm: no clay row "${o.clay}" (CLAY: ${Object.keys(CLAY).join(', ')})`);
  const E0 = row ? row.E : null, nu0 = row ? row.nu : null;
  const mu = row ? E0 / (2 * (1 + nu0)) : o.mu ?? 1e5, la = row ? E0 * nu0 / ((1 + nu0) * (1 - 2 * nu0)) : o.lambda ?? 9 * mu;
  const flow = o.flowStress ?? (row ? row.flowStress : null), ty = flow != null ? flow / SQ15 : o.yieldStress ?? 1e4;
  const rho = o.density ?? (row ? row.density : 1500), g = o.gravity ?? -9.81, wall = o.wall ?? 2;
  const crackStrain = o.crackStrain ?? (row ? row.crackStrain : Infinity), cracking = isFinite(crackStrain);
  // hardening (round 2, A1): { K, n, eps0 } -> each point's flow stress K (eps_p + eps0)^n; absent = the old perfectly plastic clamp, untouched
  const hard = o.hardening ?? (row ? row.hardening : null) ?? null, SQ23 = Math.sqrt(2 / 3);
  // the frame: the old sticky frame unless any new switch is given (then every face says what it is)
  const newBC = o.floor !== undefined || o.sides !== undefined || o.thin || o.mirror;
  const floorMode = o.floor ?? 'stick', sideMode = o.sides ?? 'stick', thinZ = o.thin === 'z', mir = new Set(o.mirror || []);
  const floorMu = typeof floorMode === 'object' ? floorMode.mu : null;
  const gm = new Float64Array(NN), gv = new Float64Array(3 * NN);
  let N = 0, x = new Float64Array(0), v = new Float64Array(0), C = new Float64Array(0), F = new Float64Array(0), Ft = new Float64Array(0), cr = new Uint8Array(0), eP = new Float64Array(0), crT = new Float64Array(0);
  const vol = (dx * 0.5) ** 3; let pm = vol * rho;                 // 8 points per cell: each is half a cell across
  const balls = [], tools = [];
  let plastic = 0, fracture = 0, damp = 0, firstCrack = null, contact = 0, contactMaxAlong = 0;
  const sim = { nx, ny, nz, dx, get N() { return N; }, get x() { return x; }, get v() { return v; }, get F() { return F; }, balls, tools, t: 0,
    law: { mu, lambda: la, E: row ? E0 : mu * (3 * la + 2 * mu) / (la + mu), nu: row ? nu0 : la / (2 * (la + mu)), yieldNorm: ty, flowStress: ty * SQ15, density: rho, crackStrain, hardening: hard, row: typeof o.clay === 'string' ? o.clay : null },
    floorY: B[1] + wall * dx, skin: o.skin ?? 0, pointContact: o.pointContact ?? ((o.skin ?? 0) > 0), get contactMaxAlong() { return contactMaxAlong; }, get pointMass() { return vol * rho; },
    fill(b) { const pts = []; const h = dx / 2;
      for (let X = b[0] + h / 2; X < b[3]; X += h) for (let Y = b[1] + h / 2; Y < b[4]; Y += h) for (let Z = b[2] + h / 2; Z < b[5]; Z += h) pts.push(X, Y, Z);
      return add(pts); },
    /** clay where inside(x,y,z) is true, on the same half-cell lattice as fill (a ball, a cylinder, any shape) */
    fillWhere(b, inside) { const pts = []; const h = dx / 2;
      for (let X = b[0] + h / 2; X < b[3]; X += h) for (let Y = b[1] + h / 2; Y < b[4]; Y += h) for (let Z = b[2] + h / 2; Z < b[5]; Z += h) if (inside(X, Y, Z)) pts.push(X, Y, Z);
      return add(pts); },
    fillBall(c, r, keep = () => true) { return sim.fillWhere([c[0] - r, c[1] - r, c[2] - r, c[0] + r, c[1] + r, c[2] + r], (X, Y, Z) => (X - c[0]) ** 2 + (Y - c[1]) ** 2 + (Z - c[2]) ** 2 <= r * r && keep(X, Y, Z)); },
    ball(b) { const ball = { r: b.r, mass: b.mass, c: Float64Array.from(b.at), v: Float64Array.from(b.v || [0, 0, 0]), on: true, away() { ball.on = false; } }; balls.push(ball); return ball; },
    /** a TOOL: a hard body that pushes the clay and feels it push back. shape 'box' (size [sx,sy,sz] full sides), 'sphere' (r),
     *  'cylinder' (r, len, axis 'x'|'y'|'z'). Driven: v [vx,vy,vz] (a set speed; change t.v any time). Pushed: mass + force [..] (+ gravity).
     *  grip: 'slip' (the clay slides along it, no friction) | 'stick' (the clay moves with it where it touches). */
    tool(s) { const t = { shape: s.shape, name: s.name || s.shape, c: Float64Array.from(s.at), v: Float64Array.from(s.v || [0, 0, 0]), mass: s.mass ?? null, push: Float64Array.from(s.force || [0, 0, 0]),
        h: s.size ? s.size.map(q => q / 2) : null, r: s.r ?? null, len: s.len ?? null, ax: { x: 0, y: 1, z: 2 }[s.axis || 'y'], grip: s.grip || 'slip', on: true,
        J: new Float64Array(3), Jp: new Float64Array(3), force: new Float64Array(3), forcePoints: new Float64Array(3), deepest: 0, mostForce: 0, workOnClay: 0, away() { t.on = false; } };
      if (!['box', 'sphere', 'cylinder'].includes(t.shape)) throw new Error('mpm tool: shape "box", "sphere" or "cylinder"');
      if (t.shape === 'box' && !(t.h && t.h.length === 3)) throw new Error('mpm tool: a box needs size [sx, sy, sz] (m)');
      if (t.shape !== 'box' && !(t.r > 0)) throw new Error('mpm tool: a sphere or cylinder needs r (m)');
      if (t.shape === 'cylinder' && !(t.len > 0)) throw new Error('mpm tool: a cylinder needs len (m)');
      tools.push(t); return t; },
    safeDt() { return 0.3 * dx / Math.sqrt((la + 2 * mu) / (pm / vol)); },
    step(dt) { stepOnce(dt); sim.t += dt; },
    run(sec, dt = sim.safeDt(), each) { const n = Math.ceil(sec / dt); for (let i = 0; i < n; i++) { stepOnce(dt); sim.t += dt; if (each) each(sim); } },
    /** the crack event: every cracked point, when the first one went, where, and how far the cracked set runs */
    cracks() { let n = 0; const bx = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity];
      for (let p = 0; p < N; p++) if (cr[p]) { n++; for (let d = 0; d < 3; d++) { bx[d] = Math.min(bx[d], x[3 * p + d]); bx[3 + d] = Math.max(bx[3 + d], x[3 * p + d]); } }
      return { count: n, share: N ? n / N : 0, first_s: firstCrack ? firstCrack.t : null, firstAt: firstCrack ? firstCrack.at : null, firstStrain: firstCrack ? firstCrack.strain : null,
        box: n ? bx : null, along_m: n ? Math.max(bx[3] - bx[0], bx[4] - bx[1], bx[5] - bx[2]) : 0 }; },
    isCracked: p => cr[p] === 1,
    plasticStrain: p => hard ? eP[p] : null,   // the von Mises plastic strain of point p (hardening rows only)
    /** the Kirchhoff stress of point p now (Pa, 3x3 row-major), its yield clamp applied as the next step will (a read; changes nothing) */
    stress(p) { const f = Float64Array.from(F.subarray(9 * p, 9 * p + 9)); svd(f); let tr = 0; for (let k = 0; k < 3; k++) { Ep[k] = Math.log(S[k]); tr += Ep[k]; }
      const m3 = tr / 3, dd = [Ep[0] - m3, Ep[1] - m3, Ep[2] - m3], dn = Math.hypot(...dd), yN = hard ? hard.K * (eP[p] + hard.eps0) ** hard.n / SQ15 / (2 * mu) : ty / (2 * mu); if (dn > yN) for (let k = 0; k < 3; k++) Ep[k] -= (dn - yN) / dn * dd[k];
      if (cr[p]) { for (let k = 0; k < 3; k++) Ep[k] = Math.log(S[k]); crushed(Ep[0] + Ep[1] + Ep[2]); } else { tr = Ep[0] + Ep[1] + Ep[2]; for (let k = 0; k < 3; k++) sp[k] = 2 * mu * Ep[k] + la * tr; }
      const out = new Float64Array(9); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { let q = 0; for (let k = 0; k < 3; k++) q += U[3 * i + k] * sp[k] * U[3 * j + k]; out[3 * i + j] = q; } return out; },
    /** total log stretch of point p from its start (largest principal), only when cracking is on */
    stretch(p) { return cracking ? maxLogStretch(Ft.subarray(9 * p, 9 * p + 9)) : null; },
    columnTop(cx, cz, r) { let top = -Infinity; for (let p = 0; p < N; p++) if ((x[3 * p] - cx) ** 2 + (thinZ ? 0 : (x[3 * p + 2] - cz) ** 2) <= r * r) top = Math.max(top, x[3 * p + 1]); return top; },
    bounds() { const b = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]; for (let p = 0; p < N; p++) for (let d = 0; d < 3; d++) { b[d] = Math.min(b[d], x[3 * p + d]); b[3 + d] = Math.max(b[3 + d], x[3 * p + d]); } return b; },
    /** energy now (J): kinetic, elastic (Hencky), gravity (from y = 0), plastic work so far, the tools' work on the clay so far */
    energy() { let ke = 0, el = 0, pe = 0; const m0 = vol * rho;
      for (let p = 0; p < N; p++) { ke += 0.5 * m0 * (v[3 * p] ** 2 + v[3 * p + 1] ** 2 + v[3 * p + 2] ** 2); pe += -m0 * g * x[3 * p + 1];
        svd(F.subarray(9 * p, 9 * p + 9)); let tr = 0, e2 = 0; for (let k = 0; k < 3; k++) { Ep[k] = Math.log(S[k]); tr += Ep[k]; } if (cr[p]) { el += crushedPsi(); continue; } for (let k = 0; k < 3; k++) e2 += (Ep[k] - tr / 3) ** 2; el += vol * (mu * e2 + 0.5 * la * tr * tr); }
      return { kinetic: ke, elastic: el, gravity: pe, plastic, fracture, contact, toolWork: tools.reduce((s, t) => s + t.workOnClay, 0) }; },
    /** THE SETTLED PATH: the end shape under a push, in pseudo-time. The clay is made heavy (massScale) and damped (damping: the share of
     *  every grid speed taken away each step) so it creeps to rest; the tool is driven to `to` at `speed` (pseudo m/s) and held there, or
     *  pushed by `force` until it stops. Ends when the tool is there and the fastest point is slower than `still` (pseudo m/s). The
     *  clay's law, its floor and its cracking are the same as the full path: only inertia is thrown away (it is a statics solve).
     *  WHAT IT IS GOOD FOR (round 2, A2, checked on the press slab 16 -> 12 mm against the full run): the HEIGHT (end height within
     *  0.15 mm, 1.2%) and the plastic work (2%). NOT the side spread (6% off) and NOT the force (its resting push read 10% low): use the
     *  full path for those. The result says so in `goodFor`; `force` is returned only as `forceNotForKeys`. */
    settle(s = {}) { const k = s.massScale ?? 100, dmp = s.damping ?? 0.02, still = s.still ?? 2e-4, maxSteps = s.maxSteps ?? 200000, t = s.tool || null, speed = s.speed ?? 0.05;
      const saved = pm, savedV = t ? Float64Array.from(t.v) : null, savedMass = t ? t.mass : null, savedPush = t ? Float64Array.from(t.push) : null;
      pm = vol * rho * k; damp = dmp; const dt = sim.safeDt(); let steps = 0, reached = !t || !s.to, calm = 0;
      if (t && s.force) { t.mass = (s.toolMass ?? 0.01) * k; t.push.set(s.force); t.v.fill(0); }
      try { while (steps < maxSteps) {
          if (t && s.to && !reached) { const d = [0, 1, 2].map(i => s.to[i] - t.c[i]), L = Math.hypot(...d); if (L <= speed * dt) { t.v.fill(0); t.c.set(s.to); reached = true; } else for (let i = 0; i < 3; i++) t.v[i] = d[i] / L * speed; }
          stepOnce(dt); steps++;
          let vmax = 0; for (let p = 0; p < 3 * N; p++) vmax = Math.max(vmax, Math.abs(v[p])); if (t && s.force) vmax = Math.max(vmax, Math.hypot(t.v[0], t.v[1], t.v[2]));
          calm = reached && vmax < still ? calm + 1 : 0; if (calm >= 20) break; }
      } finally { pm = saved; damp = 0; v.fill(0); C.fill(0); if (t) { t.v.set(savedV); t.mass = savedMass; t.push.set(savedPush); } }
      return { steps, reached, calm: calm >= 20, forceNotForKeys: t ? Array.from(t.force) : null, pseudoTime: steps * dt, goodFor: 'the end height and the plastic work (press slab: 1.2%, 2% of the full run); not the side spread (6%) or the force (10%): full path for those' }; } };
  function add(pts) { const n0 = N, n = pts.length / 3; N += n;
    const grow = (a, k, T = Float64Array) => { const r = new T(k * N); r.set(a); return r; };
    x = grow(x, 3); v = grow(v, 3); C = grow(C, 9); F = grow(F, 9); Ft = grow(Ft, 9); cr = grow(cr, 1, Uint8Array); if (hard) eP = grow(eP, 1); x.set(pts, 3 * n0);
    for (let p = n0; p < N; p++) { F[9 * p] = F[9 * p + 4] = F[9 * p + 8] = 1; Ft[9 * p] = Ft[9 * p + 4] = Ft[9 * p + 8] = 1; } return n; }

  // --- 3x3 helpers (row-major) ---
  const U = new Float64Array(9), V = new Float64Array(9), S = new Float64Array(3), A = new Float64Array(9), T9 = new Float64Array(9);
  function eigSym(a, vec, val) {           // Jacobi: a symmetric (destroyed) -> eigenvectors in vec's columns, eigenvalues in val
    vec.fill(0); vec[0] = vec[4] = vec[8] = 1;
    for (let sweep = 0; sweep < 12; sweep++) {
      const off = a[1] * a[1] + a[2] * a[2] + a[5] * a[5]; if (off < 1e-30) break;
      for (const [p, q] of [[0, 1], [0, 2], [1, 2]]) { const apq = a[3 * p + q]; if (Math.abs(apq) < 1e-300) continue;
        const app = a[4 * p], aqq = a[4 * q], th = (aqq - app) / (2 * apq), t = Math.sign(th || 1) / (Math.abs(th) + Math.sqrt(th * th + 1)), c = 1 / Math.sqrt(t * t + 1), s = t * c;
        for (let k = 0; k < 3; k++) { const akp = a[3 * k + p], akq = a[3 * k + q]; a[3 * k + p] = c * akp - s * akq; a[3 * k + q] = s * akp + c * akq; }
        for (let k = 0; k < 3; k++) { const apk = a[3 * p + k], aqk = a[3 * q + k]; a[3 * p + k] = c * apk - s * aqk; a[3 * q + k] = s * apk + c * aqk; }
        for (let k = 0; k < 3; k++) { const vkp = vec[3 * k + p], vkq = vec[3 * k + q]; vec[3 * k + p] = c * vkp - s * vkq; vec[3 * k + q] = s * vkp + c * vkq; } } }
    val[0] = a[0]; val[1] = a[4]; val[2] = a[8]; }
  function svd(f) {                         // F = U diag(S) V^T
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) A[3 * i + j] = f[i] * f[j] + f[3 + i] * f[3 + j] + f[6 + i] * f[6 + j];   // F^T F
    eigSym(A, V, S);
    for (let k = 0; k < 3; k++) { const s = Math.sqrt(Math.max(S[k], 1e-20)); S[k] = s;
      for (let i = 0; i < 3; i++) U[3 * i + k] = (f[3 * i] * V[k] + f[3 * i + 1] * V[3 + k] + f[3 * i + 2] * V[6 + k]) / s; } }

  /** ln of the largest singular value of a 3x3 (row-major): the largest principal log stretch. Closed-form eigenvalues of M^T M (trig). */
  const MM = new Float64Array(9);
  function maxLogStretch(f) {
    for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) MM[3 * i + j] = f[i] * f[j] + f[3 + i] * f[3 + j] + f[6 + i] * f[6 + j];
    const a = MM, p1 = a[1] * a[1] + a[2] * a[2] + a[5] * a[5], q = (a[0] + a[4] + a[8]) / 3; let lmax;
    if (p1 < 1e-30) lmax = Math.max(a[0], a[4], a[8]);
    else { const p2 = (a[0] - q) ** 2 + (a[4] - q) ** 2 + (a[8] - q) ** 2 + 2 * p1, p = Math.sqrt(p2 / 6), b0 = (a[0] - q) / p, b4 = (a[4] - q) / p, b8 = (a[8] - q) / p, b1 = a[1] / p, b2 = a[2] / p, b5 = a[5] / p;
      const r = Math.max(-1, Math.min(1, (b0 * (b4 * b8 - b5 * b5) - b1 * (b1 * b8 - b5 * b2) + b2 * (b1 * b5 - b4 * b2)) / 2)), phi = Math.acos(r) / 3; lmax = q + 2 * p * Math.cos(phi); }
    return 0.5 * Math.log(Math.max(lmax, 1e-20)); }
  /** a tool's signed distance (m, < 0 inside) and outward normal at a world point */
  const TN = new Float64Array(3);
  function toolSd(t, px, py, pz) { const dxp = px - t.c[0], dyp = py - t.c[1], dzp = pz - t.c[2];
    if (t.shape === 'sphere') { const d = Math.hypot(dxp, dyp, dzp); if (d < 1e-12) { TN[0] = 0; TN[1] = 1; TN[2] = 0; return -t.r; } TN[0] = dxp / d; TN[1] = dyp / d; TN[2] = dzp / d; return d - t.r; }
    const P = [dxp, dyp, dzp];
    if (t.shape === 'box') { let best = -Infinity, k = 0; for (let i = 0; i < 3; i++) { const q = Math.abs(P[i]) - t.h[i]; if (q > best) { best = q; k = i; } }
      TN[0] = TN[1] = TN[2] = 0; TN[k] = Math.sign(P[k]) || 1; return best; }   // (used only where it is < 0: inside, the nearest face)
    const a = t.ax, o1 = (a + 1) % 3, o2 = (a + 2) % 3, rr = Math.hypot(P[o1], P[o2]), dr = rr - t.r, da = Math.abs(P[a]) - t.len / 2;
    TN[0] = TN[1] = TN[2] = 0; if (dr >= da) { if (rr < 1e-12) TN[o1] = 1; else { TN[o1] = P[o1] / rr; TN[o2] = P[o2] / rr; } return dr; } TN[a] = Math.sign(P[a]) || 1; return da; }

  const w = new Float64Array(9), base = new Int32Array(3), fx = new Float64Array(3), tau = new Float64Array(9), Ep = new Float64Array(3), sp = new Float64Array(3);
  // A cracked point (round 2, A3, Dec 3): rubble that carries no pull. Its stress and its stored energy come from the SQUEEZING parts of its
  // strain only (the spectral no-tension split: psi = la/2 <tr>-^2 + mu sum <E_k>-^2, stress = its derivative: Miehe et al. 2010 / Amor
  // et al. 2009, RECALLED), and it does no plastic flow. So its stress IS the slope of its energy: a stretch it is given costs nothing and
  // stores nothing. Before this the clay kept the pull in F (stress cut, energy not): 0.948 J "unpaid" on 0.058 J of tool work (Hard Poke),
  // and the clamp counted plastic work on that phantom pull (plastic 0.072 J > 0.058 J put in).
  const neg = q => q < 0 ? q : 0;
  function crushed(tr) { for (let k = 0; k < 3; k++) sp[k] = 2 * mu * neg(Ep[k]) + la * neg(tr); }
  const crushedPsi = () => { const t = Ep[0] + Ep[1] + Ep[2]; return vol * (0.5 * la * neg(t) ** 2 + mu * (neg(Ep[0]) ** 2 + neg(Ep[1]) ** 2 + neg(Ep[2]) ** 2)); };
  function stepOnce(dt) {
    gm.fill(0); gv.fill(0);
    const k4 = 4 * inv * inv, yieldNorm = ty / (2 * mu), skin = sim.skin;
    // particle -> grid
    for (let p = 0; p < N; p++) {
      const f = F.subarray(9 * p, 9 * p + 9);
      // the clay law: log strain, clamp its twist to the yield, rebuild F, and its stress
      svd(f); let tr = 0; for (let k = 0; k < 3; k++) { Ep[k] = Math.log(S[k]); tr += Ep[k]; }
      let opened = false;
      const m3 = tr / 3, d0 = Ep[0] - m3, d1 = Ep[1] - m3, d2 = Ep[2] - m3, dn = Math.sqrt(d0 * d0 + d1 * d1 + d2 * d2);
      const yN = hard ? hard.K * (eP[p] + hard.eps0) ** hard.n / SQ15 / (2 * mu) : yieldNorm;   // this point's yield (hardening: from its own plastic strain)
      if (!cr[p] && dn > yN) { const k = (dn - yN) / dn; Ep[0] -= k * d0; Ep[1] -= k * d1; Ep[2] -= k * d2;
        plastic += vol * mu * (dn * dn - yN * yN);
        if (hard) eP[p] += SQ23 * (dn - yN);   // von Mises equivalent plastic strain
        opened = true; }
      if (opened) for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { let s = 0; for (let k2 = 0; k2 < 3; k2++) s += U[3 * i + k2] * Math.exp(Ep[k2]) * V[3 * j + k2]; f[3 * i + j] = s; }
      tr = Ep[0] + Ep[1] + Ep[2];
      if (cr[p]) crushed(tr); else for (let k2 = 0; k2 < 3; k2++) sp[k2] = 2 * mu * Ep[k2] + la * tr;   // a cracked point carries no pull (round 2: see crushed)
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) { let s = 0; for (let k2 = 0; k2 < 3; k2++) s += U[3 * i + k2] * sp[k2] * U[3 * j + k2]; tau[3 * i + j] = s; }
      // affine momentum (MLS-MPM): -dt vol 4/dx^2 tau + m C
      const c = C.subarray(9 * p, 9 * p + 9); for (let i = 0; i < 9; i++) T9[i] = -dt * vol * k4 * tau[i] + pm * c[i];
      for (let d = 0; d < 3; d++) { const gx = (x[3 * p + d] - B[d]) * inv; base[d] = Math.floor(gx - 0.5); fx[d] = gx - base[d];
        w[3 * d] = 0.5 * (1.5 - fx[d]) ** 2; w[3 * d + 1] = 0.75 - (fx[d] - 1) ** 2; w[3 * d + 2] = 0.5 * (fx[d] - 0.5) ** 2; }
      const vx = v[3 * p], vy = v[3 * p + 1], vz = v[3 * p + 2];
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) {
        const I = base[0] + i, J = base[1] + j, K = base[2] + k; if (I < 0 || J < 0 || K < 0 || I >= nx || J >= ny || K >= nz) continue;
        const wt = w[i] * w[3 + j] * w[6 + k], ex = (i - fx[0]) * dx, ey = (j - fx[1]) * dx, ez = (k - fx[2]) * dx, n = I + nx * (J + ny * K);
        gv[3 * n] += wt * (pm * vx + T9[0] * ex + T9[1] * ey + T9[2] * ez);
        gv[3 * n + 1] += wt * (pm * vy + T9[3] * ex + T9[4] * ey + T9[5] * ez);
        gv[3 * n + 2] += wt * (pm * vz + T9[6] * ex + T9[7] * ey + T9[8] * ez);
        gm[n] += wt * pm; } }
    // grid: momentum -> velocity, gravity, the frame, the ball, the tools
    for (const b of balls) if (b.on) { b.J = [0, 0, 0]; }
    for (const t of tools) { t.J.fill(0); t.Jp.fill(0); }
    for (let K = 0; K < nz; K++) for (let J = 0; J < ny; J++) for (let I = 0; I < nx; I++) { const n = I + nx * (J + ny * K), m = gm[n]; if (m <= 0) continue;
      let ux = gv[3 * n] / m, uy = gv[3 * n + 1] / m + dt * g, uz = gv[3 * n + 2] / m;
      if (!newBC) { if (J < wall || I < wall || K < wall || I >= nx - wall || K >= nz - wall) { ux = uy = uz = 0; } }          // the frame and the table: sticky (the old frame)
      else {
        if (thinZ) uz = 0;                                                                                // a slab: plane strain
        if (mir.has('x') && I <= wall) ux = 0; if (mir.has('z') && !thinZ && K <= wall) uz = 0;            // mirror planes at node `wall`
        const sideX = (!mir.has('x') && I < wall) || I >= nx - wall, sideZ = !thinZ && ((!mir.has('z') && K < wall) || K >= nz - wall);
        if (sideX || sideZ) { if (sideMode === 'stick') ux = uy = uz = 0; else { if (sideX) ux = 0; if (sideZ) uz = 0; } }
        if (J <= wall) { if (floorMode === 'stick')   /* the node ON the board counts too: the same one-cell contact skin as the tools (CLAY-A.md) */ ux = uy = uz = 0;
          else if (uy < 0) { const vn = uy; uy = 0; if (floorMu != null) { const vt = Math.hypot(ux, uz); if (vt <= -floorMu * vn) ux = uz = 0; else { const s = (vt + floorMu * vn) / vt; ux *= s; uz *= s; } } } } }
      if (J >= ny - wall && uy > 0) uy = 0;
      for (const b of balls) { if (!b.on) continue; const px = B[0] + I * dx - b.c[0], py = B[1] + J * dx - b.c[1], pz = B[2] + K * dx - b.c[2], d = Math.hypot(px, py, pz);
        if (d < b.r && d > 1e-12) { const nxv = px / d, nyv = py / d, nzv = pz / d, rel = (ux - b.v[0]) * nxv + (uy - b.v[1]) * nyv + (uz - b.v[2]) * nzv;
          if (rel < 0) { ux -= rel * nxv; uy -= rel * nyv; uz -= rel * nzv; b.J[0] += m * rel * nxv; b.J[1] += m * rel * nyv; b.J[2] += m * rel * nzv; } } }   // clay stops going into the ball; the ball feels it

      for (const t of tools) { if (!t.on) continue; const d = toolSd(t, B[0] + I * dx, B[1] + J * dx, B[2] + K * dx); if (d >= skin) continue;
        const bx = ux, by = uy, bz = uz;
        if (t.grip === 'stick') { ux = t.v[0]; uy = t.v[1]; uz = t.v[2]; }
        else { const rel = (ux - t.v[0]) * TN[0] + (uy - t.v[1]) * TN[1] + (uz - t.v[2]) * TN[2], f = d > 0 ? 1 - d / skin : 1; if (rel < 0) { ux -= f * rel * TN[0]; uy -= f * rel * TN[1]; uz -= f * rel * TN[2]; } }
        if (thinZ) uz = 0; t.J[0] += m * (bx - ux); t.J[1] += m * (by - uy); t.J[2] += m * (bz - uz); }   // the momentum the tool took from the clay = its push on the tool
      if (damp) { ux *= 1 - damp; uy *= 1 - damp; uz *= 1 - damp; }   // the settled path only (a statics solve, not a material)
      gv[3 * n] = ux; gv[3 * n + 1] = uy; gv[3 * n + 2] = uz; }
    for (const b of balls) { if (!b.on) continue; for (let d = 0; d < 3; d++) b.v[d] += b.J[d] / b.mass; b.v[1] += dt * g; for (let d = 0; d < 3; d++) b.c[d] += dt * b.v[d];
      const floor = B[1] + wall * dx + b.r; if (b.c[1] < floor) { b.c[1] = floor; if (b.v[1] < 0) b.v[1] = 0; } }   // the table under the clay stops the ball too
    for (const t of tools) { if (!t.on) continue; for (let d = 0; d < 3; d++) t.force[d] = t.J[d] / dt;
      t.workOnClay += -(t.J[0] * t.v[0] + t.J[1] * t.v[1] + t.J[2] * t.v[2]); t.mostForce = Math.max(t.mostForce, Math.hypot(t.force[0], t.force[1], t.force[2]));
      if (t.mass) { for (let d = 0; d < 3; d++) t.v[d] += (t.J[d] + t.push[d] * dt) / t.mass; t.v[1] += dt * g; }
      for (let d = 0; d < 3; d++) t.c[d] += dt * t.v[d]; }
    // grid -> particle
    for (let p = 0; p < N; p++) {
      for (let d = 0; d < 3; d++) { const gx = (x[3 * p + d] - B[d]) * inv; base[d] = Math.floor(gx - 0.5); fx[d] = gx - base[d];
        w[3 * d] = 0.5 * (1.5 - fx[d]) ** 2; w[3 * d + 1] = 0.75 - (fx[d] - 1) ** 2; w[3 * d + 2] = 0.5 * (fx[d] - 0.5) ** 2; }
      let vx = 0, vy = 0, vz = 0; const c = C.subarray(9 * p, 9 * p + 9); c.fill(0);
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) for (let k = 0; k < 3; k++) {
        const I = base[0] + i, J = base[1] + j, K = base[2] + k; if (I < 0 || J < 0 || K < 0 || I >= nx || J >= ny || K >= nz) continue;
        const wt = w[i] * w[3 + j] * w[6 + k], n = I + nx * (J + ny * K), ux = gv[3 * n], uy = gv[3 * n + 1], uz = gv[3 * n + 2], ex = (i - fx[0]) * dx, ey = (j - fx[1]) * dx, ez = (k - fx[2]) * dx;
        vx += wt * ux; vy += wt * uy; vz += wt * uz;
        c[0] += k4 * wt * ux * ex; c[1] += k4 * wt * ux * ey; c[2] += k4 * wt * ux * ez; c[3] += k4 * wt * uy * ex; c[4] += k4 * wt * uy * ey; c[5] += k4 * wt * uy * ez; c[6] += k4 * wt * uz * ex; c[7] += k4 * wt * uz * ey; c[8] += k4 * wt * uz * ez; }
      // CONTACT ON THE POINTS (round 5, Dec 3; coordinator decision JOB-CLAY.md 23:50): one-sided, velocity only. A point stands for a dx/2
      // cube, so its surface is dx/4 from its centre; phi = the tool's distance to the point's NEXT centre - dx/4. If phi < 0 and the point
      // moves INTO the tool (rel < 0, against the tool's own speed), that part of its speed goes: v -= rel n. The part along the face stays
      // (no friction on points: a stick tool's grip stays on the grid), a point moving off is left alone (never pulls), x is never set.
      // The clay's push on the tool (m rel n) joins the SAME tool's force, work and (with mass) speed after this loop; the kinetic energy
      // the stop takes, 1/2 m rel^2 (in the tool's frame), is CONTACT dissipation, booked apart (energy().contact), never as tool work.
      // Stomakhin et al. 2013 (MPM snow, ACM TOG 32(4)): colliders on the grid and again on the particles before they move, RECALLED (GAP).
      // Off without a skin: the old path is bit-identical. Grid floor, walls and balls stay grid-only.
      // GAP (round 5, Hard Poke fool 4): C and F are left as the grid made them, so a face point that is stopped keeps being squashed in
      // its F: mid-push the face rows' recorded stretch runs ahead of their width (+16% at 13 of 16.25 mm) and the first crack lands there.
      if (sim.pointContact) for (const t of tools) { if (!t.on) continue;
        const ph = toolSd(t, x[3 * p] + dt * vx, x[3 * p + 1] + dt * vy, x[3 * p + 2] + dt * vz) - dx / 4; if (ph >= 0) continue;
        let n0 = TN[0], n1 = TN[1], n2 = thinZ ? 0 : TN[2]; const nn = Math.hypot(n0, n1, n2); if (nn < 1e-12) continue; n0 /= nn; n1 /= nn; n2 /= nn;
        const rel = (vx - t.v[0]) * n0 + (vy - t.v[1]) * n1 + (vz - t.v[2]) * n2; if (rel >= 0) { if (-ph > t.deepest) t.deepest = -ph; continue; }   /* a point inside and moving off still counts for the deepest read */
        const ox = vx, oy = vy, oz = vz; vx -= rel * n0; vy -= rel * n1; vz -= rel * n2;
        const ax = vx - ox, ay = vy - oy, az = vz - oz, an = ax * n0 + ay * n1 + az * n2; contactMaxAlong = Math.max(contactMaxAlong, Math.hypot(ax - an * n0, ay - an * n1, az - an * n2));
        t.Jp[0] += pm * rel * n0; t.Jp[1] += pm * rel * n1; t.Jp[2] += pm * rel * n2; contact += 0.5 * pm * rel * rel;
        const after = toolSd(t, x[3 * p] + dt * vx, x[3 * p + 1] + dt * vy, x[3 * p + 2] + dt * vz) - dx / 4; if (-after > t.deepest) t.deepest = -after; }
      v[3 * p] = vx; v[3 * p + 1] = vy; v[3 * p + 2] = vz; x[3 * p] += dt * vx; x[3 * p + 1] += dt * vy; x[3 * p + 2] += dt * vz;
      const f = F.subarray(9 * p, 9 * p + 9); for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) T9[3 * i + j] = (i === j ? 1 : 0) + dt * c[3 * i + j];
      for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) A[3 * i + j] = T9[3 * i] * f[j] + T9[3 * i + 1] * f[3 + j] + T9[3 * i + 2] * f[6 + j];
      f.set(A);
      if (cracking) { const ft = Ft.subarray(9 * p, 9 * p + 9);   // the total stretch from the start (elastic + plastic): the crack test (Dec 3)
        for (let i = 0; i < 3; i++) for (let j = 0; j < 3; j++) A[3 * i + j] = T9[3 * i] * ft[j] + T9[3 * i + 1] * ft[3 + j] + T9[3 * i + 2] * ft[6 + j];
        ft.set(A);
        if (!cr[p]) { const e = maxLogStretch(ft); if (e > crackStrain) { cr[p] = 1; { svd(f); let t = 0; for (let k = 0; k < 3; k++) { Ep[k] = Math.log(S[k]); t += Ep[k]; } const m = t / 3; fracture += vol * (mu * ((Ep[0] - m) ** 2 + (Ep[1] - m) ** 2 + (Ep[2] - m) ** 2) + 0.5 * la * t * t) - crushedPsi(); }   /* the elastic energy the crack lets go: dissipated (round 2) */ if (!firstCrack) firstCrack = { t: sim.t + dt, at: [x[3 * p], x[3 * p + 1], x[3 * p + 2]], strain: e }; } } } }
    // the points' push (round 5) joins the same tool's force, work and speed: one tool, one force (grid part + point part)
    if (sim.pointContact) for (const t of tools) { if (!t.on) continue; for (let d = 0; d < 3; d++) { t.forcePoints[d] = t.Jp[d] / dt; t.force[d] += t.Jp[d] / dt; }
      t.workOnClay += -(t.Jp[0] * t.v[0] + t.Jp[1] * t.v[1] + t.Jp[2] * t.v[2]); t.mostForce = Math.max(t.mostForce, Math.hypot(t.force[0], t.force[1], t.force[2]));
      if (t.mass) for (let d = 0; d < 3; d++) t.v[d] += t.Jp[d] / t.mass; }
  }
  return sim;
}
