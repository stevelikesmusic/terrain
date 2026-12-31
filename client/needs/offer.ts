import type { Food, Water } from '@terrain/shared/protocol/messages.ts';

/** Above this there is nothing to drink for. */
const WATERED = 0.95;

/** To graze is to eat too, when it is grass or leaves that are there. */
export type Offer = 'drink' | 'eat' | 'graze';

export interface Now {
  water: Water | undefined;
  food: Food | undefined;
  /** Whether the creature could drink, or eat, where it is. */
  isNearWater: boolean;
  isNearFood: boolean;
  /** Whether there is grass or leaves that it gets its mouth to. */
  isNearBrowse?: boolean;
}

/**
 * What the one button offers: what is in reach and wanted, and of two, what the creature has less of. Nothing while its
 * mouth is busy.
 */
export function offer({
  water,
  food,
  isNearWater,
  isNearFood,
  isNearBrowse,
}: Now): Offer | undefined {
  if (water?.drinking || food?.eating !== undefined || food?.browsing) return undefined;
  const drink = water && isNearWater && water.left <= WATERED;
  const eats = food && !food.full && (isNearFood || (food.peckish && isNearBrowse));
  // Fruit in reach goes before grass and leaves, as the server has it.
  const eat = eats ? (isNearFood ? 'eat' : 'graze') : undefined;
  if (drink && eats) return water.left <= food.left ? 'drink' : eat;
  return drink ? 'drink' : eat;
}
