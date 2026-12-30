# Next task for `builder`: bodies that gallop, trot or hop

You build the creatures of Terrain. Your worktree is `terrain-own-walk`. Your last pull request is
[88](https://github.com/stevelikesmusic/terrain/pull/88), three kinds of animals that notice you. Your handoff is in its comments: read it
first. If `reviewer` or a failing check needs something on 88, that goes first. `leader` merges it.

**Why:** the user wants "different animations for running (ex. walking gate vs. galloping-like gate)". Today a run is a faster walk. The plan
has this in J1 of the [stage 1A plan](../superpowers/plans/2026-12-28-stage-1a-plan.md), and
[How bodies move](../superpowers/specs/2026-12-29-body-movement.md) is the base to build on.

**Done when** a child can see from the running alone that a creature is built differently, and it looks natural.

## What to make
- **The body decides the style**, by its shape and by rules, not by a list of creatures:
  - Four legs with a long, bendy back: a gallop. The back bends and stretches with it, and there's a moment with no foot on the ground.
  - Four short legs or a stiff back: a trot, with opposite legs together.
  - Two legs: a run with a short flight. Some bodies hop with both feet together, such as strong legs with a big tail behind.
  - More than four legs: the wave of today, only quicker. Legless bodies go on slithering.
- **From one rhythm to another is smooth.** Feet don't slide on the ground, legs don't cross over in a jerk, and speeding up or slowing down
  in the middle of a change works too. At a walk, everything stays as it is.
- Tail, neck and head follow the new rhythm, and the head stays steadier than the body.
- **Animals use the same**, so frightened grazers gallop off. Nothing special for them.
- It's only what the screen shows. The server's places and speeds don't change, and neither do the solid bodies that others bump into.

## Modular, a rule from the user
A style is a small piece of its own, tested alone: which feet go when, and how the body moves with it. A new one fits in beside the others
without changes to them. Swimming movement comes after this and should fit in the same way. Numbers to tune have names, in one place.

## Checks
- Tests first, for **real use cases** (rule 7 in CLAUDE.md): the first creature, a long-backed and a short-legged four-legged one, a hopper, a
  six-legged and a legless one. Each starts, walks, runs, turns, stops, and goes up and down a slope. Add a few named edge cases that a child
  could build or do. No sweeps over thousands of bodies.
- Feet don't slide, no leg stretches past its reach, no foot sinks into the ground, and it's the same at 30, 60 and 120 frames a second.
- Look at each of them in the game, frame by frame through a change of rhythm, and beside `main`.
- Drawing must not cost clearly more for each body. Exact frame times wait until `leader` says the Mac is quiet.

## In the pull request
- A short film for each style, on a branch of its own, and steps with which the user can try it, with bodies that they can make in the creature
  builder or start from. The user judges by eye, so list what to look at.
- If it gets large, make it two: gallop and trot first, then two-legged running and hopping.

## Left over from 75, only when `leader` writes "measure now"
[Your handoff on 75](https://github.com/stevelikesmusic/terrain/pull/75#issuecomment-8218148404) has the commands:
- Frame times in fixed places, old and new, in the description of 75 in place of the rough ones.
- Whether the slow frames of 40 to 60 ms, seen with no animals on High, also come at the normal frame rate.
- The herd at full speed for a few minutes.
Keep `dist-before` and `dist-after` in `tmp-look/` until then.

## Not in this task
New speeds, stamina, jumping as a skill, sounds, dust, swimming, and the tails at trees and saplings (they wait for the later round on
collisions).

## How
Commit and push after each working step. Run the tests that touch your change here, and let GitHub run the full suites: a test may take 30
seconds there, where it runs four to five times slower than here. The repository is public: no names of children, invites, addresses or
personal folder paths in anything you post. Ask `reviewer` for each review, and message `leader` when a pull request is approved and green, or
when you're blocked.
