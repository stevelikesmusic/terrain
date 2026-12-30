import { type Activity, type Animal, type Around, about, apart, STANDS } from './animal.ts';

/** How far to either side of straight ahead it steps to its next mouthful, in radians. */
const ASIDE = 0.7;
/** It looks this much further than it steps, so that it never stops right in front of something. */
const BEYOND = 1;
/** With the group's spot this many times as far away as they spread, it is left behind, and is done this much sooner. */
const FAR_OFF = 1.5;
const HURRIES = 3;
const EATS = { eats: true };

/** Eats, and takes a few steps on after every mouthful. Food doesn't run out yet. */
export const graze: Activity = {
  appeal: () => 2,
  begin(_, { temper, chance }) {
    let left = about(temper.grazeSeconds, chance);
    let chews = about(temper.mouthfulSeconds, chance);
    let step: Step | undefined;
    return {
      next(animal, around, seconds) {
        const { spot } = around;
        const isLeftBehind = apart(animal.place, spot) > FAR_OFF * temper.togetherMetres;
        left -= seconds * (isLeftBehind ? HURRIES : 1);
        chews -= seconds;
        if (left <= 0) return undefined;
        if (chews <= 0) {
          step = nextStep(animal, around);
          chews = about(temper.mouthfulSeconds, chance);
        }
        if (step && apart(animal.place, step.from) >= temper.stepMetres) step = undefined;
        return { ...(step ? { to: step.to, share: temper.strollShare } : STANDS), mind: EATS };
      },
    };
  },
};

type Step = Record<'from' | 'to', { x: number; z: number }>;

/** Somewhere ahead, or else further and further to the side, unless there is no room at all. */
function nextStep({ place }: Animal, around: Around): Step | undefined {
  const { temper, spot, mates, footing, chance } = around;
  const far = temper.stepMetres + BEYOND;
  for (let aside = ASIDE; aside < Math.PI; aside += ASIDE) {
    const way = place.heading + aside * (2 * chance() - 1);
    const to = { x: place.x + far * Math.sin(way), z: place.z + far * Math.cos(way) };
    const isFree = mates.every((mate) => apart(mate, to) > temper.apartMetres);
    // It doesn't graze its way out of the group.
    const isNear = apart(to, spot) < Math.max(temper.togetherMetres, apart(place, spot));
    if (isFree && isNear && footing.isFirm(to) && footing.isDryTo(place, to))
      return { from: place, to };
  }
  return undefined;
}
