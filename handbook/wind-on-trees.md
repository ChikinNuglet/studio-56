# Wind on trees: three open findings

words: wind tree trees sway branch trunk storm gale breeze beaufort snap break open finding miss gap

The wind piece (`lib/stock/wind.mjs`) passes its own checks: real wind speed at every height, gusts, flags that hang, stand out and
flap at their measured rate, a box that slides and a carton that tips at the right wind force. Trees are where it misses
(`lib/stock/control/wind-test.mjs`, 3 checks fail; the same 3 fail in the studio the plugin was copied from):

1. With its leaves off the tree sways about 5% faster. Measured: about 19% (+-12%) (Jackson et al. 2019).
2. Where things start to move does not match the Beaufort signs (small branches at force 4, large at 6, the whole tree at 7): the
   tree's twigs start at 5.5, its limbs at 10, and the trunk never moves up to force 12.
3. The trunk never snaps. Storm-broken trees break near 42 m/s (Virot et al. 2016).

**What it tells you:** the moulded tree is stouter and stiffer than a real one. Fix it by building the tree better (its wood, its
taper, its leaves' drag), never by changing the test.
