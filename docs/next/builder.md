# Next task for `builder`: animals that notice you, of three kinds

You build the creatures of Terrain. Your worktree is `terrain-own-walk`. In the game so far: four grazers that wander, graze and rest,
are solid, and slow down in time ([85](https://github.com/stevelikesmusic/terrain/pull/85)). Read your handoff first:
[in the comments of 86](https://github.com/stevelikesmusic/terrain/pull/86#issuecomment-8231109183).

**First, [86](https://github.com/stevelikesmusic/terrain/pull/86):** nobody is held still in an animal while there is a way out. `leader` has read it
and approves. If `reviewer` asks for changes, make them before anything else, because the solid saplings and swimming wait for it. `leader`
merges it. Until then, start the new work from `main` on a branch of its own.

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
  That includes an animal between a tree and a player who stays there: today it can be held until the player leaves
  ([numbers](https://github.com/stevelikesmusic/terrain/pull/85#issuecomment-8231028892), and `reviewer` has a test).
- Solid saplings come in soon ([82](https://github.com/stevelikesmusic/terrain/pull/82)). Check running away with that branch too.
- Three kinds that differ at a glance in shape, size, pace and temper: for example a shy, quick one in small herds, a large slow one that
  hardly cares, and a small curious one that comes a little closer if you stand still. Each lives in another zone. About 12 in all.
- Following an animal closely at a walk, a player can't quite catch it. The user is happy with that, so the grazers keep their pace. Pace and
  temper are numbers for each kind.
- Show the user pictures of the three kinds in the pull request, since taste decides here.

## For all of them
- **Modular, a rule from the user:** a kind of animal is data (its design, home, group size and temper), and a new one needs no new code.
  Each thing an animal can do is a small piece of its own, tested alone. Feeding, thirst, sleep at night, fear of predators and skills
  come later and must fit in beside them. Don't build those now.
- The server decides, and a device only draws. Numbers live in the tuning file. Chance comes from outside.
- **Child safety:** nobody is hurt, chased to exhaustion or eaten, and nothing hints at breeding. Animals don't follow a child who
  walks away.
- Grass parts for animals as it does for players, by the `{ object, volumes }` of `BodyView`. Keep that for the new kinds.
- An animal that can't be drawn never stops the game.

Not in this task: friends' creatures, predators, food that runs out, health, sound, names, fish, insects.

## How
Tests first. **Watch them in motion yourself, for several minutes**, before asking for a review. Put a short film in the description of
each pull request, kept on a branch of its own. The repository is public: no names of children, invites, addresses or personal folder
paths in anything you post. Ask `leader` for a quiet Mac before you measure. Ask `reviewer` for each review, and message `leader` when a
pull request is approved and green, with the steps for the user to try it.
