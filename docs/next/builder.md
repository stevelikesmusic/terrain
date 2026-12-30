# Next task for `builder`: animals that cost less, are solid, then notice you

You build the creatures of Terrain. Your worktree is `terrain-own-walk`. The first four grazers are in the game
([73](https://github.com/stevelikesmusic/terrain/pull/73)), and your handoff is
[in its comments](https://github.com/stevelikesmusic/terrain/pull/73#issuecomment-8216654159).

**Why:** the user wants animals in the valley before friends' creatures. They tried the first four: "This is looking good. Only feedback is
there's no collision detection and npcs go right through or my creature goes right through them." About trunks they said: "a long tail
sometimes will not register collision with the tree and it passes through." So these two come right after the cheaper bodies.

**Done when** a player who walks through the valley meets animals that seem alive: small groups that graze, look up when you come
close, let you near if you're slow and calm, and trot off if you run at them. They come back when it's quiet.

## Pull request 1: bodies that cost less ([75](https://github.com/stevelikesmusic/terrain/pull/75), in review)
12 animals cost the processor about 4 ms a frame on High and 2 ms on Low. That's too much before there are 12, and phones are slower.
- **Profile it in the real game first**, and say where the time goes. Your sums point to drawing the bodies, most of all the 2 nearest.
- Aim for half of that or less with 12 animals, on High and on Low. Say so if it can't be reached.
- Nobody sees a difference: no jump when an animal comes into sight or changes detail, no feet that slide, and your own creature
  looks as good as now.
- It counts for every creature that isn't your own, since friends will use it later. Your own creature may gain from it too.
- Measure 0, 4 and 12 animals, by turns. Look out for the slow frames you saw once in the wood.

## Pull request 2: creatures and animals don't pass through each other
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

## Pull request 3: tails and long bodies bend round trunks
- A tail, and the back of a long or legless body, that would go through a trunk bends round it instead, and swings back gently after it.
  It never jumps from one side to the other, and a tail that is stuck between two trunks slides out.
- Only the picture changes: how a creature gets about stays as it is. It works for every body, animals too.

## Pull request 4: they notice you, and there are three kinds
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
- `builder-2` makes plants respond to touch next, and will ask how a creature hands over where its feet or body are. Agree on one small
  way that works for players and animals alike.
- An animal that can't be drawn never stops the game.

Not in this task: friends' creatures, predators, food that runs out, health, sound, names, fish, insects.

## How
Tests first. **Watch them in motion yourself, for several minutes**, before asking for a review. Put a short film in the description of
pull requests 2 to 4, kept on a branch of its own. The repository is public: no names of children, invites, addresses or personal folder
paths in anything you post. Ask `leader` for a quiet Mac before you measure. Ask `reviewer` for each review, and message `leader` when a
pull request is approved and green, with the steps for the user to try it.
