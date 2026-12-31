import type { Mouth } from '@terrain/shared/movement/browse-in-reach.ts';
import { foodInReach } from '@terrain/shared/movement/food-in-reach.ts';
import type { Place } from '@terrain/shared/movement/walk.ts';
import type { Tuning } from '@terrain/shared/tuning/tuning.ts';
import { foodPlantsOf } from '@terrain/shared/world/food-plants.ts';
import { fruitAt } from '@terrain/shared/world/fruit-places.ts';
import { theValley } from '@terrain/shared/world/valley.ts';
import type { Bite, Foods, Helping } from './foods.ts';
import { Larder, type PickedFruit } from './larder.ts';

/** The plants with fruit on them. What is picked is gone for everyone until it has grown again. */
export class FruitPlants implements Foods {
  readonly #worth: Tuning['foodWorth'];
  readonly #larder: Larder;

  constructor(tuning: Tuning, now: () => number) {
    this.#worth = tuning.foodWorth;
    this.#larder = new Larder(tuning.eating, now);
  }

  /** From the nearest plant in reach that has a fruit free, the one that is nearest to the creature. */
  find(
    place: Place,
    { metres }: Mouth,
    isHeld: (helping: Helping) => boolean,
  ): Helping | undefined {
    const free = (at: number) => this.#larder.left(at).filter((part) => !isHeld({ at, part }));
    const at = foodInReach(place, metres, (plant) => free(plant).length > 0);
    const plant = at === undefined ? undefined : foodPlantsOf(theValley())[at];
    if (at === undefined || !plant) return undefined;
    const away = (part: number) => {
      const { x, z } = fruitAt(plant, part);
      return Math.hypot(x - place.x, z - place.z);
    };
    const [part] = free(at).sort((a, b) => away(a) - away(b));
    return part === undefined ? undefined : { at, part };
  }

  take({ at, part }: Helping): Bite | undefined {
    const plant = foodPlantsOf(theValley())[at];
    if (!plant || !this.#larder.take(at, part)) return undefined;
    return { is: 'plants', energy: this.#worth[plant.kind] };
  }

  seen({ at, part }: Helping) {
    return { eating: at, fruit: part };
  }

  /** Every plant that something is gone from, with the fruit that it still has. */
  picked() {
    return this.#larder.picked();
  }

  gone(): PickedFruit[] {
    return this.#larder.gone();
  }

  restore(saved: readonly PickedFruit[]) {
    this.#larder.restore(saved, foodPlantsOf(theValley()).length);
  }
}
