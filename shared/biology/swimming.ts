import type { Design } from '../design/format.ts';
import { starter } from '../design/starter.ts';
import { draughtOf } from '../movement/draught.ts';
import type { Swimming } from '../movement/walk.ts';
import type { Tuning } from '../tuning/tuning.ts';
import { type BodyTuning, bodyTraits } from './body.ts';
import { shareOf } from './pace.ts';

export type SwimmingTuning = BodyTuning & Pick<Tuning, 'pace' | 'swimming'>;

const IN_WATER = { altitude: 0, wetness: 1, roughness: 0 };

/**
 * How fast a body swims in the game, and how much water carries it. As on land, the first creature goes as fast as the
 * tuning file says, and every other is faster or slower by what its body can do.
 */
export function swimmingOf(design: Design, tuning: SwimmingTuning): Swimming {
  const ability = (one: Design) => bodyTraits(one, IN_WATER, tuning).swimSpeed;
  const share = shareOf(ability(design) / ability(starter), tuning);
  return {
    swimMetresPerSecond: tuning.swimming.metresPerSecond * share,
    draughtMetres: draughtOf(design, tuning),
  };
}
