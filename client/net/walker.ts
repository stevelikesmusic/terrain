import {
  AT_REST,
  isClearOf,
  type Others,
  type Passing,
  stepAmong,
  wayOutOf,
} from '@terrain/shared/movement/among-players.ts';
import type { Moment } from '@terrain/shared/movement/past.ts';
import { isRealPlace } from '@terrain/shared/movement/real-place.ts';
import { paceAt, type Slowing, UNSLOWED } from '@terrain/shared/movement/slowed.ts';
import type { Pace, Place, Push } from '@terrain/shared/movement/walk.ts';
import { MOST_STEPS, type Step, type StepsMessage } from '@terrain/shared/protocol/messages.ts';
import { between } from './between.ts';

interface WalkerOptions {
  start: Place;
  pace: Pace;
  tickSeconds: number;
}

/** A step, and those who were in its way. */
interface Taken {
  step: Step;
  around: Moment | undefined;
}

/** A correction bigger than this is a move, not a disagreement, and is shown at once. */
const FAR_METRES = 5;
/** A smaller correction halves this often until it is gone. */
const HALVES_EVERY_SECONDS = 0.1;
/** Word of someone who walked into the player takes this long at most. After that, whoever stands stays where they are. */
const LATE_SECONDS = 0.7;

/** The player's own creature. It moves at once, without waiting for the server, and then agrees with the server. */
export class Walker {
  readonly #options: WalkerOptions;
  /** Where the creature was one tick ago and is now, as far as this device can tell. */
  #before: Place;
  #now: Place;
  #unconfirmed: Taken[] = [];
  #lastStep = 0;
  #sinceTick = 0;
  #slowed = UNSLOWED;
  /** How far the player is with getting through others, as far as this device can tell. */
  #passing = AT_REST;
  /** For how long the player has let go. */
  #still = Number.POSITIVE_INFINITY;
  /** Which way leads out of someone, once the player has let go in them. */
  #out: { x: number; z: number } | undefined;
  /** How far the drawn creature still is from the predicted one, shrinking to nothing. */
  #off = { x: 0, z: 0 };

  constructor(options: WalkerOptions) {
    this.#options = options;
    this.#before = options.start;
    this.#now = options.start;
  }

  /**
   * Lets time pass while the player pushes this way, and goes round those whom the player sees now. Returns a message for
   * the server when there is something to say.
   */
  pass(seconds: number, push: Push, around?: Moment): StepsMessage | undefined {
    const left = 0.5 ** (seconds / HALVES_EVERY_SECONDS);
    this.#off = { x: this.#off.x * left, z: this.#off.z * left };

    const { tickSeconds } = this.#options;
    let ticked = false;
    for (this.#sinceTick += seconds; this.#sinceTick >= tickSeconds; ticked = true) {
      this.#sinceTick -= tickSeconds;
      this.#tick(push, around);
    }
    return ticked && this.#unconfirmed.length > 0
      ? { type: 'steps', steps: this.#unconfirmed.map(({ step }) => step) }
      : undefined;
  }

  /** The number of the last step taken, or 0 before any. */
  get lastStep() {
    return this.#lastStep;
  }

  /** Takes the server's word for how fast the creature goes from a step on. */
  slow(slowed: Slowing) {
    this.#slowed = slowed;
  }

  /**
   * Takes the server's word for where the creature was after its last confirmed step. If that is nowhere, it waits for
   * the next word.
   */
  correct(place: Place, confirmed: number, passing: Passing = AT_REST) {
    if (!isRealPlace(place)) return;
    const drawn = this.shown();
    this.#unconfirmed = this.#unconfirmed.filter(({ step }) => step.number > confirmed);
    const { x, z, heading } = this.#before;
    // With every step confirmed, the last one may still be on its way across the screen. It goes on from there.
    this.#before = { x: x + place.x - this.#now.x, z: z + place.z - this.#now.z, heading };
    this.#now = place;
    this.#passing = passing;
    for (const taken of this.#unconfirmed) this.#take(taken);

    this.#off = { x: 0, z: 0 };
    const agreed = this.shown();
    const off = { x: drawn.x - agreed.x, z: drawn.z - agreed.z };
    if (Math.hypot(off.x, off.z) <= FAR_METRES) this.#off = off;
  }

  /** Where to draw the creature now. */
  shown(): Place {
    const place = between(this.#before, this.#now, this.#sinceTick / this.#options.tickSeconds);
    return { ...place, x: place.x + this.#off.x, z: place.z + this.#off.z };
  }

  #tick({ x, z, run }: Push, around: Moment | undefined) {
    const isStill = x === 0 && z === 0;
    const { tickSeconds } = this.#options;
    this.#still = isStill ? this.#still + tickSeconds : 0;
    if (!isStill) this.#out = undefined;
    const push = isStill ? this.#stillPush(around) : { x, z, run };
    if (!push) {
      this.#before = this.#now;
      return;
    }
    const isAmong = around && around.bodies.length + (around.players?.length ?? 0) > 0;
    const step = { number: ++this.#lastStep, ...push, ...(isAmong && { sees: around.tick }) };
    const taken = { step, around };
    this.#unconfirmed = [...this.#unconfirmed, taken].slice(-MOST_STEPS);
    this.#take(taken);
  }

  /** From now on a player who stands stays there, though it be in someone, such as to eat. */
  stay() {
    this.#still = Number.POSITIVE_INFINITY;
    this.#out = undefined;
  }

  /**
   * What a player who stands still does all the same. Someone who let go in another player steps out of them. And one who
   * was getting through others, or pushing at them, tells the server that they stand.
   */
  #stillPush(around: Moment | undefined): (Push & { out?: boolean }) | undefined {
    const { pace, tickSeconds } = this.#options;
    const others = othersIn(around);
    const isClear = isClearOf(this.#now, others.players, pace);
    const { through } = this.#passing;
    const says = this.#passing !== AT_REST && (isClear || through === undefined);
    const stands = says ? { x: 0, z: 0, run: false } : undefined;
    if (isClear) return stands;
    // Something came into that way.
    if (this.#now.x === this.#before.x && this.#now.z === this.#before.z) this.#out = undefined;
    // It may only be a tap.
    if (this.#still < (pace.passing?.pauseSeconds ?? 0)) return stands;
    // Whoever stood there first stays, and the other one steps out.
    if (!this.#out && this.#still > LATE_SECONDS) return stands;
    this.#out ??= wayOutOf(this.#now, pace, tickSeconds, others);
    return this.#out ? { ...this.#out, run: false, out: true } : stands;
  }

  #take({ step, around }: Taken) {
    const { pace, tickSeconds } = this.#options;
    this.#before = this.#now;
    const slowed = paceAt(pace, this.#slowed, step.number);
    const others = othersIn(around);
    const next = stepAmong(this.#now, step, slowed, tickSeconds, others, this.#passing);
    this.#passing = next.passing;
    // The server decides anyway, and from nowhere there is no way back.
    if (isRealPlace(next.place)) this.#now = next.place;
  }
}

const othersIn = (around: Moment | undefined): Others => ({
  bodies: around?.bodies ?? [],
  players: around?.players ?? [],
});
