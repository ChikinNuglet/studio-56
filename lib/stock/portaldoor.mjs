

// Built on the shelf's gravity.mjs (portalMap, the first team's): a doorway is a frame A (o = the middle of its threshold, ex = the way you walk
// through it, ey = up for whoever walks it); its partner is frame B. Walk through A and you come out of B: your place, your speed, your up and
// the camera are all carried by the same turn (B A^-1). Walk back through B and you come out of A.
//

// The dial only DESCRIBES a pair (portalDoor reads it off the frames); door(...) can also build B for you from a dial.
//
//   import { portalDoor, doorFrameParts, DOOR } from '<stock>/portaldoor.mjs';
//   const D = portalDoor(A, B);                    // A, B: { o, ex, ey } (ez is made)
//   D.crossed(prev, now, half = [0.75, 2.2])       // true when a point went through A's opening (forward), -1 back through B's
//   D.carry({ p, v, up, cam })                     // -> the same, carried from A's side to B's
//   D.back({ p, v, up, cam })                      // B -> A
//   D.dial                                         // 'keep' | 'step' | 'flip', and D.turnDeg, D.rise (m)
//   doorFrameParts(F, { w: 1.5, h: 2.2 })          // the casing at frame F as boxes: [{ c, half, q? }] (two jambs, a head, the leaf open)

import { frame, portalMap, toLocal } from './gravity.mjs';
// DOOR sizes, labelled: the 1.5 x 2.2 m opening, 0.12 m casing and 0.05 m leaf are the studio's own picks (OURS: a big opening for a short
// character), not a measured door. A person's door is about 0.9 x 2.0 m (RECALLED). Pass { w, h } for a real one.
export const DOOR = { w: 1.5, h: 2.2, casing: 0.12, leaf: 0.05, DIAL: { keep: 'B up = A up, same height: seamless from the side', step: 'same up, another height: a step at the door', flip: 'B up = -A up: out on a ceiling' } };
const sub = (a, b) => a.map((x, i) => x - b[i]), dot = (a, b) => a.reduce((s, x, i) => s + x * b[i], 0);
export function portalDoor(A0, B0) {
  const A = A0.ez ? A0 : frame(A0.o, A0.ex, A0.ey), B = B0.ez ? B0 : frame(B0.o, B0.ex, B0.ey), fwd = portalMap(A, B), bk = portalMap(B, A);
  const turnDeg = fwd.angleDeg, rise = dot(sub(B.o, A.o), B.ey) * 0 + (dot(B.o, B.ey) - dot(A.o, A.ey));
  const dial = turnDeg > 90 ? 'flip' : Math.abs(B.o[1] - A.o[1]) < 1e-6 ? 'keep' : 'step';
  const inside = (F, p, half) => { const q = toLocal(F, p); return Math.abs(q[2]) <= half[0] && q[1] > -0.3 && q[1] <= half[1]; };
  const carryWith = M => s => ({ p: M.point(s.p), v: s.v ? M.vec(s.v) : s.v, up: s.up ? M.vec(s.up) : s.up, cam: s.cam ? M.point(s.cam) : s.cam });
  return { A, B, dial, turnDeg, rise, carry: carryWith(fwd), back: carryWith(bk),
    crossed(prev, now, half = [DOOR.w / 2, DOOR.h + 0.4]) { const a0 = toLocal(A, prev)[0], a1 = toLocal(A, now)[0]; if (a0 < 0 && a1 >= 0 && inside(A, now, half)) return 1;
      const b0 = toLocal(B, prev)[0], b1 = toLocal(B, now)[0]; if (b0 > 0 && b1 <= 0 && inside(B, now, half)) return -1; return 0; } };
}
/** the casing at frame F (o on the threshold, ex through, ey up): two jambs, a head, the leaf standing open on its hinge side. Boxes in world
 *  axes when F is axis-aligned (the usual house); half sizes. */
export function doorFrameParts(F0, { w = DOOR.w, h = DOOR.h, c = DOOR.casing } = {}) { const F = F0.ez ? F0 : frame(F0.o, F0.ex, F0.ey), at = (a, b, e) => F.o.map((o, i) => o + F.ex[i] * a + F.ey[i] * b + F.ez[i] * e);
  const ab = v => v.map(Math.abs), size = (a, b, e) => [0, 1, 2].map(i => Math.abs(F.ex[i]) * a + Math.abs(F.ey[i]) * b + Math.abs(F.ez[i]) * e);
  return [{ c: at(0, h / 2, -(w / 2 + c / 2)), half: size(0.1, h / 2 + c / 2, c / 2), kind: 'jamb' }, { c: at(0, h / 2, w / 2 + c / 2), half: size(0.1, h / 2 + c / 2, c / 2), kind: 'jamb' },
    { c: at(0, h + c / 2, 0), half: size(0.1, c / 2, w / 2 + c), kind: 'jamb' }, { c: at(w * 0.55, h / 2, w / 2 - DOOR.leaf), half: size(w * 0.53, h / 2 - 0.02, DOOR.leaf / 2), kind: 'door' }].map(o => ({ ...o, half: ab(o.half) })); }
