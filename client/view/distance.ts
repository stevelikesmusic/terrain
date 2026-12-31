import { clamp } from '@terrain/shared/movement/point.ts';

/** How many times the usual distance the camera goes away at most. The plants near the creature must still fill the picture. */
const FARTHEST = 1.75;
/** How eagerly it goes to where the player asked, for each second. */
const EAGER = 12;

/** How far the camera is from the creature: the usual way, or as much closer or farther as the player asked. */
export class Distance {
  #usual: number;
  #closest: number;
  /** How many times closer than usual the player asked for, and how much it is by now. */
  #asked = 1;
  #now = 1;

  /** Both in metres. */
  constructor(usual: number, closest: number) {
    this.#usual = usual;
    this.#closest = Math.min(usual, closest);
  }

  /** The same choice of the player, for a body of another size. */
  resized(usual: number, closest: number): Distance {
    const distance = new Distance(usual, closest);
    distance.closer(this.#asked);
    distance.#now = distance.#asked;
    return distance;
  }

  /** Asks to come this many times closer. */
  closer(times: number) {
    this.#asked = clamp(this.#asked * times, 1 / FARTHEST, this.#usual / this.#closest);
  }

  pass(seconds: number) {
    this.#now = this.#asked + (this.#now - this.#asked) * Math.exp(-EAGER * seconds);
  }

  get metres() {
    return this.#usual / this.#now;
  }

  /** From 0 at the usual distance or closer, to 1 as far away as it goes. */
  get farther(): number {
    return Math.max(0, 1 / this.#now - 1) / (FARTHEST - 1);
  }
}
