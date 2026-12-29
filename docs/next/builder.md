# Next task for `builder`: every body walks its own way

You build the creatures of Terrain. [Your last handoff](https://github.com/stevelikesmusic/terrain/pull/56#issuecomment-8192427945).
Part 1, playing as the creature you made ([56](https://github.com/stevelikesmusic/terrain/pull/56)), is approved. If it isn't on main yet
because GitHub's billing holds up its last check, start your branch from its branch, `a2-play-as-it`.

**Done when** a long body, a round one, a tall one and one without legs each move in a way that fits them, at a pace of their
own, and the user can feel the difference between two creatures they made.

## First, a small change
An unsaved creature belongs to the child, not to the device. When another player signs in on the same device, they start from
their own creature or the starter, and never see what the one before them was making.

## Then
- Bring the walk from `a1-walk` (`client/creature/WALKING.md`). Bodies with 1 to 4 pairs of legs all move believably. Without
  legs, a body wriggles or slides in a way that looks meant.
- Its pace comes from the biology rules, on the server too, so what you see and what the server allows agree. The server works
  it out from the saved creature, never from what a browser says. A new creature gets its new pace at once.
- The user found the first pace too slow, so the starter keeps about 3 m/s walking and 8 m/s running. No body is so slow that
  playing it is dull; say which bodies are slowest and fastest. Numbers stay configurable.
- Walking, running, starting, stopping, turning and slopes. Feet don't slide. With reduced motion, nothing extra sways.
- Bumping legs are paused (the plan says until before J4). Don't work on them here.

## Not in this task
Friends' creatures, sound, names, new parts, skin, stretching the tail (the user wants it later). Friends' creatures come right after, and need the glide after a network
hiccup fixed first (`#waitLess` and `#eased` in `server/world.ts`, see [45](https://github.com/stevelikesmusic/terrain/pull/45)).

## How
Tests first. `builder-2` is changing the plants in `client/world` at the same time. GitHub's minutes are limited: run the checks on
the Mac, and push for a backup or when the pull request is ready, not after every commit. Movement needs eyes, so put a short
film of five very different bodies in the description, kept on a branch of its own. Ask `reviewer` for a review, and message
`leader` when it is approved, with the steps for the user to try it.
