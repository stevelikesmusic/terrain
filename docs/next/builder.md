# Next task for `builder`: creatures that move with their whole body

You build the creatures of Terrain. [Your last handoff](https://github.com/stevelikesmusic/terrain/pull/56#issuecomment-8192427945).
Playing as the creature you made ([56](https://github.com/stevelikesmusic/terrain/pull/56)) is on main. Start your branches from there.

The user played it and said: "Movement in the game is very stilted. In the demo, creatures had more lifelike movements. Right now
the legs just move. But the head tail and body are fixed. Similarly, when we had no legs in the demo, the creature slithered. Now
it just moves without any motion."

**Done when** the user, with the game beside `demos/bodies`, finds the game's creatures as alive as the demo's.

## Pull request 1: the whole body moves
The walk on `a1-walk` moves only legs, so it comes second. First, with the legs as they are now:
- **Back:** it carries weight. It rises, sinks, rolls and flexes with the steps, and bends into a turn.
- **Tail:** a chain, heavier and slower toward the tip. Moves travel down it and carry on after a stop.
- **Head:** steadies itself against the body's movement, looks into a turn, and looks around when standing.
- **Standing still:** breathing and small shifts, never frozen.
- **No legs:** it slithers. The front lays a winding track on the ground, and every part of the body passes along that same track.

The demo does all of this in `demos/bodies/src/creature.ts`: read `update` (its trunk, head and tail parts) and `slither`. Use its
ideas and its feel, but write it as tested game code for any body the builder can make; nothing is copied unread. Run it with
`pnpm --filter @terrain/demo-bodies dev`, then http://localhost:5180.

The movement is only what the screen shows: where the creature is stays the server's answer. Feet stay planted while the back moves.
With reduced motion, the extra sway goes and the slither stays, smaller. Amounts are configurable.

Also here: an unsaved creature belongs to the child, not to the device. When another player signs in on the same device, they start
from their own creature or the starter, and never see what the one before them was making.

## Pull request 2: every body walks its own way
- Bring the legs' walk from `a1-walk` (`client/creature/WALKING.md`), so bodies with 1 to 4 pairs of legs all move believably and
  feet don't slide: walking, running, starting, stopping, turning and slopes.
- The pace comes from the biology rules, on the server too, worked out from the saved creature and never from what a browser says.
  The starter keeps about 3 m/s walking and 8 m/s running. No body is so slow that playing it is dull; say which are slowest and
  fastest. Numbers stay configurable.
- Bumping legs are paused (the plan says until before J4). Don't work on them here.

## Not in this task
Friends' creatures, sound, names, new parts, skin, stretching the tail (the user wants it later). Friends' creatures come right
after, and need the glide after a network hiccup fixed first (`#waitLess` and `#eased` in `server/world.ts`, see
[45](https://github.com/stevelikesmusic/terrain/pull/45)).

## How
Tests first: for example, that the tail's tip lags the back in a turn, that a legless body's parts pass over the same track, and
that nothing is still while it walks. `builder-2` is changing the plants in `client/world` at the same time and sometimes needs the
Mac quiet. Still pictures missed this problem, so **watch it move yourself**, game and demo side by side, before asking for a review.
Put a short film of both in the description, with five very different bodies, one of them legless; keep it on a branch of its own.
The repository is public: no names of children, invites, addresses or personal folder paths in anything you post. Ask `reviewer` for a
review, and message `leader` when each pull request is approved, with the steps for the user to try it.
