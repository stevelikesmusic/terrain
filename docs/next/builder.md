# Next task for `builder`: skins as rich as in the demo, then eyes that are alive

You make the creatures of Terrain. Players see each other's creatures ([108](https://github.com/stevelikesmusic/terrain/pull/108)) and are solid for each other
([109](https://github.com/stevelikesmusic/terrain/pull/109)). Your handoff is in the comments of 109: read it first. If 109 isn't merged yet, ask `leader` before you start.

**Why:** the user, on December 31, 2026: "Lets also start building out the default skin(s). In the demo we had really great textured colorful scaly skins and expressive eyes. We want these features in the real
game. We should be able to customize all this in the builder." Today every creature is one smooth color, with eyes that are white balls with a black spot.

The repository is at `~/dev/terrain` (never work or switch branches there). Make a fresh worktree from `origin/main` for each pull request, and remove it once that is merged.

## What is there now
- **The demo** is `client/look-creature/`. `skin.ts` paints one creature: scales from one small picture laid on from three sides, a dark saddle, warm flanks, a pale belly, spots with rings, a glowing heart, light
  through thin parts, and an eye with an iris behind clear glass. See it with `?body=` as in `client/view/settings.ts` and `client/main.ts`. It is made for one fixed model.
- **The game's bodies** (`client/creature/body-shape.ts`, `body-view.ts`, `surface.ts`) are one mesh each, made anew in every frame, with one color for each corner and one plain material for all. The mesh has nothing yet
  that says which spot of the skin a corner is, so a pattern would swim over the body as it moves. That comes first.
- **The design format has it already** (`shared/design/format.ts`): `color` with base, belly, accent, `pattern` (plain, spots, stripes, bands) and `patternSize`, and `covering` (skin, fur, scales). Only the base and
  belly colors are used much. The covering counts in the biology rules (weight, warmth, water), colors and patterns don't.

## Pull request 1: skins
- **Every creature and animal has a skin with depth**: fine scales that catch the light, color that runs from the back over the flanks to the belly, and a pattern that stays in its place on the skin while the
  body bends, breathes, grows and is reshaped. No seams along legs, tail and neck, on any body a child can make.
- **All that the format offers shows**: the four patterns in every size, with the accent color, and `scales` clearly different from `skin`, with larger scales. Fur can wait: it looks like skin until its own task.
- **Colorful by default.** The first creature gets a fine skin of its own, still warm and friendly. Make **four to six ready-made skins** that go well together, as sets of colors, pattern and size.
- **Nobody loses what they have**: a saved creature keeps its colors. It gets the scales' texture and the soft change of color, and no pattern that its player didn't choose. No change to the saved format unless you
  must. If you must, tell `leader` first.
- **One material for all**, so that a new creature never stops the picture. On Low it stays cheap: the user's phone is a Pixel 6, runs well on Low, and at 8 to 16 frames a second on High. Up to 12 players and 8
  animals can be in view. Far bodies may be simpler, but keep their colors and pattern, without a visible change when they come nearer.
- Choosing: the colors in the creature builder keep working, and the ready-made skins can be picked there by picture, with one press. Keep that small. The creature builder gets stages in a task of its own
  (`builder-2`), and that gives skins their place.
- **Show `leader` pictures early**, before you polish: the demo beside three game bodies (the first creature, a long legless one, one on eight legs) with different skins, on High and Low. The user has a say
  in the ready-made skins.

The glowing heart, light through thin parts, wounds and fur are not in this task.

## Pull request 2: eyes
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
- What an eye may look like that a child can choose (color of the iris, the two styles that are there, size) goes with the skins in the creature builder. If the format needs a new field for the color, tell `leader` first:
  saved creatures must still open.
- Friends see it too: what is sent about a player stays what anyone can see it do (`Doing` in `shared/protocol/messages.ts`). Never how hungry or thirsty it is.

## Checks
- Tests first, for **real use cases** (rule 7 in CLAUDE.md): an old saved creature opens and looks right; one changes color, pattern and shape in the creature builder; one goes from baby to elder; twelve different ones in
  view. How it looks needs eyes: look at every picture and film yourself, in motion, from close by and far away, at noon, sunset and night, on land and under water.
- Say how many triangles, and how much work in each frame, it adds. No speed tests until `leader` says the Mac is quiet. Put `caffeinate -is` in front of long runs.
- One browser test for each pull request at most. Browser tests find bodies by their colors (`client/testing/see.ts`): change those with care, and list them under "Changed tests".
- Look at it as the user does: `pnpm build`, `pnpm dev`, a link as it is printed, and port 5173 too.

## How
Commit and push after each working step. The repository is public: no names of children, invites, addresses or personal folder paths in anything you post. Ask `reviewer` for each review, and message `leader` when a pull
request is approved and green, or when you're blocked. If your context fills up after the first one, write a handoff and tell `leader`.

After this: [six and eight legs on land, then hatching](later-legs-and-hatching.md).
