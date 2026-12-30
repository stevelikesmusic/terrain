# Next task for `builder`: the first animals in the valley

You build the creatures of Terrain. Your worktree is `terrain-own-walk`.

**Why:** the user put friends' creatures on hold: "it'd be better to get some npcs in at this point." The valley is lush and walking feels
good, but nobody lives there. Animals give a child something to find, follow and watch.

**First, finish [70](https://github.com/stevelikesmusic/terrain/pull/70)** (no more glide): fixes from its review, nothing more.

**Done when** a player who walks through the valley meets animals that seem alive: small groups that wander, graze and rest, look up
when you come close, let you near if you're slow and calm, and trot off if you run at them. They come back when it's quiet.

## Pull request 1: animals live in the valley
- **The server decides** where they are and what they do, as with players. A device only draws them, and can't move them.
- One kind of grazer, a group of 4 near where players start. They wander within their home ground, stop to graze, rest and stay
  loosely together. They keep out of deep water, off the edge and out of trunks (`builder-2` has the trunks in
  [69](https://github.com/stevelikesmusic/terrain/pull/69)).
- **An animal is an ordinary creature:** a design in the same format and within the same rules as a player's, with its walk and pace
  worked out the same way. So its body stands, walks, turns and looks about with the code that moves yours.
- **One way to draw any creature that isn't your own.** Friends' creatures will use it later, so don't tie it to animals.
- They never stop, push or trap a player. They step aside.

## Pull request 2: they notice you, and there are three kinds
- Heads down to graze, heads up when a creature comes near, eyes and head turned towards it. Then they stay, step away or run, by how
  near and how fast you come. One that runs sets off the others. They calm down after a while.
- Three kinds that differ at a glance in shape, size, pace and temper: for example a shy, quick one in small herds, a large slow one that
  hardly cares, and a small curious one that comes a little closer if you stand still. Each lives in another zone. About 12 in all.
- Show the user pictures of the three kinds in the pull request, since taste decides here.

## For both
- **Modular, a rule from the user:** a kind of animal is data (its design, home, group size and temper), and a new one needs no new code.
  Each thing an animal can do is a small piece of its own, tested alone. Feeding, thirst, sleep at night, fear of predators and skills
  come later and must fit in beside them. Don't build those now.
- Numbers live in the tuning file. Chance comes from outside, so that tests can repeat a day exactly.
- **Child safety:** nobody is hurt, chased to exhaustion or eaten, and nothing hints at breeding. Animals don't follow a child who
  walks away.
- 12 animals and your own creature stay smooth on High and on Low, and making a body never makes the picture stutter. Far away or out of
  sight they may cost less. Say what they cost on the server, in message size and in frame time. The woods have hardly any room left at
  120 frames a second, so show where the time goes. Ask `leader` for the Mac to measure.
- An animal that can't be drawn never stops the game.

Not in this task: friends' creatures, predators, food that runs out, health, sound, names, fish, insects.

## How
Tests first. **Watch them in motion yourself, for several minutes**, before asking for a review: animals that jitter, slide, spin on the
spot, stand in a line or all turn at once don't look alive. Put a short film in the description, kept on a branch of its own. The
repository is public: no names of children, invites, addresses or personal folder paths in anything you post. Ask `reviewer` for a
review, and message `leader` when each pull request is approved, with the steps for the user to try it.
