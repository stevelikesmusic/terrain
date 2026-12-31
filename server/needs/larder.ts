/*
 * The fruit that has been picked in the valley, for everyone. It grows back by the clock, whether anyone plays or not.
 */

/** One fruit that is gone, and when it has grown again, in milliseconds since 1970. */
export interface PickedFruit {
  plant: number;
  fruit: number;
  due: number;
}

export class Larder {
  readonly #fruit: number;
  readonly #regrowMs: number;
  readonly #now: () => number;
  /** For each plant that something is gone from, when each fruit that is gone has grown again. */
  readonly #picked = new Map<number, Map<number, number>>();

  constructor(
    { fruit, regrowMinutes }: { fruit: number; regrowMinutes: number },
    now: () => number,
  ) {
    this.#fruit = fruit;
    this.#regrowMs = regrowMinutes * 60_000;
    this.#now = now;
  }

  /** The numbers of the fruit that is on this plant. */
  left(plant: number): number[] {
    const gone = this.#gone(plant);
    return Array.from({ length: this.#fruit }, (_, fruit) => fruit).filter(
      (fruit) => !gone?.has(fruit),
    );
  }

  /** Takes this fruit, unless it is not there. */
  take(plant: number, fruit: number): boolean {
    if (!this.left(plant).includes(fruit)) return false;
    this.#remember(plant, fruit, this.#now() + this.#regrowMs);
    return true;
  }

  /** Every plant that something is gone from, with the fruit that it still has. */
  picked(): [plant: number, left: number[]][] {
    return [...this.#picked.keys()].flatMap((plant) => {
      const left = this.left(plant);
      return left.length < this.#fruit ? [[plant, left]] : [];
    });
  }

  /** Everything that is gone, to be saved. */
  gone(): PickedFruit[] {
    return [...this.#picked.keys()].flatMap((plant) =>
      [...(this.#gone(plant) ?? [])].map(([fruit, due]) => ({ plant, fruit, due })),
    );
  }

  /** Takes back what was saved. Lines that make no sense are left out. */
  restore(saved: readonly PickedFruit[], plants: number) {
    const isOne = (number: number, of: number) =>
      Number.isInteger(number) && number >= 0 && number < of;
    for (const { plant, fruit, due } of saved) {
      if (!isOne(plant, plants) || !isOne(fruit, this.#fruit) || !Number.isFinite(due)) continue;
      // No fruit takes longer to grow than a fruit does, even if the clock has been set back.
      this.#remember(plant, fruit, Math.min(due, this.#now() + this.#regrowMs));
    }
  }

  #remember(plant: number, fruit: number, due: number) {
    const gone = this.#picked.get(plant) ?? new Map<number, number>();
    this.#picked.set(plant, gone.set(fruit, due));
  }

  /** When each picked fruit of this plant is due, leaving out any that have grown. */
  #gone(plant: number): Map<number, number> | undefined {
    const gone = this.#picked.get(plant);
    if (!gone) return undefined;
    for (const [fruit, due] of gone) if (due <= this.#now()) gone.delete(fruit);
    if (gone.size > 0) return gone;
    this.#picked.delete(plant);
    return undefined;
  }
}
