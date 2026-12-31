import { needsOf, type Needs, type Weather } from '@terrain/shared/biology/needs.ts';
import { bodyTraits } from '@terrain/shared/biology/body.ts';
import {
  drink,
  fullReserves,
  passTime,
  type Reserves,
  vigorOf,
} from '@terrain/shared/biology/reserves.ts';
import type { Design } from '@terrain/shared/design/format.ts';
import type { Tuning } from '@terrain/shared/tuning/tuning.ts';

/** What a creature has of water, as it is saved. A share, so that a new body has as much of it as the old one. */
export interface SavedWater {
  /** From 0, none, to 1, a full drink. */
  share: number;
  /** How weak going without has made it, from 0 to 1. */
  thirst: number;
}

export const FULL: SavedWater = { share: 1, thirst: 0 };

const FIRM_AND_DRY = { altitude: 0, wetness: 0, roughness: 0 };

/**
 * The water that one body needs at a share of its adult length: a small one weighs less, holds less and dries out sooner.
 * Until climate comes, every place has the same mild weather.
 */
export function thirstOf(design: Design, tuning: Tuning, size = 1) {
  const weather: Weather = {
    temperature: tuning.weather.mildDegrees,
    sunshine: 0,
    wetness: 0,
  };
  const grown = bodyTraits(design, FIRM_AND_DRY, tuning);
  const byBiology = needsOf(
    design,
    { dryWeightKg: grown.dryWeightKg * size ** 3 },
    weather,
    tuning,
  );
  // Only the loss of water is slowed. Weakening and getting better take as long as the biology says.
  const needs: Needs = {
    ...byBiology,
    waterPerMinute: byBiology.waterPerMinute / tuning.drinking.lastsLonger,
  };
  // Food has yet to come, so the stomach counts as full.
  const reservesOf = ({ share, thirst }: SavedWater): Reserves => ({
    ...fullReserves(needs),
    water: share * needs.mostWater,
    thirst,
  });
  const savedOf = ({ water, thirst }: Reserves): SavedWater => ({
    share: water / needs.mostWater,
    thirst,
  });
  return {
    /** What is left after this long. Nobody dies of thirst: that comes with the next generation. */
    after(water: SavedWater, seconds: number): SavedWater {
      const living = { isMoving: false, isProtected: true };
      return savedOf(passTime(reservesOf(water), needs, seconds, living, tuning));
    },
    afterDrink: (water: SavedWater) => savedOf(drink(reservesOf(water), needs)),
    /** Share of its speed that thirst leaves it. */
    paceShare: (water: SavedWater) => vigorOf(reservesOf(water), needs, tuning.reserves).pace,
    isLow: ({ share }: SavedWater) => share < tuning.reserves.warnBelow,
  };
}
