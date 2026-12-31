/*
 * Where the fruit grows on each kind of plant to eat, at size 1, with the plant's foot at the middle. The models are
 * built from these and the server picks by them, so the picture and the rules can't disagree. A fruit is known by its
 * number in its plant's list.
 */
import type { FoodKind, FoodPlant } from './food-plants.ts';

export type FruitPlace = [x: number, y: number, z: number];

export const FRUIT_PLACES: Record<FoodKind, readonly FruitPlace[]> = {
  lanternpod: [
    [0.42, 1.0, 0.08],
    [-0.36, 1.12, 0.22],
    [-0.08, 0.92, -0.4],
  ],
  rubyberry: [
    [0.48, 0.86, 0.12],
    [-0.36, 0.98, 0.3],
    [-0.1, 0.78, -0.48],
  ],
  skyplum: [
    [0.27, 0.86, 0.05],
    [-0.18, 1.05, 0.18],
    [-0.08, 0.76, -0.27],
  ],
};

/** Where a fruit of this plant is in the world, and how high above the plant's foot. */
export function fruitAt({ kind, x, z, size, turn }: FoodPlant, fruit: number) {
  const [across, up, along] = FRUIT_PLACES[kind][fruit] as FruitPlace;
  const [sin, cos] = [Math.sin(turn * 2 * Math.PI), Math.cos(turn * 2 * Math.PI)];
  return {
    x: x + (across * cos + along * sin) * size,
    z: z + (along * cos - across * sin) * size,
    up: up * size,
  };
}
