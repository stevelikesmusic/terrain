# Legs, arms and bodies that meet

## In short

1. **Six and eight legs:** fan the feet out (front ones forward, rear ones back), then cap each body's stride by what a clearance test finds. A wave alone will not fix it.
2. **Legs into the body:** one test over real child-made bodies walking, turning and eating. Fix what it finds. Do this before other children play.
3. **Arms:** no new part yet. A pair of legs that does not reach the ground is an arm. Make it swing, paddle and reach.
4. **Tails:** let the thick start block other creatures. Keep trunks a matter of the picture only.
5. **Bumping:** first a bump that only shows (both rock and squash). Add a small real nudge later, decided by the server, with hard limits.

## What is there now

- `client/creature/feet.ts`: `Feet`, footfalls. `#stepsAt` sets stride and duty factor (share of time on the ground). Stride is limited by each leg alone (`roomOf`). **It knows nothing of the next leg.**
- `client/creature/strolling.ts`, `take()`: `begins` is 0 or 0.5 by turns. So six legs walk as a tripod and eight as two fours at every speed. The wave in [the movement spec](../superpowers/specs/2026-12-29-body-movement.md) is not built.
- `client/creature/gaits/`: `rhythm.ts`, `walk.ts` (base rhythm for all), one file for each way to run.
- `shared/movement/stance.ts`: `besideHip` puts every foot straight below its hip, fore and aft (`z = hip.z`).
- `shared/movement/stride.ts`: the server's stride and speed. It already limits crowded legs (`crowdedSweep`). Do not change it.
- `shared/design/rules.ts`, `leastLegGap`: for two starter legs, about 18 cm, with feet 18 cm long. `client/builder/shaping.ts`, `addLegs`: takes the widest gap.
- `client/creature/swims/freedom.ts`: `freedomOf` searches for the most leg movement that stays clear. `client/creature/overlap.ts`: `touching`, `legOverlap`.
- `client/creature/standing.test.ts`: allows legs 2 cm into something in up to 5% of ordinary and 8% of crowded bodies, **standing still**.
- `client/creature/leg.ts`: `bent` is already a two-bone IK with a knee direction. A pair that does not walk hangs rigid on land (`#carry`) and strokes in water.
- `client/creature/swing-aside.ts`, `clear-of-trunks.ts`: rear and tail already bend round trunks and saplings, **in the picture only**.
- `shared/movement/`: `bodies-apart.ts`, `around-bodies.ts`, `among-players.ts`, `past.ts`, `body-size.ts` (no tail). `server/animals/step-aside.ts`, `make-room.ts`. `client/net/walker.ts` predicts and smooths.

## 1. Six and eight legs on land

### What others do

