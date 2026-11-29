# The clay control

words: control clay drop test dent ball calibration ruler benchmark baseline plasticine modelling standard check

**Clay is the control.** Before any other material is trusted, the studio's modelling clay must behave like real clay, and every
new material is then tested as ONE change from clay, with a lump of clay beside it in the same rig.

**The real-world answer key:** a steel ball, 63.5 mm across and 1,043 g, dropped 2.0 m into conditioned modelling clay (Roma
Plastilina No. 1) must leave a dent 22-28 mm deep that stays (NIJ Standard 0101.06, the body-armour clay calibration the US Army also
uses; the Army's own write-up of a 1,452-drop study found the centre dent stays near 25 mm).

**The studio's result:** the workshop's `lib/stock/control/clay-control-test.mjs` presses the ball slowly into a 16 x 10 x 16 cm block of
studio clay, records the push-back, and finds the depth where the work the clay has absorbed equals the drop's energy m g (h + depth).
With the measured clay setting (`STOCK.dent(clay, { real: 'modelling clay' })`) the dent is 25.8 mm and it stays after the ball lifts.

**What this does not cover:** it is a slow press read by energy, not a live 6 m/s drop (a live drop was not stable in the engine);
real plasticine is a little firmer when hit fast, so this reads slightly deep. The clay holds at one block size; a much bigger block
is softer in the studio than in life (see `real-stuff-test.md`).
