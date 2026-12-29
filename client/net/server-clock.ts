/** Enough to have some that came through quickly, and few enough to notice a change within two seconds. */
const MOST_REMEMBERED = 60;
/** How much faster or slower than real time the clock may run while it is put right. Nobody sees a tenth. */
const MOST_CHANGE = 0.1;
/** Further off than this, it is not a slow message but another time altogether. */
const FAR_SECONDS = 1;

/** What time it is on the server, as smooth as this device's own clock however unevenly messages arrive. */
export class ServerClock {
  /** How far the server was ahead of this device, by each of the last messages. */
  #heard: number[] = [];
  #ahead: number | undefined;
  #askedAt = 0;

  /** Whether it has been told the time at all. */
  get knows() {
    return this.#heard.length > 0;
  }

  /** A message says that it was `serverSeconds` when it was sent. */
  hear(serverSeconds: number, now: number) {
    this.#heard.push(serverSeconds - now);
    if (this.#heard.length > MOST_REMEMBERED) this.#heard.shift();
  }

  at(now: number): number {
    // The message that was under way for the shortest time knows best.
    const ahead = this.#heard.length > 0 ? Math.max(...this.#heard) : 0;
    const off = ahead - (this.#ahead ?? ahead);
    const most = MOST_CHANGE * (now - this.#askedAt);
    if (this.#ahead === undefined || Math.abs(off) > FAR_SECONDS) this.#ahead = ahead;
    else this.#ahead += Math.max(-most, Math.min(most, off));
    if (this.#heard.length === 0) this.#ahead = undefined;
    this.#askedAt = now;
    return now + (this.#ahead ?? 0);
  }
}
