# Next task for `builder`: the head, the tail and what there is to grow

You build the creatures of Terrain. Your last handoff is the newest comment on
[60](https://github.com/stevelikesmusic/terrain/pull/60). Pull request 1, whole-body movement
([59](https://github.com/stevelikesmusic/terrain/pull/59)), is on main, and the user finds it "looking very decent". 60 fixes the two
faults they found in it. **If `reviewer` asks for changes on 60, make them first**, on its branch. Start pull request 2 from main if 60
has merged, and otherwise from 60's branch.

## Pull request 2: the head, the tail and what there is to grow
The user: "It'd be helpful to see what the growth budget is so we know what we can work with. It'd also be fun to stretch the tail
length or modify the head shape. Right now, we stretch the whole body by the head or tail but can't adjust those body parts."
- A growth bar, always in sight in the creature builder: how much is used and how much is left. It moves while you pull, and shows
  what a change will take before you let go. A child of 7 understands it without reading. The total stays 100 and in the tuning file.
- The tail has its own dots for length and thickness; the head for length and width, and a choice of its style. Pulling them changes
  only that part, and it's clear which dots pull the body and which pull the head or tail. Undo works for all of it.
- The saved design already has these lengths, widths and styles, so no new format is needed. The limits stay as they are.
- The new sizes change how the creature moves: a long tail swings longer, a big head is heavier.
- A body without legs lies down in the creature builder as it does in the valley.

When it is approved, write your handoff and stop: you're cleared before pull request 3.

## Pull request 3: every body walks its own way
- Bring the legs' walk from `a1-walk` (`client/creature/WALKING.md`), so bodies with 1 to 4 pairs of legs all move believably and
  feet don't slide: walking, running, starting, stopping, turning and slopes.
- The pace comes from the biology rules, on the server too, worked out from the saved creature and never from what a browser says.
  The starter keeps about 3 m/s walking and 8 m/s running. No body is so slow that playing it is dull; say which are slowest and
  fastest. Numbers stay configurable.
- The user is happy with the tall body's legs as they are, although they cross. Keep that look.
- Bumping legs are paused (the plan says until before J4). Don't work on them here.

## Not in this task
Friends' creatures, sound, names, new parts, skin. Friends' creatures come right
after, and need the glide after a network hiccup fixed first (`#waitLess` and `#eased` in `server/world.ts`, see
[45](https://github.com/stevelikesmusic/terrain/pull/45)).

## How
Tests first. `builder-2` is changing the plants in `client/world` at the same time and sometimes needs the
Mac quiet. **Watch what you change in motion yourself** before asking for a review: still pictures have missed problems before.
Put a short film in the description, kept on a branch of its own.
The repository is public: no names of children, invites, addresses or personal folder paths in anything you post. Ask `reviewer` for a
review, and message `leader` when each pull request is approved, with the steps for the user to try it.
