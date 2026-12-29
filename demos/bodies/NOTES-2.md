# Bodies and movement test: notes

**Answer: yes, but within limits.** One mesher, one skinning method, one material and one movement system drive a two-legged, a four-legged, a six-legged and a legless creature, switched live, with all three sliders working on each. The defects from test 1 are fixed. **No body passes every strict sweep limit**: small overlaps and joint jumps remain, mostly at slider extremes. See "What still fails".

## Run it
- `npm run dev`, then http://localhost:5180 on this branch (`biped`; the earlier `bodies` build uses 5178). The switcher is at the top of the Anatomy panel. Legs becomes Length on the legless body.
- `npm run sweep` runs every check on 108 bodies (four kinds, 27 each; about 5 minutes); `npm run sweep -- quick` runs the 16 corner bodies (about 40 s). `scripts/sweep/live.mjs` drags sliders and switches bodies on the move.
- `node scripts/look.mjs` photographs any body at any scripted moment. `node scripts/sheets2.mjs` remakes `shots2/`.

## Shared cause of the first three defects
Test 1 built the skin in the bent standing pose. Bulging thigh and calf fused there, leaving real tunnels in the mesh (the "holes"), and nearby parts took each other's bone weights by plain distance (the step and the tearing). Now:
- The skin is built in a relaxed, splayed pose, so parts do not touch while it forms.
- Weights spread along the skin, so they cannot jump a gap between two parts.
- Helper bones turn half way at hip, knee, hock and ankle, so joints keep their thickness.

## Part A
| Item | Result |
|---|---|
| 1. Holes behind hind knees | Gone. No tunnels in 81 swept bodies, nor in a finer scan of 486 bodies at two mesh densities. The old build had them in 15 of 27. |
| 2. Skin step at chest and foreleg | Gone by eye. Worst skin stretch 3.5x, was 11.5x. |
| 3. Legs sinking into belly and each other | Much reduced, not zero. Into belly 28 mm, was 241. Leg into leg 46 mm, was 226. |
| 4. Front legs skipping | Gone. No leg lifts again within 0.06 s (old build: all 27 bodies), and legs take equal numbers of steps to within one. |
| 5. Stiff, floaty run | Trunk now rises, pitches and flexes from the push of the feet; hips and shoulders drive; tail and head follow through. Better to my eye. The user should judge. |

Also found and fixed: back spikes floating off the neck when it bends (up to 89 mm in the old build), and toes and tail fan drifting off their bones on the new bodies.

## Round 2: reviewer's fixes
**Causes**
- **Leg flips in quick turns:** a foot's heading was wrapped at 180 degrees, so a paw could turn the long way round in one frame. A knee also had no defined direction when its leg lined up with its hinge. Headings are now continuous, and an unclear knee keeps its last good direction.
- **Feet dragged after taps and reversals:** a planted foot far out of reach had to wait its turn. It may now lift at once.
- **Legless head jump on a slider:** the wave was `sin(distance x wavelength)`, so a new length re-scaled the whole journey. It now adds up phase.
- **Found on the way, edge of the play area:** the creature was shoved sideways there, which kinked the legless body's track. All bodies now slow down and turn along the edge, and turn round trunks and rocks.

**Same tests, before and after** (jump = distance a joint leaves its smooth path)

| Test | Round 1 | Now |
|---|---|---|
| Reviewer's turn test, four legs, body .5 / 1 | 71 / 166 mm | 14 / 27 mm |
| Same, six legs, body .5 / 1 | 32 / 31 mm | 13 / 15 mm |
| Length .45 to .50 standing: most the head moves in a frame | 281 mm | 5 mm |
| Extended sweep, corner bodies: leg jump, 4 / 6 legs | 222 / 135 mm | 44 / 32 mm |
| Same: paw off its spot, 4 / 6 legs | 228 / 180 mm | under 22 mm |
| Same: lower leg into body, 4 / 6 legs | 238 / 129 mm | 105 / 52 mm |
| Same: body jump, no legs | 325 mm | 7 mm |
| **Worse:** same, skin stretch, 4 legs | 3.6x | **6.2x** |

The reviewer measured 244-248 mm on the turn test. My version of it gives lower figures for the old build, so compare the columns, not the two of us.

