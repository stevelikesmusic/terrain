# Terrain look test 2: bodies and movement (THROWAWAY)

Same roles, limits and look target as BRIEF.md. The user likes the direction of test 1 and wants
rendering and animation cleaned up. Work on a new git branch, `bodies`, from the current state.

## The question this answers
Can one body system produce very different creatures that move well and never break?
A clear "no, because..." or "yes, but only within these limits" is a useful result.

## Part A: fix what test 1 got wrong
1. **Holes behind the hind knees** on a slim, long-legged creature (user, refs/user-knee-holes.png).
2. **Skin step at chest and foreleg** when tall + stocky runs (refs/tear.jpg).
3. **Legs sinking into belly and each other** at a run (refs/fold.jpg).
4. **Front legs skip around before settling into a walk or run** (user). Starting, stopping,
   walk-to-run, run-to-walk and turning must all blend cleanly.
5. **Run is stiff and floaty.** Wanted: weight, spine flex, hip and shoulder drive, a push-off
   and a landing, head and tail follow-through. Walk gets the same pass.
Find the shared cause of 1 to 3 (skin weights, joint volume, or how the mesh is made) rather than
patching each view.

## Part B: prove different bodies
Same mesher, skinning, materials and movement system; no separate hand-built creature per body.
1. The current four-legged creature.
2. A six-legged creature with a clearly different silhouette and a believable gait.
3. A legless creature that moves by its body (slither or similar), following the ground.
A switcher changes body live. The three sliders work on each; leg length becomes body length on
the legless one. Two legs is a bonus only if it comes cheaply.

## Out of scope
New scenery, more sliders, biology simulation, UI polish, final skin or face detail.

## Done when
- An automated sweep covers every body x slider extremes and midpoints x idle, walk, run, turn,
  start and stop. It checks for open edges or holes, badly stretched or flipped triangles, limbs
  passing through the body or each other, foot slip, and sudden joint jumps between frames.
  First show it catches the test 1 defects on the old build, then that the new build passes.
  Report thresholds and failures plainly.
- builder has also looked at side, front and rear views in motion, not only at the numbers.
- Clean perf numbers for each body, High and Low, WebGPU and WebGL2, on a quiet machine. Close or
  stop only your own processes. If the machine is busy, say so.
- Contact sheets of walk and run for each body in `shots2/`. NOTES-2.md covers what works, the
  limits of the body system, and what a freeform builder would still need.

## Review
reviewer, two rounds at most. Do not rely only on the sweep: drive each body by hand with varied
input, and look behind knees, armpits, groin, neck and belly at extremes. Compare against each Part A
item by name. Then send leader a verdict that answers the question above.
