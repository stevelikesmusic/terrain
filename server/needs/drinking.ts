import { waterInReach } from '@terrain/shared/movement/water-in-reach.ts';
import type { Place } from '@terrain/shared/movement/walk.ts';
import type { Tuning } from '@terrain/shared/tuning/tuning.ts';

/** Where a creature is, and the last of its device's steps that has brought it there. */
export interface Whereabouts {
  place: Place;
  confirmed: number;
  /** Share of its adult length. Without it, the creature is grown. */
  size?: number | undefined;
}

/** One creature's drinking: asked for, then going on for a moment, and stopped by moving away. */
export class Drinking {
  readonly #tuning: Tuning['drinking'];
  /** Once it is grown. A small one reaches as much less far. */
  readonly #reach: number;
  /** Asked for after this step. On a slow link the word can come before the steps have been taken. */
  #after: number | undefined;
  #now: { from: Place; secondsLeft: number } | undefined;

  constructor(reachMetres: number, tuning: Tuning['drinking']) {
    this.#reach = reachMetres;
    this.#tuning = tuning;
  }

  get isDrinking() {
    return this.#now !== undefined;
  }

  ask(after: number) {
    if (!this.#now) this.#after = after;
  }

  /** Lets time pass. Returns true when a drink has just been finished. */
  pass(seconds: number, { place, confirmed, size = 1 }: Whereabouts): boolean {
    if (this.#after !== undefined && confirmed >= this.#after) {
      this.#after = undefined;
      if (waterInReach(place, this.#reach * size))
        this.#now = { from: place, secondsLeft: this.#tuning.seconds };
    }
    if (!this.#now) return false;
    const { from } = this.#now;
    if (Math.hypot(place.x - from.x, place.z - from.z) > this.#tuning.stopsBeyondMetres) {
      this.#now = undefined;
      return false;
    }
    this.#now.secondsLeft -= seconds;
    // A hair less than nothing, or the sum of many short times could leave a tick over.
    if (this.#now.secondsLeft > 1e-9) return false;
    this.#now = undefined;
    return true;
  }
}
