# How creatures look alive: eyes, mouths, fur

Research for pull requests 3, 4 and 5 in `docs/next/builder.md`. "Our inference" marks what no source says.

## In short

- **Eyes:** build them as geometry in the one body mesh: eyeball, iris cap, pupil cap, two lid caps, a glint. Blink, gaze and pupil size then cost only moved points: no new material or draw call.
- **Feelings:** one small table of numbers (lid opening, pupil size, blink pace, where to look) per mood and per age.
- **Mouths:** a separate lower jaw piece hinged under the head, a dark red inside, a tongue, a few big blunt teeth. Today's smile line stays as the closed look.
- **Fur:** first make fur look like fur by paint alone. Then add a few instanced shells on the nearest bodies only.
- **Trap found:** a body already uses 8 vertex buffers, WebGPU's default limit. New per-corner data must widen an existing attribute.
- **Order:** eyes, then mouth, then fur paint, then fur shells.

## What is there now

- `client/creature/face-shape.ts`, `drawFace`: each eye is a white ball with a black cap (`PUPIL` angle) plus a small white glint ball. The mouth is a dark tube (`drawSmile`). Eye `style` (`round`, `slit`) is not drawn differently. No lids, teeth or tongue.
- `client/creature/surface.ts`: `Surface.tube` and `Surface.ball` write rings of points. Its `paint` for a ball only gets the angle from the axis. While the ring counts stay the same, the triangle list is reused.
- `client/creature/body-view.ts`: one mesh per body, one shared material. `draw` rewrites positions and normals each time the body moves; colors (the "dress") only when the design, detail or highlight changes. `update` skips drawing a still body, so a blink needs its own "draw again".
- `client/creature/skin/dress.ts` adds six attributes (`color`, `accent`, `chart`, `marks`, `place`, `facing`). With `position` and `normal` that is **eight**. WebGPU's default [`maxVertexBuffers` is 8 and `maxVertexAttributes` 16](https://developer.mozilla.org/en-US/docs/Web/API/GPUSupportedLimits).
- `client/creature/skin/skin-material.ts`: `wearSkin`. Eyes get `isSkin = 0`, so roughness 0.62: they are matte today.
- `client/creature/head.ts`, `Head`: picks a new glance every 1.2 to 4.2 s, turns toward watched things, lowers to eat (`BITES`), hangs when `droops`. `mouth-reach.ts` puts the nose at food.
- `client/creature/at-age.ts`: babies get a bigger head, eyes 1.25 times, shorter snout. Elders get `paleFace` and lower legs (`shared/tuning/tuning.json`, `elderLook`).
- `Doing` (`shared/protocol/messages.ts`): `eats`, `fruit`, `browsing`, `droops`. Animals also have `watches`.
- The demo: `client/look-creature/motion.ts` (`#face`: blink every 2 to 5.5 s, sometimes double; `#head`: eye darts, panting jaw), `model.ts` (lid bones, eyeballs), `skin.ts` (`eyeMaterial`: refracted iris, clearcoat). It is made for two fixed models.
- `client/creature/crowd.ts`: on Low, 2 nearby bodies are drawn `low`, the rest `far`. We counted the starter design: 20,388 triangles `high`, 7,292 `low`, 2,940 `far`. `body-shape.test.ts` holds a `low` body to 12,000.

## Pull request 3: eyes

