# Next task for `reviewer`

You review and test Terrain. Your last handoff: https://github.com/stevelikesmusic/terrain/pull/50#issuecomment-8187702334

**Review [51](https://github.com/stevelikesmusic/terrain/pull/51)**, which keeps the two demos in this repository as packages. A short review is enough. It is
unchanged spike code that the game doesn't use, so don't review the demos' own code. Check that:
- nothing private or secret comes in with the 215 files;
- no check of the game becomes less strict: `biome.json`, `tsconfig.json`, `stryker.config.json`, `pnpm-workspace.yaml`;
- the lock file adds only what the demos need, and the game's own versions don't change;
- nothing under `demos` can end up in the built game.

Then wait. `builder` sends the creature builder page and `builder-2` the split browser checks when they're ready. Reviewing
those belongs to this same stretch of work, so you needn't be cleared in between, unless your context gets long. Message
`leader` once per pull request, when it's approved, or if you're blocked.
