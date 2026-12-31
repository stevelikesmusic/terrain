import { bodyTraits } from '@terrain/shared/biology/body.ts';
import { type Needs, needsOf, type Weather } from '@terrain/shared/biology/needs.ts';
import {
  eat,
  fullReserves,
  passTime,
  type Reserves,
  vigorOf,
} from '@terrain/shared/biology/reserves.ts';
import type { Design } from '@terrain/shared/design/format.ts';
import type { Tuning } from '@terrain/shared/tuning/tuning.ts';
import type { Bite } from './foods.ts';

/** What a creature has of food, as it is saved. Shares, so that a new body has as much of it as the old one. */
export interface SavedFood {
  /** From 0, none, to 1, a full stomach. */
  share: number;
  /** Eaten and not yet reached it, as a share of a full stomach. */
  digesting: number;
  /** How weak going without has made it, from 0 to 1. */
  hunger: number;
}

export const FED: SavedFood = { share: 1, digesting: 0, hunger: 0 };

const FIRM_AND_DRY = { altitude: 0, wetness: 0, roughness: 0 };

/** The food that one body needs. Until climate comes, every place has the same mild weather. */
export function hungerOf(design: Design, tuning: Tuning) {
  const weather: Weather = { temperature: tuning.weather.mildDegrees, sunshine: 0, wetness: 0 };
  const byBiology = needsOf(design, bodyTraits(design, FIRM_AND_DRY, tuning), weather, tuning);
  // Only the burning of food is slowed. Digesting, weakening and getting better take as long as the biology says.
  const { lastsLonger, leastMinutes } = tuning.eating;
  const needs: Needs = {
    ...byBiology,
    // A small body burns fast, and would be an errand every few minutes.
    energyPerMinute: Math.min(
      byBiology.energyPerMinute / lastsLonger,
      byBiology.mostEnergy / leastMinutes,
    ),
  };
  // Thirst is worked out by itself, so here there is always water.
  const reservesOf = ({ share, digesting, hunger }: SavedFood): Reserves => ({
    ...fullReserves(needs),
    energy: share * needs.mostEnergy,
    digesting: digesting * needs.mostEnergy,
    hunger,
  });
  const savedOf = ({ energy, digesting, hunger }: Reserves): SavedFood => ({
    share: energy / needs.mostEnergy,
    digesting: digesting / needs.mostEnergy,
    hunger,
  });
  const left = ({ share, digesting }: SavedFood) => share + digesting;
  return {
    /** What is left after this long. Nobody dies of hunger: that comes with the next generation. */
    after(food: SavedFood, seconds: number, isMoving: boolean): SavedFood {
      const living = { isMoving, isProtected: true };
      return savedOf(passTime(reservesOf(food), needs, seconds, living, tuning));
    },
    afterMeal: (food: SavedFood, { is, energy }: Bite) =>
      savedOf(eat(reservesOf(food), needs.energyFrom[is] * energy, needs)),
    /** Share of its speed that hunger leaves it. */
    paceShare: (food: SavedFood) => vigorOf(reservesOf(food), needs, tuning.reserves).pace,
    left,
    isLow: (food: SavedFood) => left(food) < tuning.reserves.warnBelow,
    isFull: (food: SavedFood) => left(food) >= tuning.eating.fullFrom,
    /** Hungry enough to eat grass and leaves, in a body that gets something from them. */
    isPeckish: (food: SavedFood) =>
      needs.energyFrom.plants > 0 && left(food) < tuning.browsing.peckishBelow,
  };
}
