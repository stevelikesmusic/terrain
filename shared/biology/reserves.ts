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

/** It stops eating when its stomach is full. */
export function eat(reserves: Reserves, energy: number, { mostEnergy }: Needs): Reserves {
  const room = Math.max(0, mostEnergy - reserves.energy - reserves.digesting);
  return { ...reserves, digesting: reserves.digesting + Math.min(energy, room) };
}

export const drink = (reserves: Reserves, { mostWater }: Needs): Reserves => ({
  ...reserves,
  water: mostWater,
});

/** The longest step worked out at once, so that a long wait ends the same as many short ones. */
const LONGEST_STEP = 1;

interface Living {
  isMoving: boolean;
  isProtected: boolean;
}

/** What is left after some time. A protected baby weakens but never dies of hunger or thirst. */
export function passTime(
  reserves: Reserves,
  needs: Needs,
  seconds: number,
  living: Living,
  tuning: ReservesTuning,
): Reserves {
  let left = reserves;
  for (let done = 0; done < seconds; done += LONGEST_STEP)
    left = step(left, needs, Math.min(LONGEST_STEP, seconds - done), living, tuning);
  return left;
}

function step(
  reserves: Reserves,
  needs: Needs,
  seconds: number,
  { isMoving, isProtected }: Living,
  tuning: ReservesTuning,
): Reserves {
  const minutes = seconds / 60;
  const { starveMinutes, parchMinutes, recoverMinutes, babyWeakest } = tuning.reserves;
  const digested = Math.min(reserves.digesting, (needs.mostEnergy / needs.digestSeconds) * seconds);
  const burned = needs.energyPerMinute * minutes * (isMoving ? tuning.needs.movingBurn : 1);
  const energy = Math.max(0, reserves.energy + digested - burned);
  const water = Math.max(0, reserves.water - needs.waterPerMinute * minutes);

  const weaken = (weakness: number, left: number, minutesToLive: number) => {
    if (weakness >= 1) return weakness;
    if (left > 0) return Math.max(0, weakness - minutes / recoverMinutes);
    return Math.min(isProtected ? babyWeakest : 1, weakness + minutes / minutesToLive);
  };
  return {
    energy,
    digesting: reserves.digesting - digested,
    water,
    hunger: weaken(reserves.hunger, energy, starveMinutes),
    thirst: weaken(reserves.thirst, water, parchMinutes),
  };
}

export function vigorOf(
  { energy, digesting, water, hunger, thirst }: Reserves,
  { mostEnergy, mostWater }: Needs,
  tuning: ReservesTuning['reserves'],
): { vigor: Vigor; pace: number } {
  const weakness = Math.max(hunger, thirst);
  const left = Math.min((energy + digesting) / mostEnergy, water / mostWater);
  if (weakness >= 1) return { vigor: 'dead', pace: 0 };
  if (weakness >= tuning.weakFrom) return { vigor: 'weak', pace: tuning.weakPace };
  if (weakness >= tuning.slowFrom) return { vigor: 'slow', pace: tuning.slowPace };
  return { vigor: weakness > 0 || left < tuning.warnBelow ? 'warned' : 'fine', pace: 1 };
}
