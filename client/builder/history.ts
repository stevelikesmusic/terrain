const MOST_REMEMBERED = 100;

/** Everything a player did, one step for each change. */
export class History<T> {
  #before: T[] = [];
  #now: T;
  #undone: T[] = [];

  constructor(first: T) {
    this.#now = first;
  }

  get now() {
    return this.#now;
  }
  get canUndo() {
    return this.#before.length > 0;
  }
  get canRedo() {
    return this.#undone.length > 0;
  }

  add(next: T) {
    if (JSON.stringify(next) === JSON.stringify(this.#now)) return;
    this.#before = [...this.#before, this.#now].slice(-MOST_REMEMBERED);
    this.#now = next;
    this.#undone = [];
  }

  undo(): T {
    return this.#go(this.#before, this.#undone);
  }

  redo(): T {
    return this.#go(this.#undone, this.#before);
  }

  #go(from: T[], to: T[]): T {
    if (from.length > 0) {
      to.push(this.#now);
      this.#now = from.pop() as T;
    }
    return this.#now;
  }
}
