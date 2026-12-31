import type { Body } from './bodies-apart.ts';

/** Where bodies were at one tick of the server. */
export interface Moment<B extends Body = Body> {
  tick: number;
  bodies: readonly B[];
  /** Other players, who can be got through. The rest can't. */
  players?: readonly Body[];
}

/**
 * Where bodies were a short while ago. A device shows others a little later than they are, and steps round them where
 * its player sees them. The server looks them up at that same tick, so that both work out the same step.
 */
export class Past<B extends Body = Body> {
  readonly #most: number;
  /** The oldest first. */
  #moments: Moment<B>[] = [];

  /** Remembers this many ticks. */
  constructor(most: number) {
    this.#most = most;
  }

  add(tick: number, bodies: readonly B[], players?: readonly Body[]) {
    this.#moments.push({ tick, bodies, ...(players && { players }) });
    if (this.#moments.length > this.#most) this.#moments.shift();
  }

  /** The last that is known from this tick or before it, or else the oldest that is still remembered. */
  at(tick = Number.POSITIVE_INFINITY): Moment<B> | undefined {
    return this.#moments.findLast((one) => one.tick <= tick) ?? this.#moments[0];
  }
}
