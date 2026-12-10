

export const RECEIPTS = {
  recipe: 'PyElastica RodSelfContact (MIT, GazzolaLab, commit 2626d91c3926311a401afbf9ec22327838b93299) [THEORY, SOURCED; read only]',
  skip: '1 + ceil(0.8 pi r / l) [SOURCED: _calculate_contact_forces_self_rod]',
  closest: 'closest points of two segments [SOURCED as a method: _find_min_dist; our own code]',
  weights: '(1-s), s by the contact point [OURS, O1]',
  k: 'caller-given; first choice E x ds [SETUP, ESTIMATE, O2]',
  nu: '0 [OURS, O3]',
};

/** near-neighbour skip per link: 1 + ceil(0.8 pi r_i / l_i) [SOURCED]. r, l: per-link radius and length (arrays or l a number). */
export function skipLinks(r, l) {
  const n = r.length, s = new Int32Array(n);
  for (let i = 0; i < n; i++) { const li = typeof l === 'number' ? l : l[i]; s[i] = 1 + Math.ceil(0.8 * Math.PI * r[i] / li); }
  return s;
}

/** closest points of segments P = a + s (b - a) and Q = c + t (d - c), s, t in [0, 1] (planar). Returns { s, t, dx, dy, dist } with
 *  (dx, dy) = P(s) - Q(t). Our own code (clamped least squares, then the end cases). [THEORY: standard geometry] */
export function segmentClosest(ax, ay, bx, by, cx, cy, dx, dy) {
  const ux = bx - ax, uy = by - ay, vx = dx - cx, vy = dy - cy, wx = ax - cx, wy = ay - cy;
  const A = ux * ux + uy * uy, B = ux * vx + uy * vy, C = vx * vx + vy * vy, D = ux * wx + uy * wy, E = vx * wx + vy * wy;
  const den = A * C - B * B; let s, t;
  const cl = (x) => (x < 0 ? 0 : x > 1 ? 1 : x);
  if (A <= 0 && C <= 0) { s = 0; t = 0; }
  else if (A <= 0) { s = 0; t = cl(E / C); }
  else if (C <= 0) { t = 0; s = cl(-D / A); }
  else {
    s = den > 1e-14 * A * C ? cl((B * E - C * D) / den) : 0;   // near-parallel: start from s = 0
    t = (B * s + E) / C;
    if (t < 0) { t = 0; s = cl(-D / A); } else if (t > 1) { t = 1; s = cl((B - D) / A); }
  }
  const px = ax + s * ux - (cx + t * vx), py = ay + s * uy - (cy + t * vy);
  return { s, t, dx: px, dy: py, dist: Math.hypot(px, py) };
}

/** the pushes. x, y: node positions (n+1); r: per-link radius (n); skip: per-link skip (n); k: spring [N/m].
 *  ADDS each node's push into fx, fy (length n+1). Returns { U (store, J), pairs (touching), deepest (max gamma / (r_i + r_j)), list }.
 *  Pair (i, j), i > j, is tried when r_i + r_j > 0 (a zero-width link is a line) and i - j >= max(skip_i, skip_j). gamma = r_i + r_j - distance; if gamma > 0:
 *  F = k gamma along (P_i - P_j)/distance on link i, -F on link j, each shared (1-s), s / (1-t), t by its nodes [O1]. */
