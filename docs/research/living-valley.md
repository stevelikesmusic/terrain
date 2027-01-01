# A valley that lives: food, weather, land, animals, fairness

For plan pieces B3 and B4. "Source" means a claim from outside, with its link. "Mine" means my own inference or proposal.

## 1. In short

- **Food:** every food is one `Foods` source in a list. Add small catchable animals (insects, fish, small prey) as regional stock, not as simulated individuals.
- **Balance:** tuning one number does not fix it. In a scratch run, two new rules plus two numbers did (section 3.1). Put them in the biology rules and test them there.
- **Weather:** one pure function in `shared/world` of the server's clock gives clouds, rain and temperature, so server and devices agree with no extra messages. Then apply it in the game, which today uses one mild temperature.
- **Land:** about 6 regions, three numbers each (plants, grazers, hunters), logistic regrowth with a protected floor. A toy version was stable and always recovered.
- **Animals:** server simulates only the 12 or so big ones. Fish and insects are drawn on the device, instanced, animated in the vertex shader, with no compute shaders.
- **Predators:** fixed sequence: seen, warn (long), one short rush, at most a scratch, leave. Driven off means run.

## 2. What is there now (paths checked)

- `shared/biology/needs.ts`: `needsOf(design, traits, weather, tuning)`. Foods are `plants|meat|insects|litter|fish`. The omnivore digests all five at `food.omnivoreShare` (0.6). Cold blood uses 1/`needs.warmBurn` (2.5) of the energy and only loses pace when cold.
- `shared/biology/reserves.ts`: eating, digestion, weakening. Babies never die (`isProtected`).
- `server/needs/foods.ts`: `Foods { find, take, seen }` and `choose()`. `fruit-plants.ts`, `browse.ts`, `larder.ts`: fruit, grass and leaves, taken bite by bite and regrowing by the clock. `living.ts` runs everyone's eating and drinking.
- `server/needs/hunger.ts` and `thirst.ts`: always 18 degrees, dry, no sun. They ignore `needs.pace`, so cold does nothing in the game yet. They also slow burning (`lastsLonger`, `leastMinutes`).
- `shared/world/browse.ts`: tree, sapling, shrub, fern, grass, known by number. `food-plants.ts` with `valley.json`: 3 fruit plants. No fungi, litter, insects, fish or meat yet.
- `shared/world/climate.ts`: `airTemperature(sky, altitude, tuning)`. Used by the simulator, not by the game.
- `client/world/sky-view.ts`: 14 puff clouds drifting by server time. No rain.
- `server/app.ts`: the sky counts from server start. I found no saved clock that stops when nobody plays, which the design asks for.
- `server/animals/`: `herd.ts` runs a list of activities (`flee, stepAside, watch, visit, graze, wander, rest`). `kinds.ts` has 3 grazers, 12 animals. `going.ts`, `footing.ts`, `way-out.ts` move them. No hunger, night behavior or predators.
- `client/creature/bodies.ts`, `crowd.ts`, `fineness.ts`: animals use the player body system, with detail capped by nearness.
- `scripts/testing/lives/`: life simulator with guessed zones, and `balance.test.ts`. It uses the biology rules without the game's slowing.

## 3. The work

### 3.1 Food for six diets, and balance

**Measured here** (a scratch copy of the life simulator, 45-minute lives, two example bodies, both bloods, the five guessed zones; "searching" is the share of life spent finding food and water; "beats" means less searching than the omnivore and under one third):

| Case | Specialists that beat the omnivore somewhere | Places warm blood beats cold |
|---|---|---|
| Today | piscivore only | none |
| `omnivoreShare` 0.2 | all five | none |
| `coldPaceLoss` 0.1, `heat.slowest` 0.15 | insectivore, piscivore | 7 |
| share 0.4, cold 0.1/0.15, specialist trips × 0.6 | all but carnivore | 6 |
| share 0.4, cold 0.1/0.15, specialist trips × 0.4 | all five | 7 |

"Specialist trips × 0.4" means a specialist reaches its own food in 40% of the distance (it notices it sooner). This is a new rule that I tried only in the scratch copy. I did not run the other balance tests against these numbers, and the zones are guesses, so treat it as a direction.

