import { foodInReach } from '@terrain/shared/movement/food-in-reach.ts';
import type { Place } from '@terrain/shared/movement/walk.ts';
import type { Tuning } from '@terrain/shared/tuning/tuning.ts';
import { foodPlantsOf } from '@terrain/shared/world/food-plants.ts';
import { theValley } from '@terrain/shared/world/valley.ts';
import type { Bite, Foods } from './foods.ts';
import { Larder } from './larder.ts';

/** The plants with fruit on them. What is picked is gone for everyone until it has grown again. */
export class FruitPlants implements Foods {
  readonly #worth: Tuning['foodWorth'];
  readonly #larder: Larder;

  constructor(tuning: Tuning, now: () => number) {
    this.#worth = tuning.foodWorth;
    this.#larder = new Larder(tuning.eating, now);
  }

  find(place: Place, metres: number): number | undefined {
    return foodInReach(place, metres, (plant) => this.isThere(plant));
  }

  isThere(plant: number): boolean {
    return this.#larder.fruitOn(plant) > 0;
  }

  take(number: number): Bite | undefined {
    const plant = foodPlantsOf(theValley())[number];
    if (!plant || !this.#larder.take(number)) return undefined;
    return { is: 'plants', energy: this.#worth[plant.kind] };
  }

  /** Every plant that something is gone from, with how much it still has. */
  picked() {
    return this.#larder.picked();
  }
}