- Insects: left and right stay half a cycle apart. The lag from leg to leg on one side rises with speed (1/6, 1/3, 1/2 of a cycle). Duty factor falls. Swings run rear to front, and a leg is held down while its neighbour swings ([review, opened](https://ar5iv.labs.arxiv.org/html/2104.01203)). Eight legs: lag from about 1/8 up to 1/2 (same source).
- Fruit flies change speed mostly by stepping more often, and patterns change smoothly, not in jumps ([Wosnitza 2013, search result only](https://cob.silverchair.com/jeb/article-split/216/3/480/11966/Inter-leg-coordination-in-the-control-of-walking); [DeAngelis 2019, search result only](https://elifesciences.org/articles/46409)).
- Spiders walk in alternating fours. In fast ones, step rate and stride rise with speed and duty factor falls ([Spagna 2011, search result only](https://doi.org/10.1636/b10-45.1)).
- Robots with overlapping leg reach need their own gait planning, with collision as a constraint ([Ambler report, search result only](https://publications.ri.cmu.edu/storage/publications/pub_files/pub2/wettergreen_david_1992_1/wettergreen_david_1992_1.pdf)).
- Turning: stick insects step shorter, sideways or backward on the inner side ([search result only](https://cob.silverchair.com/jeb/article-pdf/208/12/2237/1545088/2237.pdf)). I found no measurement of turning on the spot.
- Spore ([Hecker 2008, opened](https://www.cse.chalmers.se/edu/year/2011/course/TDA361/Advanced%20Computer%20Graphics/027-hecker%20copy.pdf)): legs are grouped by length, groups step at simple frequency ratios, each foot has a duty factor and a start offset, and values change with speed. Styles were authored for up to 6 feet and generated for 7 or more. In the text I could extract, I found nothing about legs avoiding each other.

### What fits Terrain (my inference)

**A wave is not free.** I worked out how far two neighbouring feet close on each other, as a share of the stride `S`, for a rear-to-front wave. It is a simple model: even push, smooth swing, seen along the body only.

| Lag between neighbours | 1/2 (today) | 1/3 | 1/4 | 1/6 | 1/8 | 0 |
|---|---|---|---|---|---|---|
| Duty 0.32 | 1.26 | 1.07 | 0.86 | 0.61 | 0.46 | 0 |
| Duty 0.62 | 0.81 | 1.04 | 0.96 | 0.72 | 0.57 | 0 |

Feet stay clear when `S × value ≤ distance between feet − foot length`. So a small lag helps a lot only when duty is low. At slow walk, 1/3 or 1/4 is **worse** than today.

**Stride alone cannot do it.** A starter creature with a third pair gets about 24 cm between hips (`addLegs` tries that gap first), so about 6 cm free between feet. Keeping clear needs strides of about 7 cm. At 3 m/s and about 4 steps a second, feet would then touch the ground for under a tenth of the time. That looks like floating. A fourth pair leaves less.

**So, in this order:**

1. **Fan the feet** for 3 or more walking pairs. Rest the front feet ahead of their hips and the rear ones behind, as spiders and insects do. `MOST_SHIFT` (0.45 of leg length) in `stance.ts` already allows it. Change where the drawing puts feet, not `stanceOf` itself, which the server uses. This widens every gap at once and costs nothing in speed.
2. **Stagger sideways** when the fan is not enough: every other pair stands further out. Stay inside the body's room for trunks, or accept a little clipping there.
3. **Find the clearance once per body**, like `freedomOf`. Run one cycle of the real `Feet` path at walk, run and turn, and search for the longest stride that is clear. Move the shared "most that is clear" search into one file used by both.
4. **Make up speed with quicker steps** (the user's choice). Let crowded bodies raise `MOST_STEPS`. Keep a cycle at least 6 frames long at 30 fps (about 5 steps a second).
5. **Choose the lag by the table:** run the check for a few lags (1/2 as today, 1/6 or 1/8, and neighbouring pairs in step two at a time), and keep the longest clear stride. All legs on one side together stays the last resort, as the spec says.

**Does not fit:** tighter `LEG_SPACING` (needs a new design format and a migration). Changing speed. Pushing feet apart each frame (they would slide). Full physics for legs.

### Pull requests

1. A test: child-made bodies walking, running and turning; no leg more than 20 mm into another. It fails now.
2. Fan the feet. Film, old beside new.
3. Stride cap and quicker steps from the clearance search.
4. Wave lag, only where the film shows it looks better.

**Test with:** the starter plus one pair and plus two, added with `addLegs`; the same as a baby; a wide body on short legs; long legs with big feet. Walk, run, turn on the spot, turn while walking, stop, a slope. Two and four legs: movement unchanged.
**Main risk:** some bodies still cannot be clear. **Cheapest check:** run the search on those bodies and print the stride it finds, before any drawing work.

## 2. Legs into the body, and into anything else of one's own

- Places it can happen (from reading the code): shin into belly during a swing on wide, short bodies; left into right foot under a narrow body as it sways; legs into a thick or drooping tail; the lowered neck into front legs while eating; hanging arms into legs.
- `touching` and `legOverlap` already measure this. Extend the test above to every part and every action: walk, run, turn, eat, drink, lie tired, swim.
- Fix in this order, each found once per body: move the rest stance out; limit the swing; turn the knee direction (`leg.bend`) outward; limit how far the neck or tail goes. Never change what the server computes.
- Legs of **other** creatures: each body's `room` already covers its widest feet, so fanned feet must be checked against the `behind` and `ahead` strip too.

**Test with:** real builder bodies, not thousands of random ones. **Main risk:** the fixes make odd bodies walk stiffly. **Cheapest check:** a film of the worst three.

## 3. Arms for two-legged creatures

- People swing each arm with the opposite leg. Below about 0.8 m/s arms swing twice per stride, and once above; swing grows with speed ([Wikipedia, opened](https://en.wikipedia.org/wiki/Arm_swing_in_human_locomotion)). Holding arms still costs more energy ([Collins 2009, search result only](https://www.andrew.cmu.edu/user/shc17/Arm_Swinging/Collins_2009_PRSB.pdf)). Two-bone IK with a bend hint is standard ([Juckett, search result only](https://www.ryanjuckett.com/analytic-two-bone-ik-in-2d/)).
- **Format:** nothing new. An arm is a leg pair that `stanceOf` leaves off the ground, and its foot is the hand. A separate `arm` part would need a new format version and migration. The builder needs only an "add arms" button that adds a short front pair. Such a pair counts as legs for food cost (check `shared/biology/body.ts`).
- **Walking and running:** hand target on a small arc, opposite the leg on the same side, one swing per stride, elbow bent more at a run. Use `reach` from `leg.ts`. Skip the 2:1 slow pattern.
- **Swimming:** already done, since all legs stroke.
- **Eating:** hands come to the food the mouth takes, or hold a fruit up to the mouth. In the picture first.
- **Standing:** hang, with a little life from the body's sway.
- **Pull requests:** (1) counter-swing, (2) "add arms", (3) reach while eating, (4) a game use, if the user wants one.
- **Test with:** upright two-legger with short arms; a long-bodied one with two pairs of arms; arms long enough to nearly reach the ground; a baby. A shape change that lets the "arms" reach the ground must turn them into legs cleanly.
- **Main risk:** arms through belly or thighs. **Cheapest check:** the test from part 2.

## 4. Collisions, round two

The brief is [later-collisions](../next/later-collisions.md). The user wants to hear of it before it starts. What [pull request 109](https://github.com/stevelikesmusic/terrain/pull/109) built stays: nobody is shut in, and whoever keeps pushing gets through.

### What others do

- Other players are usually drawn a little in the past, so what you touch is not where the server has them ([Gambetta, opened](https://www.gabrielgambetta.com/entity-interpolation.html)). Terrain handles this with `step.sees` and `Past`.
- A correction should not snap: keep a drawn offset and shrink it, faster when it is large ([Fiedler, opened](https://gafferongames.com/post/state_synchronization/)). `walker.ts` does this already.
- Collisions between moving things that are each predicted are a known hard case ([Unreal docs, search result only](https://dev.epicgames.com/documentation/unreal-engine/networked-physics-overview)). Some games avoid it with no player collision at all ([Roblox forum, search result only](https://devforum.roblox.com/t/how-to-disable-collisions-on-players/1325026/3)).

### Tails and trunks

- **Tails block creatures:** in `sizeOf`, lengthen `behind` while the tail is thicker than a share of the body (tuning file). Animals need more room among themselves (`apartMetres`). A tail that swings while turning is still a straight strip on the server; accept that.
- **Tails and trunks:** the picture already swings them aside. It lets go past about 80° of bend (`LETS_GO`) and swings less in a fast whirl, so they can still pass through. I could not tell which case the user saw: film it first. Do **not** make trunks stop tails on the server: a child could be unable to turn or leave a gap.

### Two creatures bumping

1. **A bump that shows** (recommended first). On contact, both rock away, squash a little and turn their heads. Positions do not change. It works at any delay and cannot push anyone anywhere. Each device plays it from what it sees; calm mode plays a smaller one.
2. **A real nudge** (only if the film of 1 is not enough). The server alone moves the one who **stands**. The device of that player just receives a new place and smooths it. Rules, each a test:
   - at most 0.3 m a bump, shared by weight, a tiny one never more than that;
   - at most 0.5 m in all from where they chose to stand, until they move themselves;
   - never into water or deeper water, a trunk, a third creature or the valley edge: then no nudge;
   - never while eating or drinking; a pause of a few seconds between bumps from the same creature.

**Do not** predict a shove of others on the device, or bounce the walker back: two predictions then disagree for 200 to 500 ms.

### Known faults

- Animals walked through on poor links: `step-aside.ts` looks 0.5 s ahead (`FORESEES`). The server can estimate each player's delay from `step.sees` and look that far ahead, with an upper limit. (Inference, untested.)
- Legless creatures sinking into animals on slow links: reproduce in a test first. I did not find the cause.
- Head-on brushing under half a second: leave it. A shown bump hides it well.

**Pull requests:** (1) shown bump with early film, (2) tail in `sizeOf`, (3) fault tests and fixes, (4) nudge, if wanted.
**Test with:** two children meeting at walk and run; one drinking at a bank; a big and a tiny creature; three at one fruit bush; a narrow gap between trunks; a long tail turning beside a friend; delays of 200 and 500 ms.
**Main risk:** pushing used to annoy. **Cheapest check:** ship only the shown bump and watch children.

## Decisions for the user

1. **Should six and eight legs stand fanned out, like a spider?** Recommended: yes. It changes how they look standing.
2. **May crowded legs scurry (quicker, smaller steps)?** Recommended: yes, as already said, up to what looks clean on a phone.
3. **Should arms do something in the game?** The design says no biology that is only cosmetic, and arms cost food. Recommended: swing and hold now; then a longer reach for food.
4. **Bump that shows only, or a real nudge?** Recommended: shows only first (safest between children).
5. **If nudge: may one child's creature move another's at all?** This is a child-safety choice. Recommended: only within the limits above.

## Sources

- [Phase rules in many-legged animals](https://ar5iv.labs.arxiv.org/html/2104.01203): lags, duty factor, rear-to-front swings. Opened.
- [Hecker et al. 2008, Spore](https://www.cse.chalmers.se/edu/year/2011/course/TDA361/Advanced%20Computer%20Graphics/027-hecker%20copy.pdf): gait groups, duty factor, speed. Opened (text extracted roughly).
- [Arm swing, Wikipedia](https://en.wikipedia.org/wiki/Arm_swing_in_human_locomotion): frequency ratio, phase, size. Opened.
- [Entity interpolation](https://www.gabrielgambetta.com/entity-interpolation.html): others are seen in the past. Opened.
- [State synchronization](https://gafferongames.com/post/state_synchronization/): smoothing corrections. Opened.
- [Fruit fly leg coordination](https://cob.silverchair.com/jeb/article-split/216/3/480/11966/Inter-leg-coordination-in-the-control-of-walking): speed by step rate. Search result only.
- [Fruit fly coordination continuum](https://elifesciences.org/articles/46409): no fixed gaits. Search result only.
- [Fast spiders](https://doi.org/10.1636/b10-45.1): alternating fours, speed and duty. Search result only.
- [Ambler walking robot](https://publications.ri.cmu.edu/storage/publications/pub_files/pub2/wettergreen_david_1992_1/wettergreen_david_1992_1.pdf): overlapping leg reach. Search result only.
- [Stick insect turning](https://cob.silverchair.com/jeb/article-pdf/208/12/2237/1545088/2237.pdf): inner and outer legs. Search result only.
- [Collins et al. 2009](https://www.andrew.cmu.edu/user/shc17/Arm_Swinging/Collins_2009_PRSB.pdf): why arms swing. Search result only.
- [Two-bone IK](https://www.ryanjuckett.com/analytic-two-bone-ik-in-2d/): law of cosines. Search result only.
- [Unreal networked physics](https://dev.epicgames.com/documentation/unreal-engine/networked-physics-overview): predicted collisions are hard. Search result only.
- [Roblox: no player collisions](https://devforum.roblox.com/t/how-to-disable-collisions-on-players/1325026/3): one common choice. Search result only.
