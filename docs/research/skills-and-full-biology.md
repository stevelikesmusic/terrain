# Skills (J3), and what comes after 1A

For the agent who builds J3. Read the [design](../superpowers/specs/2026-12-28-terrain-stage-1-design.md) (sections 2, 5, 6, 7, 8, 9) and the [1A plan](../superpowers/plans/2026-12-28-stage-1a-plan.md) first. Parts marked "(inference)" are this file's own view, not a source's claim.

## 1. In short

- **Skills:** data in a new `shared/skills/`: skills, tags, conditions, combinations. The server counts practice. Only new or useful deeds count, so repeating one spot earns little.
- **Buttons:** keep the one context button (eat, drink, climb, dig, dive). Add four fixed ones: Jump, Hide, Call, Swipe (hold to brace).
- **Height first:** `Place` is only `x, z, heading`. Jump, climb and dive need one shared, server-decided height state. Build it once.
- **Hard ones, in order:** jump, hide, dig (no ground deforming), climb (a trunk, then one branch).
- **Valleys:** one ground, three sets of rules (climate, night, food, animals, start place).
- **1B:** names stay with the name builder unless Jev's zero data retention is obtained. Flight needs a wing part and height. **Stage 2:** ids only, never free text between players.

## 2. What is there now

- `shared/biology/body.ts` `bodyTraits()` already gives `climbSpeed`, `digSpeed`, `jumpHeight`, `diveSeconds`, `callReach`, `stepReach`, `braceKg`, `strikeKg`, `footing`, `reach`.
- `shared/biology/senses.ts` `sensesOf()` (sight, night sight, hearing, scent). `learning.ts` `learningRate()` (brain and youth).
- `shared/movement/walk.ts` `walk()`: the one movement rule that server and device both run. `slowed.ts` and `among-players.ts` show how extra movement state is predicted.
- `shared/protocol/messages.ts`: `Step`, `eat` and `drink` wishes, `Doing` (what others see), `readDeviceMessage()` (rejects anything unknown).
- `server/world.ts` `World` decides places. `server/needs/living.ts` `Living` is the pattern for per-creature state. `server/saves.ts` `UPGRADES` is append-only.
- `server/erase.ts` deletes a child's rows from every table with a `player` column.
- `server/animals/`: `players.ts` already tracks each player's `speed` and `stillFor`. `watch.ts` and `flee.ts` decide what animals notice. Grazers only, no predators.
- `shared/world/`: `valley.ts` `theValley()` (one static map, `valley.json`), `trunks.ts`, `boughs.ts` (a low branch on about 70% of trees, 1.2 to 1.7 m up, 1.5 m out), `climate.ts`, `plants.ts`.
- `client/input/controls.ts` (keys, stick, look), `client/needs/act-button.ts` (context button, key E, 4rem tall).
- `shared/design/format.ts`: no wing part. A version 2 (colour and covering per part) is planned in `docs/next/builder.md`.
- Not in this checkout: diving, health and age in the running game, predators, a creature name. Check `main` before starting.
- J3 comes after J2. `hunt`, `swipe` and `brace` need predators and health (B4, J2).

## 3. Skills and nine combinations

**What others do.** Unreal's Gameplay Ability System gates an ability with tag lists: it needs all "Activation Required Tags" and none of the "Activation Blocked Tags" ([Epic docs](https://dev.epicgames.com/documentation/unreal-engine/using-gameplay-abilities-in-unreal-engine)). Breath of the Wild's "chemistry engine" is a small rule set for how elements and materials change each other's state ([coverage](https://gamesbeat.com/the-legend-of-zelda-breath-of-the-wild-makes-chemistry-just-as-important-as-physics/), [talk report](https://zeldauniverse.net/2017/03/09/zelda-team-discusses-breath-of-the-wilds-development-and-2d-zelda-prototype-at-gdc/)). Use-based skills invite macroing and repeating trivial deeds. A tracker that slowed popular skills backfired into more macroing ([Raph Koster](https://www.raphkoster.com/?p=592)).

