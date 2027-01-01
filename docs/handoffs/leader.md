# Leader's handoff

**Replaced on January 1, 2027 by [the whole plan in one place](../PLAN.md).** The user paused the team: give nobody a new task and clear nobody until they say so.
What follows is how things stood on December 31.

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

- **`builder`:** skins are merged ([111](https://github.com/stevelikesmusic/terrain/pull/111)). Once its handoff is posted and it is cleared, it makes [the saved format](../next/builder.md). What the user decided on December 31:
  - The first creature gets "Sunset", orange with berry-red spots.
  - No ready-made skins. Everything is chosen in the creature builder: skin, scales or fur (lengths, curly, straight), patterns, and a color for each part (body, head, legs, belly, tail and so on).
  - `leader` then set the order: skins, the saved format for all of these at once (with the color of the eyes), eyes, mouths, fur. `builder` sends `leader` the proposed fields first. Read that pull request yourself: it touches saved games.
  - `leader` agreed to the proposed format: a coat (color, accent, pattern, size) for the body, the belly and each part, the color of the iris, and curl. Fur length is `covering.thickness`, so longer fur is warmer.
  - The user decided: each part may have its own covering (skin, scales, fur). The biology counts only the body's.
- **Decided by the user:** each part may have a pattern of its own, such as a striped tail on a spotted body. It's in `builder`'s brief.
- **`builder-2`:** the mouth in the leaves is merged ([112](https://github.com/stevelikesmusic/terrain/pull/112)). Once its handoff is posted and it is cleared, it makes [the edge of the valley](../next/builder-2.md). Decided by `leader`: a tall creature eats
  from about two in three trees, the first creature from 5%, only on slopes. Asked of the user: is the first creature's long neck at a small tree charming or too much? Do the branches look natural, and can children tell in the shade that there is something to eat?
- **`reviewer`** has posted its handoff in 111. Once cleared, it makes [the two shaky browser tests](../next/reviewer.md) steady. `leader` reviews that pull request.
- **Thirst:** the user found it far too fast. The game was running with `pnpm needy`, which makes it about ten times as fast. In the normal game a full drink lasts the first creature 6.5 minutes. They know how to set
  `leastMinutes` under `drinking` in the tuning file themselves. If they name a number, it needs a pull request.
- The user tried eating leaves (107), and playing together with solid players (108, 109): all good. Tails that block and creatures that bump off one another come [later](../next/later-collisions.md).

## Next, in this order
- `builder`: **[skins, the format for all choices, eyes that also show age, mouths that open with teeth for eating plants, and fur](../next/builder.md)**. Then [six and eight legs on land, hatching and growing up](../next/later-legs-and-hatching.md). The user sees an early film of each. Then the rest of J2: growing old, a gentle
  goodbye, nests and the next generation.
- `builder-2`: [the edge of the valley](../next/builder-2.md), then **a creature builder in stages**, so that shape, skin, colors and eyes don't clutter each other
  (the user sees a sketch first). Then a first dive (for creatures that breathe air, with the lungs and heart from the biology rules), a gentle river current, and the rest of B3.
- **Later, asked for by the user on December 31**: better water effects overall, with research first ("but not just yet"). Hunger and thirst must stay easy to set: the numbers are in
  `shared/tuning/tuning.json` under `eating`, `drinking`, `reserves` and `foodWorth`. A short guide to the few that matter most is owed.
- The user's Pixel 6: Low looks good and is needed. High runs at 8 to 16 frames a second while moving. The admin page and the QR code worked very well.
- To plan with the user, each as a task of its own: arms for two-legged creatures; a display of how the creature is doing, and tapping a plant or an animal to see what it is.

## Owed
- **Speed tests**, when the user says that the Mac is free (about 15 minutes, game closed, on power, all sessions quiet): 75 at fixed places, slow frames on High, a herd at
  speed; 76, 78, 82 on Low, and 87; swimming; zoomed out on Low (99); drinking; the builder's drawing while shaping (100);
  the wake and the creature that is drawn twice in the water, on Low (105); low branches (110); skins on Low and High (111); looking for leaves in reach (112).
- [A second round on collisions](../next/later-collisions.md), which the user wants to hear about before it starts.
- About one time in four, a creature that stops at leaves gets grass, since both have the same button (112). If the user minds, leaves go first.
- Before players can choose a diet: a creature that doesn't digest plants picks fruit and gets nothing from it.
- A creature with legs just long enough to gallop trots as a baby and when old. `leader` leaves that so: it fits their ages.
- How plants other than grass respond to creatures: they stay still until there is a design. The user turned tipping down.
- A head doesn't turn sideways to a fruit up to 30 degrees off to one side: the user judges it.
- A page in a hidden tab gets thirsty. A dark creature in deep water at night is hard to see. On the smallest phone, sideways, the open Ages
  cover part of the growth bar and the play button.
- Before other children play (J4): https, a takeover fault by an old page, bumping legs, phones, iPads and other browsers, better clouds, and hosting in a container.
