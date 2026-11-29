# The ruler: how the studio knows a piece is right

words: ruler test tests bench measure measuring check checking pass fail testing box answer key verify proof

Every piece is measured against the real world with the same ruler every time, so a wrong answer points at one piece, not at the
whole studio.

- **Clay is the control** (`clay-control.md`). Every material is tested as one change from clay, clay beside it.
- **The testing box** (`lib/stock/testbox.mjs`): every object a test uses, with its real size, weight and source. A test takes its
  things from the box (`take('army ball')`); it never types its own sizes.
- **The bench** (`lib/stock/control/`, run with the workshop's `bin/bench.mjs`): one test per piece. Each checks against real numbers with
  sources (a handbook, a textbook worked example, a measured result) and prints PASS or FAIL in plain words.

**Its rules**
- Write the pass rule and the real number BEFORE running. Never tune a piece until it passes. If a rule changes after a result, write
  down why and keep the first result.
- Real sizes only: metres, kilograms, seconds, real gravity (9.81 m/s2).
- Step check: anything that steps in time must give the same answer with a smaller step before the answer is trusted.
- Energy books where a piece has them: energy in = out + stored, nothing unaccounted.
- Say what was not checked. A failing check stays on the record until the piece is built better (see `wind-on-trees.md`).
