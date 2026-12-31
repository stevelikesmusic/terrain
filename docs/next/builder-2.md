# Next task for `builder-2`: creatures that get thirsty and drink

You build the world of Terrain. [82](https://github.com/stevelikesmusic/terrain/pull/82) and
[87](https://github.com/stevelikesmusic/terrain/pull/87) are in the game. Your handoff is
[in the comments of 82](https://github.com/stevelikesmusic/terrain/pull/82#issuecomment-8240855228): read it first.

**Why:** this begins B3, "Food, water and climate", in the [stage 1A plan](../superpowers/plans/2026-12-28-stage-1a-plan.md). The body a
child builds should matter in the valley: what it needs, how often, and where it finds it. B3 comes in small steps. **This one is only thirst
and drinking**, from the rules to the screen. Eating plants, the other foods, and warmth follow, each on its own.

Work in a new worktree: `git -C ~/dev/terrain worktree add ~/dev/terrain-needs -b b2-drinking origin/main`, then `pnpm install` there.

## What to make
- **The rules are there already, and tested:** `needsOf`, `passTime`, `drink` and `vigorOf` in `shared/biology/needs.ts` and `reserves.ts`. Use
  them as they are. Until climate comes, every place has the same mild weather. Until food comes, nobody gets hungry.
- **The server keeps each player's water** and lets it go down with time while they play. While they're away, it stands still. It is saved with
  the game, and a creature saved before this starts full. A new body starts with the same share of water as the old one had.
- **Nobody dies.** Dying gently comes in J2, with the next generation. Until then thirst can make a creature warned, then slow, then weak, and
  no further (`isProtected` in `passTime` does that).
- **A slower pace when thirsty is part of the one shared rule for walking and swimming**, so the device foresees it and nobody is pulled back
  when it changes.
- **Drinking:** near any water, or in it, the player presses a key or a button on the screen, and the creature lowers its head and drinks. The
  server checks that there is water within its reach. It takes a moment, and moving away stops it. After it, the creature recovers as the rules
  say.
- **What the player sees:** a small water drop that empties, without words or numbers, and readable for a child of 7. Near water, a hint shows how
  to drink. When water gets low the drop draws attention gently, with no alarm and nothing scary. It works on a phone, and beside the settings and
  the frame rate that are there now.
- A thirsty creature shows it: head and tail lower, slower steps. Small and simple is enough.

## Balance
Thirst must not feel like a constant errand: the plan asks that after J2. Use the numbers in the tuning file, and write in the pull request how
long a full drink lasts for the first creature, a small one and a large one, and how far the furthest place in the valley is from water.

## Modular, a rule from the user
Hunger and warmth come next and must fit in beside thirst without changes to it: on the server, in the save, in what is sent, and on the
screen. Don't build them now.

## Two pull requests
1. The server's side: water that goes down, drinking, saving, the slower pace, and what devices are told. **It changes saved games and the
   server's rules**, so `leader` reads it. The saved game gets one more upgrade step in `server/saves.ts`: an old game must open, and erasing a player
   removes this too.
2. The screen: the drop, the hint, the key and the button, the head that goes down, and how thirst shows.

Then stop, and ask `leader` for the next step.

## Checks
- Tests first, for **real use cases** (rule 7 in CLAUDE.md): a player walks until warned, goes to the river, the stream and a pond, and drinks; one
  tries it on dry land; one drinks while swimming; one leaves and comes back the next day; one is thirsty on a slow link.
- One browser test at most for this. Read every description whole before you change it, and look at it after.
- Mutation testing has 20 minutes on GitHub. New rules in a file that `walk.ts` imports make most tests run for each breakage. Keep what
  `walk.ts` needs small.
- No speed tests until `leader` says the Mac is quiet.
- Pictures or a short film on a branch of its own, and steps with which the user can try it. Give the user a quick way to get thirsty in the dev
  server, that isn't in the built game.

## Not in this task
Food, warmth, health, dying, sounds, and animals that drink.

## How
Commit and push after each working step. `builder` works on how bodies move and swim: keep changes in `client/creature/` small, and tell it if
you need something there. The repository is public: no names of children, invites, addresses or personal folder paths in anything you post. Ask
`reviewer` for each review, and message `leader` when a pull request is approved and green, or when you're blocked.
