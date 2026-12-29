# Next task for `builder-2`: as lush as the demo, on computers

You build the world of Terrain. [Your last handoff](https://github.com/stevelikesmusic/terrain/pull/55#issuecomment-8192090808) says how
to measure and what each file does. Pull requests 1 (browser checks, [54](https://github.com/stevelikesmusic/terrain/pull/54)) and
2 (ground, light and air, [55](https://github.com/stevelikesmusic/terrain/pull/55)) are done. **What's left is the plants.** Start from the
latest main, once 55 is in it.

**Why:** the user misses the demo: "a very lush and vivid world. Why did we depart so far from it now? The map is static and
fixed." They're right on both counts. We cut High back because of the phone, and a map that never changes lets us work out
most of it ahead of time. The target is the opening view of the demo, `demos/bodies` in
[51](https://github.com/stevelikesmusic/terrain/pull/51).

## First: how much room is there?
High reads 120 frames a second, which is the screen's limit, so nobody knows what is left. Measure the graphics card's time per
frame, as in your handoff, on main and on main from before 55. Ask `leader` for the Mac first, and start on the plants while you
wait. Say in the pull request how much of the 16.7 ms the plants may take, and why.

## Then: plants, on High
- Trees that spread wide, with vines, in more than two shapes; big-leaved plants, clumps of flowers, mushrooms, clover, mossy
  rocks. The scripts in `demos/bodies/blender` make most of them. They grow in groups, as in nature, and not evenly spread.
- Grass closer to the demo's 230 tufts per square metre near the player; there are now about 41. Your notes say the
  demo's tufts are too heavy as they are, so find a cheaper way to the same look.
- Nothing grows on the paths. What gives shade casts a shadow, and lies in the shade of others.
- `e2e/high.spec.ts` must notice when High's plants or its near grass go missing. Today 16 tufts would pass.
- If this gets too big to review well, send it as two: trees first, then what grows under them.
- Tree trunks will stop creatures in a later task, so keep each trunk's place and thickness in `shared/world/plants.ts`.

## Limits
- High holds at least 60 frames a second at 1440×810 at 2× on the user's Mac, on mains power. It has 120 now, so there is a lot
  to spend. The user wants to see what that buys before settling on it. Look first, triangles second.
- Low gets no heavier. Loading stays quick: say how much this adds to the download.
- With reduced motion, nothing new moves. Numbers stay in `plant-counts.json` or the tuning file.
- Before measuring on the Mac, ask `leader` whether the user has the game open.

**In the pull request:** pictures beside the demo's opening view, at noon and at sunset, a short film kept on a branch of its own, and
frame rate, triangles, draw calls and download before and after. The user judges them by eye.

Message `leader` only when a pull request is approved and green, or when you're blocked.
