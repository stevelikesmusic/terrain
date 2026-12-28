import type { Food } from '../../shared/biology/needs.ts';

/**
 * Guesses about a valley that does not exist yet, used only to try the biology rules. The real valley replaces them.
 */
export interface Zone {
  travel: 'run' | 'swim' | 'climb';
  altitude: number;
  wetness: number;
  roughness: number;
  /** How much sun reaches the ground at midday. */
  sunshine: number;
  metresToWater: number;
  /** Metres between one piece of food and the next. A food that is missing does not grow or live here. */
  metresToFood: Partial<Record<Food, number>>;
}

export const ZONES = {
  riverbank: {
    travel: 'run',
    altitude: 0,
    wetness: 0.1,
    roughness: 0.3,
    sunshine: 0.7,
    metresToWater: 15,
    metresToFood: { plants: 25, insects: 15, litter: 25, fish: 50, meat: 160 },
  },
  'deep water': {
    travel: 'swim',
    altitude: 0,
    wetness: 1,
    roughness: 0,
    sunshine: 0.3,
    metresToWater: 0,
    metresToFood: { plants: 60, fish: 40 },
  },
  'forest floor': {
    travel: 'run',
    altitude: 0.2,
    wetness: 0,
    roughness: 0.4,
    sunshine: 0.2,
    metresToWater: 90,
    metresToFood: { plants: 20, insects: 12, litter: 10, meat: 120 },
  },
  canopy: {
    travel: 'climb',
    altitude: 0.3,
    wetness: 0,
    roughness: 0.2,
    sunshine: 0.6,
    metresToWater: 25,
    metresToFood: { plants: 6, insects: 4 },
  },
  ridge: {
    travel: 'run',
    altitude: 1,
    wetness: 0,
    roughness: 0.8,
    sunshine: 0.9,
    metresToWater: 120,
    metresToFood: { plants: 35, insects: 25, litter: 40, meat: 130 },
  },
} satisfies Record<string, Zone>;

/** Energy in one piece of food, in the energy of plants. An animal is a bigger meal than a leaf. */
export const PIECE: Record<Food, number> = {
  plants: 45,
  insects: 40,
  litter: 45,
  fish: 60,
  meat: 150,
};
