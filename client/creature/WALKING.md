# The walk: paused on 2026-12-29

The user paused the work on legs that bump into each other. It has to be finished before other children play.

**What works:** feet stay where they are put, also in turns. Every leg that carries the body steps, at most 5 times a
second. The rhythm is the same at 16, 33, 50 and 100 ms a frame. Each design gets its rhythm, sweep, fan and lanes once
(`gait.ts`), and `walking.ts` uses them.

## Legs that touch

Random bodies whose legs are clear while they stand, seed 5, on level ground. "Clearly" means deeper than 40 mm and for
more than 15% of the time. The limit for touching is 20 mm.

| | Ordinary (34) | clearly | Close legs (52) | clearly |
|---|---|---|---|---|
| Very slow (10% of full speed) | 2 | 1 | 9 | 6 |
| Walk (30%) | 4 | 2 | 15 | 12 |
| Full run | 5 | 3 | 18 | 14 |
| Walk, turning half a circle a second | 8 | 4 | 27 | 21 |
| Turning on the spot at that speed | 18 | 13 | 28 | 24 |

## What is left

- **Turning on the spot:** mostly a left leg touches its own right leg. Smaller, quicker steps are the next thing to try.
- **Set-up time:** typically 0.1 to 0.2 s a body, and up to 0.7 s. It needs a limit, and to run off the main thread.
- **Standing legs that take no part in the walk** (`reviewer` found them in 627 of 4,279 bodies) should step along.
- **Not started:** paddling legs on the belly, knees above the back when lying down, slopes, babies, hip sway, foot roll.
- `MOST_STEPS_PER_SECOND` in `testing/bodies/pick.ts` has to become a tuning number.

## How to look and measure

- `pnpm dev`, then `/bodies.html` on the address it prints: 30 bodies in rows, and one to steer. `?seed=2` shows others.
- `pnpm exec node client/testing/bodies/measure.ts ordinary 60`, or `crowded`. About a minute.
- `pnpm test client/creature/walking`
