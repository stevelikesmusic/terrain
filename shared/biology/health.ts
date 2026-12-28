import type { Design } from '../design/format.ts';
import type { Tuning } from '../tuning/tuning.ts';
import type { Stage } from './age.ts';

export interface Wound {
  /** 0 is whole, 1 is as hurt as a creature gets. */
  hurt: number;
  /** 0 is clean. At 1 it has turned bad. */
  infection: number;
}

export type HealthTuning = Pick<Tuning, 'health'>;

export const unhurt: Wound = { hurt: 0, infection: 0 };

/** The share of a blow that hard flesh and a thick covering turn away. */
export function toughnessOf({ spine, covering }: Design, { health }: HealthTuning): number {
  const length = spine.reduce((total, s) => total + s.length, 0);
  const hardness = spine.reduce((total, s) => total + s.hardness * s.length, 0) / length / 100;
  const hide = { skin: health.skinToughness, scales: health.scaleToughness, fur: 0 };
  return health.hardToughness * hardness + (hide[covering.type] * covering.thickness) / 100;
}

export const injure = (wound: Wound, force: number, toughness: number): Wound => ({
  ...wound,
  hurt: Math.min(1, wound.hurt + force * (1 - toughness)),
});

/** How fast a body of this age mends, where 1 is a warm-blooded adult. */
export function healingOf({ blood }: Design, stage: Stage, { health }: HealthTuning): number {
  const forAge = {
    baby: health.youngHealing,
    young: health.youngHealing,
    adult: 1,
    elder: health.elderHealing,
  }[stage];
  return forAge * (blood === 'cold' ? health.coldHealing : 1);
}

/** The longest step worked out at once, so that a long wait ends the same as many short ones. */
const LONGEST_STEP = 1;

interface Care {
  /** Being licked, or resting against healing moss. */
  isTended: boolean;
  isFed: boolean;
  healing: number;
}

export function passHealing(
  wound: Wound,
  seconds: number,
  care: Care,
  tuning: HealthTuning,
): Wound {
  let left = wound;
  for (let done = 0; done < seconds; done += LONGEST_STEP)
    left = step(left, Math.min(LONGEST_STEP, seconds - done), care, tuning);
  return left;
}

function step(
  { hurt, infection }: Wound,
  seconds: number,
  { isTended, isFed, healing }: Care,
  { health }: HealthTuning,
): Wound {
  const minutes = seconds / 60;
  const rate =
    (healing *
      (isTended ? health.tendedHealing : 1) *
      (isFed ? 1 : health.hungryHealing) *
      (infection >= 1 ? health.infectedHealing : 1)) /
    health.healMinutes;
  const left = Math.max(0, hurt - rate * minutes);
  // A healed wound is clean. A deep one left alone turns bad, and keeps turning until it is tended.
  if (left === 0) return unhurt;
  const turning = infection > 0 || hurt > health.infectFrom;
  const change = isTended
    ? -minutes / health.cleanMinutes
    : turning
      ? minutes / health.infectMinutes
      : 0;
  return { hurt: left, infection: Math.min(1, Math.max(0, infection + change)) };
}

/** Share of its full speed that wounds leave it. They tire it but never stop it. */
export const paceOfWound = ({ hurt, infection }: Wound, { health }: HealthTuning): number =>
  1 - health.hurtPace * hurt - health.infectedPace * infection;
