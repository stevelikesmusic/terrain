import type { Age } from '@terrain/shared/biology/age.ts';
import type { Design } from '@terrain/shared/design/format.ts';
import {
  ankleHeight,
  besideHip,
  canReach,
  COMFORTABLE,
  hipOf,
  type Limb,
  leastHeight,
  limbsOf,
  type Pose,
  stanceOf,
} from '@terrain/shared/movement/stance.ts';
import { trunkAt } from '@terrain/shared/movement/trunk.ts';
import { atAge } from './at-age.ts';
import { quickStanding, type StandingBody, standingIn } from './standing.ts';

/** How exactly the greatest height is found: each look halves what is left. */
const LOOKS = 12;

/**
 * How a creature of this age stands: on the legs that carry it when it is grown, and leaning as it does then. Only how
 * high suits the legs it has now. So it never changes its way to stand while it grows.
 */
export function standingAtAge(design: Design, now: Age): StandingBody {
  const body = atAge(design, now);
  if (body === design) return quickStanding(design);
  const stance = stanceOf(design);
  if (stance.carriedBy === 'belly') return standingIn(body, undefined);
  const { tilt, height } = stance.poses[0] as Pose;
  const [grown, then] = [design, body].map((one) => heightsOf(one, tilt, stance.legs)) as [
    Heights,
    Heights,
  ];
  // It stands as far above or below what is easy for its legs as it does when it is grown.
  const wish = then.easy + (height - grown.easy) * now.size;
  return standingIn(body, { tilt, height: Math.max(then.least, Math.min(then.most, wish)) });
}

interface Heights {
  /** For nothing to be in the ground. */
  least: number;
  /** For all of these legs to reach it. */
  most: number;
  /** For the leg that is folded most easily. */
  easy: number;
}

function heightsOf(design: Design, tilt: number, legs: number[]): Heights {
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
  const allReach = (height: number) =>
    standing.every(({ limb, hip }) => {
      const at = { ...hip, y: hip.y + height };
      return canReach(limb, at, besideHip(limb, at));
    });
  let [reached, missed] = [least, least + Math.max(...standing.map(({ limb }) => limb.length))];
  for (let look = 0; look < LOOKS; look++) {
    const middle = (reached + missed) / 2;
    if (allReach(middle)) reached = middle;
    else missed = middle;
  }
  return { least, most: reached, easy };
}
