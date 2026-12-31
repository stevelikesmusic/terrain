import { ageAt, type AgeTuning, type Stage } from '@terrain/shared/biology/age.ts';

/** Sizes go up by one of so many parts of the adult length, so that devices needn't be told of every hair. */
const SIZES = 100;

/**
 * How far everyone who is playing has grown up, by their number in the world. Time passes only for those who are here.
 * It is kept as a share, from 0 when it hatches to 1 when it is grown, so that who is grown stays so whatever the
 * settings say later. Nobody gets old yet: that comes with the next generation.
 */
export class GrowingUp {
  readonly #tuning: AgeTuning;
  readonly #shares = new Map<number, number>();

  constructor(tuning: AgeTuning) {
    this.#tuning = tuning;
  }

  /** Takes a creature in, as far as it had grown. One who is here already stays as it is. */
  join(id: number, saved = 0) {
    this.#shares.set(id, this.#shares.get(id) ?? saved);
  }

  leave(id: number) {
    this.#shares.delete(id);
  }

  /** Lets time pass for everyone. */
  tick(seconds: number) {
    for (const [id, share] of this.#shares)
      this.#shares.set(id, Math.min(1, share + seconds / 60 / this.#minutes));
  }

  /** What to save of it. */
  saved(id: number): number | undefined {
    return this.#shares.get(id);
  }

  stageOf(id: number): Stage {
    return this.#ageAfter(this.#shares.get(id) ?? 0).stage;
  }

  /** Share of its adult length. */
  sizeOf(id: number): number {
    return this.sizeAfter(this.#shares.get(id));
  }

  /** The same for one that has grown up this far. */
  sizeAfter(share = 0): number {
    return Math.round(this.#ageAfter(share).size * SIZES) / SIZES;
  }

  #ageAfter(share: number) {
    return ageAt(share * this.#minutes, 0, this.#tuning);
  }

  /** How long growing up takes. */
  get #minutes() {
    const { babyMinutes, youngMinutes } = this.#tuning.age;
    return babyMinutes + youngMinutes;
  }
}
