import type { Tuning } from '../tuning/tuning.ts';
import type { Needs } from './needs.ts';

/** What a creature has left, and how much going without has weakened it. */
export interface Reserves {
  energy: number;
  /** Energy it has eaten that has not reached it yet. */
  digesting: number;
  /** Litres. */
  water: number;
  /** How weak hunger and thirst have made it: 0 is not at all, and at 1 it dies. */
  hunger: number;
  thirst: number;
}

/** What the player sees, from best to worst. */
export type Vigor = 'fine' | 'warned' | 'slow' | 'weak' | 'dead';

export type ReservesTuning = Pick<Tuning, 'needs' | 'reserves'>;

export const fullReserves = ({ mostEnergy, mostWater }: Needs): Reserves => ({
  energy: mostEnergy,
  digesting: 0,
  water: mostWater,
  hunger: 0,
  thirst: 0,
});

export const eat = (reserves: Reserves, _energy: number, _needs: Needs): Reserves => reserves;

export const drink = (reserves: Reserves, _needs: Needs): Reserves => reserves;

/** What is left after some time. A protected baby weakens but never dies of hunger or thirst. */
export function passTime(
  reserves: Reserves,
  _needs: Needs,
  _seconds: number,
  _doing: { isMoving: boolean; isProtected: boolean },
  _tuning: ReservesTuning,
): Reserves {
  return reserves;
}

export function vigorOf(
  _reserves: Reserves,
  _needs: Needs,
  _tuning: ReservesTuning['reserves'],
): { vigor: Vigor; pace: number } {
  return { vigor: 'fine', pace: 0 };
}
