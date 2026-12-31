import { clamp, share, smooth } from '../numbers.ts';
import { type Gait, type Moves, mixed, type Stepping } from './gait.ts';
import { walk } from './walk.ts';

/**
 * It begins to run at this speed, and goes back to a walk below the other one. That is measured in how fast a leg swings
 * by itself, so it is the same for long and short ones: metres a second for each root of its length and of gravity.
 */
const RUNS = { from: 2.12, until: 1.85 };
/** How many steps it takes to go from one rhythm to another, and how many seconds at least. */
const CHANGES_IN = { steps: 1.5, seconds: 0.3 };

/**
 * Which leg steps when, and how the body moves with it. Each leg has a clock of its own, which goes round once for every
 * step. From a walk to a run, some clocks go a little faster and others a little slower until they fit the new rhythm,
 * so no leg ever skips a step or takes one twice.
 */
export class Rhythm {
  readonly #run: Gait;
  /** For each leg, where its step begins at a walk, and how much earlier it does at a run. */
  readonly #begins: number[];
  readonly #earlier: number[];
  /** How far the clock of the run is ahead of the steps. */
  readonly #ahead: number;
  /** How many steps each leg has taken. */
  #beat = 0;
  /** How far it is from a walk, at 0, to a run, at 1, and how much of the change shows. */
  #changed = 0;
  #share = 0;
  #isRunning = false;
  /** How fast the share grows, for each second. */
  #changes = 0;
  #often = 0;
  #moves = walk.moves;

  constructor(legs: readonly Stepping[], run: Gait) {
    this.#run = run;
    this.#begins = legs.map((leg) => walk.begins(leg));
    const { ahead, earlier } = leastChange(
      this.#begins,
      legs.map((leg) => run.begins(leg)),
    );
    this.#ahead = ahead;
    this.#earlier = earlier;
  }

  /** How far it is from a walk, at 0, to a run, at 1. */
  get running() {
    return this.#share;
  }

  /** How far the body moves with its steps now. */
  get moves(): Moves {
    return this.#moves;
  }

  /** How far its back is curled up now, from 1 to -1 for stretched. */
  get curl() {
    return this.#share === 0 ? 0 : this.#run.curl(share(this.#beat + this.#ahead));
  }

  /** Begins to go: the first feet are at the end of their time on the ground, which is this share of a step. */
  begin(onGround: number) {
    this.#beat = Math.ceil(this.#beat) + onGround;
  }

  /** Lets time pass, in which each leg takes this many steps a second, or none, and the body goes this fast. */
  go(seconds: number, often: number, pace: number) {
    this.#often = often;
    this.#beat += often * seconds;
    this.#isRunning = often > 0 && pace > (this.#isRunning ? RUNS.until : RUNS.from);
    const quick = Math.min(
      often / CHANGES_IN.steps || Number.POSITIVE_INFINITY,
      1 / CHANGES_IN.seconds,
    );
    this.#changed = clamp(this.#changed + (this.#isRunning ? quick : -quick) * seconds, 0, 1);
    const before = this.#share;
    this.#share = smooth(0, 1, this.#changed);
    this.#changes = (this.#share - before) / seconds;
    this.#moves = mixed(walk.moves, this.#run.moves, this.#share);
  }

  /**
   * How high the body is in its leap now, as a share of its legs. A leap goes up and comes down as anything does that is
   * thrown, from when the last foot leaves the ground, after this share of its step, until the first one lands.
   */
  leap(onGround: number) {
    const { leaps } = this.#moves;
    if (leaps === 0) return 0;
    let [since, until] = [1, 1];
    this.#begins.forEach((_, leg) => {
      const { now } = this.turnOf(leg);
      since = Math.min(since, now - onGround);
      until = Math.min(until, 1 - now);
    });
    if (since <= 0) return 0;
    const over = since / (since + until);
    return leaps * 4 * over * (1 - over) * Math.min(1, (since + until) / WHOLE_LEAP);
  }

  /** The step that a leg is in, and how much of it is over. */
  turnOf(leg: number) {
    const begins = at(this.#begins, leg) + at(this.#earlier, leg) * this.#share;
    const all = this.#beat + begins;
    const round = Math.floor(all);
    return { round, now: all - round };
  }

  /** How many steps a second this leg takes now. */
  oftenOf(leg: number) {
    return this.#often + at(this.#earlier, leg) * this.#changes;
  }
}

const at = (list: readonly number[], i: number) => list[i] as number;

/** A leap for a shorter share of the rhythm than this is lower too. */
const WHOLE_LEAP = 0.25;

/** How finely it looks for the best way from one rhythm to another. */
const TRIES = 100;

/** How much earlier each leg has to step, when the new rhythm may begin at any time. The furthest goes as little as can be. */
function leastChange(from: number[], to: number[]) {
  const changes = Array.from({ length: TRIES }, (_, i) => {
    const ahead = i / TRIES;
    const earlier = to.map((begins, leg) => share(begins + ahead - at(from, leg) + 0.5) - 0.5);
    return { ahead, earlier, most: Math.max(...earlier.map(Math.abs)) };
  });
  return changes.reduce((best, one) => (one.most < best.most - 1e-9 ? one : best));
}
