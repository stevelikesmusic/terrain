# Next task for `builder`: players see each other's creatures, and can't walk through each other

You make the creatures of Terrain. Your handoff is [in the comments of 105](https://github.com/stevelikesmusic/terrain/pull/105#issuecomment-8247892395): read it first.

**Why:** the user played with others on December 31, 2026: "we were playing and the other players look like purple pills. We should see the creature they've created and have the same
collision detection as npcs." And: "Lets pivot to fully rendering the other players in the game with all the effects of a regular player." This comes before everything else.
It was on hold since December 30, and is step 4 of A2 in the [stage 1A plan](../superpowers/plans/2026-12-28-stage-1a-plan.md).

The repository is at `~/dev/terrain` (never work or switch branches there). Make a fresh worktree from `origin/main` for each pull request, and remove it once that is merged.
First remove your old one, `~/dev/terrain-water`: 105 is merged. Look at what is in it before you do.

## What is there now
- `client/view/capsules.ts` draws the purple shapes. `ownCreature` passes everyone else on to it. The server tells a device only its own design (`creature` in `WelcomeMessage`).
- Animals have it all: `looks` in the welcome, `livingBodies` (`client/creature/bodies.ts`) with detail by distance (`crowd.ts`), and being solid through `bodiesAt` and `Past`:
  the player goes round them where they were at the tick that was seen (`sees` in a step).
- `World.bodies()` knows the ground that each player takes up, but only animals use it.

## Pull request 1: everyone is seen as the creature they made
- **The server sends each player's saved creature to the others**: to someone who joins, and to those who are there when someone joins or comes back with another creature. Only when
  it changes, not in every tick. It never passes on what a device says that it looks like, and sends **nothing else about a player**: no name, no id from the saved game.
- **A friend's creature does all that your own does**: stands, walks, runs, gallops, hops, slithers, wades and swims, with legs you can see through the water, wake, drops and rings. It parts the
  grass, and its tail goes round trunks. Its head goes down to drink and to eat, high fruit drops for it, and it droops when it's worn out. For that the server says what it is doing, as for
  animals (`eats`), not how hungry or thirsty it is.
- It has to look right on an uneven network. A friend who stops stands still, without feet that slide.
- While a friend's body is being made, the picture doesn't stutter. Until it is ready nobody is seen there, or something simple and calm. No purple shapes in the game any more.
- A creature that can't be read or drawn never stops the game for the others.
- **Phones:** the user's Pixel 6 runs well on Low, and at 8 to 16 frames a second on High. Players and animals share one limit for how many bodies are drawn finely, with players first.
  As many as may play at once (`mostPlayers` in the tuning file), all different, with the animals in view: say how many triangles and draw calls that adds. Frame times wait for a quiet Mac.

`leader` reads this one: it changes what is told about players.

## Pull request 2: players are solid for each other
- **The same as with animals**: you go round another player or stop, as wide and long as the body is, on land and in water. Build it on `bodiesAt`, `Past` and `seen-bodies.ts`, so that the server and
  the device agree about where the other one was, and nobody is pulled back on a slow link.
- **The hard part: an animal steps aside, and a player may not.** Both also see each other a little late, so two who walk into each other can end up overlapping. They come apart gently, without a jump.
- **Nobody can be shut in or pushed about by another player.** Children will try it: standing in a gap between trunks, two against one, not letting someone leave the water or reach food. Whoever keeps
  pushing for a moment gets through slowly. Standing still, you aren't moved by others. Tell `leader` the rule that you choose in a few lines before you build it.
- **Everyone starts at the same place**, and comes back where they left. So joining puts you on free ground nearby, and someone who comes back with a wider creature isn't stuck in a friend.
- An animal between two players still gets out, and nobody is held between a player and an animal.

`leader` reads this one too: it changes the server's rules.

## Checks
- Tests first, for **real use cases** (rule 7 in CLAUDE.md): two players meet, walk side by side, run at each other, and follow one another; one shapes the creature again while the other watches; one closes
  the page; one plays on a second device; both start at the same time; one on a slow link; both drink at the same bank and eat at the same plant; both swim; the server starts again.
- Bodies children would make: the first creature, a very long one, a tall one, a legless one, one on eight legs.
- One browser test for each pull request at most: two players, each sees the other's creature. Browser tests find the plain shapes by their colors today (`client/testing/see.ts`). Change those with care,
  and list them under "Changed tests".
- **Play it as the user does**, with two browser windows and two invites: `pnpm build`, `pnpm dev`, and the links as they are printed. Then look at it on port 5173 too.
- **Show `leader` a short film early**: two different creatures walking, swimming, drinking and bumping into each other.
- No speed tests until `leader` says the Mac is quiet. Put `caffeinate -is` in front of long runs.

## Not in this task
Names over creatures, greetings, sounds, fighting, and new parts or skins.

## How
Commit and push after each working step. The repository is public: no names of children, invites, addresses or personal folder paths in anything you post. Ask `reviewer` for each review, and message
`leader` when a pull request is approved and green, or when you're blocked. Hand the first one in as soon as it is good by itself: the user is waiting for it.

## After this: eyes and skins, then [legs on land and hatching](later-legs-and-hatching.md)
Stop for a handoff first. `leader` writes the full brief then. What is known:

**Eyes**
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

**Skins.** The user: "Lets also start building out the default skin(s). In the demo we had really great textured colorful scaly skins and expressive eyes. We want these features in the real game. We should be
able to customize all this in the builder." The demo's skin is `client/look-creature/skin.ts`. The design format has coverings, colors and patterns already.
