const MINUTE = 60_000;

/** Counts the sign-in links that did not work in the last minute or so, by the address they came from. */
export class WrongLinks {
  readonly #most: { wrongLinksEach: number; wrongLinksInAll: number };
  #since = 0;
  #inAll = 0;
  readonly #from = new Map<string, number>();

  constructor(most: { wrongLinksEach: number; wrongLinksInAll: number }) {
    this.#most = most;
  }

  /** Counts one more. Returns whether that is too many. */
  isOneTooMany(address: string, now: number): boolean {
    if (now - this.#since > MINUTE) {
      this.#since = now;
      this.#inAll = 0;
      this.#from.clear();
    }
    const from = this.#from.get(address) ?? 0;
    if (this.#inAll >= this.#most.wrongLinksInAll || from >= this.#most.wrongLinksEach) return true;
    this.#inAll++;
    this.#from.set(address, from + 1);
    return false;
  }
}
