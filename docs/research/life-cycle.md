# A whole life: egg to the next generation

Research for stage 1A pieces A3 and J2. Read the [design](../superpowers/specs/2026-12-28-terrain-stage-1-design.md) (section 4) and the
[hatching brief](../next/later-legs-and-hatching.md) first. "Inference" marks my own conclusion. Nothing here was run.

## 1. In short

1. **Hatching:** finish the `creature-ages` branch. Draw growth in a few body shapes with smooth scaling between. Ease the camera.
2. **Idle time:** the server counts age and needs for anyone connected. Stop them when nobody has touched the controls for a while.
3. **Health:** wounds are written and tested as rules but not in the game. Paint marks into existing vertex data, not a new attribute.
4. **Death:** calm, at a safe moment, never looking like sleep or rest. An egg is already there. Say what was kept.
5. **Generations:** save one record per generation: design, name, best moments. Draw pictures on the device.
6. **Balance:** the life simulator uses faster hunger and thirst than the server. Fix that first. Then simulate whole lives.

## 2. What is there now

On `main`:
- `shared/biology/age.ts`: `ageAt`, `conditionOf`, `lifeMinutes` (size, blood, care), `livedAfter`. Baby 4 min, young 6, elder from 80% of life used.
- `shared/biology/health.ts`: `injure`, `passHealing`, `healingOf`, `toughnessOf`, `paceOfWound`. **The server calls none of these.**
- `shared/biology/reserves.ts`: hunger, thirst, vigor `fine`→`warned`→`slow`→`weak`→`dead`.
- `server/needs/living.ts`, `hunger.ts`, `thirst.ts`: the live needs. They pass `isProtected: true`, so nobody dies yet.
- `server/needs/hunger.ts` and `thirst.ts` also slow the drain: `lastsLonger` (food 6, water 3) and `leastMinutes` (10, 6.5).
- `scripts/testing/lives/`: `life.ts` (adult only, food and water), `care.ts` (condition shares), `lifespan.test.ts` (45 / 60 / 30 minutes), `balance.test.ts`.
- `client/creature/at-age.ts` (`atAge`: big head, short legs), `standing-at-age.ts`, `client/builder/ages.ts`.
- `client/view/follow-camera.ts` `fit({long, high, reach})`, called from `client/walk.ts` only on `welcome`.
- `server/saves.ts`: `UPGRADES` migrations. Player column is always `player` (deletion depends on it).
- No nest, egg, generation or family tree code exists.

On `origin/creature-ages` (its `HANDOFF.md`): `server/growing-up.ts` (share 0 to 1, table `growth`), `shared/movement/growing.ts`
(a new size holds from a future step), 1% size steps, moving clear of trunks. Screen work, browser tests and review are not done.
The branch is 186 commits behind `main`. Merge `main` first and check the migration order.

## 3. The work

### 3.1 Hatching and growing up

