# Next task for `builder-2`: tree trunks stop creatures

You build the world of Terrain. Your last pull request, the full forest and the wooded distance, is
[66](https://github.com/stevelikesmusic/terrain/pull/66). Your handoff is in its comments. Your worktree is `terrain-plants`.

**Why:** the user wants this next: "The tree trunks are something we want in this iteration." Today creatures walk through trees.

## First, look at 66
`reviewer` may still be on it. Fixes for 66 come before the trunks. If it isn't merged yet, start the trunks on a branch from
`b2-full-forest`, and bring `main` in once it is.

`reviewer` has measured the frame time of 66 again, with a picture of each view, also deep in the woods: no cost above what varies from
run to run. The woods take about 7 to 8 ms a frame at the median, with and without 66, so there's hardly any room left at 120.

## The pull request: trunks stop creatures
- The server decides, as with the edge and the water, and the browser foresees the same, so nothing jerks back.
- A creature slides along a trunk and never sticks, also between two trunks and in a crowd of them. Nobody can be trapped.
- Wide bodies need more room than thin ones; the width comes from the saved creature, never from what a device says. A creature
  that was made wider beside a trunk still gets out.
- Nobody who joins or comes back stands inside a trunk, and where players start stays clear.
- Bushes, flowers and low rocks stop nobody. On Low the same trunks stop you as on High, and each of them can be seen.
- The trunk that stops you is as thick as the one you see, for the width that matters at a creature's height.
- The demo's `skirt` in `demos/bodies/src/creature.ts` walks round a trunk instead of being pushed sideways: use the idea.
- The server does this for every player 30 times a second, so it only looks at trunks close by. Say what it costs with 12 players.
- Numbers stay in the settings files.

**`builder` is changing how fast each body walks at the same time**, in `server/world.ts`, `server/sockets.ts`, `client/walk.ts`
and `shared/tuning`. Agree with `builder` before you touch these or `shared/movement`.

**In the pull request:** a short film, on a branch of its own, of a thin and a wide creature walking and running into a trunk,
along it and through a crowd of trees. Watch it yourself first, for jerks and for the camera. Say how the user can try it.

## Later, not in this task
Plants and shrubs that respond to a creature, and grass that moves with its feet. The user put these off as later improvements. Don't
make them harder: other parts of the game will want to ask which plants are close to a creature.

## How
Tests first. The repository is public: no names of children, invites, addresses or personal folder paths in anything you post. Ask
`reviewer` for each review. Message `leader` when a pull request is approved and green, or when you're blocked.
