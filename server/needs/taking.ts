import type { Place } from '@terrain/shared/movement/walk.ts';

/** Where a creature is, and the last of its device's steps that has brought it there. */
export interface Whereabouts {
  place: Place;
  confirmed: number;
}

export interface TakingRules<Target> {
  seconds: number;
  /** A creature that moves further than this from where it began stops. */
  stopsBeyondMetres: number;
  /** What there is to take from here, if anything. */
  find(place: Place): Target | undefined;
  /** Whether it is still there. Without it, what is found stays. */
  stays?(target: Target): boolean;
}

/**
 * One creature taking something with its mouth, such as a drink or a fruit: asked for, then going on for a moment, and
 * stopped by moving away.
 */
export class Taking<Target> {
  readonly #rules: TakingRules<Target>;
  /** Asked for after this step. On a slow link the word can come before the steps have been taken. */
  #after: number | undefined;
  #now: { target: Target; from: Place; secondsLeft: number } | undefined;

  constructor(rules: TakingRules<Target>) {
    this.#rules = rules;
  }

  /** What is being taken, while it is. */
  get target(): Target | undefined {
    return this.#now?.target;
  }

  ask(after: number) {
    if (!this.#now) this.#after = after;
  }

  stop() {
    this.#after = this.#now = undefined;
  }

  /** Lets time pass. Returns what has just been taken. */
  pass(seconds: number, { place, confirmed }: Whereabouts): Target | undefined {
    if (this.#after !== undefined && confirmed >= this.#after) {
      this.#after = undefined;
      const target = this.#rules.find(place);
      if (target !== undefined)
        this.#now = { target, from: place, secondsLeft: this.#rules.seconds };
    }
    if (!this.#now) return undefined;
    const { target, from } = this.#now;
    const away = Math.hypot(place.x - from.x, place.z - from.z);
    if (away > this.#rules.stopsBeyondMetres || this.#rules.stays?.(target) === false) {
      this.#now = undefined;
      return undefined;
    }
    this.#now.secondsLeft -= seconds;
    // A hair less than nothing, or the sum of many short times could leave a tick over.
    if (this.#now.secondsLeft > 1e-9) return undefined;
    this.#now = undefined;
    return target;
  }
}
