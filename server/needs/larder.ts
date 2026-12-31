/*
 * The fruit that has been picked in the valley, for everyone. It grows back by the clock, whether anyone plays or not,
 * and is never saved: after a restart it has all grown back.
 */
export class Larder {
  readonly #fruit: number;
  readonly #regrowMs: number;
  readonly #now: () => number;
  /** For each plant that something is gone from, when each of those has grown again. */
  readonly #picked = new Map<number, number[]>();

  constructor(
    { fruit, regrowMinutes }: { fruit: number; regrowMinutes: number },
    now: () => number,
  ) {
    this.#fruit = fruit;
    this.#regrowMs = regrowMinutes * 60_000;
    this.#now = now;
  }

  fruitOn(plant: number): number {
    return this.#fruit - (this.#gone(plant)?.length ?? 0);
  }

  /** Takes one fruit, unless there is none. */
  take(plant: number): boolean {
    if (this.fruitOn(plant) === 0) return false;
    this.#picked.set(plant, [...(this.#gone(plant) ?? []), this.#now() + this.#regrowMs]);
    return true;
  }

  /** Every plant that something is gone from, with how much it still has. */
  picked(): [plant: number, fruit: number][] {
    return [...this.#picked.keys()].flatMap((plant) => {
      const left = this.fruitOn(plant);
      return left < this.#fruit ? [[plant, left]] : [];
    });
  }

  /** When each picked fruit of this plant is due, leaving out any that have grown. */
  #gone(plant: number): number[] | undefined {
    const due = this.#picked.get(plant)?.filter((when) => when > this.#now());
    if (due?.length) this.#picked.set(plant, due);
    else this.#picked.delete(plant);
    return due?.length ? due : undefined;
  }
}
