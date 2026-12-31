import type { Food } from '@terrain/shared/biology/needs.ts';
import type { Place } from '@terrain/shared/movement/walk.ts';

/** What one bite is, and what it gives. Elements and the like are to stand beside energy. */
export interface Bite {
  is: Food;
  /** Compared with a stomach full of that food. */
  energy: number;
}

/**
 * Somewhere to eat from, each place in it known by a number. Eating asks nothing else of it, so what stands alone with
 * fruit on it is only one kind.
 */
export interface Foods {
  /** What a creature here can eat from, this far in front of it. */
  find(place: Place, metres: number): number | undefined;
  isThere(at: number): boolean;
  /** Takes one bite, unless there is none. */
  take(at: number): Bite | undefined;
}
