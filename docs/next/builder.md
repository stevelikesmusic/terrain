# Next task for `builder`: creatures that wade, float and swim

You build the creatures of Terrain. Your worktree is `terrain-own-walk`. Your last pull request is
[91](https://github.com/stevelikesmusic/terrain/pull/91), two legs that run or hop. Your handoff is in its comments: read it first. If
`reviewer` or a failing check needs something on 91, that goes first. `leader` merges it.

**Why:** the user asked for "water collisions, the underwater view, and swimming". Today a creature walks along the riverbed as if the
water weren't there. It's in J1 of the [stage 1A plan](../superpowers/plans/2026-12-28-stage-1a-plan.md). `builder-2` makes how the water
looks, above and below, in [87](https://github.com/stevelikesmusic/terrain/pull/87). You make how creatures get about in it. Two pull
requests, in this order.

## First: the rules
- **Wading:** the deeper the water on this body, the slower it goes. A tall creature wades where a small one swims.
- **Floating and swimming:** once the water would carry it, the body floats at the surface and moves at its own `swimSpeed`
  (`shared/biology/body.ts`). Any body can swim. From wading to swimming and back is gradual, with no jump in height or speed.
- **The server decides**, by one shared rule that the device foresees with, as on land (`shared/movement/walk.ts`, and `waterAt` in
  `shared/world/valley.ts`). Trunks, saplings, animals and the edge of the valley go on stopping a swimmer.
- **Nobody gets stuck in the water.** Every body can get out again on some side of the river, the stream and each pond.
- **How high a floating body lies** (your question): one shared function works it out from the place, the body and the water there, so the
  server and every device get the same answer, and nothing new is sent or saved. A place stays `x`, `z` and heading. The bob and the lean
  are only on the screen.
- A saved creature that wakes on the riverbed comes up to the surface.
- Animals go on staying out of the water. Their rules don't change, and one that runs away still never runs into it.
- Numbers for balance go in the tuning files.
- Until the second pull request, a swimmer simply floats along: its legs mustn't run on the spot.

It changes the server's rules, so say so in the pull request: `leader` reads it too.

## Then: how bodies swim
Beside the gaits in `client/creature/gaits/`, each way to swim a small piece of its own:
- With a long body or a tail that can push: a wave through the back and tail, faster with speed.
- With legs: paddling, in turn. With no legs: the slither goes on, in the water.
- In shallows the feet still walk on the ground, and lift off when the water carries the body. Change over smoothly, both ways.
- Standing still, it floats: a slow bob, and small strokes. The head stays above the surface.
- It's only what the screen shows.

## Checks
- Tests first, for **real use cases** (rule 7 in CLAUDE.md): a small, a tall and a legless creature going into the river, the stream and a pond,
  across, and out again, walking and running. Add a few named edge cases a player could reach: joining in the water, stopping halfway,
  swimming along a steep bank, meeting another player in the water. A slow link once: the device and the server agree, and nobody is
  pulled back.
- No sweeps over thousands of cases, and no test over 30 seconds on GitHub, which is four to five times slower than here.
- Look at it in the game yourself, on High and Low. No exact speed tests until `leader` says the Mac is quiet.
- Short films on a branch of its own, and steps with which the user can try it.

## Not in this task
Diving down, running out of air, drowning, currents, fins as a part, splashes and ripples, fish, and sounds. Swimmers stay at the surface.

## Left over from 75, only when `leader` writes "measure now"
[Your handoff on 75](https://github.com/stevelikesmusic/terrain/pull/75#issuecomment-8218148404) has the commands: frame times in fixed
places, the slow frames of 40 to 60 ms on High, and the herd at full speed. Keep `dist-before` and `dist-after` in `tmp-look/` until then.

## How
Commit and push after each working step. The repository is public: no names of children, invites, addresses or personal folder paths in
anything you post. Ask `reviewer` for each review, and message `leader` when a pull request is approved and green, or when you're blocked.
