import type { FoodKind } from '@terrain/shared/world/food-plants.ts';
import { lanternpod } from './lanternpod.ts';
import type { FoodModel } from './model.ts';
import { rubyberry } from './rubyberry.ts';
import { skyplum } from './skyplum.ts';

/** How each plant to eat is made. A new plant adds its own file and its line here. */
export const FOOD_MODELS: Record<FoodKind, () => FoodModel> = { lanternpod, rubyberry, skyplum };
