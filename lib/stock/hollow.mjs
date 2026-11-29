// hollow.mjs: HOLLOW A CLOSED LUMP INTO A POT WALL, the way a potter does (Claude, Nov 20 2026; GENERIC; fills the logged gap

// A pinch pot / a hand-built figure is never solid: the potter thumbs it out to one even wall so it dries and fires without cracking
// and weighs what a pot weighs. This takes any closed triangle mesh (a clay-lab part: { pos, idx }) and makes the INSIDE surface: every
// point moved in along its own normal by the wall thickness, the triangles turned inside out (so the inside faces the hollow).
// The dial: wall (metres). Real hand-built pottery walls run about 6-12 mm for small pots and 15-25 mm for big hand-built pieces
// (from memory, say so: not looked up). Too thick a wall for a thin part (an arm thinner than 2 x wall) would pass through itself: the
// tool limits the step at any point to 40% of the local thickness it measures by casting inward, and reports how many points it limited.
//   import { hollow, shellMass } from '../stock/hollow.mjs';
//   const { inside, limited } = hollow(part, { wall: 0.02 });   // inside = { pos, idx } (normals pointing into the hollow)
//   shellMass(part, inside, 1500) -> kg (clay volume between the two surfaces x density)
export const WALLS = { thin: 0.006, pot: 0.012, figure: 0.02, thick: 0.03 };

function normals(pos, idx) { const n = new Float64Array(pos.length);
  for (let t = 0; t < idx.length; t += 3) { const [a, b, c] = [idx[t] * 3, idx[t + 1] * 3, idx[t + 2] * 3];
    const ux = pos[b] - pos[a], uy = pos[b + 1] - pos[a + 1], uz = pos[b + 2] - pos[a + 2], vx = pos[c] - pos[a], vy = pos[c + 1] - pos[a + 1], vz = pos[c + 2] - pos[a + 2];
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx; for (const k of [a, b, c]) { n[k] += nx; n[k + 1] += ny; n[k + 2] += nz; } }
  for (let i = 0; i < n.length; i += 3) { const l = Math.hypot(n[i], n[i + 1], n[i + 2]) || 1; n[i] /= l; n[i + 1] /= l; n[i + 2] /= l; } return n; }
export function volume(pos, idx) { let v = 0; for (let t = 0; t < idx.length; t += 3) { const [a, b, c] = [idx[t] * 3, idx[t + 1] * 3, idx[t + 2] * 3];
  v += (pos[a] * (pos[b + 1] * pos[c + 2] - pos[b + 2] * pos[c + 1]) - pos[a + 1] * (pos[b] * pos[c + 2] - pos[b + 2] * pos[c]) + pos[a + 2] * (pos[b] * pos[c + 1] - pos[b + 1] * pos[c])) / 6; } return v; }

// the local thickness inward from point i: the nearest other surface point that lies roughly straight in along -n (a cheap ray stand-in)
function inwardRoom(pos, n, i, cap) { const px = pos[i * 3], py = pos[i * 3 + 1], pz = pos[i * 3 + 2]; let best = cap;
  for (let j = 0; j < pos.length / 3; j++) { if (j === i) continue; const dx = pos[j * 3] - px, dy = pos[j * 3 + 1] - py, dz = pos[j * 3 + 2] - pz;
    const along = -(dx * n[i * 3] + dy * n[i * 3 + 1] + dz * n[i * 3 + 2]); if (along <= 1e-4 || along > best) continue;
    const off = Math.hypot(dx + along * n[i * 3], dy + along * n[i * 3 + 1], dz + along * n[i * 3 + 2]); if (off < along * 0.35) best = along; }
  return best; }

export function hollow(part, o = {}) {
  const wall = typeof o.wall === 'string' ? WALLS[o.wall] : (o.wall ?? WALLS.figure), pos = part.pos, idx = part.idx, n = normals(pos, idx);
  const inPos = new Array(pos.length); let limited = 0;
  for (let i = 0; i < pos.length / 3; i++) { const room = inwardRoom(pos, n, i, wall * 3), step = Math.min(wall, room * 0.4); if (step < wall) limited++;
    for (let k = 0; k < 3; k++) inPos[i * 3 + k] = pos[i * 3 + k] - n[i * 3 + k] * step; }
  const inIdx = []; for (let t = 0; t < idx.length; t += 3) inIdx.push(idx[t], idx[t + 2], idx[t + 1]);   // turned inside out
  return { inside: { pos: inPos, idx: inIdx }, wall, limited };
}
export function shellMass(part, inside, density) { return (Math.abs(volume(part.pos, part.idx)) - Math.abs(volume(inside.pos, inside.idx))) * density; }