Also: fewer, smaller spikes and no dark smudge on the six-legged body. The legless body flattens a wider strip of grass, and the camera rises when you switch to it. Low bushes can still hide it. Tap test: no foot is put down for under 0.12 s in 496 steps on two and four legs.

**No legs is a separate function.** `slither()` moves it. It shares the mesher, skinning, material, speeds and springs, but not the leg code.

### Extended sweep, all 27 settings per body
Adds spins, taps, reversals and zigzags, walking and running, then a skid. The first sweep had none of these, which is why it missed the flips. Tables: `shots2/sweep/round2-*.txt`. Bold = over the limit, with the number of bodies out of 27.

| Check | Limit | 2 legs | 4 legs | 6 legs | No legs |
|---|---|---|---|---|---|
| Open edges, tunnels, loose pieces | 0 | 0 | 0 | 0 | 0 |
| Visible folded skin, cm2 | 50 | 19 | **111** (12) | **52** (1) | **188** (4) |
| Triangle stretch | 3x | **3.5** (12) | **7.0** (18) | **3.8** (10) | **3.9** (6) |
| Lower leg into body, mm | 15 | 0 | **143** (19) | **75** (27) | - |
| Thigh into body, mm | 15 | 0 | **39** (1) | 0 | - |
| Leg into leg, mm | 15 | **79** (27) | **127** (27) | **65** (27) | - |
| Foot slip per frame, mm | 1 | 0 | 0 | 0 | - |
| Paw off its spot, mm | 30 | 18 | 21 | 22 | - |
| Body joint jump, mm | 8 | 4 | 6 | 4 | 7 |
| Leg joint jump, mm | 20 | **36** (17) | **55** (27) | **38** (26) | - |
| Attached parts drifting, mm | 8 | 5 | **8.8** (3) | **8.2** (6) | **24** (6) |
| Uneven steps, instant re-lifts | 1 / 0 | 0 | 0 | 0 | - |

- **No legged body passes every check; 18 of 27 legless ones do.**
- **I raised the fold limit from 1 to 50 cm2.** At 1, every body failed. In close pictures of folds scored about 16-45 I could see nothing wrong, and also not at 110 on the four-legged body, from one or two angles each. The legless body's worst fold was hidden by leaves.
- Leg into leg and leg into belly happen mostly in rough handling. Nothing in the leg code guarantees clearance. That needs legs that know about each other.

## Two legs
Demo at the user's request, one pass. A long-necked running bird-lizard with a counterweight tail and no arms. Pictures: `shots2/biped_walk.jpg`, `shots2/biped_run.jpg`.

- **Worked out from proportions:** trunk tilt (tipped until the weight sits over the feet), leg pose, stride length and time on the ground.
- **Set by hand:** proportions, neck and tail shape, how far the weight shifts, how hard it leans, and the spring strengths.
- **Balance, middle body:** the hips travel 188 mm side to side at idle and 164 mm walking. Walking, the chest is on the standing foot's side in 81% of one-foot frames. Running, 67%, with both feet up 38% of the time. The user liked this feel; round 2 left idle, walk, straight run and stop as they were, and turns within a few millimetres.
- **Fails:** leg into leg (every body, in spins and reversals), leg jumps (worst when a tall one stops from a run), stretch at the ankle of tall, slim ones.
- **Holes in the skin:** 2 small tunnels in 3 of 324 meshes, all at body .13. Moving or reblending the legs did not change them. Cause not found.
- Tried and removed: pushing the swinging foot away from the standing one. It cured some contact but made the leg jump 179 mm.
- Speed was not measured for this body.

## Sweep, round 1 (kept for reference, gentle movement only)
27 slider settings per body (0, 0.5, 1 on each), each through idle, start, walk, run, turn, run-to-walk and stop. Full tables: `shots2/sweep/`. Numbers are the worst case over all 27.