**What others do.**
- In The Sims 4 (normal setting) infant to teen takes 47 days, against 42 adult and 14 elder ([table](https://simscommunity.info/2025/08/26/the-sims-4-life-stages-lifespans/)). Terrain's 10 minutes of 45 is a much shorter childhood (inference). Settled, and fine for a child waiting to play.
- Nintendogs' dogs stay puppies and cannot age or die ([Wikipedia](https://en.wikipedia.org/wiki/Nintendogs)).
- Niche has four stages from infant to adult, with no elder stage ([fan wiki](https://niche.fandom.com/wiki/Nicheling), seen only in search).
- I found nothing reliable on how Spore paces a creature's childhood.
- Changing size in a predicted world: keep size in the state that replay reads, and run the same step on both sides ([Colyseus](https://docs.colyseus.io/netcode/client-prediction)). The branch does this.

**What fits.** The branch's rule (size from a future step) is right. Keep it. The rest is on the screen:
- **Body shape.** `atAge` makes a new design. `own-creature.ts` then makes a new `Moving` and settles its stance (up to a quarter second, per its comment). 1% steps mean a new body about every 9 seconds (inference). Build 5 or 6 shapes over childhood and scale uniformly between them. Carry the gait across a swap. `atAge` sizes are not whole numbers, so check nothing passes the aged body through `loadDesign`.
- **Camera.** `fit` already scales with the body. Call it when the drawn size changes. `Distance.resized` jumps at once, so ease it. By the formula, a baby of a 2 m long, 1 m high adult gets 3.15 m against 4.9 m, so it looks about half as big on screen. That reads as small. Try it by eye in high grass. Keep the user's rule: plants never move the camera.
- **Time.** Count only while playing. Save `played` seconds and `lived` share, not only the growth share: elders need both.
- **Idle.** `server/sockets.ts` ticks `living` for every connected player, and I found no idle check. A tab left open would age, starve and later kill a creature. Pause age and needs after about 60 seconds without input, and when the page is hidden. The server decides from steps received.

**Pull requests.**
1. The branch: server age, size, saving (already written).
2. Rule: a connected but idle player does not age or get hungry.
3. Screen: baby body in the valley, shape swaps, camera.
4. Screen: the egg (skippable, calm for reduced motion, creature colors) and the two once-only signs.
5. Dev command: a childhood in 2 minutes. Not in the built game.

**Test.** The brief's list is good. Add: grow while walking past a trunk with 200 ms delay; switch apps mid-hatch; idle for 10 minutes; an old save opens grown.
**Main risk.** Visible popping or a hitch at each growth step on the Pixel 6. Find out early with the dev command and the first creature, and film it.

### 3.2 Health, wounds, licking, weakness

**What exists.** Numbers in the tuning file: heal 6 min (3 tended), infection starts above hurt 0.25 and turns bad in 3 min, licking cleans in 0.5 min. Wounds slow by at most 30%, infection by 20%. They never stop or kill. Good.

**What fits.**
- **Marks.** A creature already has 8 vertex attributes: position, normal and the six in `dress.ts` `NUMBERS`. WebGPU's default `maxVertexBuffers` is 8 ([MDN](https://developer.mozilla.org/en-US/docs/Web/API/GPUSupportedLimits)). Do not add a ninth. Simplest: `dressOf` recolors the corners near the wound into `color`/`accent` (ruffled, then dull green). Add the wound to the values that trigger a redress. No new draw call, no shader change. Check the mark shows over patterns; if not, widen `color` to four numbers.
- **Readable at 7.** One mark, one picture button ("lick"), a tongue animation, the mark shrinking. Never a number or a countdown in the simple view. Color is not the only signal: ruffled shape, a small leaf or swirl icon, a slower walk (`droops` already exists).
- **Never frighten.** No blood, no pain sounds, no flashing, no red screen. Infection is "itchy and tired". PEGI 7 allows very mild, non-detailed violence and marks frightening pictures or sounds as "Fear" ([PEGI](https://www.pegi.info/what-do-the-labels-mean)). ESRB "Everyone" allows minor peril ([ESRB](https://www.esrb.org/ratings-guide/)).
- **Weakness.** Same language as hunger: slower, head low, duller coat, one gentle prompt. Babies are never infected (suggestion).
- **Licking** must be possible for every body. Where it cannot reach (legless, short neck), show moss at once.

**Pull requests.** (1) Server holds and saves a wound; a dev command injures. (2) Mark drawn, seen by friends. (3) Lick and healing moss. (4) Infection look and prompt. Real sources of wounds come with predators (B4). Do not add others without the user.
**Test.** Hurt, lick, healed; hurt, leave, infected, lick, clean; quit while hurt and return; unreachable spot on a legless body uses moss.
**Main risk.** The mark is invisible from the behind-and-above camera. Film it on the first creature and two skins before building licking.

### 3.3 A gentle death

**What research says.**
- Most children understand death's main parts between about 5 and 7 ([review](https://pubmed.ncbi.nlm.nih.gov/6510050/), search summary only). One study found all four parts well acquired from 8 to 9 ([study](https://pmc.ncbi.nlm.nih.gov/articles/PMC7916254/)). Some players will be younger than that.
- School-age children need simple, honest words, death shown as natural, and room to ask again ([AAP](https://www.healthychildren.org/English/healthy-living/emotional-wellness/Building-Resilience/Pages/How-Children-Understand-Death-What-You-Should-Say.aspx)). The same page warns that "gone to sleep" can make young children afraid to sleep.
- Children grieved Tamagotchi deaths intensely. English versions showed an angel, Japanese ones a ghost and headstone ([Wikipedia](https://en.wikipedia.org/wiki/Tamagotchi)).
- In Spiritfarer each departing friend leaves a flower to remember them by ([Wikipedia](https://en.wikipedia.org/wiki/Spiritfarer)).
- I found no controlled study of in-game death and children.

**What fits (inference).** The settled light-to-nest plan is close to these. Add:
- **Never sudden in old age.** Elder signs (pale face, slower) show for the last fifth of life. One gentle prompt says home is a good place to be.
- **A safe moment.** Old age ends only when not hunted, not swimming and not mid-action.
- **Not like sleep.** The pose and place must differ from resting at the nest, which the design promises is always safe. Never say "sleeping".
- **Stays with it, then moves on.** A few calm seconds, skippable. No body left behind, no headstone.
- **Says what was kept** in pictures: skills, parts, discoveries, the portrait in the family tree. The egg is already glowing.
- **No pressure.** The egg can wait. Closing the game is fine. No "come back or else" text.

**Pull requests.** (1) Server: life ends once, atomically (generation record plus new egg in one transaction). (2) Fade and light. (3) The "kept" screen.
**Test.** Old age; neglect; death then close the browser at each moment; server restart during the fade; a friend watching; a baby can never die.
**Main risk.** A child is upset. Cheapest check: the user shows the film to one or two children with an adult, before it ships.

### 3.4 Nest, redesign, family tree, carry-over

**Settled.** Skills carry over in full. Parts, designs, discoveries are kept. Heavily used skills become Instincts. The growth budget widens with discoveries, not time.

**Others.** Rogue Legacy passes purchases to heirs so that death still feels like progress ([designer interview](https://nintendo.com/whatsnew/indie-world-interview-rogue-legacy-2-game-designer-teddy-lee-talks-about-the-newly-available-heir), search summary only). Niche's draw is breeding inherited genes ([Wikipedia](https://en.wikipedia.org/wiki/Niche_(video_game))). Terrain must not copy that: young arrive by light and the player redesigns.

**What fits.**
- **Nest:** one fixed spot per player and terrain, on free dry ground, where the egg always is. Twelve players need twelve spots. It should not block others.
- **Redesign:** the normal builder, loaded with the last design. "Same again" is one press. Today shaping keeps age (branch rule); the egg's redesign must reset it.
- **Family tree:** a table keyed by `player` and generation: design JSON, name, lifetime, up to 3 best moments as picture codes ("first swim"). No stored images: render portraits on the device. Include it in account deletion and save-format migration.
- **Carry-over:** nothing more than the design says. Instincts should speed learning only, never add strength, so generation 10 is not the one best creature.
- **Old saves:** an existing creature becomes generation 1.

**Pull requests.** (1) Nest spot and marker. (2) Generation record saved. (3) Egg to builder to hatch. (4) Tree view at the nest.
**Test.** Three generations in a row; change every part between two; an old design no longer within budget still shows in the tree; delete a player with ten generations.
**Main risk.** `J3` skills do not exist yet, so "carried over" may feel empty. Show parts and discoveries, and save the skill slot now.

### 3.5 Balancing a life of about 45 minutes

**Problem found.** `life.ts` and `care.ts` call `needsOf` directly. The server first slows the drain (`lastsLonger`, `leastMinutes`). So the simulator does not measure the game. Move that step into `shared/biology` and use it in both, in one change that keeps server behavior. Expect balance tests to shift; change tuning, not tests.

**Others.** A game team rebuilt The Sims Mobile's core rules outside the client and simulated thousands of plays to find imbalances ([paper](https://arxiv.org/abs/1811.06962)). Terrain's shared rules already allow this. Hunger and thirst are often tuned so badly that players are glad when they are absent ([PC Gamer](https://www.pcgamer.com/how-survival-games-get-hunger-and-thirst-wrong-and-how-to-fix-it)); one studio dropped them as a chore ([Citadel](https://www.pcgamer.com/why-citadel-forged-with-fire-has-no-hunger-and-thirst-systemand-why-it-someday-might), search summary only). I found no measured "right" interval.

**Errands, from the tuning numbers (my arithmetic).** A drink lasts at least 6.5 min, so a child who drinks at the warning drinks about every 5 min. A meal lasts at least 10 min standing, about 5 if always moving. Worst case is roughly 9 drinks and 8 to 12 meals in 45 minutes. A fruit may not fill a stomach, so count presses, not meals.

**What fits.**
- Extend the simulator: hatch to end, growth, `conditionOf`, `livedAfter`, wounds and licking, travel to real food places.
- Use a few real players: attentive, ordinary (acts on the warning), forgetful, idle. A handful of bodies a child would make. The existing 1,000-body lifespan test stays as it is.
- Report per life: length, stops to drink and eat, longest stretch of free play, time weak, cause of end.
- Targets to try (suggestion): under 25% of time on needs (the plan's own guess) and at least 4 minutes free between stops.

**Pull requests.** (1) One shared "needs as played" function. (2) Whole-life simulator and report. (3) Tune the numbers.
**Test.** Ordinary 41 to 49 min, excellent about 60, neglected about 30 (already in the tests), now with the game's real needs.
**Main risk.** The numbers look right and still feel like errands. Cheapest check: the dev server, one 45-minute play by the user, counting stops.

## 4. Decisions for the user

1. **When old age comes, may it wait for a calm moment?** Recommend yes: safe on land, not mid-action, with a short limit of a few minutes. No button asking a child to end a life.
2. **What words are on screen?** Recommend few and plain, such as "A long, good life" with the egg. Never "sleeping". Let the adult know that "died" is the word to use if a child asks.
3. **After generations exist, may a child still reshape a living creature at any time?** Recommend yes, keeping its age. Nothing is taken away.
4. **Should an idle player's creature pause?** Recommend yes, after about a minute. It reads "time passes only while playing" strictly.
5. **Show one or two children the death film before release?** Recommend yes, with an adult beside them. This is child safety.

## 5. Sources

- [Speece and Brent review](https://pubmed.ncbi.nlm.nih.gov/6510050/): death concept by 5 to 7. Search summary only (page was blocked).
- [Death concept study](https://pmc.ncbi.nlm.nih.gov/articles/PMC7916254/): components acquired by 8 to 9; some small groups. Opened.
- [AAP, HealthyChildren](https://www.healthychildren.org/English/healthy-living/emotional-wellness/Building-Resilience/Pages/How-Children-Understand-Death-What-You-Should-Say.aspx): honest words; "sleep" warning. Opened.
- [PEGI labels](https://www.pegi.info/what-do-the-labels-mean): PEGI 7 and Fear. Opened.
- [ESRB guide](https://www.esrb.org/ratings-guide/): Everyone and Everyone 10+. Opened.
- [Tamagotchi](https://en.wikipedia.org/wiki/Tamagotchi): deaths, depictions, grief. Opened (most of page).
- [Nintendogs](https://en.wikipedia.org/wiki/Nintendogs): never age or die. Opened.
- [Spiritfarer](https://en.wikipedia.org/wiki/Spiritfarer): keepsake flower. Opened.
- [Sims 4 life stages](https://simscommunity.info/2025/08/26/the-sims-4-life-stages-lifespans/): stage lengths. Opened.
- [Niche, Wikipedia](https://en.wikipedia.org/wiki/Niche_(video_game)): death and inherited genes. Opened.
- [Niche wiki](https://niche.fandom.com/wiki/Nicheling): life stages. Search result only.
- [Rogue Legacy 2 interview](https://nintendo.com/whatsnew/indie-world-interview-rogue-legacy-2-game-designer-teddy-lee-talks-about-the-newly-available-heir): inheritance keeps progress. Search result only.
- [Colyseus prediction](https://docs.colyseus.io/netcode/client-prediction): size in replayed state. Opened.
- [MDN GPU limits](https://developer.mozilla.org/en-US/docs/Web/API/GPUSupportedLimits): 8 vertex buffers by default. Opened.
- [Exploring Gameplay With AI Agents](https://arxiv.org/abs/1811.06962): simulation balancing. Opened (abstract).
- [PC Gamer on hunger and thirst](https://www.pcgamer.com/how-survival-games-get-hunger-and-thirst-wrong-and-how-to-fix-it): poor tuning is common. Opened (partly).
- [PC Gamer on Citadel](https://www.pcgamer.com/why-citadel-forged-with-fire-has-no-hunger-and-thirst-systemand-why-it-someday-might): dropped as a chore. Search result only.
