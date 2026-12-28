import type { Design } from '../design/format.ts';
import type { Tuning } from '../tuning/tuning.ts';
import type { BodyTraits } from './body.ts';
import type { Vigor } from './reserves.ts';

export type Stage = 'baby' | 'young' | 'adult' | 'elder';

export interface Age {
  stage: Stage;
  /** Babies never die and are never hunted. */
  isProtected: boolean;
  /** Share of its adult length. */
  size: number;
  /** Share of its full speed that age leaves it. */
  pace: number;
}

export type AgeTuning = Pick<Tuning, 'age'>;

/**
 * Minutes of play a whole life lasts. Size, blood and care decide it, and organs do not. `care` runs from -1,
 * neglected, to 1, well looked after.
 */
export function lifeMinutes(
  { blood }: Design,
  { dryWeightKg }: Pick<BodyTraits, 'dryWeightKg'>,
  care: number,
  { age }: AgeTuning,
): number {
  const forSize = (dryWeightKg / age.ordinaryKg) ** age.sizeLife;
  const forBlood = blood === 'cold' ? age.coldLife : 1;
  const forCare = 1 + Math.max(0, care) * age.careGain + Math.min(0, care) * age.neglectLoss;
  return Math.max(age.leastLife, age.ordinaryLife * forSize * forBlood * forCare);
}

export function ageAt(minutes: number, life: number, { age }: AgeTuning): Age {
  const grownAt = age.babyMinutes + age.youngMinutes;
  const elderAt = age.elderFrom * life;
  const stage: Stage =
    minutes < age.babyMinutes
      ? 'baby'
      : minutes < grownAt
        ? 'young'
        : minutes < elderAt
          ? 'adult'
          : 'elder';
  const grown = Math.min(1, minutes / grownAt);
  const old = Math.min(1, Math.max(0, (minutes - elderAt) / (life - elderAt)));
  return {
    stage,
    isProtected: stage === 'baby',
    size: age.hatchSize + (1 - age.hatchSize) * grown,
    pace: 1 - (1 - age.elderPace) * old,
  };
}

/** Care builds while it is well and drains while hunger or thirst have weakened it. A warning costs nothing. */
export function careAfter(care: number, seconds: number, vigor: Vigor, { age }: AgeTuning): number {
  if (vigor === 'warned') return care;
  const minutes = seconds / 60;
  const change = vigor === 'fine' ? minutes / age.careMinutes : -minutes / age.neglectMinutes;
  return Math.min(1, Math.max(-1, care + change));
}
