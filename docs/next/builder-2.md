# Next task for `builder-2`: as lush as the demo, on computers

You build the world of Terrain. Your last handoff: https://github.com/stevelikesmusic/terrain/pull/50#issuecomment-8187763077.
50 is merged or about to be.

**Why:** the user misses the demo: "a very lush and vivid world. Why did we depart so far from it now? The map is static and
fixed." They're right on both counts. We cut High back because of the phone, and a map that never changes lets us work out
most of it ahead of time. The target is the opening view of the demo, `demos/bodies` in
[51](https://github.com/stevelikesmusic/terrain/pull/51) (until that is merged: `~/dev/terrain-spike-biped`, read only).

Three pull requests, one after another. Send each to `reviewer`.

## 1. Checks that don't decide how High looks
CI has no graphics card, and drawing High there cost 50 its ground grain.
- Browser tests draw Low, unless a test is about High. Say in the pull request what High loses by that and what still covers it.
- Split the Browser job into parts that run at the same time, each well under the limit. Keep one check called "Browser" that
  passes only when every part has run and passed, because merging relies on that name. Don't raise the time limit.
- Fix the cause of the sky test that sometimes fails, "a server that says nothing…".

## 2. Ground, light and air, on High
- Textured ground with dirt paths that wind through the forest and along the river, and your ground grain or something better.
- Real shadows near the player from trees, plants and creatures, with soft shade further off. Trees never move, so their
  shade can be worked out ahead of time.
- Warm sunlight against cool shade, light through leaves, and haze that gives the forest depth, at every time of day.
- The user saw the test creature's head glow when the sun was behind it. Check whether shadows cure that.

## 3. Plants, on High
- Trees that spread wide, with vines, in more than two shapes; big-leaved plants, clumps of flowers, mushrooms, clover, mossy
  rocks. The demo's Blender scripts make most of them. They grow in groups, as in nature, and not evenly spread.
- Grass closer to the demo's 230 tufts per square metre near the player; there are now about 41. Your notes say the
  demo's tufts are too heavy as they are, so find a cheaper way to the same look.
- Tree trunks will stop creatures in a later task, so keep each trunk's place and thickness in `shared/world/plants.ts`.

## Limits
- High holds at least 60 frames a second at 1440×810 at 2× on the user's Mac, on mains power. It has 120 now, so there is a lot
  to spend. The user wants to see what that buys before settling on it. Look first, triangles second.
- Low gets no heavier. Loading stays quick: say how much 2 and 3 add to the download.
- With reduced motion, nothing new moves. Numbers stay in `plant-counts.json` or the tuning file.
- Before measuring on the Mac, ask `leader` whether the user has the game open.

**With 2 and 3:** pictures beside the demo's opening view, at noon and at sunset, a short film kept on a branch of its own, and
frame rate, triangles, draw calls and download before and after. The user judges them by eye.

Message `leader` only when a pull request is approved and green, or when you're blocked.
