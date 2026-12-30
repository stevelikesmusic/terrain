# How bodies move

For A1, after the look-test creature is in the valley and before skin. The user's words on the first walking page:
"No movement of the body. So everything is stiff and unnatural." The legless one "simply glides", and "left and right
sides shouldn't be synchronized by default."

This combines two research reports. **[S]** marks what a source we opened says. Everything else is a starting guess,
to be judged by eye.

## 1. Rhythm

- **Left and right of a pair are always half a cycle apart.** They move together only in a hop, bound or gallop, which
  comes in J1, after water and swimming (user, December 30, 2026).
- **A wave runs from the rear pair to the front on each side.** For pair `i`, counted from the rear:
  `phase = i × offset + (right ? 0.5 : 0)`. The offset grows with speed up to 0.5, and time on the ground falls. Four
  legs: 0.25 walking, 0.5 trotting. Six: 1/6 slow, 1/3, then 1/2 [S]. Eight: 1/8 or a little more, then 1/2.
- **All legs on one side nearly together is not a default.** 13 of 19 test bodies did this, because crowded legs were
  put in step. Prefer a few more bumping legs to that rhythm. It is the last resort.
- The cycle moves on with distance travelled, not time. Each creature starts at its own moment, so that friends don't
  march in step.
- Big creatures step less often. For mammals, steps a second fall with mass to the power 0.15 [S].

## 2. Body from the feet

Each pair of legs moves its own part of the spine. A foot's load rises and falls while it is on the ground.

| Movement | How often | Start with |
|---|---|---|
| Up and down | Twice a cycle. Walking: highest over the standing leg. Running: lowest there [S] | 4 to 8% of leg length |
| Sideways, toward the standing leg | Once a cycle [S] | 5 to 15% of hip width |
| Roll, dropping the lifted side | Once a cycle | 3 to 6° |
| Turning of hips and shoulders | Once a cycle | 5 to 10° |

- With several pairs, hips and shoulders then twist against each other by themselves.
- **The spine** is a smooth curve through the pairs. It bends sideways in a walk, as a wave from front to back [S].
  Low, sprawling bodies bend much more, around 25° at the hips.
- **Lean** into turns, forward when speeding up and back when slowing, at most about 10°.
- **Slopes:** each pair sets its own height, and the tilt follows.
- Heavy bodies bob less for their size.

## 3. Slithering

- Each segment follows the path of the head, stored by distance, with a sideways wave fixed to the ground. The wave
  then passes along the body at exactly the travelling speed, so the body doesn't skate, and it stops when the
  creature does.
- Start with a wavelength of 0.4 to 0.7 body lengths and a width of about 0.1 to each side (milk snakes: 0.4 and 0.1
  [S]), small at the head and full by the middle.
- Turning on the spot, backing up and very sharp turns need their own answer: bend the front toward the new heading,
  and limit how tightly a thick body can curl.

## 4. Tail, neck and head

- The tail follows late, more so toward the tip, and swings a little against the hips.
- The head is steadier than the body: the neck cancels about 60% of the bob and roll. It turns before the body does.
- These only follow. They never push the body back.

## 5. Standing still

Breathing (1 to 3% of the chest, about every 4 seconds), a shift of weight every 4 to 8 seconds, and a look around
every 2 to 6. All of it fades out as the creature speeds up, and starts at different moments for each creature.

## 6. Rules that keep it sound

- **Order for each frame:** place and heading from the server, smoothed; cycle; footfalls, fixed in the world; body;
  reach correction; legs; then tail, neck and head.
- **Reach correction**, from Johansen's thesis [S]. For each leg, find the hip height that keeps its usual bend, and the
  highest it can reach. With `a` = average usual − lowest usual, and `b` = lowest highest − lowest usual, the height is
  `lowest usual + a·b / (a + b)`, or `lowest usual` when `a + b` is 0. It comes after every movement of the body.
- Springs step in small fixed times. The place where a foot lands is worked out for the moment it lands, not for the
  end of the frame.
- Every amount above is one named number, so that it can be tuned while watching.

## Checks

Automatic: feet still don't slide, no leg stretches past its reach, and the result is the same at 16, 33, 50 and 100 ms
frames. Left and right are half a cycle apart for every body, and no body with room for another rhythm moves all legs of
one side together. A slithering segment passes over the same ground as the one before it. The body actually moves:
up and down, sideways, and along the spine. 24 creatures stay within the time for one frame.

By eye: the user watches walking, running, turning and standing, next to the look-test creature.

## Sources opened

- Games and animation: [Spore](https://www.cse.chalmers.se/edu/year/2011/course/TDA361/Advanced%20Computer%20Graphics/027-hecker%20copy.pdf),
  [Johansen's thesis](https://runevision.com/thesis/rune_skovbo_johansen_thesis.pdf),
  [spines from virtual pelvises](https://www.ahmadabdulkarim.com/wp-content/uploads/2014/02/AAK-GenericSpineAndPseudoPhysics.pdf),
  [springs](https://theorangeduck.com/page/spring-roll-call), [fixed time steps](https://gafferongames.com/post/fix_your_timestep/).
- Animals: [rhythms of many-legged animals](https://ar5iv.labs.arxiv.org/html/2104.01203),
  [human walking](https://ouhsc.edu/bserdac/dthompso/web/gait/knmatics/gait.htm), [running](https://pmc.ncbi.nlm.nih.gov/articles/PMC2231007),
  [spines of four-legged animals](https://carrier.biology.utah.edu/Dave's%20PDF/Schilling%20epaxial%20muscles.pdf),
  [snakes](https://math.nyu.edu/~shelley/papers/HNSS2009.pdf), [body size](https://pmc.ncbi.nlm.nih.gov/articles/PMC4933880).
