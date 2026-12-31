import type { Design } from '@terrain/shared/design/format.ts';
import { sizeOf } from '@terrain/shared/movement/body-size.ts';
import { waterInReach } from '@terrain/shared/movement/water-in-reach.ts';
import type { Water } from '@terrain/shared/protocol/messages.ts';
import type { Tuning } from '@terrain/shared/tuning/tuning.ts';
import { Taking, type Whereabouts } from './taking.ts';
import { FULL, type SavedWater, thirstOf } from './thirst.ts';

export type { SavedWater } from './thirst.ts';

interface Creature {
  thirst: ReturnType<typeof thirstOf>;
  water: SavedWater;
  drinking: Taking<true>;
  reach: number;
}

/**
 * What everyone who is playing needs, by their number in the world. Time passes only for those who are here. Hunger
 * and warmth are to stand beside thirst.
 */
export class Living {
  readonly #tuning: Tuning;
  readonly #creatures = new Map<number, Creature>();

  constructor(tuning: Tuning) {
    this.#tuning = tuning;
  }

  /**
   * Takes a creature in, with what was saved of it. One who is here already keeps what it has, whatever its body is now,
   * and forgets what it asked for, since a new connection counts its steps anew.
   */
  join(id: number, design: Design, saved: SavedWater = FULL) {
    const water = this.#creatures.get(id)?.water ?? saved;
    const { ahead, room } = sizeOf(design, this.#tuning.trunks);
    const reach = ahead + room + this.#tuning.drinking.reachMetres;
    this.#creatures.set(id, {
      thirst: thirstOf(design, this.#tuning),
      water,
      drinking: new Taking({
        ...this.#tuning.drinking,
        find: (place) => waterInReach(place, reach) || undefined,
      }),
      reach,
    });
  }

  leave(id: number) {
    this.#creatures.delete(id);
  }

  drink(id: number, after: number) {
    this.#creatures.get(id)?.drinking.ask(after);
  }

  /** Lets time pass for everyone. */
  tick(seconds: number, whereIs: (id: number) => Whereabouts | undefined) {
    for (const [id, creature] of this.#creatures) {
      const at = whereIs(id);
      if (!at) continue;
      creature.water = creature.thirst.after(creature.water, seconds);
      if (creature.drinking.pass(seconds, at))
        creature.water = creature.thirst.afterDrink(creature.water);
    }
  }

  /** Share of its speed that this creature keeps. */
  paceShare(id: number): number {
    const creature = this.#creatures.get(id);
    return creature ? creature.thirst.paceShare(creature.water) : 1;
  }

  /** How long a drink takes. */
  get drinkSeconds(): number {
    return this.#tuning.drinking.seconds;
  }

  /** How far in front of the middle of this creature water may be for it to drink. */
  reachOf(id: number): number {
    return this.#creatures.get(id)?.reach ?? 0;
  }

  saved(id: number): SavedWater | undefined {
    return this.#creatures.get(id)?.water;
  }

  /** What this creature's own device is told. */
  seen(id: number): { water?: Water } {
    const creature = this.#creatures.get(id);
    if (!creature) return {};
    const { thirst, water, drinking } = creature;
    return {
      water: {
        left: Math.round(water.share * 1000) / 1000,
        low: thirst.isLow(water),
        drinking: drinking.target === true,
      },
    };
  }
}
