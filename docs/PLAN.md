# Terrain: the whole plan in one place

Written January 1, 2027, for an agent who picks up this project with no earlier context. Start here. It holds what the game is, the rules, what
is built, what is left and in what order, with the research for each piece. The code it describes is `main` at `ac01dde`.

**The earlier team is paused.** It was four sessions: `leader`, `builder`, `builder-2` and `reviewer`. All work of theirs is merged or listed in
[section 9](#9-branches-pictures-and-older-documents), and no pull request is open. Where an older document names one of them, read it as "whoever does this now".

**How sure is each statement?** "Decided" means by the user. "Call" means the earlier `leader` chose it, and the user can change it. "Research" means a
subagent read sources and our code but ran nothing in the game, unless it says so: check it before you build on it. "Checked" means the code was read again for this document.

1. [The game](#1-the-game)
2. [Rules](#2-rules)
3. [What a player can do today](#3-what-a-player-can-do-today)
4. [How the code is laid out](#4-how-the-code-is-laid-out)
5. [What is left, in order](#5-what-is-left-in-order)
6. [Each piece](#6-each-piece)
7. [Faults and checks still owed](#7-faults-and-checks-still-owed)
8. [Questions for the user](#8-questions-for-the-user)
9. [Branches, pictures and older documents](#9-branches-pictures-and-older-documents)
10. [Your first day](#10-your-first-day)

## 1. The game

A child aged 7 to 13 designs a creature from the inside out, then helps it live in balance with a river valley. Anatomy is how you play: heart, lungs,
stomach, legs and covering decide how it lives. The point is belonging to a place, not conquering it. It runs in the browser on computers, phones and tablets.

The approved [design](superpowers/specs/2026-12-28-terrain-stage-1-design.md) is the authority on what the game is. Read it whole once. If it and this document disagree about the game, the design wins.
It grew out of [Sky's notes](skys-notes.md).

| Stage | What | State |
|---|---|---|
| **1A First life** | Build a creature, live a whole life, hatch the next generation | **Being built** |
| 1B Full biology | Venom, elements, shells, partners, live young, flight, typed names | Designed in outline, no plan |
| 2 Friends | Approved friends, set phrases, packs, Wild Rules | Designed in outline, no plan |
| 3 to 5 | Terrain builder and biomes, community, civilization | Ideas |

### Never
The design's "Never" list applies everywhere, test data and names included. In short: nothing lewd or suggestive, and no hint of how young are made; no blood, gore or cruelty;
no real recipes or proportions for anything harmful; no contact with strangers, chat, public sign-up, ads, purchases or tracking; no lost progress; no one best creature; no biology that is only
cosmetic. Tense is fine, frightening is not.

## 2. Rules

[CLAUDE.md](../CLAUDE.md) has the rules the user set. The ones that shape daily work:

- **Test first.** Commit a failing test before the code that passes it. A bug fix starts with a test that shows the bug.
- **Never change a test to make code pass.** A changed requirement is named in the pull request under "Changed tests".
- **Test real use cases:** what players will really do, with bodies children would make, plus a few edges they could reach. Not thousands of made-up cases.
- **Nothing gets round a failing check.** Changes reach `main` by pull request with every check green. Only documents go straight to `main`.
- **Keep it modular.** One file does one job. Split a file that does several first, in a commit of its own.
- **Numbers that affect play live in** [tuning.json](../shared/tuning/tuning.json). Limits that keep a body buildable live with the design format.
- **The server decides.** Devices only ask and predict. Every saved table calls the player's id `player`, so that deleting a child finds all of it.
- **The repository is public:** no children's names, invites, addresses, personal paths or secrets in code, tests, pictures, pull requests or documents.
- **One worktree for each piece,** removed once it is merged. The user's own checkout is never worked in.

How the user likes to work:
- Short, plain updates with links. Early films or pictures of anything that moves, and a say before it is finished.
- Steps to try something start from starting the server, and have been run first, exactly as written. Steps that hadn't been tried cost the user an evening once.
- **Judge every look from the camera players have,** behind and above. Skins that looked right from the side were too dark from there.
- Subagents run on Sonnet or Haiku, and web research goes to Sonnet subagents.
- Speed tests only when the user says that the Mac is free.
- The user decides on taste, scope, money, child safety and who may play.

## 3. What a player can do today

All of this is merged and can be played.

- **Sign in** by a one-time link or QR code for one device. An adult adds, pauses and deletes players on an [administrator's page](../README.md#who-may-play).
- **Shape a creature** at `/create`: stretch and fatten the body, add and move up to four pairs of legs, change head and tail, pick one of 12 colors, see it as a baby and an elder, undo and redo, within a
  growth budget. Organs, diet, covering and pattern can't be chosen yet.
- **Live in a 500 m valley** with a river, pool, stream, ponds, forest and ridge, and a day of 12 minutes with sun, moon, stars and clouds.
- **Move as the body allows:** walk, trot, gallop, hop, slither, wade, float and [swim in four ways](https://github.com/stevelikesmusic/terrain/pull/103). [Water answers](https://github.com/stevelikesmusic/terrain/pull/105) with wake and splashes.
- **Get thirsty and hungry,** drink, and eat fruit of three plants, [grass, leafy plants](https://github.com/stevelikesmusic/terrain/pull/107) and [leaves from low branches](https://github.com/stevelikesmusic/terrain/pull/110), [mouth in the leaves](https://github.com/stevelikesmusic/terrain/pull/112).
  Nobody dies yet.
- **Meet 12 grazers** of three kinds that graze, rest, watch and move off.
- **See friends' creatures** ([108](https://github.com/stevelikesmusic/terrain/pull/108)), which [can't be walked through](https://github.com/stevelikesmusic/terrain/pull/109).
- **Wear a skin** with [color, pattern and fine scales](https://github.com/stevelikesmusic/terrain/pull/111). The first creature is "Sunset", orange with berry-red spots.

Biology rules for weight, movement, breath, senses, heat, aging, wounds and healing are written and tested in `shared/biology`. The game itself uses only part of them so far.

Quality: High is for computers, aiming at 60 frames a second on an M-series Mac. Low is for phones, aiming at 30 on a Pixel 6 with about 0.25 million triangles and 60 draw calls for everything on
screen ([measurements](look-tests/pixel-6-forest.md)).

## 4. How the code is laid out

TypeScript, pnpm workspace, Three.js 0.188 (WebGPU, with WebGL2 as fallback), Vite, a Node server over WebSockets, SQLite, Vitest, Playwright, and Stryker for mutation tests.

| Folder | What it holds |
|---|---|
| `shared/design` | The format of a creature, its limits, growth budget and loading |
| `shared/biology` | Traits, needs, senses, age, health, reserves, organ room |
| `shared/movement` | The one rule for walking and swimming that server and device both run, solid bodies, reach to food and water |
| `shared/world` | The valley map, sky, trunks, branches, plants to eat |
| `shared/protocol`, `shared/tuning` | Messages, and every number that affects play |
| `server` | World loop, saves and backups, sign-in, administrator. `server/needs` is eating and drinking, `server/animals` the grazers |
| `client/creature` | Bodies and how they move. `gaits/`, `swims/` and `skin/` have one file for each way |
| `client/builder` | The `/create` screen |
| `client/world` | Valley, plants, grass, water, sky |
| `client/view`, `input`, `net`, `needs`, `ui` | Camera and quality, controls, prediction, eating on screen, messages |
| `client/look-creature` | The demo with the eyes, skin and jaw the user loves. Made for one fixed body |
| `scripts` | Checks, merge guard, life simulator (`pnpm lives`), making plants |

[The README](../README.md) has the commands, and how to get past each check.

## 5. What is left, in order

The pieces up to 1A's end are in the approved [1A plan](superpowers/plans/2026-12-28-stage-1a-plan.md). Two builders worked side by side before. **This order is a call for one agent,** and the user may change it.
It differs from before in two ways: the creature builder comes before eyes, since nobody can choose the new colors without it, and shared groundwork comes just before the pieces that need it.

| # | Piece | What the user gets | Research |
|---|---|---|---|
| 0 | [Small repairs](#0-small-repairs) | No huge dark shapes at the edge; steady tests | [water and sky](research/water-sky-and-distance.md), [readiness](research/ready-for-children.md) |
| 1 | [Saved format, version 2](#1-the-saved-format-version-2) | Nothing visible: room for every choice | [creature look](research/creature-look.md) |
| 2 | [Creature builder in stages](#2-the-creature-builder-in-stages) | Color, pattern and covering for each part | [builder and displays](research/creature-builder-and-displays.md) |
| 3 | [Eyes](#3-eyes-that-are-alive) | Creatures that blink, look and feel | [creature look](research/creature-look.md) |
| 4 | [Mouths](#4-mouths-that-open) | Biting, chewing, drinking | [creature look](research/creature-look.md) |
| 5 | [Fur](#5-fur) | Short to long, straight and curly | [creature look](research/creature-look.md) |
| 6 | [Six and eight legs](#6-six-and-eight-legs-on-land) | Legs that keep clear of each other | [movement](research/movement-and-collisions.md) |
| 7 | [Hatching and growing up](#7-hatching-and-growing-up) | A baby from an egg that grows | [life cycle](research/life-cycle.md) |
| 8 | [First dive, then a current](#8-a-first-dive-then-a-gentle-current) | Going under, and being carried | [water and sky](research/water-sky-and-distance.md) |
| 9 | [Food, climate and land](#9-food-climate-and-living-land-b3) | All six diets, warm and cold, land that recovers | [living valley](research/living-valley.md) |
| 10 | [Wounds and healing](#10-wounds-and-healing-a3) | Licking a scratch better | [life cycle](research/life-cycle.md) |
| 11 | [All the animals](#11-all-the-animals-b4) | Fish, insects, predators that warn | [living valley](research/living-valley.md) |
| 12 | [A whole life](#12-a-whole-life-j2) | Old age, a gentle goodbye, the next generation | [life cycle](research/life-cycle.md) |
| 13 | [Skills](#13-skills-j3) | Jump, hide, dig, climb, combinations | [skills](research/skills-and-full-biology.md) |
| 14 | [The rest of the creature builder](#14-the-rest-of-the-creature-builder-a2) | Inside view, tips, names | [builder and displays](research/creature-builder-and-displays.md) |
| 15 | [Ready for other children](#15-ready-for-other-children-j4) | 1A finished | [readiness](research/ready-for-children.md) |

**To plan with the user, each by itself:** [second round on collisions](#second-round-on-collisions), [arms](#arms-for-two-legged-creatures), [how my creature is doing, and what things are](#how-my-creature-is-doing-and-what-things-are), [better water](#better-water), [the look of the sky](#the-look-of-the-sky-and-rain).

**Traps that reach across pieces:**
- **A body already uses 8 vertex buffers, which is WebGPU's default limit** (checked: position, normal and the six in `client/creature/skin/dress.ts`). Color for each part, fur length, curl and wound marks must go into those that
  exist, or share one buffer. Plan this with piece 1, before pieces 3, 5 and 10 each want their own.
- **A place is only x, z and heading** (checked, `shared/movement/walk.ts`). Diving, jumping and climbing all need height. Build one height state that the server decides, in piece 8, so that piece 13 can use it.
- **The life simulator doesn't play the real game** (checked). The server slows hunger and thirst (`lastsLonger`, `leastMinutes`); `scripts/testing/lives` doesn't. Put that in one shared function before any balance work, at the latest in piece 7.
- **Nothing pauses an idle player** (checked: nothing in the server looks for one). An open tab that nobody touches keeps getting hungry, and would grow old. Fix it before piece 7 is merged.
- **The day starts again with the server** (checked, `server/app.ts`). The design wants one clock for each terrain that is saved and stops when nobody plays. Piece 9 needs it, and so do fruit and moon phases.

## 6. Each piece

Each piece says what is decided, what research adds, the steps (about one pull request each) and when it is done. The research files have sources, tests and risks: read the one that belongs to your piece before you start.

### 0. Small repairs
1. **Count meals by the new rule.** In `shared/world/boughs.test.ts`, "a quarter to a half for a clearly tall one" and "most for the tallest that may be made" still count by the height of the branch. A creature now eats where the leaves are
   drawn. A clearly tall one gets a meal from about two in three trees, and the first creature from about 5%, only on slopes. Both are agreed (call). Name it under "Changed tests".
2. **No huge crystals past the edge.** Stand at x -241.65, z -219.85, heading 0, on High, and look ahead to the right. Trees past the edge are always crowns of 20 triangles (`past` in `client/world/distance.ts` and `distance-view.ts`), even
   right beside you. [Research](research/water-sky-and-distance.md#31-the-edge-of-the-valley-and-far-woods): draw real trees in a band of about 40 m past the edge, and crowns only beyond it. They are only drawn: never add them to the
   trunks that stop creatures. Test how near a crown may be to where a player can stand, on all four sides and in the corners.
3. **Two browser tests that fail now and then,** in `e2e/together.spec.ts`. [The brief](next/reviewer.md) has the cause of the first ("a phone whose first answer got lost goes on by itself") and a way to check it. The second
   ("when the server crashes and comes back, everyone goes on where they were") fails about 1 in 20 times on a busy machine. Fix the cause: no weaker check, longer wait or second try.

### 1. The saved format, version 2
**Decided:** no ready-made skins. A child chooses skin, scales or fur (length, straight or curly), patterns and colors, and every part may have its own color, pattern and covering. Only the body's covering counts for warmth.

**Before you build this, add what the user asked for on January 1, 2027:** a look for the neck, primate and webbed feet, hands, and more kinds of teeth ([piece 2](#2-the-creature-builder-in-stages)). The fields below don't have them yet.

**Agreed fields** (call, ready to build):
```ts
interface Coat { base: string; accent: string; pattern: Pattern; patternSize: number }
interface Covering { type; thickness: number; curl: number }   // curl 0 is straight, 100 is curly

Design.version:  2
Design.color:    Coat                                            // the body: back and flanks
Design.belly:    { base: string; coat: 'body' | Omit<Coat, 'base'> }
Design.covering: Covering                                        // the body, belly included
Part.coat:       'body' | Coat       // head, tail, legs, feet, fins, ears, horns and so on
Part.covering:   'body' | Covering   // on the same parts as a coat
eye.iris:        string              // a color, only on eyes
```
- `'body'` follows the body, also when that changes later. A mirrored part shares one coat. Fur length is `covering.thickness`, so longer fur is warmer. `curl` is only for looks.
- **`accent` always keeps the color that was chosen.** Today a red or brown creature loses it when it is saved, because the darker or paler one that stands out is stored instead. Work that one out when drawing.
- **Old creatures look exactly as before.** Version 1 becomes 2 when read: every part `'body'`, `curl` 0, iris nearly black. It is written back only when the player saves. Say "copy the database first" in the pull request.
- **A page still open from before the update** may save: version 1 is accepted. Nothing breaks when it gets a version 2 design. Check with a real old build.
- The largest design (32 parts, all with a full coat and covering) stays under `MOST_SAVED_CHARACTERS`, 16,384. `parseDesign` goes on refusing unknown versions. `nearest.ts` keeps the new fields.

Two pull requests: the format, then drawing it on each part within the 8 buffers. **It touches saved games,** so it needs a careful second reader.

### 2. The creature builder in stages
**Decided:** stages, so that children can focus and not get lost in clutter. **The user sees a sketch before anything is built.** Tell children that warmth comes from the body's covering.

**The user chose sketch C, "touch the creature", on January 1, 2027:** their tester liked it best. Touch a part and its choices open around it like a flower. [The sketches](https://claude.ai/artifact/8TqmKhS45oiL3uNy7efvLa) work when you press them, on a phone and on a computer
(private to the user). They show the layout, not final art or numbers.

**Also decided by the user that day:**
- **Whole creature:** one button selects every part, and skin, color and pattern then change everywhere at once. "Same as body" stays for a single part.
- **Any color, not 12.** The saved format already takes any color, so only the builder changes. The sketch has a rainbow slider and seven shades of that color. Patterns must still show against any color.
- **Teeth** to choose from, and the choice follows from the diet: plants, meat or both.
- **Neck:** pull it longer and shape it.
- **Feet:** paws, claws, hooves, primate, webbed and so on.
- **Arms and hands** when the creature has two legs ([arms](#arms-for-two-legged-creatures)).
- **A fuller X-ray view** for changing what is inside ([piece 14](#14-the-rest-of-the-creature-builder-a2)).

**What this asks of the code** (`leader`'s reading, not decided): the format has the feet `paw`, `toes` and `hoof`, the teeth `pointed` and `flat`, and claws as a part of their own. Primate and webbed feet, hands, more teeth and a look for the neck are new.
Put them in the same new format version as piece 1, so that saved creatures are changed only once. The neck is part of the spine today. No choice may be only cosmetic, so each foot and tooth needs a small effect. Diets other than plants stay locked until the valley has food for them (piece 9).

**Research:** [the builder in stages](research/creature-builder-and-displays.md#1-a-builder-in-stages). It suggested tabs and no color wheel, and the user decided otherwise on both. The rest still helps: big targets, undo always in one place, and a second way to pick small parts. Children must discover that the creature can be touched, so show it at the start.

Steps: (1) split `client/builder/create.ts`, which does five jobs, with no change in behavior; (2) touch a part, and its flower opens around what is there; (3) color a part or the whole creature, any color; (4) patterns and their size;
(5) covering; (6) neck; (7) feet; (8) arms and hands. Fur's length and curl appear with piece 5, the eyes with piece 3, teeth with piece 4, and the X-ray with piece 14.

**Done when** a child can give a spotted body a striped tail and scaly legs on a phone and with a mouse, and it is the same after saving and reloading.

### 3. Eyes that are alive
**Decided:** as expressive as the demo's (`client/look-creature/motion.ts`, `skin.ts`): lids that blink, a look that wanders and rests, a shine. **Eyes show age:** babies large, round and bright; elders with softer, heavier lids, a slower blink,
a warm and wise look, and a few more signs such as a paler brow. Never sick or sad. They show calm, curiosity, alarm, content while eating, and being worn out. Never fright. `hatchSize` stays at 0.35.

**Research:** [draw lids, iris and pupil as shapes in the one body mesh](research/creature-look.md#pull-request-3-eyes), so that looking and blinking only move points. It has a table of starting numbers for each feeling and age. Count the triangles of the fullest body
first: the test holds it to 12,000 on Low.

Steps: lids and shine; a look that jumps and rests; feelings from `Doing` and speed; baby and elder; the iris color and the Eyes tab. Show an early film with the demo beside it. Others may only see what a creature does, never how hungry or thirsty it is.

### 4. Mouths that open
**Decided:** like the demo's: a jaw on a hinge, dark red inside, a tongue and teeth. Everything eats plants for now, so **all teeth are flat and blunt, with no fangs,** the first creature's too. Let teeth follow from one small rule about diet, so that other diets can get
theirs later. **New on January 1, 2027:** children choose their teeth, and the choice follows from the diet ([piece 2](#2-the-creature-builder-in-stages)). Only plant teeth are needed now. Closed and friendly at rest. It bites, chews, drinks and pants a little after a run.

**Research:** [a lower jaw of its own, hinged at the corner of the smile](research/creature-look.md#pull-request-4-mouths), a few big teeth, and movement from what friends are sent already. First check still pictures of closed and open mouths on the oddest heads.

Keep the nose where it is, so that `mouth-reach.ts` still brings it to the food. No change to the saved format.

### 5. Fur
**Decided:** short to long, straight and curly, in all colors and patterns, on every body, at a cost that Low can carry. Show two or three ways to draw it before choosing.

**Research:** [painted strands first, then thin shells](research/creature-look.md#pull-request-5-fur) on your own creature, and on a few near ones on High. Shells are the biggest risk for speed in the creature work. Before any art, try the first creature with 4 and 8 plain shells on a real Pixel 6.

### 6. Six and eight legs on land
**The fault:** feet go up to 16 cm into each other as they walk. The hard case is what a child makes: the first creature with one or two more pairs, close together.

**Decided:** neighbors keep clear when walking, running and turning, at every age. It looks alive, like an insect or spider, with no shuffling or sliding. Two and four legs walk exactly as now. Speed is the server's and doesn't change. Quick steps before touching feet.

**Research:** [a wave alone won't fix it](research/movement-and-collisions.md#1-six-and-eight-legs-on-land), by a simple model that was not run in the game. `client/creature/feet.ts` knows nothing of the next leg, and feet rest straight below the hips. So fan the feet out first, then limit each
body's stride by a search for what stays clear, as `client/creature/swims/freedom.ts` does for swimming, then quicken the steps.

The paused branch `a1-walk` already tried fans, lanes and a search for the rhythm, and has measurements in `client/creature/WALKING.md`. Two warnings from it: most of what is left is **turning on the spot, where a left leg touches its own right one**, and setting up a body took 0.1 to 0.7 s, which is too slow.
Read it before you start. It was made before today's walk, so take ideas and not code. This piece and [legs into the body](research/movement-and-collisions.md#2-legs-into-the-body-and-into-anything-else-of-ones-own) must be solved before other children play.

### 7. Hatching and growing up
**Decided:** a player's first creature hatches: the egg rocks, cracks softly and opens, a press skips it, and it has the creature's colors. Small bodies are really small, and the camera comes closer. Time counts only while playing: a baby for 4 minutes, young for 6 more, then grown.
**It stops at grown for now.** Nobody loses anything: saved creatures stay grown, and shaping one again keeps its age. Nothing hints at where eggs come from.

**What is there:** the server's half, on the branch `creature-ages`, with a `HANDOFF.md`. It was 186 commits behind `main` on January 1, and nobody has reviewed it. [The full brief](next/later-legs-and-hatching.md) still holds.

Steps: (1) hunger and thirst as played, in one shared function that the simulator uses too; (2) an idle player's needs pause; (3) bring the branch up to date, with its saved table; (4) the baby in the valley and the camera; (5) the egg; (6) a way to see a childhood in two minutes, only in the dev server.
Draw [five or six body shapes and scale smoothly between them](research/life-cycle.md#31-hatching-and-growing-up), since a new body at every 1% may hitch. **Show a film of the hatching early.** The server's half touches saved games.

### 8. A first dive, then a gentle current
**Decided:** only creatures that breathe air, with no gills yet. It is first of all something to try out, and how long they stay under comes from whatever lungs and heart already give each body. Running out brings them gently up. The current carries weak swimmers downstream and never traps anyone.

**Research:** [hold to go down, let go to rise](research/water-sky-and-distance.md#32-a-first-dive), and bubbles as the breath display. The river is only 2.2 m deep, so a big body can dive only in the pool: check `draughtOf` for the largest first. `diveSeconds` counts only lungs today (checked). Use it as it is for the first
dive, and let heart and size count later, as the 1A plan says. The current [must fade to nothing in the pool and before the map's edge](research/water-sky-and-distance.md#33-a-gentle-current), and stay slower than the slowest swimmer.

Steps: the shared height state with depth and breath; the server and messages, including a lost connection under water; keys, button and camera; bubbles; being seen in deep water at night; then the current's rule, movement and looks.

### 9. Food, climate and living land (B3)
**Decided:** 12 invented plants, litter, fungi and drinking places, with food for all six diets. Temperature by place, time and weather. Cold-blooded creatures slow at night and bask at sunrise. Overeating thins plants and rest restores them, always recoverable.

**The known balance problem to settle here:** in simulation, cold blood beats warm, and the omnivore beats nearly every other diet. Tests must show that warm blood wins somewhere cold, and that each specialist beats the omnivore somewhere.
[Research tried this in a copy of the simulator](research/living-valley.md#31-food-for-six-diets-and-balance) with guessed distances: no single number fixed it. Letting specialists notice their own food from further off, a smaller omnivore share and slower cold blood together did. Treat it as a direction. Two more things bear on it: extra legs are
charged for twice, so two legs do too well at finding food, and a body that can't digest plants picks fruit and gets nothing from it.

Steps: (1) the saved clock that stops when nobody plays; (2) balance rules, with distances measured from the real plants; (3) litter and fungi, then the other plants; (4) [weather as one shared function of the clock](research/living-valley.md#32-temperature-basking-rain); (5) cold and heat in play, with basking, since today every place is a mild
18 °C (checked, `server/needs/hunger.ts`); (6) rain; (7) [regions that thin and recover](research/living-valley.md#33-land-that-thins-and-recovers). Food for insect, fish and meat eaters comes with piece 11.

Players can choose a diet only when every diet has food in the valley.

### 10. Wounds and healing (A3)
**Decided:** a mark where it happened, never blood. Licking heals it, and healing moss covers what can't be reached. Neglect turns it dull green and tiring, and care clears it. Nothing lasts that good care can't repair.

The rules are written and tested in `shared/biology/health.ts`, and the server calls none of them. Steps: the server holds and saves a wound; [the mark, in the color data that exists](research/life-cycle.md#32-health-wounds-licking-weakness); licking and moss; infection. First film the mark from the players' camera. Predators need this, so it comes before them.

### 11. All the animals (B4)
**Decided:** 4 grazers (3 are there), 2 predators, 2 fish, 3 insects with a pollinator. They feed, drink, rest, flee, warn, hunt and avoid, some only at night. Predators always warn and run when driven off. Babies are protected. Prey fades into light, and no species can vanish.

**Research:** [only the big ones need the server](research/living-valley.md#34-the-animals). Draw fish and insects on the device, many in one call, with no compute shaders, since those have faults on phones. [Seven rules for tension without fear](research/living-valley.md#35-tension-without-fear-ages-7-to-13) should be server tests before any art: at least 3 seconds of warning, no rush
without one, one predator for each player at a time.

Steps: sleep and drink for the grazers; a night grazer; fish; insects; a predator that only watches and warns, judged by the user; then the rush and driving it off; then food for the meat, fish and insect eaters.

### 12. A whole life (J2)
**Decided:** about 45 minutes of play on average, 60 with excellent care, 30 if neglected. At the end the creature lies down and fades into light that drifts to the nest. A glowing egg always waits. Skills carry over in full; parts, designs and discoveries are kept. A family tree holds every generation.
Boy or girl is chosen for each generation and changes only looks and display.

**Research:** [a calm moment, never like sleep](research/life-cycle.md#33-a-gentle-death): children can become afraid of sleeping, so never use that word. Say in pictures what was kept. Save the end of one life and the new egg in one step, so that a crash can't lose either. [The family tree](research/life-cycle.md#34-nest-redesign-family-tree-carry-over) keeps designs and draws
them on the device. [Simulate whole lives](research/life-cycle.md#35-balancing-a-life-of-about-45-minutes) as the server plays them, then play one.

Steps: elders and old age; nest and egg; the goodbye, with an early film; redesign and hatch; the family tree; the balance of a life. **Ask the user after trying it: do meals and drinks feel like constant errands?**

### 13. Skills (J3)
**Decided:** skill = what the body allows × practice × where and when. 21 skills in 1A and nine combinations, as data with tags and never as special cases. Three ready-made valleys.

**Research:** [data in a new `shared/skills`](research/skills-and-full-biology.md#3-skills-and-nine-combinations), and practice counted only from new or useful deeds, so that jumping on one spot teaches nothing. It proposes all nine combinations. [Order of the hard ones](research/skills-and-full-biology.md#4-the-hard-ones): jump, hide, dig without changing the ground, and climb last. Before any server work on climbing,
pose 30 bodies on a trunk and look at them. [Three sets of rules on one map](research/skills-and-full-biology.md#5-three-valleys) instead of three maps.

Steps: the rules; run and swim that level, and a panel; the buttons; then one skill at a time; combinations last. Check early in the process that four skill buttons fit beside the eating button on a phone.

### 14. The rest of the creature builder (A2)
Pieces of it can come earlier wherever they fit. **Decided:** organs, diet and warm or cold blood; an inside view with a live pulse; five plain ratings and a deep view; hunger and thirst shown live; two or three tips from our own rules, never an AI model; a place to try it; a name builder; boy or girl;
ears, horns, claws and fins; layouts for tablet, phone and desktop. A first-time player changes something within 30 seconds and sees it react.

**The user wants a fuller X-ray view** (January 1, 2027). [The sketch](https://claude.ai/artifact/8TqmKhS45oiL3uNy7efvLa) has bones, blood, brain, heart, lungs with gills, and a stomach with the diet. Tap one to change it, see the chest fill up, and watch the five ratings move.

**Research:** [the first creature's chest is nearly full](research/creature-builder-and-displays.md#2-inside-view-pulse-budget-and-tips), and nothing in the builder makes a chest deeper. So organs need a second bar and a control for depth. An organ that is too big must stop at the limit, and never quietly shrink something else.

### 15. Ready for other children (J4)
**No child outside this home plays before all of this is done:**
- **https,** and hosting as one container with one lasting disk. **Decided:** Node and SQLite in a container, and only one runs at a time. The host is open and needs the user's approval. [What the code needs first](research/ready-for-children.md#31-hosting): a public name setting (`overHttps: false` is fixed in `server/main.ts`, checked), the real address
  behind a proxy, and a container file.
- **Copies off the machine.** [Litestream doesn't fit](research/ready-for-children.md#32-backups-off-the-machine), since the server locks its database on purpose (checked). Mirror the backups instead. **Child safety:** deleting a player cleans every backup on this Mac, and the server repeats that at each start. But the list of who was deleted is
  only in `data/sign-in.db`, which isn't backed up. As soon as copies live elsewhere, they must lose that child too, and the list (ids only) must travel with them, or an old copy could bring a deleted child back.
- **Children's privacy:** [what may apply](research/ready-for-children.md#33-childrens-privacy-law). It isn't legal advice. Parents get one plain page and say yes before a link is made.
- **Sound** with separate volumes, [voices made from body size](research/ready-for-children.md#36-sound); icons and reading level; nothing by color or sound alone.
- **Devices:** the Pixel 6, a borrowed iPad, Safari and other browsers. The user has no iPad, so iPads stay "unverified" until one is tried.
- **A security test, and two hours of play** watched for speed, heat and memory.
- **Faults:** legs that bump (piece 6), a slow phone's old page that can [take the game back](https://github.com/stevelikesmusic/terrain/pull/82#issuecomment-8232516385), and clouds that look more like clouds.
- Every 1A item in the design's ["Done when"](superpowers/specs/2026-12-28-terrain-stage-1-design.md#12-done-when).

### To plan with the user

#### Second round on collisions
The user wants tails that block, and two creatures that bump off one another, and wants to hear about it before it starts. [Wishes and known faults](next/later-collisions.md). [Research](research/movement-and-collisions.md#4-collisions-round-two) suggests a bump that only shows first (both rock and squash) with nobody moved, and tails that
block creatures and not trunks. Nobody may be pushed into water or trapped.

#### Arms for two-legged creatures
How arms are made, what they cost, what they do and how they move. [Research](research/movement-and-collisions.md#3-arms-for-two-legged-creatures): a pair of legs that doesn't reach the ground can be the arms, with no change to the format. Since no biology may be only cosmetic, they need something to do.

#### How my creature is doing, and what things are
**Wished for:** a display of hunger, thirst, energy and the like, and tapping a plant or an animal to see what it is and, once there are elements, which ones it gives. Readable at 7, with few words, on a phone. [Research](research/creature-builder-and-displays.md#3-how-am-i-doing-and-tap-to-learn): small picture cards, and only what the game really works out. Animals are sent without their kind today.

#### Better water
The user wants research before any work, "but not just yet". [The research is ready](research/water-sky-and-distance.md#34-better-water): ripples and a tint of the sky on both qualities first, then foam, flow, and light patterns on the bed on High.

#### The look of the sky, and rain
**Decided:** a sun and moon that glow, stars as soft points of different brightness, later better clouds. Moon phases are in the design and missing. Far woods visibly change at 90 to 140 m. [Research](research/water-sky-and-distance.md#35-sun-moon-stars-clouds-rain).

### After 1A
1B and Stage 2 need their own designs, approved by the user, before any code. Outlines: [1B](research/skills-and-full-biology.md#6-stage-1b-in-outline-no-approved-plan) and [Stage 2](research/skills-and-full-biology.md#7-stage-2-in-outline-no-approved-plan). **Typed names:** the design asks for Jev after a local blocklist. Its pages give no
fixed time after which text is deleted, and limit data about children under 13. So no child's text goes there until the user has read and accepted its terms, and the name builder is used until then.

## 7. Faults and checks still owed

**Speed tests,** about 15 minutes, when the user says the Mac is free, with the game closed and on power. Nothing below has been measured, and none of 105, 110, 111 and 112 was tried on a real phone:
- Low: water and creatures drawn twice in it (105), low branches (110), skins (111), zoomed out (99), and 76, 78 and 82.
- High: skins (111, five texture reads for each point), fixed places and a herd at speed (75), slow frames.
- Also swimming, drinking, looking for leaves (112, typically 470 spots a look, at most about 2,300), drawing while shaping (100), and 87. High ran at 8 to 16 frames a second on the Pixel 6, so phones use Low.

**Known faults:**
- About one stop in four at leaves gives grass, since both use one button. If the user minds, leaves go first.
- A page in a hidden tab gets thirsty. See "idle" in section 5.
- A dark creature in deep water at night is hard to see.
- On the smallest phone, sideways, the open Ages panel covers part of the growth bar and the play button.
- A head doesn't turn sideways to a fruit up to 30 degrees to one side.
- A creature with legs just long enough to gallop trots as a baby and when old. Left so on purpose: it fits their ages (call).
- In `leafFor`, the comment "only saves looking" is not quite true on a slope.

**Good to know:**
- Bushes, ferns and big leaves stay still when touched. The user turned tipping down.
- Mutation testing may take 20 minutes, and 112 took 15. Keep changes to shared rules small.
- After changing a plant model, run `node scripts/leaves/leaf-places.ts`.
- **A short guide to the hunger and thirst numbers** is promised to the user. They are in the tuning file under `eating`, `drinking`, `reserves` and `foodWorth`.
- [Issue 48](https://github.com/stevelikesmusic/terrain/issues/48) is about the tools on the development Mac, not the game.

## 8. Questions for the user

**Decided on January 1, 2027: you merge your own pull requests,** with `pnpm merge`, once every check is green and a fresh reviewer, which didn't write the code, approves. A Sonnet subagent can
be that reviewer. Ask the user to look before you merge anything that touches child safety, sign-in or saved games. Of the pieces ahead, that is at least 1, 7, 10, 12 and 15.

**Answered in the [project hub](https://claude.ai/artifact/3pj4TpFE5GBtjbqNCZmsGV) on January 1, 2027:** the user likes the new skins. Eating from trees is all good, so the first creature's long neck and the branches stay as they are.

**The builder:** sketch C, any color, and more ([piece 2](#2-the-creature-builder-in-stages)).

**When the piece comes up.** Each has a suggestion in its research:

| Piece | Question | Suggested |
|---|---|---|
| 3 | May a resting creature sometimes look back at you, so that you see its face? | Yes, now and then |
| 4 | Upper front teeth, or a firm pad as sheep have? Sip or lap? | Pad; sip |
| 5 | Only painted fur on friends' creatures on phones? | Yes |
| 6 | May six and eight legs stand fanned out, like a spider's? | Yes |
| 7 | Does an idle player's creature pause after about a minute? | Yes |
| 9 | May specialists notice their own food from further off? | Yes |
| 11 | How much can a predator do? A "gentle valley" setting for a child? | One scratch, never the last health; yes |
| 12 | Which words at the end of a life? Does old age wait for a calm moment? Who sees the film first? | Few and plain, never "sleeping"; yes; one or two children with an adult |
| 13 | Three maps, or three sets of rules on one? | Rules |
| 15 | Where does it run, who may play, where do copies go, who lends an iPad? | [See the research](research/ready-for-children.md#4-decisions-for-the-user) |
| Collisions | Does a bump only show, or really move someone? | Only show, first |
| Arms | What do arms do in play? | Swing and hold, then a longer reach |

## 9. Branches, pictures and older documents

**Code that isn't merged:**

| Branch | What |
|---|---|
| `creature-ages` | Hatching and growing up, the server's half. Use it in piece 7 |
| `a1-walk` | Paused work on bumping legs, with measurements. Read it in piece 6 |
| `b2-look`, `a2-own-pace`, `guard-new-helpers` | Older tries from December 28 and 29. Nobody has checked what in them is still useful |

Most other branches were merged. **Branches that end in `-film`, `-films`, `-pictures` or `-clips` hold the pictures that pull requests show: don't delete them.**

**Documents:**

| Document | Use it for |
|---|---|
| [Design](superpowers/specs/2026-12-28-terrain-stage-1-design.md) | What the game is. Approved |
| [1A plan](superpowers/plans/2026-12-28-stage-1a-plan.md) | Details and checks for each piece. Approved. Its order and owners are replaced by section 5 |
| [How bodies move](superpowers/specs/2026-12-29-body-movement.md) | Rules and sources for movement. Its wave for many legs isn't built |
| [Creature builder, step 1](superpowers/specs/2026-12-29-creature-builder-step-1.md) | Why `/create` works as it does |
| [Briefs](next/) | Full briefs for [the format, eyes, mouths and fur](next/builder.md), [the edge](next/builder-2.md), [the tests](next/reviewer.md), [legs and hatching](next/later-legs-and-hatching.md) and [collisions](next/later-collisions.md) |
| [Research](research/) | Eight files, from January 1, 2027 |
| [Leader's handoff](handoffs/leader.md) | History. This document replaces it |

Last handoffs: [creatures](https://github.com/stevelikesmusic/terrain/pull/111#issuecomment-8262890066), [world](https://github.com/stevelikesmusic/terrain/pull/112#issuecomment-8264673680), [review](https://github.com/stevelikesmusic/terrain/pull/112#issuecomment-8264854795).

**All research:** [creature look](research/creature-look.md), [builder and displays](research/creature-builder-and-displays.md), [movement and collisions](research/movement-and-collisions.md), [life cycle](research/life-cycle.md), [living valley](research/living-valley.md), [water, sky and distance](research/water-sky-and-distance.md),
[skills and full biology](research/skills-and-full-biology.md), [ready for children](research/ready-for-children.md). Each marks which sources were opened and which were only seen in search results.

## 10. Your first day

1. Read [CLAUDE.md](../CLAUDE.md), this document and the [design](superpowers/specs/2026-12-28-terrain-stage-1-design.md).
2. Make a worktree of your own from `origin/main`, then set up and check:
   ```sh
   pnpm install
   pnpm exec playwright install chromium --only-shell
   pnpm check
   ```
3. Play it, as the user does. Another game may be running on this computer, so give yours its own port and data folder:
   ```sh
   pnpm build
   PORT=3140 TERRAIN_DATA=/a/folder/of/your/own pnpm --filter @terrain/server run dev
   # in a second terminal, with the same PORT and TERRAIN_DATA
   PORT=3140 TERRAIN_DATA=/a/folder/of/your/own pnpm invite Fern --new
   ```
   Open the link exactly as it is printed. `pnpm needy` makes hunger and thirst about ten times as fast. `?sky=300` is day and `?sky=600` is night.
4. Ask the user whether the order in section 5 suits them. You don't need to wait for the answer to do piece 0.
5. Start with [piece 0](#0-small-repairs). It is small and takes you through every check once.

**Keep this document current.** When a piece is merged or something is decided, change it here in the same hour.