- **What others do:** I found no published diet-balance method. Source (forum opinion): [specialists should win in their own situation, not overall](https://www.enworld.org/goto/post?id=8393327). Real animals digest meat far better than plants ([source](https://www.wikipedia.org/wiki/Trophic_mode)). The game's `meat` 2.2 already says so.
- **Real warm against cold** is a much bigger gap than the game's 2.5 times. One review gives [about 40 times for one bird and lizard of like mass](https://cambridge.org/core/services/aop-cambridge-core/content/view/B4BD548A0947E7776036483419D860E9/S0029665197000682a.pdf/factors-influencing-the-daily-energy-expenditure-of-small-mammals.pdf). That is one pair, not a general ratio. Do not copy nature. Make the cost of cold blood visible instead: slow at night and dawn, quick after basking.
- **Fits (mine):** (a) specialists find their own food sooner: a "nose" distance in the needs rules, shown in game as a sniff hint pointing to their food. (b) Cold blood slows more, and digests slower when below comfort. The player sees both.
- **Doesn't fit:** foods that only poison the omnivore (odd and unfair), and a lower omnivore share alone (the starter creatures are omnivores and would feel weak).
- **Trap (mine):** `hunger.ts` caps burning at `mostEnergy / leastMinutes`. Small bodies hit that cap, which can erase the warm against cold gap. Move the slowing into one shared function and run the balance tests through it.

**The living things (mine, invented names).** 12 plants: lanternpod, rubyberry, skyplum, grass, fern, shrub, sapling, tree (all exist), plus reedflute (water's edge), drifttress (under water), frostbun (ridge), moonbell (opens at night, pollinated). Mendmoss for wounds is healing moss, not food. Then:

| Diet | Eats | How it is stored |
|---|---|---|
| Herbivore | the plants | existing sources |
| Detritivore | leaf litter patches, fungi on logs, fallen fruit under fruit plants | new `litter` sources |
| Insectivore | grub logs, glow-midge clouds (night) | regional stock |
| Piscivore | 2 fish kinds | regional stock |
| Carnivore | small darting prey, plus what a predator leaves (shown as a glow, no body) | regional stock |
| Omnivore | all of the above | |

A catch is press, short chase or snap, fade into light. Keep fallen fruit as `litter`, so no food gets two types.

**Pull requests:** (1) balance rules in `shared/biology` with the two plan tests (each specialist wins somewhere; warm wins somewhere cold), failing first. (2) Litter and fungi. (3) The 4 new plants. (4) Insects. (5) Fish. (6) Small prey. (7) Queasy face and slowness for wrong food.
**Test:** a child with each of the six diets finds a meal within a minute of the nest; 12 players eat from one patch; a restart keeps what was eaten.
**Risk:** simulator numbers don't match the real valley. Cheapest check: replace `foodDistance` guesses with distances measured from the real plant lists, in a script.

### 3.2 Temperature, basking, rain

- **Fits (mine):** `shared/world/weather.ts`: `weatherAt(x, z, seconds)` returns temperature, sunshine, wetness. Zone altitude from the valley height. Shade under tree crowns cuts sunshine. Move the cloud positions out of `sky-view.ts` into it, and mark some cloud groups as rain clouds by a seeded number. It rains only under such a cloud, so "rain only from rain clouds" is true by construction and testable.
- With today's numbers a cold-blooded creature with scales is about 8 degrees too cold at 14, and comfortable at dawn with full sun (+9). That is the basking loop already.
- **Basking:** standing still in sun on open ground or a flat rock. The creature flattens and a warmth icon fills. No button needed.
- Wetness rises in rain or water and dries over about a minute. It already cuts fur warmth.
- **Drawing:** one instanced mesh of streaks around the camera, moved in the vertex shader; darker cloud base; rings on water near you. Low: a third of the streaks. It is one draw call.
- **Doesn't fit:** a wind or fluid weather simulation (nobody would notice), or GPU compute particles (see 3.4).
- **Pull requests:** (1) saved clock that stops when empty. (2) `weather.ts` and the cloud move. (3) Temperature slows pace in game, with a warm or cold icon. (4) Basking. (5) Rain.
- **Test:** cold creature is slow at night and quick after ten seconds of basking; fur overheats at noon by the river; a rainy minute is the same on two devices.
- **Risk:** constant temperature nagging. Check early with the simulator: minutes per day each example body is uncomfortable, then one user try-out.

### 3.3 Land that thins and recovers

- **What others did:** Source: Ultima Online's ecology [was costly in searches and pathfinding, a closed resource bank could stall spawning, and player hoarding broke it](https://www.raphkoster.com/?p=519). Predator-prey models can swing harder as food grows ([paradox of enrichment](https://en.wikipedia.org/wiki/Paradox_of_enrichment)); hiding places for prey are one listed cure.
- **Fits (mine):** an open system with floors, one step per game minute, per region, all values shares 0 to 1:

```
plants  += r*soil*P*(1-P) + 0.01*(1-P) - 0.12*G*max(0, P-0.15) - eatenByPlayers
grazers += 0.08*(min(1, P/0.6) - G) - 0.05*H*max(0, G-0.2)
hunters += 0.03*(min(1, G/0.6) - H)
floors: P>=0.15, G>=0.2, H>=0.2
```

- **Checked with a toy script** (r 0.25, soil 1): 500 random starts all ended within 0.03 of the same rest point (plants 0.75, grazers 0.69, hunters 1.0) in 120 minutes. Taking 8% of a region's plants a minute for 30 minutes drove plants and grazers to the floor; 90% of plants were back in about 11 minutes. 2% a minute made only a small dent. These numbers are a starting guess.
- What players see: fewer grass blades and fruit, duller color, fewer midges, grazers moving off, predators ranging nearer. Seen before any number.
- Restoring: spread seeds (adds to P), leave it alone, protect the pollinator (moonbell regrows faster).
- **Doesn't fit:** simulating each plant or animal population one by one; prey-hunter equations without floors.
- **Pull requests:** (1) pure `shared/world/regions.ts` with tests. (2) Bites feed it, saved. (3) Looks. (4) Grazers move off and predators roam. (5) Seeds.
- **Test:** 12 players overeat one meadow, see it pale, leave, see it return; after any starting state every value returns to rest; nothing goes below its floor.
- **Risk:** changes too slow or too small to notice in a 45-minute life. Run the model against the bites 1 and 12 players can really take before drawing anything.

### 3.4 The animals

- **Roster (mine):** 4 grazers (3 exist, add a night grazer), 2 predators (a slow ambusher in ferns, a dusk runner on the slope), 2 fish (a school, a lone big one), 3 insects (pollinator that visits moonbell and fruit plants, glow-midges, grubs).
- **Server:** keep activities as a list; add `drink`, `sleep`, `stalk`, `warn`, `rush`, `retreat`. Day and night is just each activity's `appeal`. 12 bodies at 30 Hz already run. If needed, step herds far from every player less often; this is the usual [simulation level of detail](https://opus.bibliothek.uni-augsburg.de/opus4/files/46021/46021.pdf). Do not add it before a measurement asks.
- **Fish and insects:** not on the wire. Their place is a function of time, a seed and the region's stock, computed on each device with simple schooling (a shared moving center plus an offset per fish, and a push away from nearby creatures). A catch is decided by the server against the stock, so exact positions don't matter. Devices may differ slightly; that is fine.
- **Drawing:** one `InstancedMesh` per kind (5 kinds, 5 draws), perhaps 40 to 150 triangles each, 30 to 60 fish and 20 to 40 insects on Low. Tail wave in the vertex shader with a per-instance phase, as in Godot's [thousands of fish tutorial](https://docs.godotengine.org/en/stable/tutorials/performance/vertex_animation/animating_thousands_of_fish.html) (no benchmark given there). In Three.js write it as TSL `positionNode`, as `grass-view.ts` and `distance-view.ts` already do.
- **Avoid compute flocking:** on the WebGL2 fallback, which the Pixel 6 uses, a flocking case [broke and needed `setPBO(true)`](https://discourse.threejs.org/t/attributearray-element-x-always-returns-current-element/83522), and [some compute features don't exist there](https://discourse.threejs.org/t/tsl-and-webgl2-vs-webgpu/87974).
- **Triangles and draws:** 12 animals at up to 2 draws plus shadow is a large part of 60. Far ones at 1 draw and no shadow. Measure on the phone.
- **Pull requests:** (1) sleep and drink. (2) Fourth grazer. (3) Fish school to watch. (4) Insects and pollinator. (5) Predator that only watches and warns. (6) Rush, scratch, drive-off (needs health in game).
- **Test:** walk a full day and see who sleeps and wakes; two players see the same grazers; phone frame rate at the river with the meadow in view.
- **Risk:** phone frame rate. Cheapest check: a throwaway page with 60 fish, 40 insects and rain over the valley on the Pixel 6, first.

### 3.5 Tension without fear, ages 7 to 13

- **Source:** what frightens children includes [threatening looks, characters they identify with being helpless, danger in safe places, danger music, and injury and death](https://mediasmarts.ca/sites/default/files/pdfs/tipsheet/TipSheet_Dealing_With_Fear_Media.pdf). Ages 6 to 8 also fear what they can see coming; 9 to 12 fear real harm more. The same sheet says control and safety help turn fear into thrill, and humor helps.
- **Source:** telegraphs use [wind-up animation with layered sound and effects](https://gamedeveloper.com/design/enemy-attacks-and-telegraphing). No cue should [depend on color alone](https://devdocs.xbox.com/gaming/accessibility/xbox-accessibility-guidelines/103), or on sound alone ([Unity](https://unity.com/blog/video-game-accessibility-basics)). Younger children react more slowly; in one study mean simple reaction was [0.55 to 0.67 s at ages 10 to 12](https://pmc.ncbi.nlm.nih.gov/articles/PMC6803537).
- **Rules to build and test (mine):**
  1. A warning lasts at least 3 s: stop, crouch, tail, a sound, an arrow at the screen edge.
  2. No rush without a warning. Stepping away during the warning always works.
  3. A rush is short and gives up. A slow or odd body can still warn, brace or hide.
  4. One predator per player at a time, then a long pause.
  5. Nest and babies are never approached. Nests are always safe, day and night.
  6. Predators have round, readable faces. No roar, no jump-out, no chase music, no camera shake.
  7. A successful defense is a little funny: the predator yelps and trots off.
- **Pull requests:** these rules are server tests on `warn` and `rush` before any art.
- **Test:** real cases: a child standing eating, a slow legless body, two friends together, night, arriving back after a dropped connection.
- **Risk:** too scary or too dull. The user, and a child if possible, judge the watch-and-warn predator before rushes exist.

## 4. Decisions for the user

1. **What can a predator do?** Recommend: one scratch (heals by care); it never takes the last of a creature's health. Hunger, thirst and age stay the ways a life ends in 1A.
2. **A "gentle valley" setting per child, set by the administrator** (predators watch and warn, never rush). Recommend: yes. It is small.
3. **May specialists sense their own food from further off** (the new rule in 3.1)? Recommend: yes. It is visible biology, and the omnivore stays a good start.

## 5. Sources

Opened:
- https://www.raphkoster.com/?p=519 : why Ultima Online's ecology was cut back (first 100k characters read).
- https://en.wikipedia.org/wiki/Paradox_of_enrichment : instability and refuges.
- https://docs.godotengine.org/en/stable/tutorials/performance/vertex_animation/animating_thousands_of_fish.html : vertex-shader fish.
- https://discourse.threejs.org/t/attributearray-element-x-always-returns-current-element/83522 : flocking fault on WebGL2.
- https://discourse.threejs.org/t/tsl-and-webgl2-vs-webgpu/87974 : compute limits on WebGL2.
- https://mediasmarts.ca/sites/default/files/pdfs/tipsheet/TipSheet_Dealing_With_Fear_Media.pdf : children's fears by age.
- https://pmc.ncbi.nlm.nih.gov/articles/PMC6803537 : reaction times, ages 10 to 12.
- https://gamedeveloper.com/design/enemy-attacks-and-telegraphing : telegraphs (no timing numbers).

Search result only:
- https://cambridge.org/core/services/aop-cambridge-core/content/view/B4BD548A0947E7776036483419D860E9/S0029665197000682a.pdf/factors-influencing-the-daily-energy-expenditure-of-small-mammals.pdf : bird against lizard energy use.
- https://www.wikipedia.org/wiki/Trophic_mode : assimilation of meat against plants.
- https://www.enworld.org/goto/post?id=8393327 : generalist against specialist opinion.
- https://opus.bibliothek.uni-augsburg.de/opus4/files/46021/46021.pdf : simulation level of detail.
- https://devdocs.xbox.com/gaming/accessibility/xbox-accessibility-guidelines/103 : color not the only cue.
- https://unity.com/blog/video-game-accessibility-basics : sound not the only cue.

Not confirmed: a general warm against cold energy ratio; how long a game warning should be for children (the 3 s is my choice); Three.js instancing speed on the Pixel 6.
