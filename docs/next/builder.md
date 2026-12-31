# Next task for `builder`: the saved format for all choices, then eyes and mouths that are alive, then fur

You make the creatures of Terrain. Skins are done: [111](https://github.com/stevelikesmusic/terrain/pull/111). Your handoff is in its comments: read it first. **Start with pull request 2.**

**Why:** the user, on December 31, 2026: "Lets also start building out the default skin(s). In the demo we had really great textured colorful scaly skins and expressive eyes. We want these features in the real
game. We should be able to customize all this in the builder."

The repository is at `~/dev/terrain` (never work or switch branches there). Make a fresh worktree from `origin/main` for each pull request, and remove it once that is merged.

**Decided by the user on December 31, 2026**, after the first pictures: the first creature gets the skin "Sunset" (orange with berry-red spots). And: "We should be able to pick different skin types: scales, fur
(different lengths, curly, straight), colors, patterns, etc. I don't want canned skins. The builder is where we can customize everything. When coloring, we should be able to select all parts, body, head, legs, belly,
tail, etc." So there are no ready-made skins to pick. The order is now: skins, the saved format for all these choices, eyes, mouths, fur.

## What is there now
- **The demo** is `client/look-creature/`. See it with `?body=` as in `client/view/settings.ts` and `client/main.ts`. It is made for one fixed model.
- **The game's skins** are in `client/creature/skin/`, with all four patterns and larger `scales`. Fur still looks like skin. All bodies share one material.
- **What players see is what counts.** Their camera is behind and above the creature. A body looks like the color its player chose from there, with its pattern easy to see. Judge every look from that camera first.

## Pull request 2: the saved format for everything a player can choose
- **A color for each part**: body, head, legs, belly, tail, and the others as they get drawn. **Each part may have a pattern of its own too**, such as a
  striped tail on a spotted body (decided by the user on December 31, 2026).
- **Fur**: its length, and straight or curly. `covering.thickness` may do for the length, but it also counts in the biology rules.
- **The color of the eyes**, for the pull request after this one.
- Change the format once for all of these. Every saved creature must open and look as it did. Send `leader` the proposed fields before you build them.
- The screens for choosing are not in this pull request.
- `reviewer` found on 111: when a player saves a red or brown creature, the first color of its spots is lost, because the darker or paler one that stands out is stored in its place. **`accent` holds the
  color that was chosen, always.** Work out the one that stands out when it is drawn. That needs no field of its own (decided by `leader`).

**Agreed with `leader` on December 31, 2026** (you proposed it), and **decided by the user: each part may be skin, scales or fur of its own**, such as a furry body with scaly legs. You can build it.
```
interface Coat { base: string; accent: string; pattern: Pattern; patternSize: number }

Design.version:  2
Design.color:    Coat                  // the body: back and flanks
Design.belly:    { base: string; coat: 'body' | Omit<Coat, 'base'> }
Part.coat:       'body' | Coat         // head, tail, legs, feet, fins, ears, horns and so on
eye.iris:        string                // a color, only on eyes
Design.covering: Covering              // the body, belly included
Part.covering:   'body' | Covering     // on the same parts as a coat
interface Covering { type; thickness: number; curl: number }   // curl 0 is straight, 100 is curly
```
- `'body'` follows the body, also when the body's color changes later. A mirrored part shares one coat. The length of fur is `covering.thickness`, with its effect on warmth and weight. `curl` counts only in how it looks.
- The biology goes on counting only the body's covering. A part's covering counts only in how it looks. The creature builder in stages will tell children that warmth comes from the body.
- **Old creatures:** version 1 is turned into 2 when it is read: every part gets `'body'` for its coat and its covering, the belly keeps its color, `curl` is 0, the iris is nearly black as now. It is written back only when the player saves. Don't
  keep the old text beside the new one: put "copy the database before the update" in the description.
- A page still open from before the update can save: version 1 is accepted and stored as 2. When such a page gets a version 2 design, its own or a friend's, nothing may break or be lost. Check that with a real old
  build, and say what a child sees.
- Test that the largest design (32 parts, each with a full coat and covering) stays under `MOST_SAVED_CHARACTERS`. `parseDesign` goes on refusing an unknown version, and `nearest.ts` keeps the new fields.

## Pull request 3: eyes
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
- What an eye may look like that a child can choose (color of the iris, the two styles that are there, size) goes with the skins in the creature builder.
  Its field in the format comes with pull request 2.
- Friends see it too: what is sent about a player stays what anyone can see it do (`Doing` in `shared/protocol/messages.ts`). Never how hungry or thirsty it is.

## Pull request 4: mouths that open
The user on December 31, 2026: "We have prior art with the mouth from the demo as well. Though we only have herbivores at the moment, so the teeth should reflect that diet." And earlier: "We'll want to eventually have
mouths that can animate drinking and eating."
- **Like the demo's**: a jaw on a hinge, a dark red inside, a tongue and teeth. See `BONE.jaw` and `JAW_OPEN` in `client/look-creature/body.ts` and `motion.ts`, and the colors in `skin.ts`. Today a mouth is a thin, dark
  line (`drawSmile` in `client/creature/face-shape.ts`). The demo's is made for one fixed head: this one has to fit every head and size of mouth a child can make, at every age.
- **Teeth fit what a creature eats.** Everything in the game eats plants for now, animals too, so all teeth are flat, broad and blunt, for biting off and grinding leaves. No fangs. Let the shape of the teeth follow from
  one small rule, so that other diets can get theirs later, but don't build those now. The first creature is an omnivore in its design: it gets flat teeth too.
- **It moves with what the creature does**: it bites and chews leaves, grass and fruit, laps or sips water, and pants a little after a run, as in the demo. At rest it is closed and friendly. Friends see it too, from
  what is sent already (`Doing`).
- The mouth meets what it eats: `builder-2` brings it to the leaves ([its brief](builder-2.md)). Build on that, and ask it before you change `mouth-reach.ts`.
- Show `leader` a short film early, with the demo beside it: the first creature, one with a long head and a legless one, eating, drinking and resting, from the front and the side.
- No change to the saved format. If you find that you need one, say so before pull request 2 is built.

## Pull request 5: fur
- Short to long, straight and curly, in all colors and patterns, on every body, at a cost that Low can carry. Show `leader` pictures of two or three ways to draw it before you choose one.

## Checks
- Tests first, for **real use cases** (rule 7 in CLAUDE.md): an old saved creature opens and looks right; one changes color, pattern and shape in the creature builder; one goes from baby to elder; twelve different ones in
  view. How it looks needs eyes: look at every picture and film yourself, in motion, from close by and far away, at noon, sunset and night, on land and under water.
- Say how many triangles, and how much work in each frame, it adds. No speed tests until `leader` says the Mac is quiet. Put `caffeinate -is` in front of long runs.
- One browser test for each pull request at most. Browser tests find bodies by their colors (`client/testing/see.ts`): change those with care, and list them under "Changed tests".
- Look at it as the user does: `pnpm build`, `pnpm dev`, a link as it is printed, and port 5173 too.

## How
Commit and push after each working step. The repository is public: no names of children, invites, addresses or personal folder paths in anything you post. Ask `reviewer` for each review, and message `leader` when a pull
request is approved and green, or when you're blocked. After each one, write a handoff and tell `leader`.

After this: [six and eight legs on land, then hatching](later-legs-and-hatching.md).
