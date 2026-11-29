

// reuse anywhere). Worked out from text only (projection maths, per-surface gravity, portal transforms, Penrose's cocycle reading of impossible

//
// Five pieces, each a few lines of plain maths:
//   frame(o, fwd, up)          a surface's own axes: origin, forward (along it), up (out of it). Every stair, page or floor STORES ONE.
//   portalMap(A, B)            the doorway rule: a point or a speed in frame A, carried to frame B (rotate by B·A^T, then move to B's origin).
//                              Used for a real portal (place and speed both move) or for a gravity switch (only the speed turns: .vec()).

//                              at the DIAL's rate (seconds to turn 90 deg: 'snap' 0 .. 'curl' 0.15 .. 'slow' 0.6). downAt(p), step(p, cur, dt).
//   holonomy(downs, axis)      how far "down" turns going once round a loop (deg). A floor-only house: 0. A loop of floors: 360.
//   cocycle(steps)             Penrose's test, done with heights: add each step's local height change round a loop. Not zero = the loop
//                              cannot be built with ONE down (it is "impossible"): it needs a hidden gap, a portal, or a down that turns.
//   project(cam, p) / lineUp(cam, a, b, px)   the projection check: where a 3D point lands on the screen (perspective or orthographic), and
//                              how far apart two points land, in pixels and in mm at a given depth. Depth is the one thing a camera throws away.

const V = { add: (a, b) => a.map((x, i) => x + b[i]), sub: (a, b) => a.map((x, i) => x - b[i]), mul: (a, k) => a.map(x => x * k), dot: (a, b) => a.reduce((s, x, i) => s + x * b[i], 0),
  cross: (a, b) => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]], len: a => Math.hypot(...a), norm: a => { const l = Math.hypot(...a) || 1; return a.map(x => x / l); } };
export const vec = V;
export const GRAVITY_MARKS = { snap: { at: 0, turnS: 0, note: 'the down switches on the frame it changes (a hard corner, a drop)' }, curl: { at: 0.5, turnS: 0.15, note: 'turns over 0.15 s per 90 deg: a curled page' }, slow: { at: 1, turnS: 0.6, note: 'a slow roll, 0.6 s per 90 deg' } };
const turnS = d => typeof d === 'string' ? GRAVITY_MARKS[d].turnS : 0.6 * Math.max(0, Math.min(1, d));

/** A surface's frame. fwd and up need not be exactly square: up is kept, fwd is squared to it. */
export function frame(o, fwd, up) { const ey = V.norm(up), ex = V.norm(V.sub(fwd, V.mul(ey, V.dot(fwd, ey)))), ez = V.cross(ex, ey); return { o, ex, ey, ez, down: V.mul(ey, -1) }; }
export const toLocal = (F, p) => { const d = V.sub(p, F.o); return [V.dot(d, F.ex), V.dot(d, F.ey), V.dot(d, F.ez)]; };
export const toWorld = (F, q) => V.add(F.o, V.add(V.add(V.mul(F.ex, q[0]), V.mul(F.ey, q[1])), V.mul(F.ez, q[2])));

export function portalMap(A, B) { const turn = v => { const q = [V.dot(v, A.ex), V.dot(v, A.ey), V.dot(v, A.ez)]; return V.add(V.add(V.mul(B.ex, q[0]), V.mul(B.ey, q[1])), V.mul(B.ez, q[2])); };
  return { vec: turn, point: p => toWorld(B, toLocal(A, p)), angleDeg: Math.acos(Math.max(-1, Math.min(1, V.dot(A.ey, B.ey)))) * 180 / Math.PI }; }

export function gravityField(zones, dial = 'curl') {
  const inside = (Z, p) => { const d = V.sub(p, Z.c); for (let i = 0; i < 3; i++) if (Math.abs(V.dot(d, Z.ax[i])) > Z.half[i]) return false; return true; };
  const vol = Z => Z.half[0] * Z.half[1] * Z.half[2];
  function zoneAt(p) { let best = null; for (const Z of zones) if (inside(Z, p) && (!best || (Z.pri || 0) > (best.pri || 0) || ((Z.pri || 0) === (best.pri || 0) && vol(Z) < vol(best)))) best = Z; return best; }
  return { zones, zoneAt, downAt: (p, fallback = [0, -1, 0]) => { const Z = zoneAt(p); return Z ? Z.down : fallback; },
    /** turn the current down toward the target at the dial's rate (an angle per second), keeping it a unit vector */
    step(cur, target, dt) { const T = turnS(dial); if (T <= 0) return target.slice(); const ang = Math.acos(Math.max(-1, Math.min(1, V.dot(cur, target)))); if (ang < 1e-4) return target.slice();
      const k = Math.min(1, (Math.PI / 2) / T * dt / ang); return V.norm(V.add(V.mul(cur, 1 - k), V.mul(target, k))); } };
}
/** how far down turns round a loop of downs (a closed list), about an axis: the signed angles added (deg) */
export function holonomy(downs, axis = [0, 0, 1]) { let s = 0; for (let i = 0; i < downs.length; i++) { const a = downs[i], b = downs[(i + 1) % downs.length];
  s += Math.atan2(V.dot(V.cross(a, b), axis), V.dot(a, b)); } return s * 180 / Math.PI; }
/** Penrose's test with heights: steps = [{ rise }] round a closed loop, each measured in that step's OWN down. Returns the sum: 0 = one down can
 *  build it; anything else is the loop's "cocycle": the height that must be hidden (a gap behind itself), carried by a portal, or turned away. */
export const cocycle = steps => steps.reduce((s, q) => s + q.rise, 0);
/** cam: { pos, look, up, fovY (rad) | ortho: half-height (m), W, H (px) }. Returns [px, py, depth]. */
export function project(cam, p) { const f = V.norm(V.sub(cam.look, cam.pos)), r = V.norm(V.cross(f, cam.up)), u = V.cross(r, f), d = V.sub(p, cam.pos), z = V.dot(d, f), x = V.dot(d, r), y = V.dot(d, u);
  const half = cam.ortho ? cam.ortho : z * Math.tan(cam.fovY / 2), s = cam.H / 2 / half; return [cam.W / 2 + x * s, cam.H / 2 - y * s, z]; }
/** how far apart two 3D points land on screen (px), and that distance as mm at the depth of `atDepth` (default: a's depth) */
export function lineUp(cam, a, b, atDepth) { const A = project(cam, a), B = project(cam, b), px = Math.hypot(A[0] - B[0], A[1] - B[1]), z = atDepth ?? A[2];
  const half = cam.ortho ? cam.ortho : z * Math.tan(cam.fovY / 2); return { px, mm: px * (2 * half / cam.H) * 1000, A, B }; }

export const dropFor = (gap, v, g) => { const t = gap / v; return { H: 0.5 * g * t * t, t, vDown: g * t }; };
