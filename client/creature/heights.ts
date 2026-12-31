import type { Design } from '@terrain/shared/design/format.ts';
import {
  ankleHeight,
  besideHip,
  COMFORTABLE,
  canReach,
  hipOf,
  type Limb,
  leastHeight,
  limbsOf,
} from '@terrain/shared/movement/stance.ts';
import { trunkAt } from '@terrain/shared/movement/trunk.ts';

/** How exactly the greatest height is found: each look halves what is left. */
const LOOKS = 12;

/** How high a body can stand that leans like this, on these legs. */
export interface Heights {
  /** For nothing to be in the ground. */
  least: number;
  /** For all of these legs to reach it. When they are too short even for the least height, it is that one. */
  most: number;
  /** For the leg that is folded most easily. */
  easy: number;
  /** Whether all of these legs reach the ground when it stands this high. */
  reach(height: number): boolean;
}

export function heightsOf(design: Design, tilt: number, legs: number[]): Heights {
  const limbs = limbsOf(design);
  const low = trunkAt(design, tilt, 0);
  const hips = limbs.map((limb) => hipOf(low, limb));
  const least = leastHeight(low, limbs, hips) + 0.01;
  const standing = limbs.flatMap((limb, i) => {
    const hip = hips[i];
    return hip && legs.includes(limb.id) ? [{ limb, hip }] : [];
  });
  const easyFor = (limb: Limb, hip: { y: number }) =>
    limb.length * COMFORTABLE + ankleHeight(limb) - hip.y;
  const easy = Math.min(...standing.map(({ limb, hip }) => easyFor(limb, hip)));
  const reach = (height: number) =>
    standing.every(({ limb, hip }) => {
      const at = { ...hip, y: hip.y + height };
      return canReach(limb, at, besideHip(limb, at));
    });
  let [reached, missed] = [least, least + Math.max(...standing.map(({ limb }) => limb.length))];
  for (let look = 0; look < LOOKS; look++) {
    const middle = (reached + missed) / 2;
    if (reach(middle)) reached = middle;
    else missed = middle;
  }
  return { least, most: reached, easy, reach };
}
