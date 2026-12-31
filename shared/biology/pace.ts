import type { Design, Part } from '../design/format.ts';
import { starter } from '../design/starter.ts';
import { clamp } from '../movement/point.ts';
import { stanceOf } from '../movement/stance.ts';
import type { Pace } from '../movement/walk.ts';
import type { Tuning } from '../tuning/tuning.ts';
import { type BodyTuning, bodyTraits } from './body.ts';

export type PaceTuning = BodyTuning & Pick<Tuning, 'movement' | 'pace'>;

const FIRM_AND_DRY = { altitude: 0, wetness: 0, roughness: 0 };

/**
 * How fast a body walks and runs in the game. The first creature goes as fast as the tuning file says, and every other
 * is as much faster or slower as its body is better or worse at running. Differences are made smaller than in nature,
 * so that playing the slowest body is still fun.
 */
export function paceOf(design: Design, tuning: PaceTuning): Pace {
  const { movement } = tuning;
  const ability = (one: Design) => bodyTraits(asItGoes(one), FIRM_AND_DRY, tuning).runSpeed;
  const share = shareOf(ability(design) / ability(starter), tuning);
  return {
    walkMetresPerSecond: movement.walkMetresPerSecond * share,
    runMetresPerSecond: movement.runMetresPerSecond * share,
    stopShortOfEdgeMetres: movement.stopShortOfEdgeMetres,
  };
}

/** How much faster or slower a body is in the game that is by nature so many times as fast as the first creature. */
export const shareOf = (natural: number, { pace }: Pick<Tuning, 'pace'>) =>
  clamp(natural ** pace.spread, pace.slowestShare, pace.fastestShare);

/** A body whose legs can't carry it slides on its belly, as fast as if it had none. */
function asItGoes(design: Design): Design {
  if (stanceOf(design).carriedBy === 'legs') return design;
  const byId = new Map(design.parts.map((part) => [part.id, part]));
  // A claw is on a foot, and a foot is on a leg.
  const isOnLeg = ({ type, on }: Part): boolean =>
    type === 'leg' || (on !== 'spine' && isOnLeg(byId.get(on) as Part));
  return { ...design, parts: design.parts.filter((part) => !isOnLeg(part)) };
}
