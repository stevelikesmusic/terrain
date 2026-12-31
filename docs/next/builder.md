# Next task for `builder`: swimming and eyes, then hatching and growing up in the valley

You make the creatures of Terrain. How a creature looks at each age is done in
[100](https://github.com/stevelikesmusic/terrain/pull/100), and hopping, galloping and closer animals in
[102](https://github.com/stevelikesmusic/terrain/pull/102). Your handoff is in the comments of 102: read it first.

**Why:** a child should see their own creature hatch from an egg, be small in a big valley, and watch it grow. This begins "First life" (J2) in the
[stage 1A plan](../superpowers/plans/2026-12-28-stage-1a-plan.md). **This step goes from the egg to the grown creature.** Growing old, the gentle
goodbye, the nest and the next generation come after it.

Work in your worktree `~/dev/terrain-own-walk`, on a new branch from `origin/main` for each pull request. Films or pictures that `leader` or the user
needs go on a branch, since the worktree is deleted once its work is merged.

## First: what the user found (December 31, 2026)
Two steps before hatching, since the user is playing with these now. **Start with step 1**, and stop for a handoff when both of its pull requests are approved.

**1. Swimming that looks like swimming**
The user: "Paddling for swimming shouldn't look like walking. We want a different animation that communicates swimming. You'll need to research how to animate
animals with different legs to get the swimming motion right. Right now, it just looks like walking slowly in the water." Legless creatures and the bob are
good: keep both.

*Why it looks like a walk:* `paddled` in `client/creature/swims/paddle.ts` swings a foot 0.3 of a leg back and forth, always 0.72 of a leg below its hip, in the
plane it walks in, left and right in turn. The body rides level, and the water does nothing.

*Ways to swim*, chosen by the body as `gaits/` does it: one small file each, with `suits`, in a list. The numbers are a start, judge them by eye.

| Way | Which bodies | Legs | Body |
|---|---|---|---|
| **Tail wave** (crocodile, water dragon) | a long tail, with any legs | Folded flat back along the sides. They only steer in turns and push at the start | The wave grows from the hips to the tip, 1 to 2.5 a second. The head is low and steady |
| **Frog kick** | two legs, or hind legs much longer than the front ones | Both together: knees draw up and out, feet sweep out and back in an arc, legs snap together and trail straight. Kick 20%, glide 45%, draw up 35%, one in 0.8 to 1.4 s. Front legs lie against the chest | Shoots ahead at the kick, stretches and sinks a little in the glide |
| **Rowing** (turtle, duck) | short legs on a wide body | Out to the sides, in a flat arc: the foot broad as it pushes back, edge-on and a little higher on its way forward. Push 40%, 1 to 1.5 a second. With many legs, a ripple from back to front | Level, turning and rolling slightly with each stroke |
| **Dog paddle** | all others on four legs or more | A tall oval, 15 to 30 degrees out to the side: reaching far ahead near the surface, pushing down and back nearly straight, then folded tight and high on the way forward. Push 35%, way forward 65%. Not in the order of a walk: front and hind legs have a rhythm of their own | Nose up by 10 to 25 degrees, rump low, the tail trailing |

*For every way:*
- **Pushing and coming back never look alike**: fast and stretched, then slow and folded. Real dogs and horses take about a third of a stroke to push.
- **The body surges with each push and slows after it**, and the bob follows the strokes. That is only drawn: the place the server says stays right on
  average, and the camera stays calm.
- Bodies lie stretched out in the water, with only the head, the upper back and perhaps the tail above it.
- Bigger bodies stroke more slowly. Standing still in the water, every way becomes a gentle treading, out to the sides.
- Turning, stopping, and going in and out of the water are smooth, from every way to swim.
- **Six and eight legs swim as well as four** (asked for by the user, December 31): the pairs ripple from back to front, and the legs of neighbouring pairs keep
  clear of each other, also when they sit close together as they do when a child adds legs to the first creature. The film shows both.

*The water answers*, in a pull request after the first: a wake in a V behind the swimmer, a ring or small splash at each push, ripples round one who stays in place,
and bubbles at the feet under water. They grow with speed and size, and animals make them too. On Low a simpler kind. Ask `builder-2` before you change how the
water is drawn.

**First goal of that pull request: the legs can be seen.** In the valley they are hardly visible through the water from the player's camera, as the films of
[103](https://github.com/stevelikesmusic/terrain/pull/103) show. Try water that is a little clearer in its top metre near the camera, on High and on Low, and still deep further down.

*It is judged from where players look*: from behind and above, and then from under water. **Show `leader` a short film of each way to swim, from both places, before you
polish**, beside the same body walking. If someone could take one for the other, it isn't done. Test what tells them apart: the push takes less time than the way
back, feet go out to the side, a folded leg is much shorter than a stretched one, and legs with a long tail stay still.

*Sources:* [dogs](https://sicb.org/?p=20060), [horses](https://www.frontiersin.org/articles/10.3389/fvets.2021.752375/full),
[frogs](https://cob.silverchair.com/jeb/article-pdf/217/20/3637/1885698/3637.pdf), [turtles](https://pmc.ncbi.nlm.nih.gov/articles/PMC3561774),
[water dragons](https://dinosaurs.group.uq.edu.au/files/2245/Ringma_Salisbury_2014%20%281%29.pdf). The order of the feet, the angles and most times in the table are our
own choice, not from them.

**Then: six and eight legs on land.** Their feet go up to 16 cm into each other as they walk, found while making 103. Give them room as you did for swimming: each body
finds once how far its legs can swing. Walking, running, turning and all ages, with pairs added as the creature builder adds them. A pull request of its own, before the eyes.

**2. Eyes that are alive**
- "The eyes need to be as expressive as they were in the demo." The demo is `client/look-creature/` (`motion.ts`, `skin.ts`, `body.ts`): lids that blink,
  a look that wanders and rests on things, wide and narrow eyes, a shine. Bring that to every creature and animal in the valley and in the creature
  builder, for every style and size of eye, at a cost that Low can carry.
- The eyes show how a creature feels, from what the game knows already: curious, calm, alarmed, eating or drinking content, thirsty and worn out, never
  frightening.
- **Each age has its own eyes.** "We need to do more for the old version. Maybe something with the eyes. I want the eyes to reflect the older age as well."
  Babies: large, round and bright. Elders: softer, heavier lids, a slower blink, a warm and wise look, with a few more signs of age that suit
  every body, such as a paler brow or a slower, lower bearing. Never sick or sad.
- The babies' looks and sizes are approved: `hatchSize` stays at 0.35.
- **Show `leader` a short film or pictures early**, with the demo beside it: baby, adult and elder, and two or three feelings.

Then go on with hatching. It was begun on the branch `creature-ages`, with a `HANDOFF.md` there:

## What to make
- **The server keeps how long each creature has been played**, saved with the game. Time stands still while the player is away. `ageAt` in
  `shared/biology/age.ts` has the rules for size and pace: a baby for 4 minutes, young for 6 more, then grown. Use them as they are. **It stops at grown
  for now**, since nobody may grow old before there is a next generation.
- **Nobody loses what they have.** A creature that was saved before this is grown and stays grown. Shaping a creature again keeps its age.
- **A player's first creature hatches.** An egg lies in the valley where the player starts, rocks, cracks softly and opens, and the baby stands up. It takes a
  few seconds, a press skips it, and it's calm for players who ask for less motion. The egg has the creature's colors. Nothing in it hints at where
  eggs come from.
- **Small bodies are really small**: size, pace, how much room they take beside trunks and animals, how deep they stand and float in water, and how far they
  reach to drink. The server and the device use the same size at the same step, as with thirst (`shared/movement/slowed.ts`), so that nobody is
  pulled back while growing. Growing beside a trunk or an animal never gets anyone stuck.
- **The camera comes closer to a baby** and moves away as it grows, so the baby can be seen well, also in high grass. The player's own zoom stays theirs.
- **Others see it too**: a friend's device is told how old the creature is, as far as it needs that to draw it.
- When a creature becomes young, and when it is grown, a small sign shows it, without words: gentle, and only once.

`builder-2` adds hunger in `server/needs/` with [101](https://github.com/stevelikesmusic/terrain/pull/101): build on that. A baby's needs follow from its size in the biology rules. A baby is protected:
thirst makes it slower, and no more.

## Pull requests
1. The server's side: age, saving, size and pace. It changes saved games and the server's rules, so `leader` reads it.
2. The screen: the egg, the baby in the valley, the camera and the signs.

They go in together, so build the second on the first. **Show `leader` a short film of the hatching early**: the user will want a say in it.

## Checks
- Tests first, for **real use cases** (rule 7 in CLAUDE.md): a new player hatches, walks, drinks and grows up; one leaves as a baby and comes back the next day; an
  old saved game opens; one shapes the creature while it is young; one grows while standing in a narrow gap between trunks, beside an animal, and
  while swimming; one on a slow link.
- Bodies children would make: the first creature, a tall one, a legless one, one on two legs.
- One browser test at most. Mutation testing has 20 minutes: keep what `walk.ts` needs small. A test may take 30 seconds on GitHub.
- Existing browser tests and dev tools must not wait ten minutes for a grown creature: give tests a grown one, and give the user a quick way to see a whole
  childhood in a minute or two in the dev server, that isn't in the built game.
- No speed tests until `leader` says the Mac is quiet.

## Not in this task
Elders, dying, the nest, the family tree, choosing boy or girl, babies of animals, and sounds.

## How
Commit and push after each working step. The repository is public: no names of children, invites, addresses or personal folder paths in anything you post.
Ask `reviewer` for each review, and message `leader` when a pull request is approved and green, or when you're blocked. Then stop, and ask `leader` for the
next step.
