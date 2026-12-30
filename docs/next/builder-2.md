# Next task for `builder-2`: plants stay when you reach them, then respond to you

You build the world of Terrain. Your last pull request, trunks that stop creatures, is
[69](https://github.com/stevelikesmusic/terrain/pull/69). Your handoff is in its comments. Your worktree is `terrain-plants`.

**Why:** the user walked up to trees and other plants: "the tree disappears once we get close enough though and the other vegetation
that I mentioned just disappears." They approved this plan: first plants stay, then they respond when touched. Each step is a pull
request of its own, and **the user tries step 1 before you start step 2**.

## Step 1: plants stay when you reach them
**The cause:** `outOfTheWay()` in `client/world/plant-materials.ts` clears leaves, wood and rock within `CLEAR_METRES` (1.7 m) of the
line from the eye to the creature. That's also a ball around the creature itself, and it treats a trunk like a flower. It also clears
everything within 0.8 to 1.8 m of the eye.

What the user should see:
- Flowers, ferns, mushrooms and low rocks are never cleared for the creature.
- Beside or behind the creature, nothing is cleared.
- Bushes, saplings and crowns thin only where they really cover the creature. You always see that they're there.
- A trunk between the eye and the creature fades to partly see-through, then gently back. You always see where it stands. Every other
  trunk stays solid.
- **The camera never moves because of a plant.** The user chose this: "fading the trees make sense so we don't lose the character or
  alter the camera".
- A plant right in front of the eye still may not fill the screen. `reviewer` saw a trunk close to the eye look like a jagged stump for
  a moment: make that fade calm too.
- Nothing flickers or pops as you walk or turn, and a big creature is kept in view as well as a small one. Shadows stay whole.

Also in this step, as a small commit of its own: sorting the trees (`shared/world/trunks.ts`) takes about 58 ms once, maybe on a player's
first step. Do it while the game loads.

**The user will try it:** walk up to a tree, a bush, a sapling and flowers, and turn the camera in thick woods.

## Step 2: plants respond when touched (only after the user has tried step 1)
- **Grass** parts around feet and lies flat under a legless body. The trail rises again after a few seconds.
- **Flowers and ferns** bow away and come back up. **Bushes** are pushed aside and shake. **Saplings** lean and spring back with a small
  wobble; they still stop nobody.
- Big and fast creatures move plants more than small, slow ones.
- **How:** one small "touch map" that follows the player and remembers where creatures have just been. Every plant reads it as it's drawn
  and reacts in its own way. A published [Three.js grass project](https://discourse.threejs.org/t/high-performance-grass-rendering-in-three-js-webgpu/94175)
  works like this. If you find something better, say why.
- **Built to be added to:** anything that moves can press into the map, so `builder`'s animals and later friends move plants too. A new
  plant only needs numbers for how stiff it is. Agree with `builder` on how a creature gives its feet or body to the map.
- Only the picture changes: nothing in the server or the rules.
- Shadows bend with their plants. Low gets a simpler version. With reduced motion, plants bend but don't wobble.

## In both
- The woods take 7 to 8 ms a frame, with hardly any room left at 120 frames a second. Measure before and after, about a minute each,
  on High and on Low. Ask `leader` for a quiet Mac first.
- Numbers belong in the settings files, not in the code. Give each new thing its own file.
- A short film on a branch of its own: watch it yourself first, also in thick woods while turning. Say how the user can try it.

## Later, not in this task
Falling leaves, ripples in water, and rustling sounds.

## How
Tests first. The repository is public: no names of children, invites, addresses or personal folder paths in anything you post. Ask
`reviewer` for each review. Message `leader` when a pull request is approved and green, or when you're blocked.
