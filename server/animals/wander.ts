import { type Activity, type Around, apart, type Spot } from './animal.ts';

/** Near enough to where it was going. */
const THERE = 0.6;
/** So many places are thought of before it stays where it is. */
const TRIES = 12;
/** After this many times as long as the straight way takes, it gives up. */
const PATIENCE = 3;

/** Goes to a free place near where the group grazes. The further away the group is, the more it feels like it. */
export const wander: Activity = {
  appeal: ({ place }, { spot, temper }) => (apart(place, spot) > temper.togetherMetres ? 20 : 1.5),
  begin({ place, pace }, around) {
    const to = freePlace(place, around);
    const share = around.temper.strollShare * (0.8 + 0.4 * around.chance());
    let left = to ? (PATIENCE * apart(place, to)) / (pace.walkMetresPerSecond * share) + 2 : 0;
    return {
      goal: to,
      next(animal, _, seconds) {
        left -= seconds;
        return to && left > 0 && apart(animal.place, to) > THERE ? { to, share } : undefined;
      },
    };
  },
};

function freePlace(from: Spot, { spot, temper, mates, taken, footing, chance }: Around) {
  for (let i = 0; i < TRIES; i++) {
    // Even all over the circle, and not crowded in the middle.
    const [far, way] = [temper.togetherMetres * Math.sqrt(chance()), 2 * Math.PI * chance()];
    const to = { x: spot.x + far * Math.sin(way), z: spot.z + far * Math.cos(way) };
    const isFree = [...mates, ...taken].every((mate) => apart(mate, to) > temper.apartMetres);
    if (isFree && apart(from, to) > 2 * THERE && footing.isFirm(to) && footing.isDryTo(from, to))
      return to;
  }
  return undefined;
}
