// mathlib-test.mjs: the math library engine on its one shipped example (Newton's law of cooling, lib/mathlib/entries). Deterministic:
// the same entry run twice gives the same numbers to the last bit, and the engine's forward step stays on the exact answer.
//   node lib/stock/control/mathlib-test.mjs
import { run, evalExpr } from '../../mathlib/engine.mjs';
let fails = 0; const ok = (name, cond, info) => { console.log((cond ? 'PASS ' : 'FAIL ') + name + ' ' + JSON.stringify(info)); if (!cond) fails++; };
const L = n => ({ a: 2, b: 3 })[n];
ok('the formula parser: a + b*2^2 - -1 = 15', evalExpr('a + b*2^2 - -1', L) === 15, evalExpr('a + b*2^2 - -1', L));
const once = () => { const tr = [{ state: 'temp', cell: 0, out: [] }]; run('steel-ball-cooling', { trace: tr }); return tr[0].out; };
const a = once(), b = once();
const D = 0.05, tau = 7850 * (Math.PI * D ** 3 / 6) * 490 / (10 * Math.PI * D ** 2), dt = 0.1;
let worst = 0; a.forEach((T, k) => { const t = (k + 1) * dt, ex = 20 + 60 * Math.exp(-t / tau); worst = Math.max(worst, Math.abs(T - ex)); });
const end = a[a.length - 1], exEnd = 20 + 60 * Math.exp(-3600 / tau);
ok('steel ball, 1 h in still air: the run follows T = T_air + (T0 - T_air) exp(-t/tau)', worst < 1e-3, { tau_s: +tau.toFixed(1), end_C: +end.toFixed(4), exact_C: +exEnd.toFixed(4), worst_C: worst });
ok('deterministic: two runs, every step identical', a.length === b.length && a.every((v, i) => Object.is(v, b[i])), { steps: a.length });
console.log(fails ? `${fails} FAILED` : 'ALL PASS'); process.exit(fails ? 1 : 0);
