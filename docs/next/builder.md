# Next task for `builder`: animals that notice you, of three kinds

You build the creatures of Terrain. Your worktree is `terrain-own-walk`. In the game so far: four grazers that wander, graze and rest
([73](https://github.com/stevelikesmusic/terrain/pull/73)), cheaper bodies ([75](https://github.com/stevelikesmusic/terrain/pull/75)), and
animals that are solid ([77](https://github.com/stevelikesmusic/terrain/pull/77)). Your handoff is
[in the comments of 83](https://github.com/stevelikesmusic/terrain/pull/83#issuecomment-8224530579).

**First, what is still open.** If `reviewer` asks for changes, make them before anything else, in this order. `leader` merges them.
- [83](https://github.com/stevelikesmusic/terrain/pull/83): a player at the edge of the valley loses their place. Urgent.
- [81](https://github.com/stevelikesmusic/terrain/pull/81): nobody is held between a tree and an animal on a slow link. Approved, and read by
  `leader`. Once 83 is merged, bring main in: they conflict in `around-bodies.test.ts`, so keep the tests of both. Then tell `leader`.
- [80](https://github.com/stevelikesmusic/terrain/pull/80): tails bend round trunks. The user wants to move on from it, so no more polishing. What
  isn't perfect waits for a later round on collisions.

**Then a small pull request, before the new kinds: animals never stop dead.** `builder-2`'s solid saplings wait for it. `going.ts` sets the
speed to 0 at once when an animal has no way on, for example with a trunk ahead and a mate behind. The test "never jump, spin on the spot,
or start or stop suddenly" finds that with saplings, and with other seeds also without them (seed 7: 21 hard stops, seed 10: 1). An animal
should see it coming and slow down gently, or find another way. Let the test try more seeds, and don't weaken it. `builder-2` puts the
measurements and two fixes that failed in the draft pull request for `b2-solid-saplings`. Check yours with that branch too.

**Why:** the user wants animals in the valley before friends' creatures, and liked the first four: "This is looking good."

**Done when** a player who walks through the valley meets animals that seem alive: small groups that graze, look up when you come
close, let you near if you're slow and calm, and trot off if you run at them. They come back when it's quiet.

## Left over from 75, only when `leader` writes "measure now"
Start with the new kinds below. When the Mac is quiet, `leader` asks for these, and [your handoff on 75](https://github.com/stevelikesmusic/terrain/pull/75#issuecomment-8218148404) has the commands:
- Frame times in fixed places, old and new. Put them in the description of 75 in place of the rough ones, also where there's no gain.
- Whether the slow frames of 40 to 60 ms, seen with no animals on High, also come at the normal frame rate. Tell `leader`.
- The herd at full speed for a few minutes. Anything wrong becomes a small pull request of its own.
Keep `dist-before` and `dist-after` in `tmp-look/` until then. Making bodies cheaper still waits for the test on the Pixel 6.

## The pull request: they notice you, and there are three kinds
- Heads down to graze, heads up when a creature comes near, eyes and head turned towards it. Then they stay, step away or run, by how
  near and how fast you come. One that runs sets off the others. They calm down after a while.
- A frightened one never gets stuck at water, at trees or behind another animal.
- Three kinds that differ at a glance in shape, size, pace and temper: for example a shy, quick one in small herds, a large slow one that
  hardly cares, and a small curious one that comes a little closer if you stand still. Each lives in another zone. About 12 in all.
- Following an animal closely at a walk, a player can't quite catch it now. The user is asked whether that feels right, and `leader` tells you
  the answer. Pace and temper are numbers for each kind, so it can differ between them.
- Show the user pictures of the three kinds in the pull request, since taste decides here.

## For all of them
- **Modular, a rule from the user:** a kind of animal is data (its design, home, group size and temper), and a new one needs no new code.
  Each thing an animal can do is a small piece of its own, tested alone. Feeding, thirst, sleep at night, fear of predators and skills
  come later and must fit in beside them. Don't build those now.
- The server decides, and a device only draws. Numbers live in the tuning file. Chance comes from outside.
- **Child safety:** nobody is hurt, chased to exhaustion or eaten, and nothing hints at breeding. Animals don't follow a child who
  walks away.
- `builder-2` is making grass respond to touch. You agreed that `BodyView` hands over `{ object, volumes }`, for players and animals
  alike, for the grass in [78](https://github.com/stevelikesmusic/terrain/pull/78).
- An animal that can't be drawn never stops the game.

Not in this task: friends' creatures, predators, food that runs out, health, sound, names, fish, insects.

## How
Tests first. **Watch them in motion yourself, for several minutes**, before asking for a review. Put a short film in the description of
each pull request, kept on a branch of its own. The repository is public: no names of children, invites, addresses or personal folder
paths in anything you post. Ask `leader` for a quiet Mac before you measure. Ask `reviewer` for each review, and message `leader` when a
pull request is approved and green, with the steps for the user to try it.
