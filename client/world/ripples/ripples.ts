/** Someone in the water, as far as the water answers. */
export interface InWater {
  x: number;
  z: number;
  /** The height of the surface there. */
  level: number;
  /** In metres a second. */
  speed: number;
  /** How wide its body is, in metres. */
  width: number;
  /** How often it has pushed since it was made. It only grows. */
  pushes: number;
}

/** A ring that spreads on the surface. */
export interface Ring {
  x: number;
  z: number;
  level: number;
  radius: number;
  /** How clearly it is seen now, from 0 to 1. */
  strength: number;
}

/** How fast a ring spreads, in metres a second. A swimmer that is faster leaves its rings behind in a V. */
const SPREADS = 0.8;
/** How long a ring of the wake, of a push and of one who stays in place is seen, in seconds, and how clearly. */
const KINDS = {
  wake: { seconds: 2.4, strength: 0.16 },
  push: { seconds: 1.6, strength: 0.42 },
  still: { seconds: 2.6, strength: 0.28 },
};
/** One who is faster than this leaves a wake, a ring for every so many metres. */
const GOES = 0.4;
const APART = 0.3;
/** One who stays in place makes a ring every so many seconds. */
const STILL_EVERY = 1.3;
/** The wake is as clear as it gets at this speed, and for a body of this width. */
const FULL = { speed: 2.5, width: 0.7 };

interface Spreading extends Ring {
  kind: keyof typeof KINDS;
  age: number;
  /** How clear it is at first. */
  clear: number;
  from: number;
}

/** The rings that swimmers leave on the water. A wake is made of them too: one after another, they line up in a V. */
export class Ripples {
  readonly #most: number;
  #rings: Spreading[] = [];
  /** By their place in the list, what each did up to now. */
  #known: { x: number; z: number; pushes: number; since: number }[] = [];

  /** `most` is how many rings there can be at once. */
  constructor(most: number) {
    this.#most = most;
  }

  get rings(): readonly Ring[] {
    return this.#rings;
  }

  /** Lets time pass, in which these were in the water. */
  pass(seconds: number, swimmers: readonly InWater[]) {
    for (const ring of this.#rings) {
      ring.age += seconds;
      const over = ring.age / KINDS[ring.kind].seconds;
      ring.radius = ring.from + SPREADS * ring.age;
      ring.strength = ring.clear * Math.max(0, 1 - over) ** 1.5;
    }
    this.#rings = this.#rings.filter(({ kind, age }) => age < KINDS[kind].seconds);
    this.#known.length = Math.min(this.#known.length, swimmers.length);
    for (const [i, swimmer] of swimmers.entries()) this.#follow(i, swimmer, seconds);
    // The oldest are the faintest.
    if (this.#rings.length > this.#most) this.#rings.splice(0, this.#rings.length - this.#most);
  }

  #follow(i: number, swimmer: InWater, seconds: number) {
    const { x, z, speed, pushes } = swimmer;
    const known = this.#known[i];
    if (!known) {
      this.#known[i] = { x, z, pushes, since: 0 };
      return;
    }
    known.since += seconds;
    if (Math.floor(pushes) > Math.floor(known.pushes) && speed > GOES) this.#begin('push', swimmer);
    known.pushes = pushes;
    const isDue =
      speed > GOES ? Math.hypot(x - known.x, z - known.z) > APART : known.since > STILL_EVERY;
    if (!isDue) return;
    this.#begin(speed > GOES ? 'wake' : 'still', swimmer);
    Object.assign(known, { x, z, since: 0 });
  }

  #begin(kind: Spreading['kind'], { x, z, level, speed, width }: InWater) {
    const big = Math.min(1, 0.4 + (0.6 * width) / FULL.width);
    const fast = kind === 'still' ? 1 : Math.min(1, speed / FULL.speed);
    const clear = KINDS[kind].strength * big * fast;
    const from = width * 0.4;
    this.#rings.push({ kind, x, z, level, from, radius: from, clear, strength: clear, age: 0 });
  }
}
