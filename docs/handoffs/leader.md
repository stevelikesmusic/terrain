# Leader's handoff

December 29, 2026, late morning. Read `CLAUDE.md`, this, and section 5 or 6 of the
[1A plan](../superpowers/plans/2026-12-28-stage-1a-plan.md) as needed. The
[hub](https://claude.ai/artifact/3pj4TpFE5GBtjbqNCZmsGV) is what the user reads. Check GitHub for the current state.

## How we work

- `leader` plans, briefs, reads and merges. `builder` (Opus) builds creatures, `builder-2` (Sonnet) the world, and
  `reviewer` (Opus) reviews. Sessions are reached by name with SendMessage.
- **No session gets a new task until it has written a handoff and the user has cleared it.** Tell the user when one is
  ready to clear, then wait until they say it's done. Briefs must stand on their own, with links.
  Write the brief in `docs/next/<session>.md` and push it **before** telling the user to clear, and give them the prompt from
  `CLAUDE.md` to paste. Don't send the same brief as a message too.
- The user is watching cost. Few messages, short briefs, and no subagents unless asked, then on Sonnet or Haiku.
- **Merging:** read the code that isn't tests, wait for `reviewer` to approve a commit, bring main in with
  `gh pr update-branch`, check that the diff is unchanged, then `pnpm merge <number> --accept-checks=<full commit>`
  from a clean main when all five checks are green. Only documents go straight to main.
- **Hub:** slug `16dc279b-9ab8-4e9c-85df-67fc9d61f08a`. The page is `hub/index.html`, and the plan is copied to
  `hub/stage-1a-plan.md`. Tasks, progress and decisions are in its database: `items`, `pieces`, `work`. Every reference
  is a link. Tasks where the user tests something need full steps in the `how` field, from starting the server and
  getting an invite to stopping it.

## In progress

Everything up to 47 is merged, including even running, the faster pace and the plants. All sessions were
cleared, and both builders are on the tasks below. Their last handoffs: [`builder`](https://github.com/stevelikesmusic/terrain/pull/45#issuecomment-8178153616),
[`reviewer`](https://github.com/stevelikesmusic/terrain/pull/42#issuecomment-8178136185), and `builder-2` on
[46](https://github.com/stevelikesmusic/terrain/pull/46).

Before other players get bodies: a friend who stops soon after a network hiccup glides up to 27 cm over 8 seconds. See the
suggestions on [45](https://github.com/stevelikesmusic/terrain/pull/45).

## Next, in this order

- `builder`: working on the look-test creature in the valley, branch `look-creature`. Next, decided by the user, the first
  version of the creature builder (A2 in the plan), one pull request per numbered step. Then
  [how bodies move](../superpowers/specs/2026-12-29-body-movement.md), then skin. The walk is saved on `a1-walk`, in
  `client/creature/WALKING.md`.
- `builder-2`: working on plants that don't visibly change with distance, and denser grass on High. Then the demo's
  look on High, since the user misses it (textured ground, real shadows, rocks, moss, flowers, mushrooms, vines, warm light;
  `~/dev/terrain-spike-biped` is the target), then tree trunks that stop creatures, the rest of the look pass (glowing sun and moon,
  soft shining stars, stream edges, stars behind clouds, far hills), the legs' balance now that 38 is in, rain.
- **First in the brief for the demo's look:** CI has no graphics card and draws some browser tests on High, which nearly
  hit the 10-minute limit and cost [50](https://github.com/stevelikesmusic/terrain/pull/50) its ground grain. High's looks must not depend on that. Draw browser tests on Low unless they
  test High, split the Browser job into parts, then bring textured ground back. The target is the opening view of
  `demos/bodies` ([51](https://github.com/stevelikesmusic/terrain/pull/51)), shown side by side: paths, flowers, mushrooms, big leaves, spreading trees, haze, shadows.
- Measuring the real game on the Pixel 6: held. The user may try an open-weight model on it, from a GitHub issue. See
  [the phone results](../look-tests/pixel-6-forest.md).

## With the user

- They like the sky. A glowing sun and moon and real-looking stars join the look pass; better clouds come before J4. Later: walking in the valley on the Pixel 6, once creature and plants are in.
- They like how the look-test creature moves, and want the world lusher, closer to the demo. High must hold 60 fps on their Mac.
- The head glows when the sun is behind it: most likely light through the skin (`thickness…` in
  `client/look-creature/skin.ts`), which should only happen in thin parts. Look again once there are real shadows, and don't
  carry it into the real skin.
- Bumping legs are paused, to be fixed before J4. Seeing that you're underwater waits for J1.
