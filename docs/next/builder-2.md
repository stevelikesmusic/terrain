# Next task for `builder-2`: eating on the screen, then grass and leaves

You build the world of Terrain. The server's side of hunger and eating is
[101](https://github.com/stevelikesmusic/terrain/pull/101). Your handoff is in its comments: read it first. It says what the server sends and where the models
of the three plants are.

**Why:** this is step two of B3, "Food, water and climate", in the [stage 1A plan](../superpowers/plans/2026-12-28-stage-1a-plan.md). A child should spot
something good to eat in the valley, walk up to it, eat it, and find it again later.

Work in `~/dev/terrain-needs`. If 101 isn't merged yet, build on its branch: the two go in together, since creatures would get hungry with no way to eat.

## 1. The screen for 101
- **The three plants in the valley**: rubyberry in the forest, lanternpod by the water, skyplum on the meadow and the ridge. The user loves
  [their looks, names and sizes](https://github.com/stevelikesmusic/terrain/blob/b2-food-pictures/docs/pictures/food/high.png): keep them. They are known as food
  at first sight, on High and on Low, and drawn as cheaply as the plants that are there.
- **What was eaten is gone**: the fruit, not the plant. It is seen to go, and to grow back, for everyone.
- **One button, one key** for eating and drinking, with a picture of what it does. Where both are in reach, it offers what the creature needs more.
- **The creature eats**: the head goes down, or up to the food, and moving away stops it.
- **A picture for hunger beside the drop**, without words or numbers, readable at 7. Color is never the only sign. It shows at once that something was eaten.
- **Very tall creatures bend down lower**, until the mouth meets the water or the food. The user asked for this. It's in `client/creature/`, so ask `builder` first.
- `pnpm needy` makes both needs fast, for the user's test.

## 2. Grass, leafy plants and the leaves of trees
In a pull request of its own, after the first. The user: "In addition to these fruits, we should also allow eating the leafy plants, grass, and tree leaves as well.
Remember, we'll need diverse foods to get different elements eventually."
- They stand beside `FruitPlants` as other `Foods` (`server/needs/foods.ts`). Eating itself doesn't change.
- They give little for each bite, so fruit stays worth looking for. Leaves on trees are for those tall enough to reach them.
- The button mustn't show all day long because there is grass everywhere: find a calm way, and tell `leader` what you chose.
- What a bite takes should be seen, if it's cheap. No plant moves or tips over: the user turned that down.
- Each food says what it is and what it gives. Don't build elements yet.

## Checks
- Tests first, for **real use cases** (rule 7 in CLAUDE.md): a player walks until warned, finds food in each of the three places and eats; comes back before and
  after it has grown again; two at the same plant; one by the water next to a plant; one on a phone; one on a slow link.
- One browser test at most for each pull request. A test may take 30 seconds on GitHub, and mutation testing 20 minutes.
- No speed tests until `leader` says the Mac is quiet.
- Put `caffeinate -is` in front of long runs.

## How
Commit and push after each working step. The repository is public: no names of children, invites, addresses or personal folder paths in anything you post. Read a
description whole before you change it, and look at it after. Show `leader` pictures of eating early. Ask `reviewer` for each review, and message `leader` when a pull
request is approved and green, or when you're blocked. After step 1: handoff, and stop.
