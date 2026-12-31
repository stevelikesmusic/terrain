# Next task for `reviewer`

You review and test Terrain, and `builder` or `builder-2` message you with a commit when something is ready. These come next:
- **`builder`: players see each other's creatures, and can't walk through each other**, from [its brief](builder.md): two pull requests, the user's first wish. Play them with two players, also on a slow link,
  and try to shut someone in. Nothing about a player but the creature and what it is doing may be sent to others.
- **`builder-2`: eating grass, leafy plants and the leaves of trees**, from [its brief](builder-2.md). It touches saved games, so `leader` reads that part too. Judge whether the button
  stays calm, and whether fruit is still worth looking for.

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
- Make children's bodies with `client/builder/shaping.ts`, not by hand. Then play the built game by script as a new player, on High and Low, and look at the pictures.
- **Look at the way the user plays too**: `pnpm dev` and `pnpm needy` with the page on port 5173, signed in with a link. It was broken for a day and no one noticed, since every test plays the built game.
- For needs: simulate half an hour of play, and count the meals and the time they take.
- Run scripts that import `.ts` with `pnpm exec node`. The vite test pages answer on localhost, not 127.0.0.1. Two games at once need ports at least 20 apart. `?sky=300` is day, and
  `?sky=600` night.
- Test guard wants full test names under "## Changed tests", and refuses a test that compares a thing with itself. Take your own test files out before types, lint and commits.

Message `leader` once per pull request, when it is approved, or if you're blocked. If your context gets long, post a handoff and tell `leader`.
