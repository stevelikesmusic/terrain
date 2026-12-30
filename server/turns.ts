/**
 * Knows which page each player opened last, since that one keeps the game. A page gets a turn when it is opened, and
 * shows it when it joins again by itself. Turns are times, so they still tell which page is newer after the server
 * starts anew and has forgotten them.
 */
export class Turns {
  /** `page` is what the page calls itself. */
  readonly #last = new Map<string, { turn: number; page: string | undefined }>();
  readonly #now: () => number;

  constructor(now: () => number) {
    this.#now = now;
  }

  /** Someone opened the game. Returns the turn of that page, later than any before it. */
  open(player: string, page?: string): number {
    const turn = Math.max(this.#now(), (this.#last.get(player)?.turn ?? 0) + 1);
    this.#last.set(player, { turn, page });
    return turn;
  }

  /** The turn of a page that never learned it. When the page isn't known, its turn is the time at which it was opened. */
  missedBy(player: string, page: string | undefined, openedMsAgo: number): number {
    const last = this.#last.get(player);
    return page !== undefined && last?.page === page ? last.turn : this.#now() - openedMsAgo;
  }

  /** Whether a page with this turn may join again: only if its player opened no other page since. */
  mayComeBack(player: string, turn: number, page?: string): boolean {
    const last = this.#last.get(player)?.turn ?? 0;
    // Nobody can have a turn from the future, and what is not a number is never between two others.
    const isAllowed = turn >= last && turn <= Math.max(last, this.#now());
    if (isAllowed) this.#last.set(player, { turn, page });
    return isAllowed;
  }
}
