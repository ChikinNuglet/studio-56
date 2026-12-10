// axisym-test.mjs: the ANSWER KEY for axisym.mjs. A free thin ring (rectangular section, radial thickness h, axial width b, mean radius R):
// its in-plane bending modes have the exact thin-ring frequencies w_n^2 = (E I / rho A R^4) n^2 (n^2-1)^2 / (n^2+1), I = b h^3 / 12, A = b h
// (Rayleigh / Love; RECALLED, standard). Our FE knows nothing of that formula: it meshes the section and solves elasticity.
//   node lib/stock/control/axisym-test.mjs   -> prints FE vs exact per n, exits 1 if any differs by > 1 %
import { stripMesh, modesOfRevolution, normalAlong } from '../axisym.mjs';
const E = 110e9, nu = 0.331, rho = 8530, R = 0.10, h = 0.003, b = 0.012;
// the strip runs ALONG the axial width (z: 0 -> b), THROUGH the radial thickness (inner r = R - h/2, outer r = R + h/2)
const inner = [[R - h / 2, 0], [R - h / 2, b]], outer = [[R + h / 2, 0], [R + h / 2, b]];
const mesh = stripMesh(inner, outer, { along: 6, through: 2 });
const I = b * h ** 3 / 12, A = b * h; let worst = 0; const rows = [];
for (const n of [2, 3, 4, 5, 6]) {
  const ms = modesOfRevolution(mesh, { E, nu, rho }, { ns: [n], perN: 3 });
  // the in-plane one: radial + tangential motion, axial motion small
  const pick = ms.map(m => { let ur = 0, uz = 0; for (let k = 0; k < mesh.nodes.length; k++) { ur += m.shape[3 * k] ** 2 + m.shape[3 * k + 1] ** 2; uz += m.shape[3 * k + 2] ** 2; } return { m, inplane: ur / (ur + uz) }; })
    .filter(x => x.inplane > 0.9)[0].m;
  const exact = Math.sqrt(E * I / (rho * A * R ** 4) * n * n * (n * n - 1) ** 2 / (n * n + 1)) / (2 * Math.PI), err = pick.f / exact - 1;
  worst = Math.max(worst, Math.abs(err)); rows.push({ n, fe_Hz: +pick.f.toFixed(2), exact_Hz: +exact.toFixed(2), err_pct: +(100 * err).toFixed(3) });
}
console.table(rows);
console.log(worst < 0.01 ? 'PASS' : 'FAIL', 'worst', (100 * worst).toFixed(3) + ' %  (thin-ring theory itself is good to ~ (h/R)^2 ~ ' + (100 * (h / R) ** 2).toFixed(2) + ' %)');
if (process.argv.includes('--json')) console.log(JSON.stringify(rows));
process.exit(worst < 0.01 ? 0 : 1);