| Check | Limit | Old, 4 legs | 4 legs | 6 legs | No legs |
|---|---|---|---|---|---|
| Open edges | 0 | 0 | 0 | 0 | 0 |
| Tunnels | 0 | **3** | 0 | 0 | 0 |
| Visible folded skin, cm2 | 1 | **506** | **49** | **21** | **16** |
| Triangle stretch | 3x | **11.5** | **3.5** | 2.6 | 2.8 |
| Lower leg into body, mm | 15 | **241** | **28** | 1 | - |
| Thigh into body, mm | 15 | **153** | 0 | 0 | - |
| Leg into leg, mm | 15 | **226** | **46** | **49** | - |
| Foot slip per frame, mm | 1 | 0 | 0 | 0 | - |
| Paw off its spot, mm | 30 | **49** | 17 | 17 | - |
| Body joint jump, mm | 8 | **16** | **11** | 4 | 5 |
| Leg joint jump, mm | 20 | **145** | **24** | 18 | - |
| Attached parts drifting, mm | 8 | **89** | **8.7** | 6 | **9.5** |
| Uneven step count | 1 | **3** | 1 | 0 | - |
| Leg lifting again at once | 0 | **yes** | no | no | - |

Bold = over the limit. How to read it:
- Limits were set while building, not agreed beforehand. During the work I narrowed "folded skin" to skin that can be seen (rays must escape from it), stopped counting buried thigh skin as contact, and gave leg joints their own 20 mm jump limit because feet leave the ground quickly. The old build was re-measured with the same rules.
- "Joint jump" is how far a joint leaves the smooth path through the frames around it.
- Contact is measured on every fifth skin point of the limbs, every sixth frame. Brief or tiny contact can be missed.

### What still fails
- **Folded skin: all 81 bodies exceed 1 cm2.** I photographed the worst spot on five legged bodies. Four are elbow, ankle and groin creases that look like skin, not tears; grass hid the fifth. The legless body's neck folds were not photographed.
- **Leg into leg: 18 of 54 legged bodies.** Long legs in a tight walking turn, and the short, stocky six-legged body in a running turn.
- **Leg into belly: 9 of 27 four-legged bodies.**
- **Leg joint jump: 11 of 27 four-legged bodies**, worst when a tall one stops from a run. Body joint jump: 6 of 27.
- **Stretch: 7 of 27 four-legged bodies**, worst at the jaw corner of tall, stocky ones.
- Attached parts: 4 bodies, by under 2 mm.

## Speed: not a clean measurement
The Mac was busy with other apps (a game and macOS photo analysis), which I left alone. 1920x1080, no frame cap, windowless Chrome, running, one short sample each:

| fps | High WebGPU | High WebGL2 | Low WebGPU | Low WebGL2 |
|---|---|---|---|---|
| Four legs | 84 | 70 | 153 | 113 |
| Six legs | 45 | 41 | 108 | 103 |
| No legs | 50 | 43 | 116 | 114 |

- **Do not compare the rows.** The load rose partway through. Alternating the bodies straight afterwards on High WebGPU gave 45-48 fps for all three, so no body is measurably slower than another.
- **60 fps on High is therefore not confirmed for this build.** To settle it, run `node scripts/perf.mjs window` on a quiet machine.
- Triangles per frame are 11.7-12.1 M on High and about 1.0-1.1 M on Low. Movement code costs about 0.02 ms a frame.
- A body rebuild took 90-190 ms in the browser. Bodies have 70-155 thousand triangles.

## Limits of the body system
- A body is a spine, some volumes and a list of limbs. Each limb is hip, knee, hock, paw. No arms, wings, fins, extra heads or branching.
- Fixed ceiling of 64 bones: six legs, or a 22-link tail without legs. More legs need more bones.
- Four and six legs still use hand-set resting poses and foot timing. Only the two-legged body works out its own. Doing the same for the others means solving where each leg stands and when it lifts from leg positions and weight; not started.
- Thick parts close together are the weak spot. The knees swing out to avoid the belly and other legs, but nothing guarantees clearance.
- All four share one head. Six legs reads as an insect body with this creature's face.
- The follow camera sits behind the six-legged abdomen, which hides the head.

## What a freeform builder would still need
1. A gait worked out from where the legs are, in place of a table per body.
2. Rules that refuse or adjust shapes whose limbs cannot clear each other.
3. A bone budget that grows with the body, and a cheaper mesh for large ones.
4. Automatic resting pose for skin building, for any limb placement.
5. Other limb types, and heads, as interchangeable parts.
6. This sweep run on random bodies, not just slider corners.

## Not tested
Safari, a real phone, steep ground, and anyone's hands but scripted ones: I drove it with scripted keys, clicks and slider moves.