export function capsulePairForces(x, y, r, skip, k, fx, fy, keepList = false) {
  const n = r.length; let U = 0, pairs = 0, deepest = 0; const list = keepList ? [] : null;
  for (let i = 0; i < n; i++) {
    for (let j = 0; j < i; j++) {
      if (!(r[i] + r[j] > 0) || i - j < (skip[i] > skip[j] ? skip[i] : skip[j])) continue;
      const R = r[i] + r[j];
      // cheap reject: both centre lines lie inside the circles round their midpoints
      const mx = (x[i] + x[i + 1] - x[j] - x[j + 1]) / 2, my = (y[i] + y[i + 1] - y[j] - y[j + 1]) / 2;
      const hi = Math.hypot(x[i + 1] - x[i], y[i + 1] - y[i]) / 2, hj = Math.hypot(x[j + 1] - x[j], y[j + 1] - y[j]) / 2;
      if (Math.hypot(mx, my) >= R + hi + hj) continue;
      const c = segmentClosest(x[i], y[i], x[i + 1], y[i + 1], x[j], y[j], x[j + 1], y[j + 1]);
      const g = R - c.dist; if (!(g > 0)) continue;
      let nx, ny;
      if (c.dist > 1e-12 * R) { nx = c.dx / c.dist; ny = c.dy / c.dist; }
      else {   // the centre lines meet: push across link j, towards link i's middle (the two points coincide, so still no net turn)
        const ex = x[j + 1] - x[j], ey = y[j + 1] - y[j], el = Math.hypot(ex, ey) || 1; nx = -ey / el; ny = ex / el;
        const side = ((x[i] + x[i + 1]) / 2 - x[j]) * nx + ((y[i] + y[i + 1]) / 2 - y[j]) * ny; if (side < 0) { nx = -nx; ny = -ny; } }
      const F = k * g, Fx = F * nx, Fy = F * ny;
      fx[i] += (1 - c.s) * Fx; fy[i] += (1 - c.s) * Fy; fx[i + 1] += c.s * Fx; fy[i + 1] += c.s * Fy;
      fx[j] -= (1 - c.t) * Fx; fy[j] -= (1 - c.t) * Fy; fx[j + 1] -= c.t * Fx; fy[j + 1] -= c.t * Fy;
      U += 0.5 * k * g * g; pairs++; if (g / R > deepest) deepest = g / R;
      if (list) list.push({ i, j, gamma: g, s: c.s, t: c.t, F });
    }
  }
  return { U, pairs, deepest, list };
}

/** the store alone: sum 1/2 k gamma^2 over touching pairs (same pair rule) [OURS, O3]. Returns { U, pairs, deepest }. */
export function capsuleEnergy(x, y, r, skip, k) {
  const n = r.length, fx = new Float64Array(n + 1), fy = new Float64Array(n + 1);
  const o = capsulePairForces(x, y, r, skip, k, fx, fy); return { U: o.U, pairs: o.pairs, deepest: o.deepest };
}

/** smallest whole n with (dt / n) sqrt(k / m_i) < limit over links that can touch (r_i + r_j > 0 for some j: every link, once any r > 0) [SETUP]. mass: per-link mass. */
export function stableSubsteps(dt, k, mass, r, limit = 0.3) {
  let w = 0, at = -1; const anyR = r.some((x) => x > 0);
  for (let i = 0; i < mass.length; i++) if ((r[i] > 0 || anyR) && mass[i] > 0) { const o = dt * Math.sqrt(k / mass[i]); if (o > w) { w = o; at = i; } }
  const n = Math.max(1, Math.floor(w / limit) + 1);
  return { n, omegaDt: w, omegaDtSub: w / n, worstLink: at, limit };
}

/** does the centre line cross itself? (links |i - j| >= 2 properly intersect; the same test as Ouroboros Check's segx) */
export function centreLineCrosses(x, y) {
  const n = x.length - 1; const cr = (ax, ay, bx, by) => ax * by - ay * bx;
  for (let i = 0; i < n; i++) for (let j = i + 2; j < n; j++) {
    const dx1 = x[i + 1] - x[i], dy1 = y[i + 1] - y[i], dx2 = x[j + 1] - x[j], dy2 = y[j + 1] - y[j];
    const o1 = cr(dx1, dy1, x[j] - x[i], y[j] - y[i]), o2 = cr(dx1, dy1, x[j + 1] - x[i], y[j + 1] - y[i]);
    const o3 = cr(dx2, dy2, x[i] - x[j], y[i] - y[j]), o4 = cr(dx2, dy2, x[i + 1] - x[j], y[i + 1] - y[j]);
    if (o1 * o2 < 0 && o3 * o4 < 0) return true;
  }
  return false;
}
