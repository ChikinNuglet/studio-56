// Shared test scenes: the design's worst case (10 capes, 2 ropes, 20 props, 1 dough blob) and small ones.
// Drive functions are pure functions of the step index, like the game's.

import { World, adapters as A, squash } from '../src/index.mjs';

export function capeSheet(cols = 30, rows = 50, w = 0.7, top = 0.85, bottom = 0.05, z0 = -0.42) {
  const pos = new Float32Array(3 * cols * rows), idx = [];
  for (let j = 0; j < rows; j++) for (let i = 0; i < cols; i++) {
    const u = i / (cols - 1) - 0.5, v = j / (rows - 1), o = 3 * (i + cols * j);
    pos[o] = u * w; pos[o + 1] = top + (bottom - top) * v; pos[o + 2] = z0 + 0.25 * u * u;
  }
  for (let j = 0; j < rows - 1; j++) for (let i = 0; i < cols - 1; i++) {
    const a = i + cols * j, b = a + 1, c = a + cols, d = c + 1;
    idx.push(a, c, b, b, c, d);
  }
  return { positions: pos, index: new Uint32Array(idx) };
}

/** A UV sphere (closed after welding the seam), radius r, centred at the origin. */
export function sphereMesh(r = 0.5, seg = 48, rings = 32) {
  const pos = [], idx = [];
  for (let j = 0; j <= rings; j++) {
    const th = Math.PI * j / rings;
    for (let i = 0; i <= seg; i++) {
      const ph = 2 * Math.PI * i / seg;
      pos.push(r * Math.sin(th) * Math.cos(ph), r * Math.cos(th), r * Math.sin(th) * Math.sin(ph));
    }
  }
  for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) {
    const a = i + (seg + 1) * j, b = a + 1, c = a + seg + 1, d = c + 1;
    if (j > 0) idx.push(a, b, c);
    if (j < rings - 1) idx.push(b, d, c);
  }
  return { positions: new Float32Array(pos), index: new Uint32Array(idx) };
}

export function runnerPose(t, lane = 0, speed = 8) {
  const hop = t % 1.25, jump = hop < 0.7 ? 4.2 * hop - 6 * hop * hop : 0;
  const yaw = Math.PI / 2 + 0.25 * Math.sin(t * 1.3 + lane), h = yaw / 2;
  return [[speed * t, Math.max(0, jump), lane * 1.6], [0, Math.sin(h), 0, Math.cos(h)]];
}

/**
 * The bench scene. opts.seed, opts.capes, opts.props etc. Returns { world, drive, capes, ropes, props, blob, renders }.
 */
export function bigScene(o = {}) {
  const world = new World({ seed: o.seed ?? 7, wind: { dir: [-1, 0, 0.2], strength: 2, gusts: [{ t: 3, dur: 1, strength: 3 }] } });
  const ground = world.plane({ n: [0, 1, 0], d: 0, friction: 0.6 });
  const capes = [], ropes = [], spines = [];
  const nCapes = o.capes ?? 10;
  const sheet = capeSheet();
  for (let c = 0; c < nCapes; c++) {
    const spine = world.driver('spine' + c), head = world.driver('head' + c);
    spines.push([spine, head]);
    const body = world.capsule({ driver: spine, a: [0, 0.3, 0], b: [0, 0.75, 0], r: 0.38, friction: 0.1 });
    const face = world.sphere({ driver: spine, c: [0, 0.7, 0.4], r: 0.22 });
    capes.push(A.cape(world, { ...sheet, space: spine, pin: (x, y) => y > 0.84, colliders: [body, ground], keepOut: face,
      bend: 1.5, planar: 0.002, wind: 1, name: 'cape' + c }));
  }
  const hitches = [];
  for (let r = 0; r < (o.ropes ?? 2); r++) {
    const waist = world.driver('waist' + r), hitch = world.driver('hitch' + r);
    hitches.push([waist, hitch]);
    ropes.push(A.rope(world, { from: waist, to: hitch, length: 2.4, segments: 18, colliders: [ground], name: 'rope' + r }));
  }
  const specs = [];
  const nProps = o.props ?? 20;
  for (let i = 0; i < nProps; i++) {
    specs.push({ shape: i % 4 === 3 ? 'can' : 'box', size: i % 4 === 3 ? [0.3, 0.45] : [0.5, 0.5, 0.5],
      at: [12 + (i % 5) * 0.55, 0.26 + Math.floor(i / 5) % 2 * 0.52, Math.floor(i / 10) * 0.6], kick: { t: 1.5 + 0.01 * i, v: [3, 5, 0], spin: [0, 0, -4] } });
  }
  const props = [];
  if (nProps) {
    const half = Math.ceil(nProps / 2);
    props.push(...A.pile(world, specs.slice(0, half), { colliders: [ground], name: 'pile' }).props);
    for (const s of specs.slice(half)) props.push(A.prop(world, { ...s, colliders: [ground] }));
  }
  let blob = null, blobMesh = null;
  if (o.dough !== false) {
    const sph = blobMesh = sphereMesh(0.5, 80, 62);
    blob = A.dough(world, { ...sph, at: [0, 1.5, 3], cells: [4, 5, 3], colliders: [ground], stiffness: 0.3,
      lock: (x, y, z) => (z > 0.3 && y > 0 ? 1 : 0) });
  }
  world.finalize();
  const drive = (k, w) => {
    const t = (k + 1) / w.rate;
    spines.forEach(([s, h], i) => { const [p, q] = runnerPose(t, i); s.set(p, q); h.set([p[0], p[1] + 0.7, p[2]], q); });
    hitches.forEach(([waist, hitch], i) => {
      const [p] = runnerPose(t, 10 + i);
      waist.set([p[0], 0.5 + p[1], p[2]]);
      hitch.set([p[0] + 2.0 + 0.3 * Math.sin(t * 2), 0.4, p[2]]);
    });
  };
  return { world, drive, capes, ropes, props, blob, blobMesh, sheet };
}

