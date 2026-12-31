import type { Food, Water } from '@terrain/shared/protocol/messages.ts';

/** Above this there is nothing to drink for. */
const WATERED = 0.95;

export type Offer = 'drink' | 'eat';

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
  const eat = food && !food.full && (isNearFood || (food.peckish && isNearBrowse));
  if (drink && eat) return water.left <= food.left ? 'drink' : 'eat';
  if (drink) return 'drink';
  return eat ? 'eat' : undefined;
}
