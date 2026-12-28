import type { Food } from '../../../shared/biology/needs.ts';
import { tuning } from '../../../shared/testing/bodies.ts';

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

const far = tuning.foodDistance;

export const ZONES = {
  riverbank: {
    travel: 'run',
    altitude: 0,
    wetness: 0.1,
    roughness: 0.3,
    sunshine: 0.7,
    metresToWater: far.riverbankWater,
    metresToFood: {
      plants: far.riverbankPlants,
      insects: far.riverbankInsects,
      litter: far.riverbankLitter,
      fish: far.riverbankFish,
      meat: far.riverbankMeat,
    },
  },
  'deep water': {
    travel: 'swim',
    altitude: 0,
    wetness: 1,
    roughness: 0,
    sunshine: 0.3,
    metresToWater: 0,
    metresToFood: { plants: far.deepWaterPlants, fish: far.deepWaterFish },
  },
  'forest floor': {
    travel: 'run',
    altitude: 0.2,
    wetness: 0,
    roughness: 0.4,
    sunshine: 0.2,
    metresToWater: far.forestFloorWater,
    metresToFood: {
      plants: far.forestFloorPlants,
      insects: far.forestFloorInsects,
      litter: far.forestFloorLitter,
      meat: far.forestFloorMeat,
    },
  },
  canopy: {
    travel: 'climb',
    altitude: 0.3,
    wetness: 0,
    roughness: 0.2,
    sunshine: 0.6,
    metresToWater: far.canopyWater,
    metresToFood: { plants: far.canopyPlants, insects: far.canopyInsects },
  },
  ridge: {
    travel: 'run',
    altitude: 1,
    wetness: 0,
    roughness: 0.8,
    sunshine: 0.9,
    metresToWater: far.ridgeWater,
    metresToFood: {
      plants: far.ridgePlants,
      insects: far.ridgeInsects,
      litter: far.ridgeLitter,
      meat: far.ridgeMeat,
    },
  },
} satisfies Record<string, Zone>;

/** How much one piece of food fills a stomach, measured as the energy of that much plants. */
export const PIECE: Record<Food, number> = {
  plants: 45,
  insects: 40,
  litter: 45,
  fish: 60,
  meat: 150,
};
