# Next task for `builder`: running and eyes, then hatching and growing up in the valley

You make the creatures of Terrain. How a creature looks at each age is done in
[100](https://github.com/stevelikesmusic/terrain/pull/100). Your handoff is in its comments: read it first.

**Why:** a child should see their own creature hatch from an egg, be small in a big valley, and watch it grow. This begins "First life" (J2) in the
[stage 1A plan](../superpowers/plans/2026-12-28-stage-1a-plan.md). **This step goes from the egg to the grown creature.** Growing old, the gentle
goodbye, the nest and the next generation come after it.

Work in your worktree `~/dev/terrain-own-walk`, on a new branch from `origin/main` for each pull request.

## First: what the user found (December 31, 2026)
Two pull requests before hatching, since the user is playing with these now.

**1. Running, and animals nobody finds (small)**
- **Hopping**: "The hopping never happens even with a giant tail." The cause: `hop` asks for a thigh thicker than 0.2 of the leg, and the builder keeps
  legs at most 140 mm wide. Two legs made 300 mm longer than the first creature's have 0.19, so they never hop, whatever the tail. What counts must be what
  a child sees: two legs and a long tail hop, with every length and thickness of leg that the builder makes. Look at `LONG_TAIL` as well: 1.7 times
  the legs is a lot when they are long.
- **Galloping**: "On four legs, we should have a gallop with more leg lengths. The legs have to be quite long to get the gallop motion." The first
  creature trots, and it now takes legs about twice as long. It should gallop from legs about a quarter longer, or a back a little longer. The first creature
  itself and shorter ones keep the trot.
- **Animals**: "The grazers looks good. I can't find the other animals at all." The plodders live 166 m from the start, and the peepers hide in the
  forest. Move the homes of both so that a new player meets every kind within a minute's walk and sees the plodders from the meadow, without changing how many
  there are. They still need fitting ground, and room for `builder-2`'s food plants.
- Test with bodies made by the builder's own functions (`client/builder/shaping.ts`), as a child would make them.

**2. Eyes that are alive**
- "The eyes need to be as expressive as they were in the demo." The demo is `client/look-creature/` (`motion.ts`, `skin.ts`, `body.ts`): lids that blink,
  a look that wanders and rests on things, wide and narrow eyes, a shine. Bring that to every creature and animal in the valley and in the creature
  builder, for every style and size of eye, at a cost that Low can carry.
- The eyes show how a creature feels, from what the game knows already: curious, calm, alarmed, eating or drinking content, thirsty and worn out, never
  frightening.
- **Each age has its own eyes.** "We need to do more for the old version. Maybe something with the eyes. I want the eyes to reflect the older age as well."
  Babies: large, round and bright. Elders: softer, heavier lids, a slower blink, a warm and wise look, with a few more signs of age that suit
  every body, such as a paler brow or a slower, lower bearing. Never sick or sad.
- The babies' looks and sizes are approved: `hatchSize` stays at 0.35.
- **Show `leader` a short film or pictures early**, with the demo beside it: baby, adult and elder, and two or three feelings.

Then go on with hatching:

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