### What others do
- The demo and film-style shaders bend the view through a clear cornea onto a flat iris. Valve ships such a [parallax eye shader](https://developer.valvesoftware.com/wiki/EyeRefract) (search result only).
- A statistical [saccade model for characters, Eyes Alive](https://repository.upenn.edu/hms/51) (search result only), and a [later study](https://graphics.cs.uh.edu/wp-content/uploads/papers/2005/CGA_eyemotion.pdf) show what matters: eyes rest, then jump. In the later study, viewers rated random gaze and blinks far lower than modelled ones. It also observed that gaze changes often come with blinks.
- Upper lids [move with up and down gaze](https://pmc.ncbi.nlm.nih.gov/articles/PMC8409787), and blinks [close faster than they open](https://pubmed.ncbi.nlm.nih.gov/18565090/) (both search result only).
- Children aged 3 to 6 rated faces with [more baby features](https://www.frontiersin.org/journals/psychology/articles/10.3389/fpsyg.2014.00411/full) (bigger eyes among them) as cuter, and the eyes drew about 46% of their looks. Our players are older: take this as support, not proof.

### What fits
- **Geometry, not a new shader.** The body is already redrawn on the CPU, so aim the iris and pupil caps along the gaze, turn the lid caps by the opening, and scale the pupil cap. Colors are per corner and turn with the points. Keep ring counts fixed so the triangle list is kept.
- A slit pupil is the pupil cap squeezed sideways. No change to `paint` is needed.
- Lids are the head's color (`base`), a touch darker at the edge so they read from a distance.
- **Glossy eyes cheaply:** let a negative `marks.z` mean "wet" and give it low roughness in `wearSkin` (and use `max(marks.z, 0)` for the grain slope). Keep the glint ball; it reads at any light. Add a faint own glow to the iris, as the demo does, for night.
- Not recommended now: the refracted iris. It needs eye-local coordinates and a per-eye frame in the shared shader, and eyes are a few pixels from the game camera (our inference).
- `far` bodies: eyeball and pupil only, plus a half-closed lid for elders if it reads.
- Pass a small `Face` value into `bodyShape` (`open`, `gaze`, `pupil`), computed by a new `face.ts` that takes time, mood, age and an injected random, as `Head` does.
- **Gaze:** when `Head` picks a glance, the eyes jump there at once and drift back as the head catches up (the demo's `signs.eyes`). Keep within about 0.3 rad sideways and 0.2 up and down.
- **Blink:** about 0.18 s, close in the first 40%, open in the rest. Upper lid lowers a little when looking down.

Starting numbers (our inference; tune by eye):

| Look | Lids open | Pupil | Blink | Gaze |
|---|---|---|---|---|
| Calm | 0.85 | 1.0 | every 2 to 5 s | wanders, rests |
| Curious (`watches`) | 1.0 | 1.2 | fewer | holds on the other |
| Alert (running, never fear) | 1.0 | 0.9 | few | ahead |
| Eating or drinking, content | 0.65, lower lid raised | 1.0 | slow | at the food |
| Worn out (`droops`) | 0.45 | 1.0 | slow, long | low |
| Baby | +0.1 | 1.25 | quick | often changes; two glints |
| Elder | upper lid 0.2 lower | 0.95 | 1.6 times longer | rests longer |

- Elders: also paint the upper lid and a brow patch paler, using the `paleFace` share. Soft, never sick: no cloudy eyes.
- "Alarmed" has no signal in `Doing`. Use the speed already seen. Never send hunger or thirst.

### Small pull requests
1. Eyes with lids that blink, on every body, glossy.
2. Gaze that jumps and rests, and follows what is watched.
3. Moods from `Doing` and speed.
4. Baby and elder eyes.
5. Iris color and slit style (needs format version 2 from pull request 2; `curl` and `iris` are not in `format.ts` yet).

### Tests
- A player's creature shuts its eyes and opens them again within 10 s (fixed random).
- A watched friend: the pupils point toward them.
- A baby's eyes are larger for its head than the adult's, also for a design with the largest eyes. Check this: `MOST_EYE` caps radius at 0.55 of the head and may flatten the difference.
- An elder's lids rest lower than an adult's; a creature that `droops` has lower lids than a calm one.
- Each head style, smallest and largest eye and head, one and three pairs: lids cover the eyeball when shut, nothing pokes through.

### Main risk
Triangles. Our estimate is about 600 per eye on `low` (today about 320). Three pairs could break the 12,000 test. Find out first: draw the fullest allowed body with the new eyes and count, before any motion work. Coarsen lids before anything else.

## Pull request 4: mouths

### Facts to build on
- Sheep, deer and cattle have [no upper front teeth, only a firm pad](https://vanat.ahc.umn.edu/ungDissect/Lab18/Lab18.html) (search result only). Horses and rabbits do have them.
- Grinding teeth are the molars. Sheep and deer [chew mostly side to side](https://www.open.edu/openlearn/nature-environment/natural-history/studying-mammals-plant-predators/content-section-3); horses and elephants mostly back and forth.
- Cats and dogs lap because they [cannot suck; horses and people can](https://www.sciencenews.org/blog/science-ticker/science-explains-what-makes-dogs-such-sloppy-drinkers) (search result only). Lapping pace goes as [body weight to the power -1/6](https://sicb.org/abstracts/a-real-lapping-matter-the-difference-between-dogs-and-cats-when-drinking/).
- Bigger animals chew more slowly; one study of 26 species found [about weight to the -0.13](https://www.ncbi.nlm.nih.gov/pmc/articles/PMC5339823/) (search result only). We confirmed no figures in chews per second.

### What fits
- **Lower jaw as its own tube** (a half capsule) with its hinge at the back corner of the smile, drawn with the same `Surface`. In front of the hinge, flatten the underside of the head's rings so the closed jaw fits and nothing doubles.
- **Inside:** a dark red plate on the underside of the head and top of the jaw, and a short pink tongue. Size everything from head radius, snout length and mouth width, so it fits every head.
- **Teeth:** `toothShape(diet)` returns flat for all today. 4 to 6 wide lower front teeth, a pale pad above, two rounded blocks each side for molars. Draw teeth only while the mouth is open and on `high` or `low`. Few and big reads better than many and small (our inference).
- The design's teeth `style` (`pointed` or `flat`) stays unused: the brief says teeth follow diet. A child who picked pointed teeth sees flat ones.
- Skinning the head to a jaw bone, as the demo does, does not fit: there are no bones, and one stretched skin needs an open rest shape per design.
- A beak mouth: the same hinge, no teeth.
- **Cycles** (starting values, our inference; pace scales with body length to the -0.5, which matches weight to the -1/6):
  - Bite: open wide 0.2 s, close on the food, small head tug.
  - Chew: 3 to 6 small openings with a sideways shift, about 2 a second at starter size, then a swallow.
  - Drink: see Decisions. Rest: closed. After a run: the demo's pant, small and soft.
- Drive it from `eats`, `fruit` and `browsing`, which friends already get. Derive panting from recent speed. No protocol change.
- Keep the nose where it is, so `mouth-reach.ts` still works; the jaw only drops below it. Check the open jaw against the ground.

### Small pull requests
1. Jaw, inside and tongue; opens to pant.
2. Bite and chew with food.
3. Teeth and pad.
4. Drinking.

### Tests
- A creature that browses opens and closes its mouth again and again; at rest it is closed.
- A friend seen with `eats` chews too.
- Its teeth are all blunt, for the starter (omnivore) and a herbivore.
- The smallest head, a long head, a legless body at water: jaw stays above ground, teeth stay inside the closed mouth.

### Main risk
Fit on odd heads. Cheapest check: one still picture grid of closed and open mouths on the extreme heads and snouts, from front and side, before animating.

## Pull request 5: fur

### What others do
- [Lengyel and others (2001)](https://www.hhoppe.com/fur.pdf): thin shells around the mesh, plus "fins" at the outline, where shells look thin and gappy. 16 layers; curly and straight hair from the same method; far models use fewer layers. They warn that wide gaps between layers straighten curls and show the layers. Fins cost little next to shells.
- On phones, a [2015 study](https://history.siggraph.org/wp-content/uploads/2022/10/2015-Poster-34-Jiao_Dynamic-Fur-on-Mobile-using-Textured-Offset-Surfaces.pdf) ran 16 shells on 6,000 to 10,000 triangle models at 16 to 27 fps on a Galaxy S3, 67 to 98 on an iPhone 5. Old phones, one model on screen.
- Cutting away pixels (`discard`, alpha-to-coverage) can [turn off Arm's overdraw savings](https://developer.arm.com/community/arm-community-blogs/b/mobile-graphics-and-gaming-blog/posts/hidden-surface-graphics-removal-methods-in-mali-gpus) (search result only). Imagination says the same for its own GPUs and [prefers blending](https://docs.imgtec.com/starter-guides/powervr-architecture/html/topics/rules/do-not-use-discard.html). The Pixel 6 has an Arm GPU, so measure both.

### Three ways to show the user
- **A. Painted fur.** A strand picture (made in code, as `patternPicture` is) replaces the scale grain where the covering is fur: streaks along the body, swirls for curl, a soft light edge at the outline, longer fur means longer streaks. No extra triangles or draws. Outline stays smooth.
- **B. A plus shells.** A second mesh, `InstancedBufferGeometry`, shares the body's index and attributes. three 0.188 (`renderers/common/RenderObject.js`) draws `instanceCount` copies in one call. Each copy is pushed out along the normal by `instanceIndex`; strands are cut by noise at `place`, so they stay put on a moving body. Curl shifts the noise lookup in a circle layer by layer. One more shared material, one more draw per furry body, no extra CPU skinning.
- **C. B plus fins or tufts** at the outline. Needs per-edge work each frame or more geometry per body. Do it only if B's outline disappoints. Placed hair cards are not for generated bodies (our inference).

### Recommendation: A, then B for near bodies
| | Low | High |
|---|---|---|
| Own creature | 4 shells | 16 shells |
| Other near bodies | paint only | 8 shells, at most 4 bodies |
| `far` | paint only | paint only |

- Cost: each shell repeats the body. Starter on Low: 4 x 7,292 = about 29,000 triangles, 12% of the 250,000 budget, plus one draw. On High, 16 shells of 20,388 are about 326,000 more: count that before settling on 16, or draw shells from a `low` index. Pixel cost matters more and is unknown until measured.
- Try blended shells (no depth write, instances run inner to outer) against alpha test or `alphaToCoverage` (the view already uses `antialias: true`). Blending risks wrong order with water and other fur.
- Shells cast no shadow. Fade layer count with distance, so nothing pops.
- When a body's triangle list changes, rebuild the shell geometry too. Take care that disposing one does not free attributes the other still uses.

### Where fur meets skin or scales
- Version 2 gives each part its own covering, so length, curl and grain are **per corner**. Today `GRAIN` is chosen once per design.
- Pack them into wider existing attributes (`color` to 4 numbers, `place` to 4) or interleave. Do not add an attribute.
- Blend over a narrow band where a part meets the body, the same way colors already blend at the hips. Let fur length fall to zero across it. Ragged strand ends then lie over the scales, which looks natural.
- Keep fur very short round eyes, mouth and feet, so lids and teeth show. Lids take the head's covering color.
- Length comes from `covering.thickness`; do not change its biology effect.

### Small pull requests
1. Fur paint (straight and curly, short to long) on the whole body. Show A, B and C pictures here first, as the brief asks.
2. Per-part covering at the boundaries.
3. Shells on your own creature.
4. Shells on others on High, with distance steps.

### Tests
- A creature with long fur reaches further out than the same one with skin (own creature, Low).
- A furry body with scaly legs: no fur length on the legs, fur length on the back.
- Twelve furry creatures in view on Low: only your own has shells, and triangles stay within budget.
- Old saved creatures with fur open and look furry.
- Eyes and browser checks: swimming, night, curly on a moving leg, pattern still readable from the game camera.

### Main risk
Frame rate on the Pixel 6. Cheapest check: before any art, draw the starter with 4 and 8 plain shells on the real phone, blended and alpha tested, on a quiet Mac server with the shared lock script.

## Decisions for the user

1. **Upper front teeth.** A pad as sheep and cows have, or two full rows? Recommend the pad: it is true and makes a nice fact. If pictures read as "missing teeth", use two rows.
2. **Drinking.** Sip with lips at the water (true of horses) or lap with the tongue (easier to see)? Recommend a sip with small throat bobs, then a lick of the lips.
3. **Seeing your own creature's face.** The camera is behind, so you rarely see its eyes. Should a resting creature sometimes look back at you? Recommend yes, now and then.
4. **Fur on friends on Low.** Flat painted fur on others, real fuzz only on your own. Recommend accepting this.

## Sources

Opened:
- https://developer.mozilla.org/en-US/docs/Web/API/GPUSupportedLimits : default vertex buffer and attribute limits.
- https://graphics.cs.uh.edu/wp-content/uploads/papers/2005/CGA_eyemotion.pdf : gaze holds and jumps, often with blinks; viewer ratings.
- https://www.frontiersin.org/journals/psychology/articles/10.3389/fpsyg.2014.00411/full : baby features and children's ratings and looks (first 100,000 characters read).
- https://www.open.edu/openlearn/nature-environment/natural-history/studying-mammals-plant-predators/content-section-3 : herbivore teeth and jaw movement.
- https://sicb.org/abstracts/a-real-lapping-matter-the-difference-between-dogs-and-cats-when-drinking/ : lapping pace and weight.
- https://www.hhoppe.com/fur.pdf : shells, fins, layer counts, levels of detail.
- https://history.siggraph.org/wp-content/uploads/2022/10/2015-Poster-34-Jiao_Dynamic-Fur-on-Mobile-using-Textured-Offset-Surfaces.pdf : shell frame rates on phones.
- https://docs.imgtec.com/starter-guides/powervr-architecture/html/topics/rules/do-not-use-discard.html : cost of discard on PowerVR.
- three 0.188.0 as installed (`RenderObject.js`, `NodeMaterial.js`): instance counts, `alphaTest`, `alphaHash`, `alphaToCoverage`.

Search result only:
- https://developer.valvesoftware.com/wiki/EyeRefract : parallax eye shader (page refused).
- https://repository.upenn.edu/hms/51 : Eyes Alive saccade model (page refused).
- https://pmc.ncbi.nlm.nih.gov/articles/PMC8409787 : lids follow vertical gaze.
- https://pubmed.ncbi.nlm.nih.gov/18565090/ : blink closing faster than opening.
- https://vanat.ahc.umn.edu/ungDissect/Lab18/Lab18.html : ruminants' dental pad.
- https://www.sciencenews.org/blog/science-ticker/science-explains-what-makes-dogs-such-sloppy-drinkers : lapping against sucking.
- https://www.ncbi.nlm.nih.gov/pmc/articles/PMC5339823/ : chewing pace and body weight (the -0.13 is Druzinsky 1993 as cited).
- https://developer.arm.com/community/arm-community-blogs/b/mobile-graphics-and-gaming-blog/posts/hidden-surface-graphics-removal-methods-in-mali-gpus : discard and Arm GPUs (page not found when opened).

Not found: any measured cost of fur shells on a current phone or in three.js with TSL, and chewing rates per second for plant eaters.
