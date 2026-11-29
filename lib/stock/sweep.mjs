

// it would hit. Catches what a still never shows: an incline through a landing, a girder across a floor opening, a belt through a wall.
//
//   import { sweep, obb } from '<stock>/sweep.mjs';
//   sweep({ path: [[x,y,z], ...],           // the CENTRE LINE OF THE BOTTOM of the thing (e.g. a belt's top), metres
//           parts,                          // boxes / bars / cylinders: { t:'box', p, s, ry } | { t:'bar', a, b, w, d, side } | { t:'cyl', p, r, len, axis } (+ tag)

//           soft: /regexp of tags/,         // parts it may touch (the conveyor it rides on, ropes, glass ...)
//           doors: { wall: /tags/, door: /tags/ },   // a wall tag is passable inside a door-tag part
//           dial: 0.1 })                    // THE DIAL: the step along the path, m (smaller = slower, finer)
//   -> { hits: [{ tag, at (m along), q: [x,y,z] }], samples, parts }
// The box is filled with balls (3 across x 2 up), each tested against each part's own oriented box. Cylinders are tested as their box.
const sub = (a, b) => [a[0] - b[0], a[1] - b[1], a[2] - b[2]], dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2], nrm = a => { const l = Math.hypot(...a) || 1; return a.map(v => v / l); }, crs = (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
/** a part's oriented box { c, ax: [3 unit axes], h: [3 half sizes] }, built the way the studio's pages draw them */
export function obb(p) {
  if (p.t === 'box') { const c = Math.cos(p.ry || 0), s = Math.sin(p.ry || 0); return { c: p.p, ax: [[c, 0, -s], [0, 1, 0], [s, 0, c]], h: [p.s[0] / 2, p.s[1] / 2, p.s[2] / 2] }; }
  if (p.t === 'bar') { const X = nrm(sub(p.b, p.a)); let Z = sub(p.side, X.map(v => v * dot(p.side, X))); if (Math.hypot(...Z) < 1e-9) Z = crs([0, 0, 1], X); if (Math.hypot(...Z) < 1e-9) Z = [1, 0, 0]; Z = nrm(Z); const Y = nrm(crs(Z, X));
    return { c: [0, 1, 2].map(i => (p.a[i] + p.b[i]) / 2), ax: [X, Y, Z], h: [Math.hypot(...sub(p.b, p.a)) / 2, p.d / 2, p.w / 2] }; }
  if (p.t === 'cyl') { const h = [p.r, p.r, p.r], k = 'xyz'.indexOf(p.axis); h[k] = p.len / 2; return { c: p.p, ax: [[1, 0, 0], [0, 1, 0], [0, 0, 1]], h }; }
}
export const inside = (o, q, r) => { const d = sub(q, o.c); return o.ax.every((a, i) => Math.abs(dot(d, a)) <= o.h[i] + r); };
// The default size [0.135, 0.135, 0.108] m is a small crate whose size the studio chose for its tests (OURS), not a measured product:
// pass your own size: [along, across, up] in metres.
export function sweep({ path, parts, size = [0.135, 0.135, 0.108], soft = /^$/, doors = null, dial = 0.1 }) {
  const solid = parts.filter(p => !soft.test(p.tag || '')).map(p => ({ p, o: obb(p) })), D = doors ? parts.filter(p => doors.door.test(p.tag || '')).map(obb) : [];
  const cum = [0]; for (let i = 1; i < path.length; i++) cum.push(cum[i - 1] + Math.hypot(...sub(path[i], path[i - 1])));
  const r = Math.min(size[1] / 6, size[2] / 4), across = [-(size[1] / 2 - r), 0, size[1] / 2 - r], ups = [r + 0.004, size[2] - r], hits = [], seen = new Set(); let samples = 0;
  for (let i = 1; i < path.length; i++) { const a = path[i - 1], b = path[i], L = cum[i] - cum[i - 1]; if (L < 1e-9) continue; const u = sub(b, a).map(v => v / L), hl = Math.hypot(u[0], u[2]) || 1, pp = [-u[2] / hl, 0, u[0] / hl];
    for (let t = 0; t <= L; t += dial) { const c = a.map((v, j) => v + u[j] * t); samples++;
      for (const k of across) for (const dy of ups) { const q = [c[0] + pp[0] * k, c[1] + dy, c[2] + pp[2] * k];
        for (const { p, o } of solid) { if (!inside(o, q, r - 0.002)) continue; /* resting ON a surface is not a hit */ if (doors && doors.wall.test(p.tag || '') && D.some(d => inside(d, q, 0.08))) continue;
          const key = (p.tag || '?') + '@' + Math.round(cum[i - 1] + t); if (seen.has(key)) continue; seen.add(key); hits.push({ tag: p.tag, at: +(cum[i - 1] + t).toFixed(2), q: q.map(v => +v.toFixed(3)) }); } } } }
  return { hits, samples, parts: solid.length };
}
