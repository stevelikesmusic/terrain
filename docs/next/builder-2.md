# Next task for `builder-2`: water

You build the world of Terrain. Two things, in this order of importance:

1. **[82](https://github.com/stevelikesmusic/terrain/pull/82), solid saplings, comes first whenever it can move.** It waits for
   [80](https://github.com/stevelikesmusic/terrain/pull/80) (tails) and two fixes by `builder`. `leader` writes when each is in. Then
   merge `main` into it, check tails against saplings, and ask `reviewer` for the full review. Worktree `terrain-saplings`.
2. **Water, while 82 waits.** New worktree and branch, from today's `main`:
   `git -C ~/dev/terrain worktree add ~/dev/terrain-water -b b2-water-look origin/main`, then `pnpm install` there.

**Why:** the user asked for "water collisions, the underwater view, and swimming". Today a creature walks along the riverbed as if the
water weren't there. The plan has it in J1 of the [stage 1A plan](../superpowers/plans/2026-12-28-stage-1a-plan.md).

## Part 1: how water looks, above and below (start here)
This touches only the client, so it doesn't clash with `builder`'s changes in `shared/movement/walk.ts`.
- With the camera under the surface: murky light in the water's colour that swallows what's far, darker with depth, following the time of
  day. The surface is seen from below. Passing through the surface is clean: no flicker, and no half-dry picture.
- With the camera above: you can still make out a creature in the shallows, and less of it the deeper it is.
- The follow camera works on both sides of the surface, and doesn't bob in and out of it when the creature is near the top.
- Low gets a simpler version that still reads as water. It works in the river, the stream and the ponds.
- What's there now: `client/world/valley-view.ts`, `waterMesh` in `client/world/meshes.ts`, and `waterAt` in `shared/world/valley.ts`.

## Part 2: wading, floating and swimming (own branch and pull request)
Start when `builder`'s fix for a creature held still at a sapling is in `main`, because both change `walk.ts`. `leader` tells you.
- **Wading:** the deeper the water on this body, the slower it goes. A tall creature wades where a small one swims.
- **Floating and swimming:** once the water would carry it, the body floats at the surface and moves at its own `swimSpeed`
  (`shared/biology/body.ts`). Any body can swim. From wading to swimming and back is gradual, with no jump in height or speed.
- **The server decides**, by one shared rule that the device foresees with, as on land. Banks and trunks still stop a swimmer, and it can
  always get out again: no bank traps it.
- A saved creature that wakes on the riverbed comes up to the surface.
- Animals go on staying out of the water. Their rules don't change.
- Numbers for balance go in the tuning files. Tests first, with random bodies: nobody is stuck, no place is ever not a number, and the
  device and the server agree.
- It changes the server's rules, so say so in the pull request: `leader` reads it too.

## Not in this task
- The body's own swimming movement (strokes, tail beats). `leader` decides who makes it after part 2. Until then the body floats, and must
  not run on the spot.
- Diving down, running out of air, drowning, currents, fish, and water plants. Swimmers stay at the surface for now.

## How
- **No speed tests until `leader` says the Mac is free.** Keep old and new builds so they can be compared later.
- Run the tests that touch your change, and let GitHub run the full suites. Commit and push after each working step.
- Stills or a short film on a branch of its own, and how the user can try it.
- The repository is public: no names of children, invites, addresses or personal folder paths in anything you post.
- Ask `reviewer` for each review. Message `leader` when a pull request is approved and green, or when you're blocked.
