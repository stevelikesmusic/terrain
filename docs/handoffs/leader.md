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
**First, when you begin:** ask GitHub for the open pull requests and `ListAgents` for the sessions. `builder`, `builder-2` and `reviewer` were not cleared with you, and may have written meanwhile.

- **`builder`: [skins](../next/builder.md)**, on the branch `b1-skins`, with no pull request yet. The user saw the [first pictures](https://github.com/stevelikesmusic/terrain/blob/skins-pictures/pictures/skins/six-ready-made-skins.jpg)
  and decided on December 31:
  - The first creature gets "Sunset", orange with berry-red spots.
  - No ready-made skins. Everything is chosen in the creature builder: skin, scales or fur (lengths, curly, straight), patterns, and a color for each part (body, head, legs, belly, tail and so on).
  - `leader` then set the order: skins, the saved format for all of these at once (with the color of the eyes), eyes, fur. `builder` sends `leader` the proposed fields first. Read that pull request yourself: it touches saved games.
  - `leader` also asked for a darker back that runs into warm flanks, since the skins look flatter than the demo.
- **Asked of the user, not answered yet:** may each part have a pattern of its own, such as a striped tail on a spotted body? `leader` advised yes. Tell `builder` the answer before it makes the format.
- **`builder-2`: [lower branches](../next/builder-2.md)** is [110](https://github.com/stevelikesmusic/terrain/pull/110), open, with `builder-2` still at work. At d383c5f the test guard failed and one browser part was still running. It isn't
  approved. It changes a shared rule (`shared/world/boughs.ts`), so read it before it is merged. Then the woods past the edge.
- **`reviewer`** has posted its handoff in [109](https://github.com/stevelikesmusic/terrain/pull/109) and can be cleared before 110, if it hasn't begun on that.
- **For the hub, not done yet:** the decisions about skins, the question about patterns, and that the phone test's fault is in the test.
- **Thirst:** the user found it far too fast. The game was running with `pnpm needy`, which makes it about ten times as fast. In the normal game a full drink lasts the first creature 6.5 minutes. They know how to set
  `leastMinutes` under `drinking` in the tuning file themselves. If they name a number, it needs a pull request.
- **Waiting for the user's judgment**, asked in the hub: hunger and eating (104), the water that answers (105: legs at night, small drops), the surge and the tall dog paddle (103), playing together and Low on the phone (108), and
  how solid players feel (109, numbers under `passing`).
- Asked of the user: should the thick part of a tail be solid, for players and animals? What it takes is in 109 under "Tails". It belongs to the second round on collisions.

## Next, in this order
- `builder`: **[skins, the format for all choices, eyes that also show age, and fur](../next/builder.md)**. Then [six and eight legs on land, hatching and growing up](../next/later-legs-and-hatching.md). The user sees an early film of each. Then the rest of J2: growing old, a gentle
  goodbye, nests and the next generation.
- `builder-2`: [trees that tall creatures reach, and the edge](../next/builder-2.md), then **a creature builder in stages**, so that shape, skin, colors and eyes don't clutter each other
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
- **The test "a phone whose first answer got lost goes on by itself"** (`e2e/together.spec.ts`): `reviewer` found that the test is at fault, not the game. On a slow page it brings its pretend network back too early. The fix
  is only in the test: bring it back once the first answer is lost and the page has given that connection up. The two other tests with `losesWelcome` should wait the same way. To check it, slow the page with
  `Emulation.setCPUThrottlingRate` at 10 before it opens: unfixed, it fails 6 of 6. `builder`'s 3 failures in 12 at normal speed were never seen by `reviewer`, so that this is their cause too is likely, not proven. **Nobody has this
  task yet.** It fits one small pull request with the test above.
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
