import type { Food as Diet } from '@terrain/shared/biology/needs.ts';
import type { Mouth } from '@terrain/shared/movement/browse-in-reach.ts';
import type { Place } from '@terrain/shared/movement/walk.ts';
import type { Food } from '@terrain/shared/protocol/messages.ts';

/** What one bite is, and what it gives. Elements and the like are to stand beside energy. */
export interface Bite {
  is: Diet;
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
  /** What a creature here can eat with a mouth that goes this far, leaving what someone else has their mouth on. */
  find(place: Place, mouth: Mouth, isHeld: (helping: Helping) => boolean): Helping | undefined;
  /** Takes it as one bite, unless it is not there. */
  take(helping: Helping): Bite | undefined;
  /** What a creature's own device is told while it eats this one. */
  seen(helping: Helping): Partial<Food>;
}

/** One helping, and the source that it is of. */
export interface Choice {
  from: Foods;
  helping: Helping;
}

/**
 * What a creature here eats: from the first of these sources, in their order, that has something in reach. Only what
 * someone holds of a source counts against that source.
 */
export function choose(
  sources: readonly Foods[],
  place: Place,
  mouth: Mouth,
  held: readonly Choice[],
): Choice | undefined {
  for (const from of sources) {
    const isHeld = ({ at, part }: Helping) =>
      held.some(
        (other) => other.from === from && other.helping.at === at && other.helping.part === part,
      );
    const helping = from.find(place, mouth, isHeld);
    if (helping) return { from, helping };
  }
  return undefined;
}
