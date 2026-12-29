import type { Design } from '@terrain/shared/design/format.ts';
import type { Place } from '@terrain/shared/movement/walk.ts';
import { strideMetres } from '@terrain/shared/movement/stride.ts';
import type { Tuning } from '@terrain/shared/tuning/tuning.ts';
import * as fc from 'fast-check';
import { touching } from '../../creature/overlap.ts';
import { Walking } from '../../creature/walking.ts';

// To become a tuning number, once the walk is right.
export const MOST_STEPS_PER_SECOND = 5;
/** Shares of full speed. */
export const SPEEDS = { stand: 0, slow: 0.1, walk: 0.35, run: 1 };

export interface Walker {
  design: Design;
  walking: Walking;
  /** Metres a second at a full run. */
  full: number;
  /** What to know about it when judging it. */
  notes: string[];
  touches: boolean;
  slowed: boolean;
}

export const START: Place = { x: 0, z: 0, heading: 0 };

export function walker(design: Design, tuning: Tuning): Walker {
  const settings = { stride: tuning.stride, mostStepsPerSecond: MOST_STEPS_PER_SECOND };
  const walking = new Walking(design, settings, START);
  const stride = strideMetres(design, tuning);
  const roomy = { ...tuning, stride: { ...tuning.stride, crowdedSweep: 1000 } };
  const slowed = stride > 0 && stride < strideMetres(design, roomy) / 2;
  const full = MOST_STEPS_PER_SECOND * stride;
  const { carriedBy, legs } = walking.body();
  const hanging = legs.filter(({ onGround }) => !onGround).length;
  const touches = touchesWalking(new Walking(design, settings, START), full);
  const notes: string[] = [];
  if (carriedBy !== 'legs') notes.push('lies on its belly');
  else if (hanging > 0) notes.push(`${hanging} hanging legs`);
  if (slowed) notes.push('under half its speed');
  if (touches) notes.push('legs touch');
  return { design, walking, full, notes, touches, slowed };
}

/** Whether legs touch on a straight line, slowly, at a walk or at a run. */
function touchesWalking(walking: Walking, full: number) {
  let z = 0;
  for (const share of [SPEEDS.slow, SPEEDS.walk, SPEEDS.run])
    for (let i = 0; i < 60; i++) {
      z += (full * share) / 30;
      walking.move({ ...START, z }, 1 / 30);
      if (i > 20 && i % 2 === 0 && touching(walking.body().volumes).length > 0) return true;
    }
  return false;
}

/** The same bodies every time for the same seed. */
export async function some(
  arbitrary: fc.Arbitrary<Design>,
  count: number,
  seed: number,
): Promise<Design[]> {
  const designs: Design[] = [];
  const keep = (design: Design) => void designs.push(design);
  await fc.assert(fc.property(arbitrary, keep), { numRuns: count, seed });
  return designs;
}
