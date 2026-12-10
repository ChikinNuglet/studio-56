// materials-test.mjs (Nov 19): every material on the list is made once at a small real size, dropped on a floor for 1 s, and checked:
// it weighs what its numbers say, and the physics stays sane (nothing explodes, nothing falls through). Weight and sanity only: not behaviour.
import { World, Collider, PLANE } from '../../physics/src/index.mjs';
import { MATERIALS, make, box, sheet, volumeOf } from '../materials.mjs';
const out = [];
for (const [name, m] of Object.entries(MATERIALS)) {
  const w = new World({ seed: 1, gravity: [0, -9.81, 0] }), floor = new Collider(PLANE, { n: [0, 1, 0], d: 0, friction: 0.6 }); let thing, expect, lo = () => 0;
  try {
    if (m.form === 'solid' || m.form === 'playdough') { const s = box([0.1, 0.1, 0.1], [0, 0.06, 0]); thing = make(w, name, s, { colliders: [floor] }); expect = m.density * 0.001; }
    else if (m.form === 'fabric') { thing = make(w, name, sheet(0.3, 0.3, 8, [0, 0.4, 0]), { colliders: [floor], coarse: null }); expect = m.gsm / 1000 * 0.09; }
    else { const J = []; for (let i = 0; i <= 10; i++) J.push([i * 0.03, 0.4, 0]); thing = make(w, name, J, { colliders: [floor], radius: 0.001 }); expect = null; }
    w.finalize(); w.begin(() => {}); w.simulateTo(1, () => {});
    const b = thing.body; let minY = 1e9, bad = false; for (let i = 0; i < b.n; i++) { const y = w.x[3 * (b.p0 + i) + 1]; if (y !== y) bad = true; minY = Math.min(minY, y); }
    out.push({ name, form: m.form, kg: thing.kg != null ? +thing.kg.toFixed(4) : null, expect: expect != null ? +expect.toFixed(4) : null, lowest: +minY.toFixed(3), ok: !bad && minY > -0.02 && (expect == null || Math.abs(thing.kg - expect) < 1e-6 + expect * 0.02) });
  } catch (e) { out.push({ name, form: m.form, ok: false, error: String(e.message || e).slice(0, 120) }); }
}
for (const r of out) console.log(JSON.stringify(r));
console.log(out.filter(r => r.ok).length + ' of ' + out.length + ' ok');
