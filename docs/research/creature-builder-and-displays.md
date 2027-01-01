# Research: the screens where children make and read their creature

## In short
- **Stages:** free tabs, not a wizard: **Shape, Coat, Eyes, Inside**. "Coat" holds covering, color and pattern, so a part is picked once.
- **Picking a part:** tap or click it on the body, or tap its picture in a strip below. It glows. "Same as body" is one tap.
- **Colors:** big swatches, no color wheel. Undo always in one place.
- **Inside:** organs drawn over the dimmed body, a beating heart, and **two** bars: growth and chest room.
- **Tips:** from the biology rules, one picture, a few words, one "Try" button that can be undone.
- **In the valley:** tap a plant or animal for a small picture card. Show only what the game really knows (food, water).
- Buttons at least 48 CSS px, main choices about 64. Shape or icon always beside color.

## What is there now
- `client/create.html`: one screen at `/create`. Eight tool buttons (add and remove legs, head, color, ages, undo, redo, start again), growth bar, zoom, "Play as this creature".
- `client/builder/create.css`: upright phones get a 4×2 button grid, with play, zoom and panels above it. There is little room left for tabs.
- `client/builder/create.ts` (679 lines): state, panels, fingers, keys, dots and saving in one file. CLAUDE.md asks to split such a file first.
- `client/builder/grips.ts`: `gripAt(spot, volumes, look)` finds the part under a finger in screen space (body, head, tail, leg). It has 14 px of slack.
- `client/builder/colors.ts`: 12 named colors. `shaping.ts`: `paint`, `accentFor`. `history.ts`: 100 whole-design steps. One drag is one step.
- `client/builder/growth-bar.ts` shows used, taking, giving and left. `growing.ts`: `pullWithin` stops a pull at the budget.
- `client/builder/ages.ts`, `stage.ts`, `zoom.ts`: age preview, camera, closer look.
- `client/creature/body-view.ts`: one mesh, one shared material, reshaped in place. `choose` lights a pair of legs, `light` lights head, tail or body. Feet, belly, eyes, ears and fins can't be lit alone.
- `shared/design/format.ts` is still version 1. Version 2 (a coat and covering for each part, iris, curl) is agreed in `docs/next/builder.md`. **Every Coat and Eyes screen depends on it.**
- Format version 2 gives the belly a color and pattern but no covering of its own.
- `shared/biology`: `bodyTraits` (body.ts), `sensesOf` (senses.ts), `needsOf` (needs.ts), `growthUsed` and `isAllowed` (allowance.ts), `chestRoom` (organs.ts). No tips code and no pulse rule yet.
- `client/needs/`: in the valley, a water drop and a fruit that empty, and one act button. `client/ui/message.ts` shows messages. Warmth and health are not shown and not sent (`shared/protocol/messages.ts`).
- `client/input/controls.ts`: fingers on the left side are the walking stick; other drags turn the camera. Nothing handles a tap on a thing.
- Plants are a shared list (`shared/world/food-plants.ts`: lanternpod, rubyberry, skyplum; also leafy plants, grass, trees). Animals reach the page as `Look` (ids, design, size), with **no kind name**. Kinds are in `server/animals/kinds.ts`.

## 1. A builder in stages

