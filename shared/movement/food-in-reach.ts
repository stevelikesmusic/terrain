import { foodPlantsOf } from '../world/food-plants.ts';
import { theValley } from '../world/valley.ts';
import { isAhead } from './ahead.ts';
import type { Place } from './walk.ts';

/** Nearer than this a creature stands in the plant, and can eat from it whichever way it faces. */
const UNDERFOOT = 0.5;

/**
 * The number of the nearest plant that a creature here can eat from: one with fruit on it, in front of it and this near.
 * The server asks before it lets it eat, and the device to say that it can.
 */
export function foodInReach(
  { x, z, heading }: Place,
  metres: number,
  hasFruit: (plant: number) => boolean,
): number | undefined {
  let nearest: number | undefined;
  let away = metres;
  for (const [number, plant] of foodPlantsOf(theValley()).entries()) {
    const [dx, dz] = [plant.x - x, plant.z - z];
    const distance = Math.hypot(dx, dz);
    // Stryker disable next-line EqualityOperator: no creature is exactly so far from a plant
    if (distance > away) continue;
    // Stryker disable next-line EqualityOperator: no creature is exactly so far from a plant
    const isInFront = distance < UNDERFOOT || isAhead(heading, dx, dz, distance);
    if (!isInFront || !hasFruit(number)) continue;
    nearest = number;
    away = distance;
  }
  return nearest;
}
