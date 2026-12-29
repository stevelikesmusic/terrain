import { type Pace, type Place, type Push, walk } from '@terrain/shared/movement/walk.ts';
import { MOST_STEPS, type Step, type StepsMessage } from '@terrain/shared/protocol/messages.ts';
import { between } from './between.ts';

interface WalkerOptions {
  start: Place;
  pace: Pace;
  tickSeconds: number;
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
  #unconfirmed: Step[] = [];
  #lastStep = 0;
  #sinceTick = 0;
  /** How far the drawn creature still is from the predicted one, shrinking to nothing. */
  #off = { x: 0, z: 0 };

  constructor(options: WalkerOptions) {
    this.#options = options;
    this.#before = options.start;
    this.#now = options.start;
  }

  /** Lets time pass while the player pushes this way. Returns a message for the server when there is something to say. */
  pass(seconds: number, push: Push): StepsMessage | undefined {
    const left = 0.5 ** (seconds / HALVES_EVERY_SECONDS);
    this.#off = { x: this.#off.x * left, z: this.#off.z * left };

    const { tickSeconds } = this.#options;
    let ticked = false;
    for (this.#sinceTick += seconds; this.#sinceTick >= tickSeconds; ticked = true) {
      this.#sinceTick -= tickSeconds;
      this.#tick(push);
    }
    return ticked && this.#unconfirmed.length > 0
      ? { type: 'steps', steps: this.#unconfirmed }
      : undefined;
  }

  /** Takes the server's word for where the creature was after its last confirmed step. */
  correct(place: Place, confirmed: number) {
    const drawn = this.shown();
    this.#unconfirmed = this.#unconfirmed.filter((step) => step.number > confirmed);
    const { x, z, heading } = this.#before;
    // With every step confirmed, the last one may still be on its way across the screen. It goes on from there.
    this.#before = { x: x + place.x - this.#now.x, z: z + place.z - this.#now.z, heading };
    this.#now = place;
    for (const step of this.#unconfirmed) this.#take(step);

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

  #tick({ x, z, run }: Push) {
    if (x === 0 && z === 0) {
      this.#before = this.#now;
      return;
    }
    const step = { number: ++this.#lastStep, x, z, run };
    this.#unconfirmed = [...this.#unconfirmed, step].slice(-MOST_STEPS);
    this.#take(step);
  }

  #take(step: Step) {
    this.#before = this.#now;
    this.#now = walk(this.#now, step, this.#options.pace, this.#options.tickSeconds);
  }
}
