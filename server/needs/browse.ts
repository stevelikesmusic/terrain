import { browseInReach, type Mouth } from '@terrain/shared/movement/browse-in-reach.ts';
import type { Place } from '@terrain/shared/movement/walk.ts';
import type { Tuning } from '@terrain/shared/tuning/tuning.ts';
import { type BrowseSource, browseCount } from '@terrain/shared/world/browse.ts';
import type { Bite, Foods, Helping } from './foods.ts';
import { Larder } from './larder.ts';

/** One bite that is gone from somewhere browsed, and when it has grown again. */
export interface BrowsedBite {
  source: string;
  at: number;
  part: number;
  due: number;
}

/**
 * Leaves or grass that is eaten bite by bite, in places known by number. Creatures side by side each have a bite of
 * their own, and what is gone grows again.
 */
export class Browse implements Foods {
  readonly of: BrowseSource;
  readonly #worth: number;
  readonly #larder: Larder;

  constructor(of: BrowseSource, bites: number, tuning: Tuning, now: () => number) {
    this.of = of;
    this.#worth = tuning.foodWorth[of];
    this.#larder = new Larder({ fruit: bites, regrowMinutes: tuning.browsing.regrowMinutes }, now);
  }

  find(place: Place, mouth: Mouth, isHeld: (helping: Helping) => boolean): Helping | undefined {
    const free = (at: number) => this.#larder.left(at).filter((part) => !isHeld({ at, part }));
    const at = browseInReach(this.of, place, mouth, (spot) => free(spot).length > 0);
    if (at === undefined) return undefined;
    const [part] = free(at);
    return part === undefined ? undefined : { at, part };
  }

  take({ at, part }: Helping): Bite | undefined {
    if (!this.#larder.take(at, part)) return undefined;
    return { is: 'plants', energy: this.#worth };
  }

  seen({ at }: Helping) {
    return { browsing: { of: this.of, at } };
  }

  /** Every place that something is gone from, with the number of bites it still has. */
  eaten(): [at: number, left: number][] {
    return this.#larder.picked().map(([at, left]) => [at, left.length]);
  }

  gone(): BrowsedBite[] {
    return this.#larder
      .gone()
      .map(({ plant, fruit, due }) => ({ source: this.of, at: plant, part: fruit, due }));
  }

  restore(saved: readonly BrowsedBite[]) {
    const mine = saved.filter(({ source }) => source === this.of);
    this.#larder.restore(
      mine.map(({ at, part, due }) => ({ plant: at, fruit: part, due })),
      browseCount(this.of),
    );
  }
}
