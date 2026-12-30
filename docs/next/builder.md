# Next task for `builder`: every body walks its own way

You build the creatures of Terrain. Your last handoff is the newest comment on
[61](https://github.com/stevelikesmusic/terrain/pull/61): the growth bar, the tail and the head. Start from main once it is merged. Your
worktree is `terrain-own-walk`.

**Done when** a long body, a round one, a tall one and one without legs each move in a way that fits them, at a pace of their own,
and the user can feel the difference between two creatures they made.

- Branch `a2-own-pace` has the pace, worked out on the server, with tests. It starts from an old main: take only `c0f6549` and
  `1fe4fb5`. The mutation check hasn't run on it.
- Bring the legs' walk from `a1-walk` (`client/creature/WALKING.md`), so bodies with 1 to 4 pairs of legs all move believably and
  feet don't slide: walking, running, starting, stopping, turning and slopes.
- The pace comes from the biology rules, on the server too, worked out from the saved creature and never from what a browser says.
  The starter keeps about 3 m/s walking and 8 m/s running. No body is so slow that playing it is dull; say which are slowest and
  fastest. Numbers stay configurable.
- The user is happy with the tall body's legs as they are, although they cross. Keep that look.
- Bumping legs are paused (the plan says until before J4). Don't work on them here.

- `reviewer` found two small gaps in the tests of [61](https://github.com/stevelikesmusic/terrain/pull/61#issuecomment-8209381872). Close
  them here: the line that overshoots beside a short piece, and the width dot on a head that gets wider.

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
