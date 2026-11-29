
import { lamp, parCan, movingHead, mirrorBall, festoon, balloon, streamer } from '../partylight.mjs';
const rows = []; const ok = (what, v, lim, pass) => { rows.push(pass); console.log((pass ? 'ok  ' : 'FAIL') + ' ' + what.padEnd(70) + ' ' + v + ' / ' + lim); };
const L = lamp('15W'); ok('lamp 15 W draws 0.0625 A at 240 V', L.amps240.toFixed(4), '0.0625', Math.abs(L.amps240 - 0.0625) < 1e-9);
const P = parCan('1000W'); ok('PAR64 pool radius at 5 m (12 deg) is 0.5-0.8 m', P.beam(5).toFixed(2), '0.5-0.8', P.beam(5) > 0.5 && P.beam(5) < 0.8);
ok('PAR64 lens is 8 in', P.lens, 0.203, Math.abs(P.lens - 0.2032) < 0.001);
const H = movingHead('250W'); ok('moving head: watts include its electronics', H.watts, 400, H.watts === 400);
const B = mirrorBall(0.5); ok('0.5 m mirror ball: about 1960 tiles of 20 mm', B.tiles, '1900-2000', B.tiles > 1900 && B.tiles < 2000);
ok('0.5 m mirror ball tiles weigh 3-5 kg', B.kgTiles, '3-5', B.kgTiles > 3 && B.kgTiles < 5);
ok('a mirror-ball fleck 6 m away is under 0.7 m across (6 deg pinspot)', B.fleck(6).toFixed(2), '<0.7', B.fleck(6) < 0.7);
const F = festoon(12); ok('12 m festoon at 0.5 m: 25 lamps', F.n, 25, F.n === 25); ok('12 m festoon of 15 W lamps < 2 A', F.amps240.toFixed(2), 2, F.amps240 < 2);
ok('festoon sag over a 6 m span at 40 N, 0.2-0.6 m (shows a swag)', F.sag(6).toFixed(2), '0.2-0.6', F.sag(6) > 0.2 && F.sag(6) < 0.6);
const Bl = balloon('11in'); ok('11 in balloon on helium floats (net lift > 0 kg)', Bl.lift('helium'), '>0', Bl.lift('helium') > 0);
ok('11 in balloon on breath sinks (net lift < 0)', Bl.lift('air'), '<0', Bl.lift('air') < 0);
ok('a 40 mm streamer weighs about 1.3 g a metre', streamer(40).kgPerM, 0.00128, Math.abs(streamer(40).kgPerM - 0.00128) < 1e-5);
console.log(rows.every(Boolean) ? `ALL PASS (${rows.length})` : 'SOME FAIL');
