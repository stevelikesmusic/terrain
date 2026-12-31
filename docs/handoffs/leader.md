# Leader's handoff

December 31, 2026. Read `CLAUDE.md`, this, and your own private notes (the memory file `terrain-leader-notes`), which hold what doesn't belong in a public
repository. GitHub has the current state of every pull request, and the
[hub](https://claude.ai/artifact/3pj4TpFE5GBtjbqNCZmsGV) is what the user reads.

## How we work
- `leader` plans, briefs and merges. `builder` makes creatures and animals, `builder-2` the world and needs, `reviewer` reviews and tests.
- **Before a new task, a session writes a handoff and is cleared.** Write and push its brief in `docs/next/<session>.md` first. It must stand on its own.
- **`reviewer`'s approval and green checks are enough** for ordinary changes. Read what touches child safety, sign-in, saved games, or the server's or shared rules.
- Never merge around a failing or missing check, and never rerun a failure until it passes by luck.
- Only `docs/`, `hub/` and top-level `.md` files go straight to main, and only from `leader`.
- The plan is in `docs/superpowers/plans/2026-12-28-stage-1a-plan.md`, with an identical copy in `hub/stage-1a-plan.md`. If it changes, update the hub's copy too.

## Under way
- **[104](https://github.com/stevelikesmusic/terrain/pull/104), hunger and eating**, is merged, with [101](https://github.com/stevelikesmusic/terrain/pull/101) in it. The user is asked in the hub to try it.
  `builder-2` is ready to be cleared, and starts on grass and leaves from `docs/next/builder-2.md`. It tells `leader` its plan for what is saved first.
- **[105](https://github.com/stevelikesmusic/terrain/pull/105), the water that answers**, is merged. The user judges the legs at night (paler and pinker than the body) and the small drops. `builder` is ready to be
  cleared, and starts on other players' creatures.
- **[106](https://github.com/stevelikesmusic/terrain/pull/106), the development page joins the game again**, is merged. Steps for the user: `pnpm build`, then `pnpm needy` or `pnpm dev`, and the link exactly as `pnpm invite`
  prints it, on port 3000. Without the build, 3000 shows an old version.
- **[107](https://github.com/stevelikesmusic/terrain/pull/107), eating grass and leaves**, is merged. `reviewer`: tall ones stretch toward the leaves of a tree, but the mouth stays visibly below them. `builder-2` is to be
  cleared once its handoff is there, and then makes [lower branches, and an edge without crystals](../next/builder-2.md).
- **[108](https://github.com/stevelikesmusic/terrain/pull/108), players see each other's creatures**, is merged. The user is asked in the hub to play together, and how Low runs on the phone with others around.
- **[109](https://github.com/stevelikesmusic/terrain/pull/109), players are solid for each other**, is merged. Whoever is held up for 1.5 to 3.5 seconds walks through other players at a normal walk, however they push. Nobody is
  moved by someone else, and joining puts you on free ground. In a crowd of 12, some slip through now and then. The user is asked in the hub how it feels; the numbers are in the tuning file under `passing`. `builder` hands off,
  is cleared and starts on [skins and eyes](../next/builder.md).
- `builder-2` is on [lower branches, then the woods past the edge](../next/builder-2.md).
- Asked of the user: should the thick part of a tail be solid, for players and animals? What it takes is in 109 under "Tails". It belongs to the second round on collisions.
- **[103](https://github.com/stevelikesmusic/terrain/pull/103), four ways to swim**, is merged. The user is asked in the hub about the surge and the tall dog paddle. `builder` is on the water that
  answers, legs that show first, then six and eight legs on land.
- [102](https://github.com/stevelikesmusic/terrain/pull/102), hopping and galloping: the user tried it and said "All good".
- All sessions were cleared on December 31 and began afresh from `docs/next/`: `builder` on swimming, `builder-2` on eating on the screen, `reviewer` waiting for both.

## Next, in this order
- `builder`: **[default skins as colorful and scaly as in the demo, then expressive eyes that also show age](../next/builder.md)**. Then [six and eight legs on land, hatching and growing up](../next/later-legs-and-hatching.md). The user sees an early film of each. Then the rest of J2: growing old, a gentle
  goodbye, nests and the next generation.
- `builder-2`: [grass, leafy plants and tree leaves](../next/builder-2.md), then trees that tall creatures reach, then **a creature builder in stages**, so that shape, skin, colors and eyes don't clutter each other
  (the user sees a sketch first). Then a first dive (for creatures that breathe air, with the lungs and heart from the biology rules), a gentle river current, and the rest of B3.
- **Later, asked for by the user on December 31**: mouths that move while eating and drinking; better water effects overall, with research first ("but not just yet"). Hunger and thirst must stay easy to set: the numbers are in
  `shared/tuning/tuning.json` under `eating`, `drinking`, `reserves` and `foodWorth`. A short guide to the few that matter most is owed.
- The user's Pixel 6: Low looks good and is needed. High runs at 8 to 16 frames a second while moving. The admin page and the QR code worked very well.
- To plan with the user, each as a task of its own: arms for two-legged creatures; a display of how the creature is doing, and tapping a plant or an animal to see what it is.

## Owed
- **Speed tests**, when the user says that the Mac is free (about 15 minutes, game closed, on power, all sessions quiet): 75 at fixed places, slow frames on High, a herd at
  speed; 76, 78, 82 on Low, and 87; swimming; zoomed out on Low (99); drinking; the builder's drawing while shaping (100);
  the wake and the creature that is drawn twice in the water, on Low (105).
- The browser test in which the server crashes and comes back (`e2e/together.spec.ts`) fails now and then on a busy machine: about 1 in 20 with 104, 3 in 40 on main. In the failure looked into, both
  players came back, but Fern walked out of Moss's 300 px window between two looks. Make it steady in a small pull request of its own, never by running it again.
- **A phone that stays on "Looking for Terrain"**: the test "a phone whose first answer got lost goes on by itself when nobody plays elsewhere" (`e2e/together.spec.ts`) fails 3 times in 12 on main on this Mac. `reviewer` looks for the
  cause after 109. It may be a real fault for phones on bad Wi-Fi. Then a builder fixes it in a small pull request.
- A second round on collisions, which the user wants to hear about before it starts: tails that go through trunks and saplings, and legless creatures that sink into animals on a slow link.
- On a very poor link (over half a second there and back) a plodder or peeper that stands still can walk through a player for about a second: `server/animals/step-aside.ts` chooses its way
  out from where the player was. Its own fix, with a test, fits that round.
- Before players can choose a diet: a creature that doesn't digest plants picks fruit and gets nothing from it.
- A creature with legs just long enough to gallop trots as a baby and when old. `leader` leaves that so: it fits their ages.
- How plants other than grass respond to creatures: they stay still until there is a design. The user turned tipping down.
- A head doesn't turn sideways to a fruit up to 30 degrees off to one side: the user judges it.
- A page in a hidden tab gets thirsty. A dark creature in deep water at night is hard to see. On the smallest phone, sideways, the open Ages
  cover part of the growth bar and the play button.
- Before other children play (J4): https, a takeover fault by an old page, bumping legs, phones, iPads and other browsers, better clouds, and hosting in a container.
