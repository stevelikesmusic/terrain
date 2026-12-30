import { isRealPlace } from '@terrain/shared/movement/real-place.ts';
import type { Place } from '@terrain/shared/movement/walk.ts';
import { between } from './between.ts';

/** Far more than is needed to draw a moment ago. */
const MOST_REMEMBERED = 60;

/** Another player's creature: drawn a moment in the past, so there is always a next place to move towards. */
export class Follower {
  #known: { seconds: number; place: Place }[] = [];

  /** The server's word for where the creature was at `seconds`. */
  add(seconds: number, { x, z, heading }: Place) {
    if (!isRealPlace({ x, z, heading })) return;
    if (seconds <= (this.#known.at(-1)?.seconds ?? Number.NEGATIVE_INFINITY)) return;
    this.#known.push({ seconds, place: { x, z, heading } });
    if (this.#known.length > MOST_REMEMBERED) this.#known.shift();
  }

  /** Where to draw it at `seconds`. Undefined before anything is known. */
  at(seconds: number): Place | undefined {
    const next = this.#known.findIndex((known) => known.seconds > seconds);
    const after = this.#known[next];
    const before = this.#known[next - 1];
    if (!after) return this.#known.at(-1)?.place;
    if (!before) return after.place;
    const part = (seconds - before.seconds) / (after.seconds - before.seconds);
    return between(before.place, after.place, part);
  }
}
