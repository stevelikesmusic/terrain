# Next task for `builder`: play as the creature you made

[53](https://github.com/stevelikesmusic/terrain/pull/53) (the page `/create`) is merged. [Your last handoff](https://github.com/stevelikesmusic/terrain/pull/53#issuecomment-8190901274). The plan is [A2, first version, step 3](../superpowers/plans/2026-12-28-stage-1a-plan.md). The user asked
for this: save the creature you shaped, and enter the game as it.

**Done when** a player shapes a creature at `/create`, presses one big button, and walks in the valley as that creature. After
a reload, on another device or after a server restart, they are still that creature.

Two pull requests, so that the user can play sooner:

## 1. Save it, and be it in the valley
- **The server decides.** It checks every design it is sent: valid shape, growth budget, organ room, and a size limit on the
  message. It refuses a bad one whatever the browser says, and only ever changes the creature of the player who is signed in.
- **The child can't get stuck.** Everything `/create` can make should be within budget. If something isn't, stop the pull
  there with a few plain words, as at the other limits. Don't show an error after pressing the button.
- **Saves:** a versioned migration. Players who have no creature yet keep their place and get the starter body. A saved
  creature is never refused or changed because numbers changed later. Deleting a player deletes their creature too, backups
  as in the rules we have. From now on the design limits can't be tightened without a migration, so check them first.
- **The design kept on the device** becomes the saved one when the player presses the button. `/create` then opens with the
  creature from the server.
- **In the valley** your own creature is drawn with the body from `/create`, on Low and High. It walks with a simple gait
  from what is on main if the saved walk isn't ready. Friends still see the plain shape; that is the next task.
- No long pause when the body appears: at most one missed frame. The look-test body took 33 to 316 ms, so prepare its
  materials ahead.
- `BodyView` can't free its geometry yet. Add that, since bodies will come and go.
- The camera fits small and long bodies, and feet stay on the ground on slopes.

## 2. Walk its own way
- Bring the walk from `a1-walk` (`client/creature/WALKING.md`). Bodies with 0 to 4 pairs of legs all move believably; without
  legs it slides or wriggles.
- Its pace comes from the biology rules, on the server too, so what you see and what the server allows agree. Numbers stay
  configurable. The user found the first pace too slow, so the starter body keeps about 3 m/s walking and 8 m/s running.
- Bumping legs are paused (the plan says until before J4). Don't work on them here.

## Not in this task
Friends' creatures, sound, names, new parts, skin, stretching the tail (the user wants it later). Friends' creatures come right after, and need the glide after a network
hiccup fixed first (`#waitLess` and `#eased` in `server/world.ts`, see [45](https://github.com/stevelikesmusic/terrain/pull/45)).

## How
Tests first. `builder-2` is changing `client/world` (ground, light, plants) at the same time, so keep your changes there small.
Ask `reviewer` for a review, and message `leader` when it is approved, with the steps for the user to try it.
