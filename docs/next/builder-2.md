# Next task for `builder-2`: an edge of the valley that looks wooded

You build the world of Terrain. Creatures now eat with their mouth in the leaves: [112](https://github.com/stevelikesmusic/terrain/pull/112). Your handoff is in its comments: read it first.

The repository is at `~/dev/terrain` (never work or switch branches there). Make a fresh worktree from `origin/main`, and remove it once that is merged.

## First, a small thing from 112, in a commit of its own
In `shared/world/boughs.test.ts`, "a quarter to a half for a clearly tall one" and "most for the tallest that may be made" count by the height of the branch, which no longer decides what can be eaten. Let them count meals by the new rule, as your
test for the first creature does: the tall one gets about two in three trees now, and that is agreed. Name it under "Changed tests".

## No huge crystals past the edge
Stand at x -241.65, z -219.85 with heading 0 on High, and look ahead to the right: a huge, dark, flat-sided shape. A tree past the edge is always a crown of a few triangles, made to be seen from far away
(`past` in `client/world/distance-view.ts` and `distance.ts`), however near you are.
- Leave those crowns out near the edge, or give the nearest places a real tree, so that the edge still looks wooded and no gap shows.
- Check all four sides and the corners, with a test for how near such a crown may be to where a player can stand. Pictures before and after.

## Checks
- Tests first, for **real use cases** (rule 7 in CLAUDE.md). One browser test at most. A test may take 30 seconds on GitHub, and mutation testing 20 minutes.
- No speed tests until `leader` says the Mac is quiet. Put `caffeinate -is` in front of long runs.
- `builder` works on skins and on the saved format of designs: stay out of `client/creature/`, `client/builder/` and `shared/design/`, or ask first.

## How
Commit and push after each working step. The repository is public: no names of children, invites, addresses or personal folder paths in anything you post. Read a description whole before you change it, and look at it
after. Ask `reviewer` for each review, and message `leader` when it is approved and green, or when you're blocked. Then write a handoff and stop.

## After this
1. **A creature builder in stages.** The user: "the builder will likely need to have different stages so that we can focus on different areas and not get confused or cluttered." It makes room for skins, colors and
   eyes, which `builder` makes at about the same time. `leader` writes the brief, and the user sees a sketch before anything is built. The user on December 31, 2026: no ready-made skins. Everything is chosen here: skin, scales or fur (length, straight or curly), patterns,
   and a color for each part (body, head, legs, belly, tail and so on). Each part may have its own pattern, and its own covering. Only the body's covering counts for warmth: tell children so. `builder` makes the saved
   format for it.
2. A first dive for creatures that breathe air, then a gentle river current.
