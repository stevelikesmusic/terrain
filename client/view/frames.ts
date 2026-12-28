/** After a longer gap than this, such as a hidden tab, the game goes on from where it was. */
const MOST_SECONDS = 0.1;
const READ_EVERY_MS = 1000;

/** Tells each frame how much time to show passing. */
export class FrameTimer {
  #last: number | undefined;

  secondsAt(now: number): number {
    const seconds = (now - (this.#last ?? now)) / 1000;
    this.#last = now;
    return Math.min(MOST_SECONDS, seconds);
  }
}

export interface FrameReading {
  framesPerSecond: number;
  slowestMs: number;
}

/** Measures how smoothly the game is drawn. */
export class FrameRate {
  #last: number | undefined;
  #frames = 0;
  #ms = 0;
  #slowestMs = 0;

  /** Counts a frame, and gives a reading when a second is over. */
  frameAt(now: number): FrameReading | undefined {
    const ms = now - (this.#last ?? now);
    this.#last = now;
    // Nothing is drawn while the game is hidden, which is not the same as slow.
    if (ms > READ_EVERY_MS) return this.#startAgain();
    if (ms === 0) return undefined;
    this.#frames++;
    this.#ms += ms;
    this.#slowestMs = Math.max(this.#slowestMs, ms);
    if (this.#ms < READ_EVERY_MS) return undefined;
    const reading = {
      framesPerSecond: Math.round((this.#frames * 1000) / this.#ms),
      slowestMs: Math.round(this.#slowestMs),
    };
    this.#startAgain();
    return reading;
  }

  #startAgain(): undefined {
    this.#frames = 0;
    this.#ms = 0;
    this.#slowestMs = 0;
  }
}