**What others do, and what was measured**
- A Spore designer describes hiding complexity, few modes, a friendly starting blob, pullable points and very strong feedback ([Gingold](https://www.gamedeveloper.com/game-platforms/gingold-talks-i-spore-i-s-magic-crayon-approach)). Spore paints by procedure: the player picks color and texture and the game applies them ([fan wiki](https://spore.fandom.com/wiki/Creature_Creator), not opened). I could not confirm the exact tabs of Spore's editor.
- A wizard suits rare, strictly ordered tasks and fits badly when people need creative control or any order ([NN/g](https://www.nngroup.com/articles/wizards/)).
- Young children should get targets of at least 2 × 2 cm. Exact dragging is hard, and under about 9 so is dragging with a mouse or trackpad. Offer more than one way to do a thing ([NN/g](https://www.nngroup.com/articles/children-ux-physical-development/)).
- Children in testing used an eraser instead of undo and redo arrows, even some who knew what redo did ([NN/g](https://www.nngroup.com/articles/kids-cognition/)). The same article: spoken help can be missed, and errors upset children more than adults.
- Color must not be the only sign ([WCAG 1.4.1](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html)). 24 px is the AA minimum target; 44 px is advised for important controls ([WCAG 2.5.8](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html)).
- I found no study that compares color swatches with a color wheel for children.

**What fits**
- **Tabs, all open from the start**, each a picture and one word, the chosen one raised and outlined (not only recolored). "Play as this creature" stays on every tab, so nobody has to finish anything.
- **One chosen part** for the whole builder. It stays chosen when the tab changes. It is page state, not an undo step.
- **Part strip:** one picture per part the creature has (body, belly, head, legs, feet, tail; eyes on their tab; ears, horns, fins when it has them). Small parts are too hard to tap on a phone, and the strip also serves keyboard and screen readers. Tapping the body selects the same thing. A finger drag on empty space still turns it.
- A pair of legs shares one choice, as a mirrored part shares one coat.
- **Coat rows:** covering (skin, scales, fur) → color → pattern (plain, spots, stripes, bands) and its size. Fur adds two picture choices: length (3 steps) and curl (straight, wavy, curly). Steps, not sliders: easier to hit, and one tap is one undo.
- "**Same as body**" is the first choice on every part. It sets `'body'`. It works like the eraser children look for.
- Warmth counts only from the body's covering. Show a small flame-and-snowflake mark on the body's covering row only, and on other parts "Just for looks".
- **Swatches:** keep the 12, with a second row of darker or paler ones if the user wants more. Show two rows for two colors, "coat" and "marks", with a tick on the chosen one. The format rule is that `accent` keeps the chosen color; if it is replaced on screen to stay visible, say nothing and keep the tick on the choice.
- **Eyes:** big pictures for style (round, slit), size (3 steps), iris swatches, and 2, 4 or 6 eyes only if the user wants that here. Zoom to the face on entering.
- **Undo** and redo: same corner on every tab. After an undo, pick the part that changed, so the child sees it. Start again stays apart from undo.
- **Shape:** keep the dots. Add big − and + buttons for the last touched dot, as the second way besides dragging.
- **Not getting lost:** one row of tabs, never a menu inside a menu. No pop-up to close.
- **Sizes:** on a Pixel 6, 1 cm is about 62 CSS px (my calculation from the screen's published density, not measured). 2 cm targets can't all fit. Use 48 px at least, about 64 px for tabs and parts, and 8 px gaps.

**What doesn't fit:** a wizard (order doesn't matter here); a color wheel (fine aiming); long-press or hover only actions; ready-made skins (the user said no).

**Pull requests** (each visible or testable)
1. Split `create.ts` into one file per job (state, stage input, dots, panels, saving). No change in behavior.
2. Tabs. Shape holds today's tools; Coat holds today's colors. Head and Ages stay under Shape.
3. After format version 2: part strip and tap to pick; color per part; "Same as body". `light` learns the other parts.
4. Patterns and their size, per part.
5. Covering per part; fur length and curl once fur is drawn.
6. Eyes tab.

**Test:** a saved creature opens on each tab unchanged; a striped tail on a spotted body survives save and reload; changing the body color moves every `'body'` part; a mirrored pair changes together; undo after each kind of choice; a tap on a part selects it, a drag turns; keyboard only from tab to color to Play; the 32-part creature fills the strip and it scrolls.

**Main risk:** an upright phone has no room, and the creature gets tiny. **Find out early:** a static HTML mock of sketch A on the Pixel 6 before PR 2, and ask a child to "give it green legs".

## 2. Inside view, pulse, budget and tips

**What others do**
- Spore has a DNA budget and a separate complexity meter that stops more parts ([review](https://cheatcc.com/articles/spore-creature-creator-review-for-pc-pc/), not opened). Thrive's editor shows energy made against energy used as two bars ([update](https://www.revolutionarygamesstudio.com/progress-update-10-05-2024), not opened).
- Markers can be drawn on top of everything with `depthTest: false` and a high `renderOrder` ([forum answer](https://discourse.threejs.org/t/always-display-mesh-on-top-of-transparent-object/94536), not opened). I did not confirm this in the docs for WebGPURenderer at three 0.188.

**What fits**
- **X-ray:** do not switch the shared body material to see-through: every creature uses it, and `body-view.ts` warns that a new one stalls the picture. Draw organs as simple rounded shapes **over** the body, and dim the body with a per-mesh value or a pale outline look. One merged mesh for still organs plus one for the heart keeps it near 2 draw calls. Each organ has its own shape and a picture label, not only its own color.
- **Controls:** tap an organ (or its picture), then − and +. Stomach: six diet pictures (leaf, meat, both, bug, mushroom, fish), then size. Gills beside lungs. Brain in the head.
- **Chest room is the trap.** The starter's heart, lungs and stomach add to 150. Its chest holds about 163 (`chestRoom` 170 × depth 96 %). One or two presses fill it. Show a second bar, a chest shape that fills, with "No room. Make the chest deeper."
- **Never push organ changes through `change()` as it is.** It calls `toAllowed`, which may shrink the whole body or the biggest other organ to make room. Stop at the limit instead, like a pull (`pullWithin`), and wobble the full bar.
- Chest room follows `depth` (height as a share of width), not width. Dragging the back (`fatten` in `shaping.ts`) changes only width, so the builder has no way to deepen the chest. Add a depth control, or nobody can follow that advice.
- **Growth bar:** keep the one there is, on all tabs. It already previews with stripes.
- **Pulse:** the heart scales gently in a beat, with a small ♥ at the side. Put the rate in `shared/biology` (slower for heavier bodies, faster when running later) so the valley can use it. The rule is my proposal, not sourced. With reduced motion, no throbbing: a still heart and the word "slow", "steady" or "quick".
- **Ratings:** the design's five (speed, stamina, strength, senses, toughness) as icons with 1–5 dots, worked out in `shared/biology` from `bodyTraits` and `sensesOf`. After a change, the icon that moved bounces and shows ▲ or ▼. Numbers only in a later "deep" view.
- **Tips:** as the design says: find the most pressing problem, try small changes in the rules, offer the best ones. Show **one** at a time: picture, up to 6 words, what you gain ▲ and pay ▼, and "Try" (undo takes it back). Example: "Runs out of breath. Bigger lungs?" Tips are never warnings in red and never say a creature is bad.

**What doesn't fit:** real anatomy detail or anything gory; number tables first; tips from an AI model (the design forbids it).

**Pull requests:** 1) Inside tab, organs shown, read only. 2) Heart beat and pulse rule. 3) Organ − and + with both bars. 4) Diet pictures. 5) Five ratings. 6) Tips rule in `shared/biology` with tests, then its card.

**Test:** the starter with a bigger heart stops at the chest limit and nothing else changes; a full budget stops; gills 0 to 10 with lungs 0 is allowed, neither is never; a long, a tall, a legless and an eight-legged creature all show organs inside the body; every tip offered passes `isAllowed` and improves what it names; reduced motion.

**Main risk:** organs poke out of thin or bent bodies and look wrong. **Find out early:** draw the organs for the random bodies in `shared/testing` and look at twenty pictures; measure draw calls on Low.

## 3. How am I doing, and tap to learn

**What others do:** Game guidelines ask for simple words, large spaced controls and no color-only information ([Game Accessibility Guidelines](https://gameaccessibilityguidelines.com/), not opened). Picture-symbol skill grows with age ([2020 study](https://www.frontiersin.org/journals/psychology/articles/10.3389/fpsyg.2020.02032/pdf), not opened). I found no controlled study on faces, icons or numbers for a creature's state.

**What fits**
- Keep the drop and the fruit. Tapping either (or a small face of the creature) opens one card: the creature, its age, water and food each with a word ("thirsty", "fine", "full"), and the five ratings. Warmth and health join only when the server really works them out; today `server/needs/hunger.ts` uses one mild temperature.
- Only the player sees their own hunger and thirst. A friend's creature card shows looks only, never needs and never a name.
- **Tap a plant:** its picture, a short invented name, what it gives (fruit or leaf icon with 1–3 dots from the tuning worth), and ✓ or ✗ "you can eat this", from the player's stomach and mouth reach (`shared/movement/leaf-in-reach.ts`, `food-in-reach.ts`). "Too high for you" with an up arrow is a good nudge to redesign. No elements yet (they are 1B).
- **Tap an animal:** picture, name, "eats plants", "friendly", "shy" or "slow". All current animals are peaceful grazers. Needs a `kind` field in `Look`.
- **A tap** is a press that moves little and ends quickly, anywhere, also on the stick side. Pick by screen distance to the known positions, as `gripAt` does. I expect this to be safer than a `Raycaster` on bodies reshaped in place (inference: their bounds go stale).
- **Keyboard:** one key looks at the nearest thing ahead; Esc closes. The card sits low on a phone, never over the creature, and closes when the child walks off. The world keeps running.

**What doesn't fit:** name labels floating over everything (clutter, and draw cost); text paragraphs; anything that looks like a player's name.

**Pull requests:** 1) Tap a fruit plant for its card. 2) Leaves, grass and trees. 3) Animal cards (`kind` in the protocol). 4) "How I am" card.

**Test:** tap versus walk and turn with two thumbs; a plant behind the creature; a tall and a small creature get different ✓ for tree leaves; an old page without `kind`; a friend's creature gives no needs.

**Main risk:** taps fight the walking stick. **Find out early:** log taps and drags on the Pixel 6 while a child walks around.

## Sketches to choose from (upright phone)

**A. Tabs on the bottom (recommended)**
```
[< Game]   [leaf ▮▮▮▮▯▯ 34]
[↶][↷]
         ( the creature, legs glowing )
[body][belly][head][LEGS][feet][tail]  <- scrolls
[skin][scales][fur]   | same as body
 ● ● ● ● ● ●  (✓)     pattern: ▢ ∴ ≡ ▥
 [Shape] [COAT] [Eyes] [Inside]   [Play >]
```

**B. A path with steps** (guided, but slower to jump about)
```
 (1)──(2)──[3]──(4)    Shape · Skin · Color · Eyes
         ( the creature )
 [body][head][legs][tail]
 ● ● ● ● ● ●
 [< Skin]                     [Eyes >]
```

**C. Touch the creature, a flower of choices opens** (most room, least obvious)
```
[< Game]  [▮▮▮▯ 34]                [↶]
        (fur)   (color)
           \    /
            LEG  ──(pattern)
         ( the creature, big )
          [Inside]        [Play >]
```

## Decisions for the user
1. **Which sketch?** Recommended: A. Mock it on the phone first.
2. **Four tabs or five** (skin and colors apart)? Recommended: four, with "Coat", so a part is picked once.
3. **12 colors or more?** Recommended: 12 plus paler and darker of each, no color wheel.
4. **Should pictures speak their word when pressed?** It helps early readers but needs sound. Recommended: later.
5. **Animal and plant names:** recommended: short invented names the user or a child approves.
6. **May a friend's creature be tapped?** Child safety. Recommended: looks only, or nothing until friends are settled.

## Not covered here
Adding new parts (ears, horns, fins, mouths), "Try it", names and boy or girl are in the design but in none of the five stages. They need a place later, most likely under Shape.

## Sources
**Opened**
- [NN/g: children's physical development](https://www.nngroup.com/articles/children-ux-physical-development/): 2 cm targets, dragging, mouse, more than one way.
- [NN/g: children's cognition](https://www.nngroup.com/articles/kids-cognition/): eraser over undo, missed audio, frustration.
- [NN/g: wizards](https://www.nngroup.com/articles/wizards/): when a wizard fits.
- [WCAG: use of color](https://www.w3.org/WAI/WCAG22/Understanding/use-of-color.html): color never the only sign.
- [WCAG: target size](https://www.w3.org/WAI/WCAG22/Understanding/target-size-minimum.html): 24 and 44 px.
- [Game Developer: Gingold on Spore's editor](https://www.gamedeveloper.com/game-platforms/gingold-talks-i-spore-i-s-magic-crayon-approach): few modes, strong feedback.
- [Cooney Center: tablet design for preschoolers](https://joanganzcooneycenter.org/?p=19607): tapping is easy, keep controls off the bottom edge. Younger than our players. So leave a safe margin under the tabs.

**Search result only**
- [Spore fan wiki](https://spore.fandom.com/wiki/Creature_Creator): paint mode (the site refused the fetch).
- [Spore creator review](https://cheatcc.com/articles/spore-creature-creator-review-for-pc-pc/): DNA budget and complexity meter.
- [Thrive progress update](https://www.revolutionarygamesstudio.com/progress-update-10-05-2024): energy balance bar.
- [three.js forum](https://discourse.threejs.org/t/always-display-mesh-on-top-of-transparent-object/94536): drawing on top.
- [Game Accessibility Guidelines](https://gameaccessibilityguidelines.com/): words, size, color.
- [Frontiers 2020](https://www.frontiersin.org/journals/psychology/articles/10.3389/fpsyg.2020.02032/pdf): picture understanding and age.
