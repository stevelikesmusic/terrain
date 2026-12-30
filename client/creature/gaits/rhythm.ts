/** Which leg steps when. Each leg has a clock of its own, which goes round once for every step it takes. */
export class Rhythm {
  /** How many steps each leg has taken. */
  #beat = 0;
  readonly #begins: readonly number[];

  /** `begins` is where in the rhythm the step of each leg begins, from 0 to 1. */
  constructor(begins: readonly number[]) {
    this.#begins = begins;
  }

  /** Begins to go: the first feet are at the end of their time on the ground, which is this share of a step. */
  begin(onGround: number) {
    this.#beat = Math.ceil(this.#beat) + onGround;
  }

  /** Lets time pass, in which each leg takes this many steps a second. */
  go(seconds: number, often: number) {
    this.#beat += often * seconds;
  }

  /** The step that a leg is in, and how much of it is over. */
  turnOf(leg: number) {
    const all = this.#beat + (this.#begins[leg] as number);
    const round = Math.floor(all);
    return { round, now: all - round };
  }
}
