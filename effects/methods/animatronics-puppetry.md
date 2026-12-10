# Animatronics and puppetry  (animatronics-puppetry, version 1, Dec 8 2026)
- Also called: rod puppets, cable puppets, marionettes, servo rigs.
- Batch / test status: 2 / NOT TESTED YET.

## What it does on camera
A made figure or object moves by hidden motors, rods, strings or cables, in real time, on set.

## Why it works
- Joints driven by motors (animatronics) or pulled by cables and strings (puppetry).
- The motion obeys the body's real mass and inertia, so it has weight and follow-through that keyframes lack.

## The template
- Proportional-derivative (PD) control of a joint: classical control theory, 20th century. A public-domain method.
- Cable joints: as in rigid.mjs (pulls, never pushes; stretch from EA/L).
- The engine: XPBD, Mueller et al. SCA 2020.

## Shelf pieces
- rigid.mjs `axle`, `motor({ speed, torque })`, `cable`.
- touch.mjs `T.hang`.
- workshop.mjs `part('hinge' | 'gear' | 'spring' | 'bolt' | 'bracket')`.
- fasteners.mjs.
- Materials: pine, steel, steel wire, silicone (skin), foam.
- GAP: no PD servo on the shelf. Smallest way to make it: each frame, set `motor` speed = Kp (target - angle) with a torque limit, or ride the motor's own limit.

## Directions
1. Build the puppet from shelf parts with hinges or axles.
2. Rods and cables run from the joints to the puppeteer's off-frame bar.
3. Drive only the controls (motor targets, cable lengths) from a written cue list. The body moves by physics.
4. Hide the rods behind the body, or use velvet-black ones against velvet.
5. Rerun at twice the substeps. The motion must hold.

## Dials and real numbers
- Kp.
- Motor torque limits.
- Cable EA (steel wire on the shelf).
- Masses from materials.mjs.

## Tells
- Robotic, too-perfect motion. Fix: torque limits, and let the follow-through show.
- Visible rods. Fix: hide them.
- Motion that ignores weight. Fix: never set poses directly.

## The test
- A pine arm on a hinge, driven to 45 degrees by a torque-limited motor, with an extra pine weight added.
- Measurement: the arm's angle as it settles, with and without the weight.
- Pass mark: it settles to 45 within 1 degree. The weighted run is slower. The shape of the motion is the same at 20 and 40 substeps.

## Receipt fields
- `joints`
- `controls` (cue list)
- `Kp`
- `torques`
- `hidden_rods`
