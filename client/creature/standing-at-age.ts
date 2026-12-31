import type { Age } from '@terrain/shared/biology/age.ts';
import type { Design } from '@terrain/shared/design/format.ts';
import { type Pose, stanceOf } from '@terrain/shared/movement/stance.ts';
import { atAge } from './at-age.ts';
import { type Heights, heightsOf } from './heights.ts';
import { quickStanding, type StandingBody, standingIn } from './standing.ts';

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
