# Leader's handoff

December 29, 2026, late morning. Read `CLAUDE.md`, this, and section 5 or 6 of the
[1A plan](../superpowers/plans/2026-12-28-stage-1a-plan.md) as needed. The
[hub](https://claude.ai/artifact/3pj4TpFE5GBtjbqNCZmsGV) is what the user reads. Check GitHub for the current state.

## How we work

- `leader` plans, briefs, reads and merges. `builder` (Opus) builds creatures, `builder-2` (Sonnet) the world, and
  `reviewer` (Opus) reviews. Sessions are reached by name with SendMessage.
- **No session gets a new task until it has written a handoff and the user has cleared it.** Tell the user when one is
  ready to clear, then wait until they say it's done. Briefs must stand on their own, with links.
- The user is watching cost. Few messages, short briefs, and no subagents unless asked, then on Sonnet or Haiku.
- **Merging:** read the code that isn't tests, wait for `reviewer` to approve a commit, bring main in with
  `gh pr update-branch`, check that the diff is unchanged, then `pnpm merge <number> --accept-checks=<full commit>`
  from a clean main when all five checks are green. Only documents go straight to main.
- **Hub:** slug `16dc279b-9ab8-4e9c-85df-67fc9d61f08a`. The page is `hub/index.html`, and the plan is copied to
  `hub/stage-1a-plan.md`. Tasks, progress and decisions are in its database: `items`, `pieces`, `work`. Every reference
  is a link. Tasks where the user tests something need full steps in the `how` field, from starting the server and
  getting an invite to stopping it.

## In progress

| What | State |
|---|---|
| [38](https://github.com/stevelikesmusic/terrain/pull/38), [44](https://github.com/stevelikesmusic/terrain/pull/44), [43](https://github.com/stevelikesmusic/terrain/pull/43) | Approved. Merging in that order |
| Uneven running | `builder` is fixing it. Causes are in `reviewer`'s comment on [42](https://github.com/stevelikesmusic/terrain/pull/42) |
| [42](https://github.com/stevelikesmusic/terrain/pull/42), pace 3 and 8 m/s | Waits for that fix. Everything else in it is fine |
| [46](https://github.com/stevelikesmusic/terrain/pull/46), trees and grass | Two small fixes, then `reviewer`'s second look |
| Follow-up to 43, and the administrator's port test | `builder-2`, one pull request, then stops |

## Next, in this order

- `builder`: the look-test creature in the valley, branch `look-creature`. First version: four legs or none
  (`?body=`), your own creature only, 1.4 times the size, camera at about 5 m, skins as files, few draw calls on Low.
  Then two legs and other players. Then [how bodies move](../superpowers/specs/2026-12-29-body-movement.md), rhythm, bob,
  sway and slither first. Its leg work is saved on `a1-walk`, in `client/creature/WALKING.md`.
- `builder-2`: tree trunks that stop creatures (after the running fix), the look pass (glowing sun and moon,
  soft shining stars, stream edges, stars behind clouds, far hills, real shadows on High), the legs' balance now that 38 is in, rain.
- Measuring the real game on the Pixel 6: held. The user may try an open-weight model on it, from a GitHub issue. See
  [the phone results](../look-tests/pixel-6-forest.md).

## With the user

- They like the sky. A glowing sun and moon and real-looking stars join the look pass; better clouds come before J4. Later: walking in the valley on the Pixel 6, once creature and plants are in.
- Bumping legs are paused, to be fixed before J4. Seeing that you're underwater waits for J1.
