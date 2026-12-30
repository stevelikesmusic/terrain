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
  const { movement, pace } = tuning;
  const ability = (one: Design) => bodyTraits(asItGoes(one), FIRM_AND_DRY, tuning).runSpeed;
  const natural = (ability(design) / ability(starter)) ** pace.spread;
  const share = clamp(natural, pace.slowestShare, pace.fastestShare);
  return {
    walkMetresPerSecond: movement.walkMetresPerSecond * share,
    runMetresPerSecond: movement.runMetresPerSecond * share,
    stopShortOfEdgeMetres: movement.stopShortOfEdgeMetres,
  };
}

/** A body whose legs can't carry it slides on its belly, as fast as if it had none. */
function asItGoes(design: Design): Design {
  if (stanceOf(design).carriedBy === 'legs') return design;
  const byId = new Map(design.parts.map((part) => [part.id, part]));
  // A claw is on a foot, and a foot is on a leg.
  const isOnLeg = (part: Part | undefined): boolean =>
    part?.type === 'leg' || (typeof part?.on === 'number' && isOnLeg(byId.get(part.on)));
  return { ...design, parts: design.parts.filter((part) => !isOnLeg(part)) };
}
