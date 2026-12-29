import type { Design, Organs } from '../design/format.ts';
import type { Tuning } from '../tuning/tuning.ts';

export type OrgansTuning = Pick<Tuning, 'organs'>;

/** What the chest holds, in the same percent points as the organs. A deeper chest holds more. */
export function chestRoom({ spine }: Design, { organs }: OrgansTuning): number {
  const length = spine.reduce((sum, s) => sum + s.length, 0);
  const depth = spine.reduce((sum, s) => sum + s.depth * s.length, 0) / length;
  return (organs.chestRoom * depth) / 100;
}

/**
 * The organs as they work. Heart, lungs, gills and stomach share the chest, so when together they are more than
 * it holds, each works as if that much smaller. The brain is in the head.
 */
export function workingOrgans(design: Design, tuning: OrgansTuning): Organs {
  const { heart, lungs, gills, stomach } = design.organs;
  const share = Math.min(1, chestRoom(design, tuning) / (heart + lungs + gills + stomach));
  return {
    ...design.organs,
    heart: heart * share,
    lungs: lungs * share,
    gills: gills * share,
    stomach: stomach * share,
  };
}
