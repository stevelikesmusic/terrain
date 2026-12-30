# Next task for `builder-2`: saplings that stop creatures

You build the world of Terrain. Your worktree for this is `terrain-saplings`, new and already on branch `b2-solid-saplings`. Leave
`terrain-plants` as it is: the user runs the grass from there. Your last pull request is
[78](https://github.com/stevelikesmusic/terrain/pull/78): grass that parts and lies flat where creatures go. Your handoff is
[in its comments](https://github.com/stevelikesmusic/terrain/pull/78#issuecomment-8223906262).

**Why:** the user tried 78 and liked the grass, but not the saplings: "i don't like the saplings tipping at all. let's give them the same
behavior as colliding with trees for now. lets not move the plants or flowers either. we'll have to design something else entirely."

[77](https://github.com/stevelikesmusic/terrain/pull/77) (solid animals) is merged, so start from today's `main`. 78 is approved and waits
for the user's last look at the grass. `leader` merges it, and you bring it in afterwards. If the user wants the trail changed, `leader`
tells you.

## What to make
- A creature goes round a sapling as it goes round a tree trunk: same rules, same feel. Animals do too. Use what trunks use
  (`shared/world/trunks.ts`, `shared/movement/around-trunks.ts`), without a special case for saplings.
- **The server has to know where they are.** Today only a device on High places and draws saplings (`client/world/undergrowth.ts`,
  `plant-counts.json`). Their places move to the shared valley, beside trees, shrubs and ferns.
- **Nobody bumps into something they can't see.** Every setting draws every sapling that can stop a creature, Low too, with the simple
  models. A sapling that's near is never faded out completely.
- **Nobody gets stuck.** Saplings stand in groups of 2 to 4 now, close together, and there are more of them than trees. Keep enough room
  between saplings, trees and water for the widest creature the builder allows. Use fewer of them if that's needed, and keep the woods
  looking full with bushes and ferns, which still stop nobody.
- None grows where players start. A saved creature that wakes up inside a sapling is moved clear of it, as with trunks.
- Saplings that hide your creature go on fading as they do now.

## Checks
- Tests first. Test with random bodies that nobody is trapped among saplings, trees and water, and that a device foresees the same way
  round as the server takes.
- This changes the server's rules, so say so in the pull request: `leader` reads it too.
- Look at it in the game on High and Low: a small, a large and a legless creature, in thick woods, at a run.
- Frame times on High and Low need a quiet Mac. Ask `leader` first.
- A short film on a branch of its own, and how the user can try it.

## Not in this task
Bushes, flowers, ferns and big leaves stay still and stop nobody. How they respond will be designed anew with the user first.

## How
The Mac is often busy: run the tests that touch your change, and let GitHub run the full suites. Commit and push after each working step.
The repository is public: no names of children, invites, addresses or personal folder paths in anything you post. Ask `reviewer` for each
review. Message `leader` when a pull request is approved and green, or when you're blocked.
