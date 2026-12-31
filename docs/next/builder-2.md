# Next task for `builder-2`: trees that tall creatures can eat from, and an edge that looks wooded

You build the world of Terrain. Eating grass, leafy plants and leaves is [107](https://github.com/stevelikesmusic/terrain/pull/107). Your handoff is in its comments: read it first. If 107 isn't merged yet, ask
`leader` before you start.

**Why:** leaves are what being tall is good for, and today almost nobody reaches them. None of the 22 test bodies of `reviewer` gets its mouth to a single tree: the tall one gets to 1.40 m, and the lowest leaves of
any tree are at 1.68 m. Saplings work well.

The repository is at `~/dev/terrain` (never work or switch branches there). Make a fresh worktree from `origin/main` for each pull request, and remove it once that is merged.

## Pull request 1: some trees have branches that hang lower
- **Goal:** the first creature reaches no tree. A clearly tall one (long legs or a long neck, well short of the limits) reaches about a third of them. The tallest that may be made reaches more than half. Measure it
  with `reviewer`'s bodies and those. Check with `reviewer` how tall the tallest is that the server accepts: the height given for it earlier may be wrong.
- **What you see is what can be eaten.** Change the model and the rule together (`LOWEST_LEAVES` in `shared/world/browse.ts`). Never count a longer reach than the picture shows. If the head has room to go higher in a
  natural pose, use that first.
- Trunks, the room to walk and the view under the trees stay about as they are. The camera must not sit in leaves more than now.
- Show `leader` pictures of the forest before and after, from the same place, on High and on Low, and of a tall creature with its mouth in the leaves. Say how many triangles it adds.
- If the numbers can't be met without spoiling the look of the forest, stop and tell `leader` what you found.

## Pull request 2: a mouth that really gets to the leaves
**Why:** a tall creature should be seen eating from a tree. `reviewer` measured on 110 that when the button first shows, the mouth stops 0.5 to 1 m short of a low branch, and 0.4 to 0.7 m short of a typical
sapling. The neck of "Strider" even bends backwards over its back. The numbers are in `reviewer`'s review of [110](https://github.com/stevelikesmusic/terrain/pull/110).
- **Goal:** while a creature eats from a branch, a sapling, a shrub or a fern, its mouth is in the leaves that are drawn, wherever the button lets it eat. The neck reaches forward as well as up, and never bends back
  over the body.
- Two ways, and probably both: the button shows only when the leaves are closer (`shared/movement/browse-in-reach.ts`), and the neck and head aim at the nearest leaves (`leavesAt` in `client/needs/browse.ts`,
  `client/creature/mouth-reach.ts`, `strolling.ts`). The creature doesn't get moved to the plant.
- The share of trees reached stays about as in 110, and the button must stay easy to get: a child who walks up to a plant finds it without searching. Drinking, fruit and grass stay as they are.
- Friends see the same. Check the first creature, the tall one, "Strider", two legs, eight legs and a legless one, as baby and grown, from the side, on High and Low.
- `builder` works on skins in `client/creature/`. The two files named above are yours for this pull request. Ask before you change others there.
- Show `leader` pictures from the side early: a tall creature at a branch and at a sapling, before and after.

## Pull request 3: no huge crystals past the edge
Stand at x -241.65, z -219.85 with heading 0 on High, and look ahead to the right: a huge, dark, flat-sided shape. A tree past the edge is always a crown of a few triangles, made to be seen from far away
(`past` in `client/world/distance-view.ts` and `distance.ts`), however near you are.
- Leave those crowns out near the edge, or give the nearest places a real tree, so that the edge still looks wooded and no gap shows.
- Check all four sides and the corners, with a test for how near such a crown may be to where a player can stand. Pictures before and after.

## Checks
- Tests first, for **real use cases** (rule 7 in CLAUDE.md). One browser test at most. A test may take 30 seconds on GitHub, and mutation testing 20 minutes.
- No speed tests until `leader` says the Mac is quiet. Put `caffeinate -is` in front of long runs.
- `builder` works on players who see each other and are solid for each other ([108](https://github.com/stevelikesmusic/terrain/pull/108)): stay out of `client/creature/`, `client/net/` and `server/world.ts`, or ask first.

## How
Commit and push after each working step. The repository is public: no names of children, invites, addresses or personal folder paths in anything you post. Read a description whole before you change it, and look at it
after. Ask `reviewer` for each review, and message `leader` when it is approved and green, or when you're blocked. Then write a handoff and stop.

## After this
1. **A creature builder in stages.** The user: "the builder will likely need to have different stages so that we can focus on different areas and not get confused or cluttered." It makes room for skins, colors and
   eyes, which `builder` makes at about the same time. `leader` writes the brief, and the user sees a sketch before anything is built. The user on December 31, 2026: no ready-made skins. Everything is chosen here: skin, scales or fur (length, straight or curly), patterns,
   and a color for each part (body, head, legs, belly, tail and so on). `builder` makes the saved format for it.
2. A first dive for creatures that breathe air, then a gentle river current.
