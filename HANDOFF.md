# Hatching and growing up: where this branch stands

Paused on December 31, 2026, for the user's points on running, animals and eyes. No pull request yet.

**Done: the server's side, and the device's steps**
- `server/growing-up.ts`: how far each creature has grown up, as a share from 0 to 1. The table `growth` saves it. Whoever had a place or a creature is grown.
- `shared/movement/growing.ts`: a size that holds from a step that is still to come, and how a small body gets about: the grown body times its size.
- `World.grow` announces sizes 1% at a time. For someone who stands still, they hold at once, and the creature is moved clear of a trunk.
- Thirst and the reach for water follow the size. The welcome says `hatches` once. World messages say `growth`, `stage`, and the `size` of friends.
- Tests get grown creatures from `everyoneIsGrown` in `server/testing/grown.ts`. `realServer({ growsUp: true })` gives new ones.

**Not done**
- The browser tests and mutation testing haven't been run on this branch, and nobody has reviewed it.
- `builder-2` hasn't been told of the changes in `server/needs/`: `Whereabouts` has a `size`, and `thirstOf` takes one.
- A quick childhood in the dev server: a script like `scripts/thirsty.ts`, with `babyMinutes` and `youngMinutes` at 1, their least.
- Everything on the screen: the egg, the baby's body, the camera, the signs. The valley still draws every creature grown.

**Measured**
- The grown body times its size is within 2 cm of the drawn baby in width and length, and within 6 cm in how deep it floats, for the four example bodies.
  So the baby's proportions stay in `client/`.
- After a walk on a slow link, up to 7 mm of small corrections are left a second later. That is the same without growing.

**How to run it**
- `pnpm exec vitest run client/net/growing server/growing shared/movement/growing server/saves server/needs`
