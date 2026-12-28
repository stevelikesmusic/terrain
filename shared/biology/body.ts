import type { Design } from '../design/format.ts';
import type { Tuning } from '../tuning/tuning.ts';

/** Where a creature is and what is happening to it. */
export interface Conditions {
  /** 0 at the river, 1 on top of the ridge, where the air is thin. */
  altitude: number;
  /** 0 is dry, 1 is soaked. */
  wetness: number;
}

/** What a body can do, in real units. */
export interface BodyTraits {
  weightKg: number;
  /** Metres a second. */
  runSpeed: number;
  swimSpeed: number;
  climbSpeed: number;
  digSpeed: number;
  /** Degrees a second. */
  turnSpeed: number;
  /** Kilograms it can push. */
  strengthKg: number;
  /** Kilograms of force behind its best tooth, claw or horn. */
  strikeKg: number;
  /** How well it is supplied with oxygen at rest, from 0 to 1. Below 1 it is slow and gasping. */
  breathOnLand: number;
  breathInWater: number;
  sprintSecondsOnLand: number;
  sprintSecondsInWater: number;
  /** How long it can stay under before it needs air. Only matters when `breathInWater` is below 1. */
  diveSeconds: number;
  /** Metres away that its call can be heard. */
  callReach: number;
}

export type BodyTuning = Pick<Tuning, 'body' | 'movement' | 'breath'>;

export function bodyTraits(_design: Design, _at: Conditions, _tuning: BodyTuning): BodyTraits {
  return {
    weightKg: 0,
    runSpeed: 0,
    swimSpeed: 0,
    climbSpeed: 0,
    digSpeed: 0,
    turnSpeed: 0,
    strengthKg: 0,
    strikeKg: 0,
    breathOnLand: 0,
    breathInWater: 0,
    sprintSecondsOnLand: 0,
    sprintSecondsInWater: 0,
    diveSeconds: 0,
    callReach: 0,
  };
}
