# Next task for `builder-2`: plants respond to you

You build the world of Terrain. Your last pull request, plants that stay when you reach them, is
[74](https://github.com/stevelikesmusic/terrain/pull/74). Your handoff is
[in its comments](https://github.com/stevelikesmusic/terrain/pull/74#issuecomment-8216853850). Your worktree is `terrain-plants`.

**Why:** the user tried 74: "This is looking better and better." Now plants should respond when a creature touches them, as they approved.

## First, a small pull request: plants with big leaves
They stay solid now, and a large one can hide a small creature almost completely. The user agreed that they thin out like bushes: only where
they really cover the creature, and you always see that they're there. Flowers, ferns and mushrooms stay as they are.

## Then: plants respond when touched
- **Grass** parts around feet and lies flat under a legless body. The trail rises again after a few seconds.
- **Flowers and ferns** bow away and come back up. **Bushes** are pushed aside and shake. **Saplings** give way and spring back
  with a small wobble; they stop nobody. The user asked whether they should stop a creature or be trampled, so this has to be clear at a
  glance: a sapling bends well down under a large creature and leans aside for a small one, and nobody seems to walk through it.
- Big and fast creatures move plants more than small, slow ones.
- **How:** one small "touch map" that follows the player and remembers where creatures have just been. Every plant reads it as it's drawn
  and reacts in its own way. A published [Three.js grass project](https://discourse.threejs.org/t/high-performance-grass-rendering-in-three-js-webgpu/94175)
  works like this. If you find something better, say why.
- **Built to be added to:** anything that moves can press into the map, so `builder`'s animals and later friends move plants too. A new
  plant only needs numbers for how stiff it is. Agree with `builder` on how a creature gives its feet or body to the map.
- Only the picture changes: nothing in the server or the rules.
- Shadows bend with their plants. Low gets a simpler version. With reduced motion, plants bend but don't wobble.

## In both
- The woods have hardly any room left at 120 frames a second. Measure before and after, about a minute each,
  on High and on Low. Ask `leader` for a quiet Mac first.
- Numbers belong in the settings files, not in the code. Give each new thing its own file.
- A short film on a branch of its own: watch it yourself first, also in thick woods while turning. Say how the user can try it.

## Later, not in this task
Falling leaves, ripples in water, and rustling sounds.

## How
Tests first. The repository is public: no names of children, invites, addresses or personal folder paths in anything you post. Ask
`reviewer` for each review. Message `leader` when a pull request is approved and green, or when you're blocked.
