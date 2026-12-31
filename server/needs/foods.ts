import type { Food } from '@terrain/shared/biology/needs.ts';
import type { Place } from '@terrain/shared/movement/walk.ts';

/** What one bite is, and what it gives. Elements and the like are to stand beside energy. */
export interface Bite {
  is: Food;
  /** Compared with a stomach full of that food. */
  energy: number;
}

/** One helping: where it is, by number, and which of those there. */
export interface Helping {
  at: number;
  part: number;
}

/**
 * Somewhere to eat from, each place in it known by a number. Eating asks nothing else of it, so what stands alone with
 * fruit on it is only one kind.
 */
export interface Foods {
  /** What a creature here can eat, this far in front of it, leaving what someone else has their mouth on. */
  find(place: Place, metres: number, isHeld: (helping: Helping) => boolean): Helping | undefined;
  /** Takes it as one bite, unless it is not there. */
  take(helping: Helping): Bite | undefined;
}