**What fits.** Copy the shape, not the engine (inference):
- A skill is `{ id, practisedBy, needsBody }`. A combination is `{ id, levels, body, when, gives }`, where `body` and `when` are `all` / `none` lists of tags.
- Body tags come from the design and `bodyTraits` (`can-climb`, `has-gills`). Situation tags come from the server (`night`, `cold`, `wet`, `on-tree`, `in-cover`, `soft-ground`).
- `gives` is a short closed list of effects (`quieter`, `warmer`, `sees-further`, `heard-further`). One effect is code once. A new combination is data only.
- Don't build an expression language or an event bus. Nothing asks for one.

**The 21:** run, jump, climb, swim, dive, dig; sight, hearing, scent, night sense; forage, hunt, digest; brace, swipe, hide, warn; stamina, warmth, cooling; call.

**Nine combinations** (proposal; `leader` approves; the first three are the design's examples):

| Name | Needs | Gives | Favours |
|---|---|---|---|
| Burrow | dig + warmth, on soft ground | warm, safe resting hole | claws, small bodies |
| Great warning | call + warn | heard across the valley | big lungs |
| Blend in | hide + colour that matches the ground | animals notice much later | colour and pattern choice |
| Nose digger | scent + dig | smells buried food | snout |
| Tree lookout | climb + sight, on a branch | sees far, marks animals | toes, eyes |
| Pounce | jump + hunt | a longer first strike | legs, low knees |
| Night stalker | night sense + hearing, at night | quiet steps | ears, paws |
| Fishing dive | dive + hunt | catches fish under water | lungs, tail |
| Stand fast | brace + swipe | a braced swipe drives a predator off | weight, many legs |

**Levels without grinding** (inference, from the exploit record above):
- Five levels per skill, shown as five pips with the skill's picture. Each gives a small gain. Body matters more than level.
- The server awards practice from outcomes: new ground covered, a new tree climbed, a predator escaped, food found. Never from button presses or time.
- The same place or target again is worth less, and recovers next game day. Cap each skill per game day.
- Pushing into a wall, idling and swimming in place earn nothing (measure distance moved).
- Multiply by `learningRate()`. Skills never decay. Levels survive death; heavily used ones become Instincts (design section 4).
- All numbers go in a `skills` section of `shared/tuning/tuning.json`.

**Buttons by touch.** Passive skills (senses, digest, stamina, warmth, cooling) need none. Nielsen Norman Group advises targets of at least 2 cm for young children, and reports that precise gestures frustrate them ([NN/g](https://www.nngroup.com/articles/children-ux-physical-development/)). Today's 4rem button is about 1 cm on a Pixel 6 (inference from its screen). Four 2 cm buttons plus the context button crowd a phone held sideways, so see section 7. Fix each button's place, show it only once the body can do it, use a picture plus a word, and map keys 1 to 4 (Space also jumps). Put buttons outside the surface that `Controls` listens to, and test stick plus button together.

**Pull requests**
1. `shared/skills`: the data, tag matching, practice and level rules. Pure functions with tests.
2. Server `Skilled` class beside `Living`, a `skills(player, skill, practice)` table, and `run` and `swim` levelling. A small "my skills" panel.
3. `use` wish message (like `eat`), the four buttons and keys.
4. One pull request per active skill (section 4), then senses, feeding and climate levels.
5. Combinations and a discovery card (`discoveries(player, combination)`).

**Test:** ten minutes of normal play raises a skill; 100 jumps on one spot do not raise it past a small cap; levels survive death, restart and a new body; deleting the account removes both tables' rows; a body without the needed tag can't use a combination; a modified client can't send a level.

**Main risk:** levels feel invisible or like chores. Early check: ship PR 2 with `run` only and watch one real session.

## 4. The hard ones

**Height, shared by jump, climb and dive.** Add one optional movement state, worked out in `shared/movement`, for example `air: { from }` or `on: { tree, part, along }`. The server keeps it, sends it to the owner and in `Doing`, and the device predicts it with the same code. Sharing identical movement code on both sides is the standard way to keep prediction errors small ([Valve](https://developer.valvesoftware.com/wiki/Latency_Compensating_Methods_in_Client/Server_In-game_Protocol_Design_and_Optimization)). Corrections are replayed from the confirmed step ([Roblox](https://create.roblox.com/docs/projects/server-authority)). Without the state in the message, a predicted jump will rubber-band.

### Jump (first)
- **Smallest version:** `Step` gets `jump`. Height is a function of steps since take-off and `jumpHeight`, with no free physics. The same push carries on in the air. Trunks and bodies still block.
- **Why it matters in play:** reaches higher leaves and fruit, and starts a Pounce. No jumping over things yet.
- A legless body has `jumpHeight` 0. Let it rear up, so the button never does nothing.
- **Test:** same landing on server and device with 200 ms delay and lost messages; holding the button doesn't chain jumps in mid-air; 0, 2 and 8 legs.

### Hide and camouflage (second)
- **Others:** detection that builds up beats instant spotting ([article](https://dev.to/whitecubestudios/programming-systemic-stealth-sandbox-ai-architecture-1ehm)). Games often tie concealment to standing still, and players need to be able to read whether it works ([Game Developer](https://gamedeveloper.com/audio/camouflage-and-feedback-in-video-games)).
- **Smallest version:** the server computes one number from stillness (`stillFor`), cover (near a bush, fern or trunk, from `shared/world`), colour match, size and light. It scales each animal's `noticeMetres`. An eye icon closes as the number drops, and the creature crouches and fades a little for its owner. Never invisible.
- Ground colour is chosen on the client today. Move one colour per zone into `shared/world`, so the rule and the picture agree. Version 2 designs move the colour fields; build on whichever is on `main`.
- **Doesn't fit:** sampling rendered pixels. The server has none.
- **Test:** a still, matching creature by a bush is noticed later than a running, bright one; moving ends it; night helps.

### Dig (third)
- **Doesn't fit:** deforming the ground. `walk()`, water and drawing share one height grid, so holes would need saving, syncing and re-meshing (inference). Engines often just hide terrain cells for holes ([Unity](https://docs.unity3d.com/Manual/terrain-PaintHoles.html), search result only).
- **Smallest version:** dig at soft ground with the context button. A mound appears (one instanced mesh, one draw call), dirt puffs, and a grub or root may turn up. Spots refill, saved like `picked` (no player column). Time comes from `digSpeed`.
- **Burrow:** a mound at the nest that the creature settles into, body half sunk, with the warm effect. No tunnels.
- **Test:** insectivore finds food; dug spot stays dug after a restart; no digging in water or rock; nobody gets trapped.

### Climb and branches (last)
- **Others:** procedural wall climbing casts rays for footholds and turns the body to the surface ([example](https://github.com/PhilS94/Unity-Procedural-IK-Wall-Walking-Spider)). Even a dedicated spider game found pure procedural motion hard to give character ([Sumo Digital](https://www.unrealengine.com/tech-blog/sumo-digital-shares-how-it-created-spyder-s-sophisticated-animation-systems)). No measured source on climbing with fully generated bodies was found.
- **What fits:** the server moves a creature along rails, not across surfaces: up a trunk (height), then along one bough (distance out). The push means up, down, out, back. Trunk spots and boughs are already shared and deterministic.
- **First version:** climbable trees only. Trunk to a perch at bough height, body pitched upright, legs stepping on the trunk circle, slow by `climbSpeed`. Then walking out along the bough. Always a way down; letting go or running out of breath slides gently down.
- **Who:** needs `climbSpeed` above a tuned floor, helped by toes, claws and many legs. Legless bodies coil and climb slowly, or can't; say why.
- Canopy walking between trees is later. `canopy` appears in `foodDistance` tuning but is not a map zone.
- **Test:** disconnect or restart while up a tree puts the creature safely down; two creatures don't share a spot; wide, long and 8-legged bodies.
- **Main risk:** generated bodies look broken on a trunk. Cheapest check, before server work: a test page that poses 30 random bodies on one trunk, judged by eye. If many look wrong, ship "scramble up and sit" with a simple transition.

**Call and warn** are cheap: a wish message, a sound and rings, and animals that react within `callReach`. **Swipe and brace** wait for predators; use `reach`, `strikeKg`, `braceKg`. No blood; the predator runs.

## 5. Three valleys

`theValley()` is a single static map used in many places. Three maps would mean reworking it and three sets of ground art. Recommend one ground with three **homes**: tuning overlays plus a start place. New call for `leader` and the user.

| Home | Changes | Who does well |
|---|---|---|
| Sunny Shallows (start at the river) | warm days, fish and water plants plentiful | swimmers, scales, cold blood, piscivores |
| Frosty Heights (start near the ridge) | cold nights, fruit scarce, roots and insects | fur, warm blood, big lungs, diggers |
| Moonlit Woods (start in the forest) | long nights, glowing insects, night animals | night eyes, ears, paws, hiding |

- The client already takes night length from the welcome message. `Living` and `Animals` take tuning, so a home is one tuning object.
- The server holds one world today. Per-player homes need one `World`, `Living`, `Animals` and clock per occupied home.
- B3 (temperature) must be in first, or climate differences do nothing.
- **Test:** simulated lives show each home has food for all six diets and a different best design. No life simulator was found in `shared/biology`; write or restore one first.

## 6. Stage 1B in outline (no approved plan)

Suggested order: elements in food, then venom and immunity, partners and young, names, shells, flight.

- **Venom and elements:** real element names and one true fact each, invented plants, venoms and effects. Pick picture cards, present or absent. No amounts, ratios, steps or real venom names anywhere, including tuning and tests. A person reads every fact and result. Effects: sleepy, sticky, dizzy, stinky, numbing. Refill by time or food; immunity by design or survival.
- **Shells and exoskeletons:** look test first (design). Plates are separate meshes merged into the one material, within Low's 0.25 M triangles and 60 draw calls. They add weight, `braceKg` and toughness, and crack and regrow without harm.
- **Flight:** add wing parts to the design format (new version and migration). Decide flutter, glide or fly from weight per wing area, then heart and lungs. Sink rate depends on weight and wing shape ([swift study](https://cob.silverchair.com/jeb/article-split/214/3/382/33508/Aerodynamics-of-gliding-flight-in-common-swifts), search result only). Start with glide from a perch or ledge, using the height state. Run big bodies through it early.
- **Partners and young:** computer partners only. Impress with a nest, a gift or a dance (boy or girl may). Later, at the nest, magic light brings an egg, pouch glow or baby. Never tie the partner's animation to the arrival: no closeness, hearts or sleeping together. Never use the word the design bans. A family is optional. A test scans all player text; a person checks the animation.

**Typed names.** The design asks for a local blocklist, then [Jev](https://neon.com/guides/jev-content-moderation), then our threshold, with the name builder as fallback. It requires suitable privacy terms. Jev is a hosted decision model that returns probabilities, and results near a threshold can flip between runs (same guide). What TypeSafe's pages say (read today; recheck before use):
- Inputs are used to change model weights only with prior consent ([privacy policy](https://typesafe.ai/legal/privacy-policy)); Jev "is not trained on customer inputs or outputs" ([help](https://help.typesafe.ai/articles/5974925716)).
- "We don't publish a fixed retention period for standard usage" (same page). Zero data retention must be requested ([privacy policy](https://typesafe.ai/legal/privacy-policy)). Whether a hobby account can get it is unconfirmed.
- Customers should not submit personal data of children under 13 unless necessary and permitted ([DPA 2.6(d)](https://typesafe.ai/legal/data-processing)). The customer must be 18 or older ([agreement](https://typesafe.ai/legal/mca)).
- The policy says the services are not directed to children and it does not knowingly collect data from anyone under 18. Telemetry may be used without restriction ([agreement](https://typesafe.ai/legal/mca)). Hosting is mainly in the US.
- Terms via Neon's gateway were not checked. Call TypeSafe directly or check both.

**Fit (inference):** send only the lowercased name after the blocklist and a personal-details check, from the server, with no ids. Store the verdict, so a name is asked once. Get zero data retention in writing before a real child's text goes out.
**Alternatives:** (a) **name builder only:** pick from fixed syllables or words; save the indices, not text; offline and nothing to filter but the combinations, so read them all or test them against the blocklist. Not built yet, and 1A needs it. (b) typed names that wait for the administrator's approval: no third party, strict, slow. (c) another moderation service: OpenAI's is free for API users ([help](https://help.openai.com/en/articles/4936833-is-the-moderation-endpoint-free-to-use), search result only), but use for other content and its terms for children were not confirmed. (d) a local model: not researched.

## 7. Stage 2 in outline (no approved plan)

- **Friends:** the server already takes up to 12 (`mostPlayers`) and sends friends' designs. Stage 2 adds adult-approved friendships and who may open a terrain. Friends away from home need hosting, which is deferred.
- **Set phrases:** send a phrase id, never text. Wave, dance, "hi", "food here", "danger". Rate-limit them. Friends see only what `Doing` and names already allow.
- **Packs:** join and leave freely; shared warnings; sharing food. Shared designs are copies the owner chose.
- **Wild Rules:** a server flag per session; each child sees and agrees before joining; the loser goes to its nest; nothing is lost; no one is forced in. Friends can't harm each other otherwise.
- **8 to 12 players:** the plan budgets 24 creatures (12 players, 12 animals). Measure 12 generated bodies on the Pixel 6 and message size per tick before promising 12.

## Decisions for the user

1. **Touch button size** (taste, scope). Recommend: context and Jump about 1.5 cm, the others about 1.2 cm, then try with a child. 2 cm for all five is unlikely to fit a phone.
2. **Three valleys: three maps or three rule sets** (scope). Recommend rule sets on one map.
3. **A home per player, or one per server** (scope). Recommend per player, built as separate worlds; one per server is the cheaper first step.
4. **Typed names** (child safety, later). Recommend: keep Jev only with zero data retention confirmed and terms read by the adult in charge. Until then, the name builder. Optionally add adult approval.

## Sources

Opened:
- [Epic: Using Gameplay Abilities](https://dev.epicgames.com/documentation/unreal-engine/using-gameplay-abilities-in-unreal-engine): required and blocked tags.
- [Zelda Universe GDC report](https://zeldauniverse.net/2017/03/09/zelda-team-discusses-breath-of-the-wilds-development-and-2d-zelda-prototype-at-gdc/): physics and chemistry engine, little detail.
- [Raph Koster, use-based systems](https://www.raphkoster.com/?p=592) (first part read): exploits and failed fixes.
- [NN/g, children's physical development](https://www.nngroup.com/articles/children-ux-physical-development/): target size and gestures.
- [Game Developer, camouflage and feedback](https://gamedeveloper.com/audio/camouflage-and-feedback-in-video-games): stillness and readability.
- [Neon guide to Jev](https://neon.com/guides/jev-content-moderation): how it answers, variation between runs.
- [TypeSafe privacy policy](https://typesafe.ai/legal/privacy-policy), [customer agreement](https://typesafe.ai/legal/mca), [data processing addendum](https://typesafe.ai/legal/data-processing), [help on data use](https://help.typesafe.ai/articles/5974925716), [acceptable use](https://typesafe.ai/legal/acceptable-use-policy) (bars age-inappropriate content aimed at minors): the privacy facts above.

Search result only:
- [GamesBeat on the chemistry engine](https://gamesbeat.com/the-legend-of-zelda-breath-of-the-wild-makes-chemistry-just-as-important-as-physics/) (refused the fetch): state rules.
- [Valve latency compensation](https://developer.valvesoftware.com/wiki/Latency_Compensating_Methods_in_Client/Server_In-game_Protocol_Design_and_Optimization): shared movement code.
- [Roblox server authority](https://create.roblox.com/docs/projects/server-authority): rollback and replay.
- [Stealth AI architecture post](https://dev.to/whitecubestudios/programming-systemic-stealth-sandbox-ai-architecture-1ehm): gradual detection.
- [Unity terrain holes](https://docs.unity3d.com/Manual/terrain-PaintHoles.html): holes as hidden cells.
- [Procedural wall-walking spider](https://github.com/PhilS94/Unity-Procedural-IK-Wall-Walking-Spider): ray-cast climbing.
- [Sumo Digital on Spyder](https://www.unrealengine.com/tech-blog/sumo-digital-shares-how-it-created-spyder-s-sophisticated-animation-systems): limits of pure procedural motion.
- [Swift gliding study](https://cob.silverchair.com/jeb/article-split/214/3/382/33508/Aerodynamics-of-gliding-flight-in-common-swifts): sink speed, weight and shape.
- [OpenAI moderation help](https://help.openai.com/en/articles/4936833-is-the-moderation-endpoint-free-to-use): free for API users.
