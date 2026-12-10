# The math library: how an entry is written

The math library runs LAWS written as plain JSON: every formula is a string that `engine.mjs` parses with its own small parser
and compiles once. No JS code in an entry. The engine knows no particular thing; it knows kinds of law. Two kinds of file:

- `entries/families/<family>.json`: ONE law (a formula family), with no example's numbers in it.
- `entries/systems/<system>.json`: one system: its sources, its numbers (each with a source tag), which families it uses.

Shipped example: `newton-cooling` (the family) and `steel-ball-cooling` (the system: a 50 mm steel ball cooling in still air).
Run it: `node lib/mathlib/engine.mjs steel-ball-cooling ./out` (writes run.json and books.json to ./out); test it:
`node lib/stock/control/mathlib-test.mjs` (it checks the run against the exact answer, and that two runs are identical).
Your own entries: keep them in your project with the same two folders and pass `{ entries: "<that folder>" }` to `run()`.

## 1. The expression language (every formula string)
- Numbers (`1e-3`, `7/38` is just a division), names, `+ - * /`, `^` (power), unary `-`, `( )`.
- Comparisons `< <= > >= == !=` (give 1 or 0), `&&`, `||`, `!`, ternary `c ? a : b` (only the chosen side is evaluated).
- Functions: `exp log log10 sqrt abs min max pow tanh sin cos atan2 hypot floor round sign`, `rand()` (uniform in (0,1) from the run's
  ONE seeded stream), `sum(k, lo, hi, expr)` (sum of expr for integer k = lo..hi).
- Constant: `pi`. Names resolve in this order: the family's own temporaries/state/params -> the cell's other families' state
  -> the system's constants -> cell attributes. A name that resolves nowhere is an error at load time (no silent zero).
- Cell attributes: `seg` (segment index), `side` (0 left, 1 right), `n` (index of the cell inside its population, build order),
  `sub` (subtype number, 0-based, in the order the population lists them), `cid` (global cell index). In link rules: `pre.<x>`, `post.<x>`.
- Time: `t` = run time in seconds; `dt` = the step in the family's own `time_unit` ("ms" or "s").
- Statements (only inside events/updates): `name = expr`. A name that is not a state is a temporary, local to that block.

## 2. A family file
```
{ "family": "newton-cooling",            // id = file name
  "kind": "cell" | "join" | "gap" | "tuning" | "body-beam" | "body-water" | "body-muscle" | "port" | "energy",
  "about": "plain words: what the law is",
  "time_unit": "ms" | "s",
  "params": ["a", "b", ...],                 // names the system MUST give (no defaults: a missing number is a load error)
  "state":  { "temp": "T0" },         // per cell (or per link/site); init expressions, evaluated once at build
  "ode":    { "temp": "-(h*area/(rho*vol*cp))*(temp - Tair)" },   // dX/dt in time_unit; ALL odes of a cell use the start-of-step values (forward Euler)
  "exact":  { "act": "act + (1-exp(-dt/tau))*(cmd-act)" },  // optional: a state advanced by a closed-form step instead of Euler
  "current": "-g*(V-E)",                      // optional: added into the cell's total current I (pA)
  "held":   { "ex": { "expr": "...", "every": "chem_ms" } },   // optional: re-evaluated every <every> time_units, held between (step 0 included)
  "spike":  { "when": "V >= peak", "do": ["V = c", "u = u + d"] },   // only the membrane family has "when"; it emits the cell's spike
  "on_spike": ["Na = Na + ..."],              // optional: any family may react to its own cell's spike (after the membrane's reset)
  "input":  "r",                              // optional (synapse channels): the state that arriving link amounts are ADDED to
  "instanced": true                           // optional: the family can be used several times in one cell, each under its own "as" name
}
```
- "cell" families are stacked per population: the cell's `I` = sum of every stacked family's `current`. One stacked family must be the
  membrane (it owns `V` and the `spike.when`).
- Instanced families (a synapse channel used as E, I and H) get their names suffixed in the engine (`g` -> `g_E`); inside the family file
  you write the plain names.

## 3. A system file
```
{ "system": "steel-ball-cooling",
  "sources":   { "<id>": { "cite", "url", "tag", "record" } },
  "constants": { "<name>": { "v": 0.05, "unit": "m", "src": "<source id>", "note": "..." } },   // EVERY number lives here
  "grid": { "segs": "one", "sides": 1 },                    // a repeating layout (segments x sides); one cell = 1 x 1
  "populations": { "Ball": { "single": "one", "gap_in": false,
                   "families": [ { "use": "newton-cooling", "with": { "h": "h_air", "area": "pi*D^2", ... } } ] } },
  "run": { "dt_s": "dt", "T_s": "T_run" } }
```
- Numbers are written only in `constants`; every `with` field is an expression over constant names, attributes and `rand()`,
  evaluated once per cell at build. A population is `single` (a count at one place) or `per_seg_side` (a count in every segment
  and side). `init` may override a state's start per population.
- Source tags (one per source): READ = read in the source itself; SUMMARY = via a summary or secondary source; RECALLED = from
  memory; THEORY = reasoned or fitted, not measured; GUESS = an estimate or a choice with no source.
- `run`: `{ "dt_s", "T_s", "seed" }`. Command line: `node engine.mjs <system> <outdir> '{"seed":5,"T":3,"set":{"h_air":12}}'`
  (`set` overrides constants by name; the override is written into the run's own files). `rand()` draws from ONE seeded stream,
  so a run is a pure function of its entry and seed.
- The engine also reads links between cells, ports, a body block and energy books (engine.mjs sections 3-6). Studio 56 ships no
  family of those kinds: write your own, with your own sources.
