# Next task for `builder-2`: a forest all round, then trunks that stop creatures

You build the world of Terrain. Your last pull request, the demo's plants on High, is
[58](https://github.com/stevelikesmusic/terrain/pull/58), and is merged. [Your last handoff](https://github.com/stevelikesmusic/terrain/pull/58#issuecomment-8208831287).
Start from main. Your worktree is `terrain-plants`.

**Why:** beside the demo's opening view, the ground near the player is now close, but the distance is bare: thin trees, open hills
and much sky. The demo feels lush because forest closes you in. The user chose this first, then the trunks.

## First, a small pull request: a cheaper test for High
"Browser part (2)" now takes up to 9.6 of its 10 minutes, because the new test in `e2e/high.spec.ts` takes 4.7 minutes without a
graphics card. Everyone's merges wait for it, and a slow day will fail it. Make it cheaper, with the ideas in your handoff, and don't
raise the limit. It must still fail with the tree models out and with the small plants out: show both in the description. This changes
a test, so say under "Changed tests" why it still catches the same.

## Pull request 1: a full forest and a living distance
- In the forest, you're surrounded: trunks, bushes and hanging green in layers, one behind the other, with light and paths between.
  Where players start, the first look shows forest behind the open ground, not bare hills. The river and the ridge stay open, so that
  each zone keeps its own look and you can find your way.
- Far hills and the land beyond the edge are wooded, with haze between the layers. They cost little: they're never seen close.
- **A tree a player can walk up to stands in the same place for everyone**, on High and Low, because trunks will stop creatures.
  Such trees come from `shared/world/plants.ts`. What only High shows is what never stops anyone: bushes, saplings, vines, the distance.
- Saved places stay usable: nobody who comes back stands inside a trunk.

**Limits:** at 1440×810 at 2× on the user's Mac on mains power, at least 60 frames a second; aim to stay at 120, which leaves about
1 ms at the 95th percentile. If the look needs more, show both and let the user choose. Low gets no heavier than a few percent and
looks no barer. Say what it adds to the download. With reduced motion, nothing new moves. Numbers stay in the settings files.

**In the pull request:** pictures beside the demo's opening view, from where players start and deep in the forest, at noon and at
sunset; a short film, on a branch of its own; frame time, triangles, draw calls and download before and after. Ask `leader` for the
Mac once, for before and after together.

## Pull request 2: trunks stop creatures
- The server decides, as with the edge and the water, and the browser foresees the same, so nothing jerks back.
- A creature slides along a trunk and never sticks, also between two trunks and in a crowd of them. Nobody can be trapped.
- Wide bodies need more room than thin ones; the width comes from the saved creature. Bushes, flowers and low rocks stop nobody.
- The demo's `skirt` in `demos/bodies/src/creature.ts` walks round a trunk instead of being pushed sideways: use the idea.
- `builder` is changing how creatures move at the same time: agree with `builder` before you touch `shared/movement`.

## Later, in a task of its own: the world responds to creatures
The user: "as a snake like creature the grass goes through the body. We can have the grass and environment respond to the creature in a
separate slice of work." Don't start on it here, but don't make it harder either.

## How
Tests first. The repository is public: no names of children, invites, addresses or personal folder paths in anything you post. Ask
`reviewer` for each review. Message `leader` when a pull request is approved and green, or when you're blocked.
