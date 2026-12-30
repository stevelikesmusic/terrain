# Next task for `builder`: animals that are solid, then notice you

You build the creatures of Terrain. Your worktree is `terrain-own-walk`. The first four grazers are in the game
([73](https://github.com/stevelikesmusic/terrain/pull/73)), and bodies that cost less to draw are merged
([75](https://github.com/stevelikesmusic/terrain/pull/75)). Your handoff is
[in the comments of 75](https://github.com/stevelikesmusic/terrain/pull/75#issuecomment-8218148404). Start a new branch from `main` for
each pull request.

**Why:** the user wants animals in the valley before friends' creatures. They tried the first four: "This is looking good. Only feedback is
there's no collision detection and npcs go right through or my creature goes right through them." About trunks they said: "a long tail
sometimes will not register collision with the tree and it passes through." So these two come first.

**Done when** a player who walks through the valley meets animals that seem alive: small groups that graze, look up when you come
close, let you near if you're slow and calm, and trot off if you run at them. They come back when it's quiet.

## Left over from 75, only when `leader` writes "measure now"
Start with pull request 1 below. When the Mac is quiet, `leader` asks for these, and the handoff has the commands:
- Frame times in fixed places, old and new. Put them in the description of 75 in place of the rough ones, also where there's no gain.
- Whether the slow frames of 40 to 60 ms, seen with no animals on High, also come at the normal frame rate. Tell `leader`.
- The herd at full speed for a few minutes. Anything wrong becomes a small pull request of its own.
Keep `dist-before` and `dist-after` in `tmp-look/` until then. Making bodies cheaper still waits for the test on the Pixel 6.

## Pull request 1: creatures and animals don't pass through each other
- Your creature goes round an animal by itself, as it goes round a trunk, also at a run. The animal makes way at the same time. Animals
  don't pass through each other or through a player who stands still.
- `shared/movement/around-trunks.ts` knows nothing of trees and was made for other round things too. Use it if it fits. Room comes from
  the saved body, as with trunks.
- **Nobody is ever trapped or shoved:** an animal always gives way in the end, also in a corner between trees and water, and when several
  stand around a player.
- **No jerks:** a device sees an animal a little later than the server does, so foreseeing your own steps beside a moving animal is the
  hard part. Say how you solved it, and what happens on a slow connection.
- Friends' creatures are not part of this: whether friends can block each other is the user's decision later.
- This changes the server's rules, so say so in the pull request: `leader` reads it too.

## Pull request 2: tails and long bodies bend round trunks
- A tail, and the back of a long or legless body, that would go through a trunk bends round it instead, and swings back gently after it.
  It never jumps from one side to the other, and a tail that is stuck between two trunks slides out.
- Only the picture changes: how a creature gets about stays as it is. It works for every body, animals too.

## Pull request 3: they notice you, and there are three kinds
- Heads down to graze, heads up when a creature comes near, eyes and head turned towards it. Then they stay, step away or run, by how
  near and how fast you come. One that runs sets off the others. They calm down after a while.
- A frightened one never gets stuck at water, at trees or behind another animal.
- Three kinds that differ at a glance in shape, size, pace and temper: for example a shy, quick one in small herds, a large slow one that
  hardly cares, and a small curious one that comes a little closer if you stand still. Each lives in another zone. About 12 in all.
- Show the user pictures of the three kinds in the pull request, since taste decides here.

## For all of them
- **Modular, a rule from the user:** a kind of animal is data (its design, home, group size and temper), and a new one needs no new code.
  Each thing an animal can do is a small piece of its own, tested alone. Feeding, thirst, sleep at night, fear of predators and skills
  come later and must fit in beside them. Don't build those now.
- The server decides, and a device only draws. Numbers live in the tuning file. Chance comes from outside.
- **Child safety:** nobody is hurt, chased to exhaustion or eaten, and nothing hints at breeding. Animals don't follow a child who
  walks away.
- `builder-2` is making plants respond to touch. You agreed that `BodyView` hands over `{ object, volumes }`, for players and animals
  alike, and `builder-2` makes that change. Bend a tail before `draw()`, so that plants feel the bent one.
- An animal that can't be drawn never stops the game.

Not in this task: friends' creatures, predators, food that runs out, health, sound, names, fish, insects.

## How
Tests first. **Watch them in motion yourself, for several minutes**, before asking for a review. Put a short film in the description of
each pull request, kept on a branch of its own. The repository is public: no names of children, invites, addresses or personal folder
paths in anything you post. Ask `leader` for a quiet Mac before you measure. Ask `reviewer` for each review, and message `leader` when a
pull request is approved and green, with the steps for the user to try it.
