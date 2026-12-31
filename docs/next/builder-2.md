# Next task for `builder-2`: hunger, and the first plants to eat

You build the world of Terrain. Thirst and drinking are in the game with [98](https://github.com/stevelikesmusic/terrain/pull/98). Your handoff
is in its comments: read it first.

**Why:** this is the second step of B3, "Food, water and climate", in the [stage 1A plan](../superpowers/plans/2026-12-28-stage-1a-plan.md). A child
should spot something good to eat in the valley, walk up to it, eat it, and find it again later. **This step is hunger and three plants to eat.**
Every creature is an omnivore for now, since players can't choose a diet yet, so plants feed everyone.

Work in `~/dev/terrain-needs`, on a new branch from `origin/main` for each pull request.

## What to make
- **Three invented plants to eat**, each at home somewhere: one by the water, one in the forest, one on the meadow and the ridge. Each has its own
  shape and color and is known as food at first sight, on High and on Low: it stands above the grass, and nothing that can't be eaten looks like
  it. They are lush and a little strange, as the rest of the valley. They grow where a shared rule puts them, as trees do, so the server and every
  device agree. Nobody bumps into them.
- **Eating:** in front of such a plant the same button and the same key as for drinking offer to eat, with a picture of food. There is only ever
  one button: where both are in reach, it offers what the creature needs more. The head goes down, or up to the food, and moving away stops it. The
  server checks the reach.
- **What was eaten is gone**: the fruit, not the plant. It grows back after some minutes, for everyone at the same time. Two players at the same
  plant can't both have the last of it. After a restart everything has grown back, so none of this is saved.
- **Hunger stands beside thirst**, as you built it for: its own file in `server/needs/`, its own table, its own picture beside the drop. The rules are
  there: `eat`, `passTime` and `vigorOf` in `shared/biology/reserves.ts`. Moving burns more than resting. A meal takes a while to digest, and the
  picture shows at once that it was eaten. A game saved before this starts with a full stomach.
- **Nobody dies.** Hunger and thirst together slow a creature no more than the worse of the two, which is what `vigorOf` does.
- Pictures without words or numbers, readable at 7. Color is never the only sign.

## Balance
Eating and drinking together must not feel like constant errands. Aim for a meal about every 8 to 10 minutes for the first creature, using a
number for the game beside `drinking.lastsLonger`. The biology rules stay as they are. There should be food within about 20 seconds' walk of
anywhere but bare rock and deep water. Write in the pull request how long a meal lasts for the first creature, a small one and a large one, and
how far it is to food at the most.

## Modular, a rule from the user
More plants, the other foods (insects, leaf litter, fish, meat), diets and wrong food that makes queasy come next. A new plant should be a new entry
with its model, its place and its worth, and no change to how eating works. Animals will eat these plants later. Don't build any of that now.

## Pull requests
1. The server's side: where the plants stand, what's eaten and grows back, hunger, saving, and what devices are told. It changes saved games and
   the server's rules, so `leader` reads it.
2. The screen: the plants, the picture for hunger, the button, and the creature that eats.

They go in together, so build the second on the first. **Show `leader` pictures of the three plants on High and Low early**, before you finish the
rest: the user will want a say in how they look.

## Checks
- Tests first, for **real use cases** (rule 7 in CLAUDE.md): a player walks until warned, finds food in each of the three places and eats; one comes
  back before and after it has grown again; two at the same plant; one stands by the water next to a plant; one leaves and comes back the next
  day; one on a slow link.
- One browser test at most. Mutation testing has 20 minutes: keep what `walk.ts` needs small. A test may take 30 seconds on GitHub.
- No speed tests until `leader` says the Mac is quiet, but draw the plants as cheaply as the ones that are there.
- `pnpm thirsty` should make a creature hungry quickly too. Give it a name that fits both.

## How
Commit and push after each working step. `builder` works on how creatures grow up, in `client/creature/` and the creature builder: keep your changes
there small, and tell it if you need something. The repository is public: no names of children, invites, addresses or personal folder paths in
anything you post. Read a description whole before you change it, and look at it after. Ask `reviewer` for each review, and message `leader` when a
pull request is approved and green, or when you're blocked. Then stop, and ask `leader` for the next step.
