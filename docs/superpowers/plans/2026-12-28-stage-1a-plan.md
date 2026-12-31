# Terrain 1A "First life": build plan

Status: approved by the user on 2026-12-28. Design: [Stage 1 design](https://github.com/stevelikesmusic/terrain/blob/main/docs/superpowers/specs/2026-12-28-terrain-stage-1-design.md).
Evidence: [test 1 notes](https://github.com/stevelikesmusic/terrain/blob/main/docs/look-tests/test-1-notes.md), [test 2 notes](https://github.com/stevelikesmusic/terrain/blob/main/docs/look-tests/test-2-notes.md).
The design wins if the two disagree; tell `leader`.

**Goal:** a child signs in, builds a creature, and lives a full life with it in one valley, on a Mac, PC,
tablet or phone.

## 1. The order of work

| Piece | Track | What the user can try at the end |
|---|---|---|
| F0 Automatic checks | builder-2 | Nothing visual: every change is tested before it joins |
| F1 Foundations | builder | A plain shape walking on a hill, on the Mac and the Pixel 6 |
| A1 Any body | builder | Random creatures that all walk, one after another |
| B1 Biology rules | builder-2 | Nothing visual: a report of simulated lives |
| B2 Valley and sky | builder-2 | Walk through the valley from sunrise to a starry night |
| A2 Creature builder | builder | **Build your own creature** |
| J1 First walk | both | **Take your creature into the valley** |
| B3 Food, water, climate | builder-2 | Eat, drink, get cold, warm up |
| A3 Growing and healing | builder | Watch a baby grow; lick a scratch better |
| B4 Animals and danger | builder-2 | Meet grazers, fish, insects and predators |
| J2 First life | both | **Live a whole life, die gently, hatch the next generation** |
| J3 Skills | both | Climb, dive, dig, hide, and discover combinations |
| J4 Ready for kids | both | **1A finished** |

`builder-2` does F0 first. `builder` starts F1 from it, and when F1 passes review the two tracks run side by side.
While F1 is under way, `builder-2` starts B1, whose rules need only the creature design format; `builder`
writes that format first and shares it early.
`builder` owns A pieces, `builder-2` owns B pieces, and each J piece names an owner for each part.

**Changed on December 29, 2026:** a first version of A2 comes before the rest of A1, right after the stand-in creature.

**Changed on December 30, 2026** (user): friends seeing each other's creatures is on hold. A first version of the animals in B4 comes
now, before B3: peaceful grazers that wander, graze, rest and shy away. `builder` makes it.

**Also changed on December 30, 2026** (user): basic swimming moves from J3 into J1, in one piece with water and the view under it.
Galloping is added to J1 after it. Both come after the work already lined up, and before B3.

**Changed on December 31, 2026** (user):
- **Swimming movements that look like swimming.** Legs that swing under the body look like a slow walk. Bodies get ways to swim of their own, as they
  have ways to run.
- **Expressive eyes**, as in the demo, which also show a creature's age. Then hatching and growing up.
- **A first dive comes from J3 to right after eating.** Only for creatures that breathe air, with no gills for now. How long they can stay under comes from
  the biology rules that are there (lungs, heart, size). Running out of air brings them gently up. A gentle river current comes after it: it carries
  weak swimmers downstream and never traps anyone.

**The biggest risk goes first.** A1 decides how free the creature builder can be. If it fails its checks
after two review rounds, stop and report. The fallback is limits on allowed shapes, and the user chooses.

## 2. Rules for every piece

- One git worktree and branch per piece, from the latest `main`: `f1-foundations`, `a1-any-body`, and so on.
- `leader` sends a short brief per piece.
- **Test-driven development, by the user's rule.** The full testing rules are in
  [CLAUDE.md](https://github.com/stevelikesmusic/terrain/blob/main/CLAUDE.md). In short: failing test first, high-value tests of real behavior, and no
  test is ever changed just to make code pass.
- **Pull requests merge only when CI passes.** CI decides whether the code is sound. `reviewer` covers what CI
  cannot: whether the tests exercise the right behavior, any "Changed tests" section, and how it plays and
  looks. Two rounds at most. `leader` merges.
- GitHub cannot enforce this on a private repository on the current plan. Until that changes, merging goes
  through a script that refuses unless every check passed on the latest commit, and a local hook blocks pushes
  of code to `main`.
- Nothing is copied from `terrain-spike` unread. Ideas and proven pieces may be ported, with tests and
  readable code; the spike is dense and was never meant to last.
- Speed tests run one at a time on a quiet Mac. Use one shared lock script so two sessions never measure
  at once, and record what else was running.
- Real-device results are labeled as such. Emulation is never reported as a device.
- Every balance number goes in the tuning file. A number in code that affects play is a review failure.
- G-rated and safety rules in the design apply to test data, names and placeholder text as well.

### Who owns what

| Folder | Owner | Holds |
|---|---|---|
| `shared/design` | builder | Creature design format, limits, growth budget |
| `shared/biology` | builder-2 | Traits, needs, health, lifespan, tips |
| `shared/world` | builder-2 | Regions, foods, clock, weather, animals |
| `shared/protocol`, `shared/tuning` | builder | Messages, save format, settings. Changes need both builders to agree |
| `client/creature`, `client/builder` | builder | Body mesh, movement, creature builder screen |
| `client/world` | builder-2 | Valley, plants, sky, weather |
| `client/ui`, `client/input` | builder | Menus, status display, touch and keyboard |
| `server` | builder for F1, then by feature | World loop, saving, sign-in |

## 3. F0 Automatic checks (builder-2)

1. **Project skeleton:** pnpm workspace with `client`, `server` and `shared`, strict TypeScript, and one tiny
   real behavior in each so every check has something true to test.
2. **Checks on every pull request, in parallel:** format, lint, types, unit tests, build, a browser smoke test,
   download size limit (30 MB), secret scan and known-vulnerability scan.
3. **Test guard:** fails on skipped or focused tests, tests without assertions, and deleted or changed tests
   that the pull request does not explain under "Changed tests".
4. **Mutation testing on `shared`:** the tool breaks the code on purpose and checks that tests notice. It runs on
   changed files in pull requests. This is how weak tests get caught; there is no coverage target.
5. **Same checks locally:** `pnpm check` runs them in about a minute, without the slow ones.
6. **Pull request template, merge script and push hook** as described in section 2.
7. **Proof that it works:** for each check, a deliberately broken example shown failing on a throwaway pull
   request, closed afterwards.

**Done when** each check has been seen to fail for the right reason and pass when fixed, CI finishes in about
five minutes, and `reviewer` agrees.

## 4. F1 Foundations (builder)

1. **Settings:** one validated tuning file with a description and allowed range for each number. A bad
   value stops the server with a clear message. Changes are logged.
2. **Creature design format, version 1:** a spine; a list of parts, each with type, position, length,
   width, hardness and mirroring; covering; warm or cold blood; organs; color. Designs are validated, and
   any random valid design survives saving and loading unchanged.
3. **Server world:** fixed tick over WebSockets. The server decides positions; the client predicts its own
   movement and corrects smoothly. Tested with 200 ms of delay and lost messages.
4. **Saving:** SQLite with versioned migrations, continuous saves and automatic backups. Killing the
   server mid-play loses 5 seconds at most. A missing or damaged save never silently starts a new game when
   an earlier one existed: the server stops and says how to restore it.
5. **Sign-in from day one:** the administrator makes a one-time link or QR code; it signs in one device;
   devices can be listed and revoked. Every page, file, route and socket beyond the sign-in screen
   refuses anyone else. Plain http is allowed only on the home network, by explicit setting; cookies are
   Secure whenever https is used.
   Before the server accepts any device besides this Mac, it limits how many devices can connect (a tuning
   number) and closes refused connections that never hang up. Both have tests.
   When a player joins again, the new connection takes over, and the old one can no longer move or save them.
   Message size is limited before a message is read, and creature designs go through `loadDesign`.
   Decided by the user on December 28, 2026:
   - **Links:** a link or QR code is for one player and one device, works once and lasts 10 minutes. The first
     device to use it gets in straight away and is marked "New" in the administrator's list until they look.
     One press removes a device and closes its connection.
   - **Plain http** is only for our own tests on the home network, and is off by default. Other children play
     only once the connection is encrypted.
   - **Deleting an account** removes it from every backup too. The administrator types the nickname to confirm.
     "Pause" sits beside it as the choice that can be undone, and refuses the player everywhere at once.

   Design:
   - One gate checks every request and socket before any route runs. Every route must be marked "player" or
     "administrator". Strangers get the same answer whether or not a page exists.
   - The server keeps only hashes of link and device secrets. Signed-in devices are stored outside the game's
     backups, so restoring a backup can't let a removed device back in.
   - Administrator pages work only on this Mac, through a one-time link from a command, with a sign-in separate
     from playing. Being on localhost alone is never proof.
   - Administrator pages have their own port, which is never forwarded, so a proxy or tunnel on this Mac can't
     make a visitor look local.
   - A request that changes something, or opens the socket, must come from exactly our own page. Cookie rules
     alone don't stop pages from other programs on localhost.
   - Moving to https signs out every device that signed in over http, so a copied cookie stops working. Until
     then, test devices are removed after each http session.
   - Pauses and deletions are kept outside the backups, so a restore can't undo them. Player ids are never reused.
   - Deleting a player closes their connection without saving them. It leaves no readable trace in the save
     file, reaches backups in older formats and device labels, and finishes after a crash.
   - It can't reach copies made outside the game: a save moved aside, a copied data folder or Mac disk snapshots.
     The delete page and the README say so.
   - One stranger can't use up the connections that approved players need. Slow requests are really cut off
     at the limit, not at Node's 30-second check.
   - A link shows the child's nickname only after it has been used.
   - **Before hosting behind a proxy,** recheck the connection limits: everyone behind it shares one address until
     they sign in, and a very fast flood from a player's own address cut off 5 of 93 new requests in review.
   - Three pull requests: (a) gate, devices and takeover; (b) administrator command and page, links and QR
     codes; (c) limits and the home network setting. The server listens beyond this Mac only after (c).
6. **Input:** keyboard and touch drive the same actions. Losing the screen or turning the phone lets go of
   everything held. On the Pixel 6, check switching apps and swiping in from the edge, which can mean "back":
   neither may leave the creature running or lose progress.
7. **Rendering shell:** Three.js with WebGPU and WebGL2, High and Low, on-screen fps in development.
8. **First walk:** a plain capsule walks on a small hill with a friend-ready server behind it.

**Done when:** the user walks the capsule on the Mac and the Pixel 6 with a real fps reading; a test
suite of unapproved requests gets nothing; two browsers see each other move; the crash test passes.

## 5. Track A: creatures (builder)

### A1 Any body
Requirements come from the look tests:
- Bodies come only from the design format. No table of hand-set numbers per body type.
- **Resting pose and gait are worked out** from where the limbs are: 0, 2, 4, 6 or 8 legs, uneven lengths,
  any reasonable placement. The two-legged spike shows the direction.
- **Limbs avoid the body and each other** through walking, running, spins and sudden reversals.
- **No holes.** Find the cause of the 3 in 324, rather than hiding them.
- Skin stretch at rough handling is back to 4x or less, from 6.2x to 7x.
- **The walk is natural, not stilted.** The user finds the two-legged run smooth but the walk a little
  stilted. Look at stride length, knee bend, hip sway, foot roll and pauses at each step, on all bodies.
  The balance and weight the user liked must stay. The user signs off by eye.
- Parts are interchangeable, including heads. The spike shared one head.
- Bone count follows the body, and the mesh gets cheaper with distance.
- **Movement stays steady at any frame rate.** Springs and smoothing are stepped in small fixed amounts of time,
  never once per frame. In the look-test code, a creature jumped off the screen whenever frames took longer than
  about 34 ms, so that code can't be copied as it is. Tests cover steady 16, 33, 50 and 100 ms frames, uneven
  frames, and a pause of several seconds, as when switching apps. The same goes for the camera.
- Eyes, claws, teeth and other small parts are merged into a few meshes. In the first Pixel 6 forest test, one
  creature took about 100 of the 125 draw calls, and over half the triangles before any foliage was added.
- Known limits are written down and enforced in the design format, so a player cannot build a broken body.
- **Automatic check:** 1,000 random valid bodies through every movement. 0 holes, 0 skipping steps,
  0 sliding feet, and no limb more than 20 mm into another part. A 40-body version runs on each pull request.
  `reviewer` also picks 30 bodies to judge by eye.
- Measured on the Pixel 6: at least 30 fps on Low, and body rebuild time while dragging.

How it is built (approved December 29, 2026):
- **Clear limbs:** each leg gets its own area of ground, worked out once per design. It holds only the places where
  the whole leg stays clear of the belly and its neighbors. This is tried on 1,000 stick bodies before any skin.
- **Room to step:** the least space between pairs of legs depends on leg length and foot size, not only on leg
  width. The fixed areas are for standing, spins and reversals. In a steady walk, neighbors may share ground at
  different moments, in a rhythm that is checked.
- **No buzzing legs:** an adult takes at most about 5 steps a second with each leg at a full run (a tuning number),
  and longer steps or a lower speed come before more steps. The 1,000 test bodies include pairs as close as allowed,
  and the check fails if legs step faster than this.
- **Legs too short to reach the ground:** the body rests and slides on its belly while the legs paddle. It looks
  funny and still gets somewhere, since no design is a failure.
- **Babies** run more slowly than adults, by the square root of their size, so their steps look natural. The slowest
  useful pace still holds.
- **No holes:** nothing is carved out of the skin. Eyes, mouth lining, teeth, claws, horns, ears and fins are
  separate pieces set into it. The holes in the look test came from carved eye sockets.
- **Turning:** a creature may turn more slowly than the player pushes, and heavy ones feel heavy. It still starts
  to respond at once, and even the slowest body turns right round in about a second. Server and browsers use the
  same turning speed, which is a tuning number.
- **Design limits** may be tightened without a migration only until the first real creature is saved.
- **Budget:** plan for 24 creatures on screen, 12 players and 12 animals. First targets, settled on the Pixel 6:

  | Distance | High, triangles | Low, triangles | Draw calls |
  |---|---|---|---|
  | Your own | 40,000 | 12,000 | 2, plus 1 for its shadow |
  | Nearest 4 | 12,000 | 5,000 | 2, plus 1 for its shadow |
  | Next 8 | 3,000 | 1,500 | 1 |
  | The rest | 600 | 400 | 1 |

- **Order:** 30 random stick bodies standing; the same 30 walking, for the user's first look; rough handling; skin,
  for the second look; heads and small parts; distance versions; creatures in the world; a natural walk.
- **Legs that bump are paused, not solved** (decided by the user, December 29, 2026). The work so far (separate lanes,
  tucked hanging legs, and a search for the best rhythm per design) is kept on its own branch. Spore never solved this
  either. On a small sample, 15% of ordinary bodies still bump at full run and 53% when turning on the spot, and
  setting up a body takes 0.1 to 0.7 seconds, which is too slow. It is finished in this order: turning on the spot,
  set-up time, close-set legs in turns. This must be done before other children play (J4). Until then, bumping legs
  don't hold up the next steps, and the 1,000-body check reports them without failing.
- **A stand-in creature comes first.** The four-legged creature from the look tests walks in the real valley, or one with
  no legs, so the user can judge how the game feels. It is thrown away when players' own creatures arrive. Its second
  version, with two legs and for other players, is dropped.
- **Then a first creature builder** (decided by the user, December 29, 2026), so that feedback comes from playing with
  creatures of one's own. See A2. Natural movement and the finished skin follow it.
- **Then whole bodies move:** alternating legs, bob, sway, a bending spine, a real slither, and life while standing still.
  See [how bodies move](https://github.com/stevelikesmusic/terrain/blob/main/docs/superpowers/specs/2026-12-29-body-movement.md).

### A2 Creature builder
**First version, right after the stand-in creature:**
1. Change a body and see it at once: stretch and widen it, and add, move, lengthen and remove legs. Undo and redo.
2. Bodies are simple rounded shapes in a color the player picks, drawn straight from the design. They have no finished
   skin yet, and legs may bump.
3. Save it on the server, which checks the growth budget and organ room, and walk into the valley as it, on the walk that is
   saved on the `a1-walk` branch. Its own pace comes from the biology rules.
4. Friends see each other's creatures, and can't walk through each other. On hold from December 30, 2026; first in line again since December 31 (user).

It works with mouse and touch from the start. Each number is about one pull request, and the user tries it after 1 and after 3.
Then come natural movement and the skin, and the rest of this list.

**The whole of it:**
- Drag to stretch, widen, place and scale parts; mirrored by default; undo and redo; never invalid.
- The tail can be stretched like the body and the head's shape changed, with the growth bar in sight (asked for by the user, December 29, 2026; next after whole-body movement). The dots that show where to
  pull stay: the user finds them helpful.
- Every part has its own width and hardness. Six stomachs, heart, lungs or gills, brain, warm or cold
  blood, skin, fur or scales, colors and patterns.
- X-ray view with glowing pathways. Live pulse, breathing, posture and gait.
- Legs may hang without reaching the ground, but not by accident. A new or moved leg starts at a length that
  reaches. A leg that hangs is marked, with one tap to make it reach. A leg the player set on purpose is left alone.
- Growth budget bar. Hunger and thirst shown live. Simple and deep views. Up to three design tips.
- The server checks the growth budget and organ room whenever a design is made or changed, and refuses one that
  is over, whatever the browser says. A saved creature is never refused or altered because the numbers changed
  later: it lives on as it is, and only its next design has to fit.
- "Try it" area. Name builder. Boy or girl. Baby and adult preview.
- Tablet layout first, then phone and desktop.
- **Check:** within 30 seconds of opening it, a first-time player has changed something and seen the
  creature react. The user tries this with a real child if one is available.

### A3 Growing and healing
- Baby, young, adult and elder bodies from one design. Health is visible in posture, coat and pace.
- Marks appear where the injury happened, with no blood. Licking works for any body that can reach;
  healing moss covers the rest. Infection is dull green, and care clears it.
- Lie down, fade into light, and drift to the nest.

## 6. Track B: world (builder-2)

### B1 Biology rules
- `computeTraits(design, age, conditions)` gives speed, stamina, strength, senses, toughness, food and
  water needs, heat limits, healing, learning rate and lifespan. Same input, same output, everywhere.
- **Length of life:** the middle one of 1,000 random bodies lives about 45 minutes of play with ordinary care,
  about 60 with excellent care all its life, and about 30 if neglected throughout. Body design moves these.
  Care counts over the whole life: each minute counts the same whenever it happens, and one bad spell never
  suddenly takes many minutes away. Early neglect is remembered, and later good care makes up for it gradually.
- Every row of the design's biology table that belongs to 1A has a test for both its gain and its cost.
- The number of legs matters: more legs are steadier, climb better and resist knock-back, and cost weight,
  food and growth budget. Two legs turn faster. Neither is simply better.
- Heart, lungs and gills do not lengthen life. Size, warm or cold blood, and care do.
- From empty, an adult weakens in clear steps over about 6 minutes without food, or 4 without water, and
  visibly recovers within a minute of eating or drinking. Protected babies never die of either. Leaving a bad
  place when the creature starts to slow always saves it.
- In a zone that suits it, an adult spends about a quarter of its life finding food and water. These are first
  guesses, and the distances to food are placeholders until B3.
- The growth budget and organ room must make extra legs and big lungs a real cost: a creature built for the
  ridge does clearly worse by the river than one built for the river.
- Every part has a purpose beyond looks. Eyes, ears and snout: senses. Feet: hooves are fast on firm ground, paws
  are quiet and grip, toes climb. Knee position: jumping against steadiness. Horns: reach, so they strike first and
  keep danger further away than teeth can. Other styles are only looks, and the creature builder says so.
- No valid creature feels stuck. About 1 in 100 random bodies run at 0.22 m/s or less; a tuning number sets the
  slowest useful pace, and the tips suggest what would help.
- A life simulator plays whole lives without graphics, thousands in minutes. It reports causes of death,
  lifespan and the best design per zone. No design may be best in every zone, and each of the six diets
  must support a full life.
- Tips: find the biggest problem, try small changes, return the best two or three in ready-written words.

### B2 Valley and sky
- **First, a throwaway forest scene on the real Pixel 6** measures how much it can draw at 30 fps, and again
  when warm. The user runs it. Over plain http a phone gets WebGL2, so that is the main result.
  Done December 29, 2026: 35 frames a second without plants, and 12 to 13 warm with all of them. Fewer pixels didn't
  help. So Low aims for at most 0.25 M triangles and 60 drawings for everything on screen, as a first guess. See
  [the results](https://github.com/stevelikesmusic/terrain/blob/main/docs/look-tests/pixel-6-forest.md).
- A 500 m river valley: riverbank, deep water, forest floor, canopy and ridge. West to east: a ridge about 70 m
  high, forest sloping down, a 40 m river with a deep pool in the south, then more forest. A ridge spring
  feeds a stream, and the forest has pools, so water is never too far.
- One map in `shared/world` holds ground height, water and zone. The server and every device read the same map,
  and nearby ground is drawn exactly as the rules see it. Its version stops an old device using the wrong map.
- Trees come here. Walking along high branches comes with climbing in J3.
- **Plants stay when you reach them** (approved by the user, December 30, 2026), right after the tree trunks. Nothing beside or
  behind your creature is cleared, and low plants never are. A tree that hides your creature fades to partly see-through, and the
  camera never moves because of a plant. The user tries this before the next part starts.
- **From the user's try-out** (December 30, 2026): the plants, trunks and first animals feel good. Plants with big leaves thin out like
  bushes too. Creatures and animals no longer pass through each other, and nobody can be trapped. Tails and long bodies bend round
  trunks.
- **Later: a second round on collisions** (user, December 30, 2026, on solid animals: "We'll improve the collision system in another
  iteration, but this is good for now"). Ask what they'd like to change before it starts.
  Known so far: at a run a tail can cut through a trunk for a moment, a legless body bends sharply round a tree, and creatures can
  still get deep into an animal on a slow connection. Round a thin sapling a long tail can stay through the stem for up to 1.4 seconds
  when circling it on purpose, and the longest tail can jump half a metre in one frame at a run.
- **Changed after the user tried plants that move** (December 30, 2026): grass that parts and lies flat stays. Saplings don't tip: they
  stop a creature as trees do. Bushes, flowers, ferns and big leaves stay still until something else is designed with the user.
- **The world responds to creatures** (approved by the user, December 30, 2026), right after that. Grass parts and lies down under a
  body or a foot, and rises again after it. A legless body leaves a trail for a moment. Ripples in water, falling leaves and
  rustling come later. It is only what the screen shows, for every creature in sight. Low gets a simpler version.
- **Later: the far woods** (user, December 30, 2026: "The angular boulders look a little odd in that they disappear as we get
  closer"). The simple crowns seen from far off give way to the real trees at 90 to 140 metres. In the look pass, give them a
  shape closer to a tree's and make the change harder to see. The full forest and its saplings are fine as they are.
- **Trees, shrubs, ferns and grass come right after the sky** (decided December 29, 2026), starting with the ones made
  for the look tests. They are scenery, dense in the forest and sparse on the ridge. How dense they are on High and on
  Low are easy numbers to change, and the Pixel 6 forest test settles Low. Plants to eat come in B3.
- Sun, moon with phases, stars and drifting clouds. Light, shadows, fog and color follow the time.
  Rain falls only from rain clouds. One server clock per terrain, saved, and stopped when nobody plays.
- Low keeps all of the sky in simpler form. Night is always readable.
- **The user likes the first sky** (December 29, 2026) and wants three things improved later. In the look pass: a sun and
  moon that glow and light the haze around them convincingly, and stars that shine as soft points of different
  brightness, since they are plain triangles now. After that, before J4: clouds that look more like clouds.
- At least 30 fps on the Pixel 6 on Low with a creature in view, and 60 on the Mac on High.

### B3 Food, water and climate
- 12 invented plants, leaf litter, fungi and drinking places. Food for all six diets. Wrong food makes
  a creature queasy.
- **Grass, leafy plants and the leaves of trees can be eaten too** (user, December 31, 2026), right after the first three plants with fruit. They give
  little for each bite. Different foods give different elements later (1B), so each food says what it is and what it gives.
- Temperature by zone, time and weather. Cold-blooded creatures slow down at night and bask at sunrise.
- Regions track plants, animals and soil in simple form. Overeating thins plants, and rest restores them.
- **Known balance problem to settle here:** in the B1 simulator, cold blood beats warm blood and the omnivore beats
  every other diet on land. With real distances, tests must show that warm blood wins somewhere cold, and that
  each specialist diet beats the omnivore in at least one zone. Check again after B4 adds predators and night
  danger.

### B4 Animals and danger
**First version, before B3 (builder):** three kinds of peaceful grazers, about 12 animals in all, each at home in its own part of the
valley. They wander together, graze, rest, look up when a creature comes close, and move off when it comes too fast or too near. Nobody
is hurt and nothing is eaten up yet. Predators wait until creatures have health (J2), and real feeding waits for B3.

**The whole of it:**
- 4 grazers, 2 predators, 2 fish and 3 insects, using the A1 body system where they have legs.
- They feed, drink, rest, flee, warn, hunt and avoid. Some are active only at night.
- Predators always signal before attacking and run when driven off. Babies are protected.
- Prey fades into light. No species can disappear for good.

## 7. Joined pieces

- **J1 First walk.** builder: creature in the real world, camera, controls. builder-2: ground, water and
  collision. The user builds a creature and explores the valley.
  - **Water, one piece:** creatures wade and slow down in the shallows, then float and swim in deep water, at the swimming speed
    the biology already gives each body. Swimming has its own movement. Under the surface the light is murky, and the camera
    works there too. The server decides where a creature is, as on land. Diving skills, running out of air and
    combinations come later.
  - **Galloping, the next piece:** the body decides the style. Long, bendy four-legged creatures gallop, short-legged ones trot, and
    some two-legged ones may hop. Feet don't slide while one rhythm turns into another. This replaces "later, if at all" in
    [How bodies move](https://github.com/stevelikesmusic/terrain/blob/main/docs/superpowers/specs/2026-12-29-body-movement.md).
- **Later: seeing how your creature is doing, and what things are** (user, December 31, 2026). A display of its needs and energy, and a plant or an animal
  that the player taps or clicks shows what it is and which elements it gives. Plan it with the user, once there is more than hunger and
  thirst to show. Readable at 7, with few words, on a phone too.
- **Later: arms for two-legged creatures** (user, December 31, 2026). Plan it with the user as a task of its own: how arms are made in the creature
  builder, what they cost, what they can do (reach, pick, hold, climb, dig) and how they move as it walks, runs, swims and eats.
- **Playtest question for J2:** do meals and drinks feel like constant errands? If so, make each last longer.
- **J2 First life.** builder: nest, egg, redesign, family tree. builder-2: needs, health, aging, danger and
  the balance of a 45-minute life. Skills, parts, designs and discoveries all survive death.
- **J3 Skills.** The 21 skills that 1A can support; venom, resist, glide and fly come in 1B. Nine standout
  combinations. Skills and combinations are data with tags, not special cases. builder: movement skills,
  defense and calls. builder-2: senses, feeding, climate and discoveries. Also the three ready-made valleys.
- **Before J4: a slow phone's old page can take the game back** (found December 30, 2026). If a phone lost its first answer and joins again
  by itself, the server can take it for newer than a device opened seconds later. Rare, and reloading the other device takes the game
  back. [What we know](https://github.com/stevelikesmusic/terrain/pull/82#issuecomment-8232516385).
- **J4 Ready for kids.** Sound, icons and reading level; security test; long-play test of two hours; real
  device tests; every 1A item in the design's "Done when" list. An iPad must be borrowed first.

## 8. When the user is needed

- Try F1 on the Pixel 6.
- See A1's result, and choose shape limits if any are needed.
- Play A2, J1, J2, J3 and J4, and say what feels wrong.
- Borrow an iPad before J4.

## 9. Not in 1A

Playing with friends, terrain building, other biomes, venom, elements, shells, exoskeletons, flight, partners,
pouches, live young, typed names, movement styles and online hosting. The server already supports several
players so friends can be added without a rebuild.
