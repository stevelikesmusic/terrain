# Next task for `builder`: hatching, and growing up in the valley

You make the creatures of Terrain. How a creature looks at each age is done in
[100](https://github.com/stevelikesmusic/terrain/pull/100). Your handoff is in its comments: read it first.

**Why:** a child should see their own creature hatch from an egg, be small in a big valley, and watch it grow. This begins "First life" (J2) in the
[stage 1A plan](../superpowers/plans/2026-12-28-stage-1a-plan.md). **This step goes from the egg to the grown creature.** Growing old, the gentle
goodbye, the nest and the next generation come after it.

Work in your worktree `~/dev/terrain-own-walk`, on a new branch from `origin/main` for each pull request.

## What to make
- **The server keeps how long each creature has been played**, saved with the game. Time stands still while the player is away. `ageAt` in
  `shared/biology/age.ts` has the rules for size and pace: a baby for 4 minutes, young for 6 more, then grown. Use them as they are. **It stops at grown
  for now**, since nobody may grow old before there is a next generation.
- **Nobody loses what they have.** A creature that was saved before this is grown and stays grown. Shaping a creature again keeps its age.
- **A player's first creature hatches.** An egg lies in the valley where the player starts, rocks, cracks softly and opens, and the baby stands up. It takes a
  few seconds, a press skips it, and it's calm for players who ask for less motion. The egg has the creature's colors. Nothing in it hints at where
  eggs come from.
- **Small bodies are really small**: size, pace, how much room they take beside trunks and animals, how deep they stand and float in water, and how far they
  reach to drink. The server and the device use the same size at the same step, as with thirst (`shared/movement/slowed.ts`), so that nobody is
  pulled back while growing. Growing beside a trunk or an animal never gets anyone stuck.
- **The camera comes closer to a baby** and moves away as it grows, so the baby can be seen well, also in high grass. The player's own zoom stays theirs.
- **Others see it too**: a friend's device is told how old the creature is, as far as it needs that to draw it.
- When a creature becomes young, and when it is grown, a small sign shows it, without words: gentle, and only once.

Tell `builder-2` what you change in `server/needs/`: it is adding hunger there. A baby's needs follow from its size in the biology rules. A baby is protected:
thirst makes it slower, and no more.

## Pull requests
1. The server's side: age, saving, size and pace. It changes saved games and the server's rules, so `leader` reads it.
2. The screen: the egg, the baby in the valley, the camera and the signs.

They go in together, so build the second on the first. **Show `leader` a short film of the hatching early**: the user will want a say in it.

## Checks
- Tests first, for **real use cases** (rule 7 in CLAUDE.md): a new player hatches, walks, drinks and grows up; one leaves as a baby and comes back the next day; an
  old saved game opens; one shapes the creature while it is young; one grows while standing in a narrow gap between trunks, beside an animal, and
  while swimming; one on a slow link.
- Bodies children would make: the first creature, a tall one, a legless one, one on two legs.
- One browser test at most. Mutation testing has 20 minutes: keep what `walk.ts` needs small. A test may take 30 seconds on GitHub.
- Existing browser tests and dev tools must not wait ten minutes for a grown creature: give tests a grown one, and give the user a quick way to see a whole
  childhood in a minute or two in the dev server, that isn't in the built game.
- No speed tests until `leader` says the Mac is quiet.

## Not in this task
Elders, dying, the nest, the family tree, choosing boy or girl, babies of animals, and sounds.

## How
Commit and push after each working step. The repository is public: no names of children, invites, addresses or personal folder paths in anything you post.
Ask `reviewer` for each review, and message `leader` when a pull request is approved and green, or when you're blocked. Then stop, and ask `leader` for the
next step.
