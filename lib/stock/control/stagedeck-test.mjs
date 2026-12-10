
import { stageDeck, STAGE_DECK } from '../stagedeck.mjs';
const rows = []; const ok = (what, v, lim, pass) => { rows.push(pass); console.log((pass ? 'ok  ' : 'FAIL') + ' ' + what.padEnd(72) + ' ' + v + ' / ' + lim); };
const D = stageDeck({ height: 0.992 });
ok('a deck is 2 x 1 m', D.L + ' x ' + D.W, '2 x 1', D.L === 2 && D.W === 1);
ok('its rating is 750 kg/m2 = 7.36 kPa', D.ratedKPa, 7.36, Math.abs(D.ratedKPa - 7.36) < 0.01);
ok('a deck on 0.99 m legs weighs 32-55 kg (32-39 bare; its legs are STEEL here, aluminium is not on the shelf, so heavier)', D.kg, '32-55', D.kg > 32 && D.kg < 55);
ok('the dial clamps: 3 m asked -> 1.2 m', stageDeck({ height: 3 }).height, 1.2, stageDeck({ height: 3 }).height === 1.2);
ok('a dancing crowd (100 psf = 488 kg/m2) is within the rating', D.check(488 * 2).ok, true, D.check(488 * 2).ok === true);
ok('a crowd of 1000 kg/m2 is NOT', D.check(2000).ok, false, D.check(2000).ok === false);
ok('a 9.1 kg character on two feet: well within (spread over the deck)', D.check(9.1, 0.06).ok, true, D.check(9.1, 0.06).ok === true);
console.log(rows.every(Boolean) ? `ALL PASS (${rows.length})` : 'SOME FAIL');
