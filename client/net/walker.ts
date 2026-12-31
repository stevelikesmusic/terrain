import { GROWN, type Growth, paceAtSize, sizeAt } from '@terrain/shared/movement/growing.ts';
import type { Moment } from '@terrain/shared/movement/past.ts';
import { isRealPlace } from '@terrain/shared/movement/real-place.ts';
import { paceAt, type Slowing, UNSLOWED } from '@terrain/shared/movement/slowed.ts';
import { type Pace, type Place, type Push, walk } from '@terrain/shared/movement/walk.ts';
import { MOST_STEPS, type Step, type StepsMessage } from '@terrain/shared/protocol/messages.ts';
import { between } from './between.ts';

interface WalkerOptions {
  start: Place;
  /** Of the creature once it is grown. */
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
  #growth = GROWN;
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

  /** Takes the server's word for how big the creature is from a step on. */
  grow(growth: Growth) {
    this.#growth = growth;
  }

  /** Share of its adult length that the creature has now. */
  get size() {
    return sizeAt(this.#growth, this.#lastStep);
  }

  /**
   * Takes the server's word for where the creature was after its last confirmed step. If that is nowhere, it waits for
   * the next word.
   */
  correct(place: Place, confirmed: number) {
    if (!isRealPlace(place)) return;
    const drawn = this.shown();
    this.#unconfirmed = this.#unconfirmed.filter(({ step }) => step.number > confirmed);
    const { x, z, heading } = this.#before;
    // With every step confirmed, the last one may still be on its way across the screen. It goes on from there.
    this.#before = { x: x + place.x - this.#now.x, z: z + place.z - this.#now.z, heading };
    this.#now = place;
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
    if (x === 0 && z === 0) {
      this.#before = this.#now;
      return;
    }
    const step = {
      number: ++this.#lastStep,
      x,
      z,
      run,
      ...(around?.bodies.length && { sees: around.tick }),
    };
    const taken = { step, around };
    this.#unconfirmed = [...this.#unconfirmed, taken].slice(-MOST_STEPS);
    this.#take(taken);
  }

  #take({ step, around }: Taken) {
    const { pace, tickSeconds } = this.#options;
    this.#before = this.#now;
    const body = paceAtSize(pace, sizeAt(this.#growth, step.number));
    const slowed = paceAt(body, this.#slowed, step.number);
    const next = walk(this.#now, step, slowed, tickSeconds, around?.bodies);
    // The server decides anyway, and from nowhere there is no way back.
    if (isRealPlace(next)) this.#now = next;
  }
}
