# Next task for `reviewer`

You review and test Terrain. Your handoff is in the comments of [111](https://github.com/stevelikesmusic/terrain/pull/111): read it first.

## Now: two browser tests that fail now and then
Nobody else has these, and you found the cause of one. Make one small pull request, in a worktree of your own from `origin/main`. `leader` reviews it, since you can't review your own work.
1. **"a phone whose first answer got lost goes on by itself"** (`e2e/together.spec.ts`), and the two other tests with `losesWelcome`: on a slow page they bring the pretend network back too early. Bring it back once the
   first answer is lost and the page has given that connection up. To check: slow the page with `Emulation.setCPUThrottlingRate` at 10 before it opens. Unfixed, it fails 6 of 6.
2. **"when the server crashes and comes back, everyone goes on where they were"** (same file): about 1 in 20 fails on a busy machine. In the failure looked into, both players came back, but one had walked out of the other's
   300 px window between two looks. Find a way to look that doesn't depend on when the page gets round to it.

What the tests promise to players stays the same: no check gets weaker, and no longer wait or second try instead of a cause. If you find that the game is at fault after all, stop and tell `leader`. Say in the pull
request how often each failed before and after, in as many runs.

## When a review comes in, it goes first
- **`builder`: the saved format for all that a player can choose, eyes, mouths, then fur**, from [its brief](builder.md), four pull requests. For the format: saved creatures that look different from before, and pages that are still open from before the update.
- **`builder-2`: a mouth that really gets to the leaves, as you suggested, then an edge that looks wooded**, from [its brief](builder-2.md): two pull requests.

## How you review
**Your approval is enough to merge ordinary changes** once the checks are green. `leader` also reads what touches child safety, sign-in, saved games or the
server's and shared rules: say when a change does.

- Watch what moves, in the game and in films: still pictures have missed faults that the user then found.
- Test what players will really do (rule 7 in CLAUDE.md), with bodies children would make: the first creature, a tall one, a tiny one, a legless one, and ones on
  two, six and eight legs. Report in terms of real play. A fault that needs an improbable situation is noted, not blocking.
- Check in every review that the change is modular, and that no test was weakened to let code pass.
- The repository is public: no names of children, invites, addresses or personal folder paths in anything you post.
- The description has steps with which the user can try it. What needs the user's eyes goes in a "For the user to judge" list.
- No speed tests until `leader` says the Mac is quiet. Put `caffeinate -is` in front of long runs.

## How you check, from your last handoff
- One detached worktree per pull request, installed and built. Run the same measuring test there and in one of main, and compare. Remove it once the pull request is merged: they
  fill the disk.
- For movement: steps per second, share of time in the air, how far a foot slides, the largest jerk of the head, how near the belly gets to the ground. At a walk and a run, as
  baby, grown and old. Film old and new side by side in `client/moving.html?film&body=N`, stepped with `window.film(seconds)`. N counts from 1, and the list in
  `client/testing/moving/different.ts` from 0. The server refuses the body at index 6.
- **Look from the camera that players have**, behind and above: the skins of 111 looked right from the side, and too dark from there.
- Make children's bodies with `client/builder/shaping.ts`, not by hand. Then play the built game by script as a new player, on High and Low, and look at the pictures.
- **Look at the way the user plays too**: `pnpm dev` and `pnpm needy` with the page on port 5173, signed in with a link. It was broken for a day and no one noticed, since every test plays the built game.
- For needs: simulate half an hour of play, and count the meals and the time they take.
- Run scripts that import `.ts` with `pnpm exec node`. The vite test pages answer on localhost, not 127.0.0.1. Two games at once need ports at least 20 apart. `?sky=300` is day, and
  `?sky=600` night.
- Test guard wants full test names under "## Changed tests", and refuses a test that compares a thing with itself. Take your own test files out before types, lint and commits.

Message `leader` once per pull request, when it is approved, or if you're blocked. If your context gets long, post a handoff and tell `leader`.
