# Later: a second round on collisions

Not started, and nobody has it yet. The user wants to hear about it before it begins. On December 31, 2026, after trying [109](https://github.com/stevelikesmusic/terrain/pull/109), the user said that what is there is
good enough for now, and: "It'd be nice if tails blocked too but it'd also be nice if both creatures bumped off one another. We can update the collision detection and response later though."

## What the user wants
1. **Tails block too**, for players and animals. What it takes is in 109 under "Tails". Now, tails also go through trunks and saplings.
2. **Both creatures bump off one another.** Today the one who walks slides around, and the one who stands is never moved. To be designed, with an early film for the user:
   - How far does each one move? Does weight count, so that a big creature moves less than a tiny one?
   - Is it a soft nudge, or a bounce that children find funny? Does it look different at a walk and at a run?
   - It must not become a way to push others around: into water, off a bank, away from food, or against a trunk. In 109, friends who stand are never moved, on purpose.
   - Nobody may be trapped, and the way out from 109 (keep pushing, and you get through) has to stay.

## Faults that belong here
- Legless creatures sink into animals on a slow link.
- On a very poor link (over half a second there and back), a plodder or peeper that stands still can walk through a player for about a second: `server/animals/step-aside.ts` chooses its way out from where the
  player was.
- Two who run straight at each other can brush through each other for less than half a second. In a crowd of 8 or more, some slip through now and then.