/**
 * A small scene with every adapter (cape, rope, pile + prop, dough, chain, squash), whipping drivers and teleports.
 */
export function smallScene(o = {}) {
  const world = new World({ seed: o.seed ?? 11, wind: { dir: [-1, 0, 0], strength: 1.5, gusts: [{ t: 2, dur: 0.8, strength: 2 }] } });
  const ground = world.plane({ n: [0, 1, 0], d: 0, friction: 0.6 });
  const spine = world.driver('spine'), hitch = world.driver('hitch'), waist = world.driver('waist'), hat = world.driver('hat');
  const bodyCap = world.capsule({ driver: spine, a: [0, 0.3, 0], b: [0, 0.75, 0], r: 0.38, friction: 0.1 });
  const face = world.sphere({ driver: spine, c: [0, 0.7, 0.4], r: 0.22 });
  const sheet = capeSheet(16, 24);
  const cape = A.cape(world, { ...sheet, space: spine, pin: (x, y) => y > 0.84, colliders: [bodyCap, ground], keepOut: face, planar: 0.002, substeps: o.capeSubsteps ?? 8 });
  const tow = A.rope(world, { from: waist, to: hitch, length: 2.4, segments: 18, colliders: [ground] });
  const crates = A.pile(world, [0, 1, 2].map(i => ({ shape: 'box', size: [0.5, 0.5, 0.5], at: [6 + 0.55 * i, 0.25, 0], kick: { t: 1 + 0.1 * i, v: [2, 6, 0.5], spin: [1, 0, -5] } })), { colliders: [ground] });
  const can = A.prop(world, { shape: 'can', size: [0.3, 0.45], at: [8, 2, 0], spin: [3, 1, 0], colliders: [ground], active: [0.5, Infinity] });
  const sph = sphereMesh(0.4, 24, 16);
  const blob = A.dough(world, { ...sph, at: [3, 1.2, 0], cells: [3, 3, 3], colliders: [ground], stiffness: 0.3, lock: (x, y, z) => (z > 0.2 && y > 0 ? 1 : 0) });
  const antenna = A.chain(world, { root: hat, joints: [[0, 0, 0], [0, 0.12, 0], [0, 0.24, 0.02], [0, 0.36, 0.05], [0, 0.46, 0.08]], stiffness: 0.4, colliders: [] });
  const bounce = squash(world, { impacts: (k) => (k % 75 === 42 ? 1 : 0) });
  world.finalize();
  const r = world.rng('test-whip');
  const whip = []; for (let i = 0; i < 6; i++) whip.push([0.5 + 3 * r(), 6.283 * r()]);
  const W = o.whip ?? 0.3, tp = o.teleportEvery ?? 0;
  const drive = (k, w) => {
    const t = (k + 1) / w.rate;
    let [p, q] = runnerPose(t, 0, o.speed ?? 8);
    p = [p[0] + W * Math.sin(whip[0][0] * t + whip[0][1]), p[1] + W * 0.5 * Math.abs(Math.sin(whip[1][0] * t + whip[1][1])), p[2] + W * Math.sin(whip[2][0] * t + whip[2][1])];
    if (tp > 0 && Math.floor(t / tp) % 2 === 1) p = [p[0] + 3, p[1] + 1, p[2]];
    spine.set(p, q);
    hat.set([p[0], p[1] + 1.0, p[2]], q);
    waist.set([p[0] - 3, 0.5, 2], null);
    hitch.set([p[0] - 3 + 2.0 + 0.5 * Math.sin(t * 1.7), 0.4, 2], null);
  };
  return { world, drive, cape, tow, crates, can, blob, antenna, bounce, sheet, ground, spine, hat, face, bodyCap };
}
