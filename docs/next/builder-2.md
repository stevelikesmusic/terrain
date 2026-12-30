# Next task for `builder-2`: water

You build the world of Terrain. Two things, in this order of importance:

1. **[82](https://github.com/stevelikesmusic/terrain/pull/82), solid saplings:** `leader` has read it and approves. Whatever `reviewer` or a
   check still asks goes first. `leader` merges it, after [90](https://github.com/stevelikesmusic/terrain/pull/90).
2. **How water looks:** [87](https://github.com/stevelikesmusic/terrain/pull/87), a draft, in worktree `terrain-water`, branch `b2-water-look`.

`builder` makes how creatures wade and swim, at the same time: [its brief](builder.md). Don't change `shared/movement/` for this.

**Why:** the user asked for "water collisions, the underwater view, and swimming". Today a creature walks along the riverbed as if the
water weren't there. The plan has it in J1 of the [stage 1A plan](../superpowers/plans/2026-12-28-stage-1a-plan.md).

## How water looks, above and below
This touches only the client.
- With the camera under the surface: murky light in the water's colour that swallows what's far, darker with depth, following the time of
  day. The surface is seen from below. Passing through the surface is clean: no flicker, and no half-dry picture.
- With the camera above: you can still make out a creature in the shallows, and less of it the deeper it is.
- The follow camera works on both sides of the surface, and doesn't bob in and out of it when the creature is near the top.
- Low gets a simpler version that still reads as water. It works in the river, the stream and the ponds.
- What's there now: `client/world/valley-view.ts`, `waterMesh` in `client/world/meshes.ts`, and `waterAt` in `shared/world/valley.ts`.

## Not in this task
- Diving down, running out of air, drowning, currents, fish, and water plants. Swimmers stay at the surface for now.

## How
- **No speed tests until `leader` says the Mac is free.** Keep old and new builds so they can be compared later.
- Run the tests that touch your change, and let GitHub run the full suites. Commit and push after each working step.
- Stills or a short film on a branch of its own, and how the user can try it.
- The repository is public: no names of children, invites, addresses or personal folder paths in anything you post.
- Ask `reviewer` for each review. Message `leader` when a pull request is approved and green, or when you're blocked.
