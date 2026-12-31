import type { Design } from '../design/format.ts';
import type { Tuning } from '../tuning/tuning.ts';
import type { BodyTraits } from './body.ts';
import type { Wound } from './health.ts';
import type { Needs } from './needs.ts';
import { type Reserves, vigorOf } from './reserves.ts';

export type Stage = 'baby' | 'young' | 'adult' | 'elder';

export interface Age {
  stage: Stage;
  /** Babies never die and are never hunted. */
  isProtected: boolean;
  /** Share of its adult length. */
  size: number;
  /** Share of its full speed that its age gives it: less while it is small, and again when it is old. */
  pace: number;
  /** All of its life is used up. */
  isOver: boolean;
}

export type AgeTuning = Pick<Tuning, 'age'>;

/** How a creature is doing, which sets how fast its life is used up. */
export type Condition = 'thriving' | 'peckish' | 'suffering';

/**
 * Suffering is being slowed or weak. Short of that, it is peckish when it has been warned, is less full than
 * content, or has a wound that has turned bad.
 */
export function conditionOf(
  reserves: Reserves,
  needs: Needs,
  { infection }: Wound,
  tuning: Pick<Tuning, 'age' | 'reserves'>,
): Condition {
  const { vigor } = vigorOf(reserves, needs, tuning.reserves);
  if (vigor !== 'fine' && vigor !== 'warned') return 'suffering';
  const fullness = Math.min(
    (reserves.energy + reserves.digesting) / needs.mostEnergy,
    reserves.water / needs.mostWater,
  );
  const isShort = vigor === 'warned' || fullness < tuning.age.contentAbove || infection >= 1;
  return isShort ? 'peckish' : 'thriving';
}

/**
 * Minutes of play a whole life would last if it were always in this condition. Size and blood stretch it, and
 * organs do not. It needs the grown weight: a baby's would give far too short a life.
 */
export function lifeMinutes(
  { blood }: Design,
  { dryWeightKg }: Pick<BodyTraits, 'dryWeightKg'>,
  condition: Condition,
  { age }: AgeTuning,
): number {
  const forSize = (dryWeightKg / age.ordinaryKg) ** age.sizeLife;
  const forBlood = blood === 'cold' ? age.coldLife : 1;
  const forCondition = {
    thriving: age.thrivingLife,
    peckish: age.peckishLife,
    suffering: age.sufferingLife,
  }[condition];
  return Math.max(age.leastLife, forCondition * forSize * forBlood);
}

/**
 * The share of its life a creature has used after some more time. What it has used is never given back, so each
 * minute counts the same whenever it comes.
 */
export const livedAfter = (
  lived: number,
  design: Design,
  body: Pick<BodyTraits, 'dryWeightKg'>,
  seconds: number,
  condition: Condition,
  tuning: AgeTuning,
): number => lived + seconds / 60 / lifeMinutes(design, body, condition, tuning);

/** Share of its full speed that a creature of this size has. A leg's swing takes longer the longer it is. */
export const paceOfSize = (size: number): number => Math.sqrt(size);

/** `minutes` is how long it has been played, and `lived` the share of its life it has used. */
export function ageAt(minutes: number, lived: number, { age }: AgeTuning): Age {
  const grownAt = age.babyMinutes + age.youngMinutes;
  const stage: Stage =
    minutes < age.babyMinutes
      ? 'baby'
      : minutes < grownAt
        ? 'young'
        : lived < age.elderFrom
          ? 'adult'
          : 'elder';
  const grown = Math.min(1, minutes / grownAt);
  const old = Math.min(1, Math.max(0, (lived - age.elderFrom) / (1 - age.elderFrom)));
  const size = age.hatchSize + (1 - age.hatchSize) * grown;
  return {
    stage,
    isProtected: stage === 'baby',
    isOver: lived >= 1,
    size,
    pace: paceOfSize(size) * (1 - (1 - age.elderPace) * old),
  };
}

/** Metres a second a creature of this age manages, given what its body would do fully grown. */
export const speedAtAge = (
  grownSpeed: number,
  { pace }: Pick<Age, 'pace'>,
  { bodyMovement }: Pick<Tuning, 'bodyMovement'>,
): number => Math.max(bodyMovement.slowestPace, grownSpeed * pace);
