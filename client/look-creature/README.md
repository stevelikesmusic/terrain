# The look-test creature

A stand-in for the player's own creature, so that the way a whole body moves can be judged in the valley. **Delete this
folder when A1's own skin arrives.** It belongs to nothing else in the game:

- `client/main.ts` chooses it instead of the plain shapes.
- `server/testing/sign-in-page.ts` keeps the plain shapes in browser tests (`showPlainShapes`).
- `e2e/look-creature.spec.ts` checks that it appears.
- `FollowCamera` takes a place for the camera, which only this uses so far.

Four legs is what everyone sees. Add `?body=none` to the page's address for a body without legs. Other players are still
plain shapes. The server decides where the creature is, and this only follows.

## Known and accepted

It is not polished, because it will go: legs sometimes touch each other, and the skin has small flaws where it bends.
It has two fixed bodies and does not use saved designs. Its shape limits and movement numbers are in its code, not in
the tuning file, since they change nothing about play.

## Where it comes from

The two look tests before the game, in `terrain-spike` and `terrain-spike-biped`. The movement is written again here.
Everything in `files` was made in the second of them, for this project, and nothing in it comes from anyone else:

| File                     | What it is                                                                                                                                                                                |
| ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `four-legs*`, `no-legs*` | The bodies, put together there: skin, eyes, lids, ears, claws, spikes, teeth and tongue. The small parts were modeled in Blender. The `.json` files hold what the movement needs to know. |
| `skin-*.png`             | The scales: which way they face, and how high they stand.                                                                                                                                 |

They cannot be made again from this folder alone. A `.bin` file holds four meshes, one after another: skin with lids,
everything hard with the tongue, ears with the fan of the tail, and one eye. Each is places, outward directions,
triangles, bones, how much each bone moves a point, and what the paint needs to know. `files.ts` reads them.

|      | Triangles | Draw calls | Files  |
| ---- | --------- | ---------- | ------ |
| Low  | 16,700    | 5          | 1.0 MB |
| High | 77,000    | 5          | 3.9 MB |
