# Next task for `builder-2`: eating grass, leafy plants and the leaves of trees

You build the world of Terrain. Hunger, three plants with fruit, and eating on the screen are in the game since
[104](https://github.com/stevelikesmusic/terrain/pull/104). Your handoff is
[in its comments](https://github.com/stevelikesmusic/terrain/pull/104#issuecomment-8247663620): read it first.

**Why:** this belongs to B3, "Food, water and climate", in the [stage 1A plan](../superpowers/plans/2026-12-28-stage-1a-plan.md). The user: "In addition to these
fruits, we should also allow eating the leafy plants, grass, and tree leaves as well. Remember, we'll need diverse foods to get different elements eventually."

The repository is at `~/dev/terrain` (never work or switch branches there). Make a fresh worktree `~/dev/terrain-leaves` from `origin/main`.

## What a child gets
- **Grass** underfoot, **leafy plants** (ferns and shrubs that are there already) and **the leaves of trees and saplings** can be eaten, with the same button and key.
- **They give little for each bite**, so fruit stays worth looking for. A creature that finds no fruit can still get by on grass, slowly. Numbers in the tuning file.
- **Leaves are for those who reach them.** What a mouth reaches comes from the creature's own body at its age: a tall one eats from a tree, a small one from a sapling or not at all.
  Leaves don't drop to the ground as high fruit does: reaching them is what being tall is good for.
- **What was eaten is seen**, if it's cheap: shorter grass, or fewer leaves, that grow back. No plant moves or tips over, since the user turned that down.

## The button stays calm
Grass is everywhere, so the button must not show all day. Start from this, and tell `leader` what you chose: fruit is offered as now. Grass and leaves are offered only to a
creature that is getting hungry, before the first warning but well below full. Fruit in reach always goes before them, and drinking against eating is decided as now. While a creature
grazes, one press may go on for a few bites, until it moves or has had enough, so that a child doesn't press ten times.

## How to build it
- Each is one more `Foods` (`server/needs/foods.ts`), in a file of its own beside `FruitPlants`. Eating itself doesn't change. `Living` holds one source today: give it a list
  and one rule for choosing, in a first commit that changes no behavior.
- What is sent and saved says today "this fruit of that plant". Think that through for all kinds before you build: grass has no numbered plants. What is saved must open in the
  games that exist now, with a test. Tell `leader` the plan for this in a few lines first, since it touches saved games.
- The server decides from its own place for the creature what is in reach, height included, and never takes a device's word.
- Each food says what it is and what it gives, so elements can stand beside energy later. Don't build elements yet.
- `builder` has [105](https://github.com/stevelikesmusic/terrain/pull/105) open, which changes the water and `client/creature/`. Ask `builder` before you change how heads and necks move.

## Checks
- Tests first, for **real use cases** (rule 7 in CLAUDE.md): a hungry creature far from fruit grazes and gets by; a tall and a small one at the same tree; fruit and grass both in
  reach; two grazing side by side; a legless one in the grass; a restart; an old saved game; a phone.
- One browser test at most. A test may take 30 seconds on GitHub, and mutation testing 20 minutes.
- No speed tests until `leader` says the Mac is quiet. Put `caffeinate -is` in front of long runs.

## How
Commit and push after each working step. The repository is public: no names of children, invites, addresses or personal folder paths in anything you post. Read a
description whole before you change it, and look at it after. **Show `leader` pictures early**: grazing, a tall one at a tree, and the ground after. Ask `reviewer` for the review, and
message `leader` when it is approved and green, or when you're blocked. Then remove the worktree once it's merged, write the handoff, and stop.

## After this
1. **Trees that tall creatures reach**, a small pull request of its own. None of `reviewer`'s 22 test bodies reaches a tree. Give some trees branches that hang lower, in the model and in the rule together. The first
   creature reaches none, a clearly tall one about a third, the tallest allowed more than half.
   In the same pull request or right after it: **the woods past the edge look like huge dark crystals from close by.** Stand at x -241.65, z -219.85 with heading 0 on High and look ahead to the right. A tree
   past the edge is always the crown of a few triangles from `client/world/distance-view.ts` (`past`), however near you are. Leave those out near the edge, or give the nearest ones a real tree, so that the edge
   still looks wooded. Check all four sides, with a test for how near such a crown may be to where a player can stand.
2. **A creature builder in stages.** The user: "the builder will likely need to have different stages so that we can focus on different areas and not get confused or cluttered." It makes room for skins, colors and
   eyes, which `builder` makes at about the same time. `leader` writes the brief, and the user sees a sketch before anything is built.
3. A first dive for creatures that breathe air, then a gentle river current.
