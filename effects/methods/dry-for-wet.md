# Dry-for-wet  (dry-for-wet, version 2, 2026-12-08)
Also called: smoke for water, underwater without water.
Batch / test status: 2 / NOT TESTED YET

## What it does on camera
A dry set looks underwater: distance fades into murk, specks hang, motion is slow.

## Why it works
Water dims light with distance, at a different strength per colour (Beer-Lambert), and scatters it off specks. Haze in air scatters the same way. Slowed playback gives the drag.

## The template
- Beer-Lambert, T = exp(-k·d): Bouguer 1729, Lambert 1760, Beer 1852 (RECALLED). Public-domain law.
- Dry-for-wet film practice: RECALLED, version not known, public-domain method.

## Shelf pieces
- `lib/stock/gas.mjs` air2d tracer: the haze carrier.
- `lib/stock/optics.mjs` `optics('water').absorb`: per mm, so ×1000 for per m.
- `lib/stock/partylight.mjs` parCan.
- `lib/stock/wind.mjs` Beaufort 0-1.
- `lib/stock/sparks.mjs` burst: quartz specks.
- `lib/stock/camera.mjs` develop.
- GAP: haze optics. The tracer needs an `albedo` dial, a GUESS of 0.9 (see haze-light-beams). Soot is the wrong stand-in: it absorbs.
- GAP: a tint gel. A clear glass pane barely tints, so no tint is claimed until a dye material exists.
- GAP: a near-neutral drifting speck. sparks.mjs specks are quartz and fall at metres per second.

## Directions
1. Build the set dry. Fill air2d at rest with the haze tracer, to an extinction k_haze = optics('water').absorb[green] × 1000 × murkiness (1-10, written down).
2. Light from above with a parCan. With no gel, say "untinted" on the receipt.
3. Specks: sparks.burst at room temperature with the smallest size, 0.1 mm. Say that they sink, slowly at that size. Or skip them until the speck GAP is closed.
4. Real-speed action. Play back 1.5-2x slowed.
5. Exposure: develop('meter') on frame 0 only, then that number held fixed for every frame (no flicker).

## Dials and real numbers
- k per band: optics('water') × 1000 per m (sourced in SPECS-optics.md), times murkiness.
- Slow-down: 1.5-2x (RECALLED).
- Speck: 0.1 mm.

## Tells
| tell | fix |
|---|---|
| hair and cloth fall as in air | slow down more, or add wind lift |
| no caustics | GAP |
| no bubbles | not faked |
| exposure pumping | meter once |

## The test
White 'printer paper' targets at 1, 2 and 3 m in the haze, with a fixed exposure.
- Measure: target/background contrast, green channel.
- Pass: ln(contrast) falls linearly with distance, with slope k_haze ±10%.

## Receipt fields
`dials.k_per_band`, `dials.murkiness`, `dials.haze_albedo`, `dials.slowdown`, `dials.exposure_frame0`, `dials.speck_size`.
