import type { Design } from '../design/format.ts';
import type { Tuning } from '../tuning/tuning.ts';

export type Food = 'plants' | 'meat' | 'insects' | 'litter' | 'fish';

/** The weather a creature is standing in. */
export interface Weather {
  /** Degrees Celsius in the shade. */
  temperature: number;
  /** 0 in the shade or at night, 1 basking in full sun. */
  sunshine: number;
  /** 0 is dry, 1 is soaked. */
  wetness: number;
}

/** What a body needs to keep going, before any running or climbing. */
export interface Needs {
  /** The temperatures it is comfortable in, as it feels them. */
  comfort: { low: number; high: number };
  /** What the weather feels like: warmer in the sun, colder when wet. */
  feels: number;
  /** Share of its full speed that heat, cold and diet leave it, from 0 to 1. */
  pace: number;
  energyPerMinute: number;
  /** Energy in a full stomach of each food. Food it cannot digest gives none and makes it queasy. */
  energyFrom: Record<Food, number>;
  /** How long a meal takes to turn into energy. */
  digestSeconds: number;
  /** Minutes a full stomach of its best food lasts. */
  mealMinutes: number;
  /** Litres. */
  waterPerMinute: number;
  /** Minutes a full drink lasts. */
  drinkMinutes: number;
}

export type NeedsTuning = Pick<Tuning, 'heat' | 'needs' | 'food'>;

export function needsOf(
  _design: Design,
  _weightKg: number,
  _weather: Weather,
  _tuning: NeedsTuning,
): Needs {
  return {
    comfort: { low: 0, high: 0 },
    feels: 0,
    pace: 0,
    energyPerMinute: 0,
    energyFrom: { plants: 0, meat: 0, insects: 0, litter: 0, fish: 0 },
    digestSeconds: 0,
    mealMinutes: 0,
    waterPerMinute: 0,
    drinkMinutes: 0,
  };
}
