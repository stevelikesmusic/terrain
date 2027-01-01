# Terrain

A 3D creature-building survival game for children aged 7 to 13.

**Start with [docs/PLAN.md](docs/PLAN.md):** what is built, what is left and in what order, and the research for each piece. The team of
`leader`, `builder`, `builder-2` and `reviewer` is paused since January 1, 2027 (user), so nobody takes a task from `docs/next/` until the
user says so.

Design:
`docs/superpowers/specs/2026-12-28-terrain-stage-1-design.md`. Plan:
`docs/superpowers/plans/2026-12-28-stage-1a-plan.md`.

## Testing: rules set by the user

1. **Test-driven development.** Write a failing test for the behavior, see it fail for the right reason,
   write the least code that passes, then tidy. Commit the failing test before the code that passes it.
2. **Tests must be high value.** Each test names a behavior a player, a rule or another module depends on, and
   would fail if that behavior broke. Test through public interfaces with real code. Replace only what is
   slow or outside our control (network, clock, randomness), never the thing being tested.
3. **Never change a test to make code pass.** If a test fails, the code is wrong until shown otherwise.
   Changing, weakening, skipping or deleting an existing test needs a changed requirement, named in the
   pull request under "Changed tests" with the reason and what still covers the old behavior.
4. **A bug fix starts with a test that reproduces the bug.**
5. Not wanted: tests that repeat the code, only check that something was called, snapshot large output,
   assert nothing meaningful, or exist to raise a coverage number.
6. Look and feel cannot be proved by a unit test. Use a browser check plus human eyes, and say so.
7. **Test real use cases** (user, December 30, 2026). Start from what a player will really do in the valley, with bodies the builder
   allows and the number of players and animals the game has. Edge cases are welcome when a player could reach them: pick a few
   and name them. Don't test or measure thousands of made-up situations by default. Do that only to find the cause of a fault
   that is hard to catch, or where a rare fault does real harm (child safety, sign-in, saved games, a player stuck for good),
   and say why. A fault that shows up only in improbable situations doesn't hold up a pull request: note it.

## Working rules

- **While the team is paused, the agent who works from `docs/PLAN.md` merges its own pull requests** (user, January 1, 2027), with `pnpm merge`,
  once every check is green and a fresh reviewer, which didn't write the code, approves. The user looks first at what touches child safety,
  sign-in or saved games. That agent also pushes documents, and does what these rules give to `leader`.
- One worktree and branch per piece, from the latest `main`. Changes reach `main` by pull request, only when CI
  passes. `leader` merges. Only `leader` pushes documents directly.
- **Delete your worktree once its pull request is merged** (rule set by the user: they fill the disk). First push everything, look for files that aren't
  on GitHub, and stop the programs you started from it. Use `git worktree remove`, and make a fresh worktree for the next piece. If
  the next piece builds on the same branch, keep it until that is merged too. Never remove another session's worktree.
- **Before a new task: handoff, then clear** (rule set by the user). When a task is finished and approved, push
  everything and write a handoff: what is done, what is unfinished, what was tried and failed, and how to run it. Put it
  in a comment on the pull request that starts with "Handoff", or in `HANDOFF.md` on a branch that has none. Send
  `leader` the link and stop. The user clears the session, and only then does the next task start.
- **The prompt to start again** (asked for by the user). When you're ready to be cleared, end your last message to the user
  with this in a code block, with your own name in it, so they can paste it after `/clear`:
  `You are builder in the Terrain team. Run git fetch, then read CLAUDE.md and docs/next/builder.md as they are on origin/main, and do the task there.`
  `leader` writes your next task in `docs/next/<your name>.md`. If what is there is already done, say so and wait.
- Message `leader` only when blocked, when a pull request is ready or approved, or with a handoff.
- **Keep everything composable and modular, for later improvements** (asked for by the user). One file does one job, with a small
  interface that others use without knowing its insides. A new part, plant or way to move is added beside the others, not by
  changing them all. When a file you work in does several jobs, split it first, in a commit of its own that changes no behavior.
  Don't build for things nobody has asked for. `reviewer` checks this in every review.
- Never bypass, loosen or make optional a CI check to get a pull request through. Raise it with `leader`.
- Numbers that affect play live in the tuning file, never in code. One exception: shape limits that keep a body
  buildable live with the creature design format in `shared/design`, so tuning can never make a saved creature
  invalid. Changing those limits needs a new format version and a migration.
- In every saved table, the column holding a player's id is called `player`. Deleting a child's account finds their
  data by that name, so any other name would leave some of it behind.
- Child safety and the "Never" list in the design apply everywhere, test data and names included.
- No personal data, secrets or real names in code, tests, logs or commits.
