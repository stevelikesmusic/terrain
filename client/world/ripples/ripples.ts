/** Someone in the water, as far as the water answers. */
export interface InWater {
  /** Its number in the world, to know it by when others come and go. Without one, it is known by its place in the list. */
  id?: number;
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
  /** Where its feet are. */
  feet: readonly { x: number; y: number; z: number }[];
}

/** A ring that spreads on the surface. */
export interface Ring {
  x: number;
  z: number;
  level: number;
  radius: number;
  /** How clearly it is seen now, from 0 to 1. */
  strength: number;
  /** How wide its line is, as a share of its radius. */
  soft: number;
  /** Which way the swimmer went, 1 long. */
  going: { x: number; z: number };
  /** Only a part of a ring is seen: where the way out from its middle goes this much along `going`, from -1 to 1. */
  ahead: number;
  /** How far from there it is seen too. From 2 on it is nearly a whole ring. */
  around: number;
}

/** How fast a ring spreads, in metres a second. A swimmer that is faster leaves its rings behind in a V. */
const SPREADS = 0.8;
/** How long a ring of the wake, of a push and of one who stays in place is seen, in seconds, and how clearly. */
const KINDS = {
  wake: { seconds: 2.6, strength: 0.3 },
  push: { seconds: 1.5, strength: 0.48 },
  still: { seconds: 2.6, strength: 0.28 },
};
/** The line of a ring is this wide at first and at the end, as a share of its radius. */
const SOFT = { first: 0.14, last: 0.4 };
/** The curl of a push is seen behind the swimmer, between the arms of the V. */
const CURL = { ahead: -1, around: 0.75 };
/** How much of a ring makes the arms of the V. */
const ARMS = 0.5;
/** One who is faster than this leaves a wake, a ring for every so many metres. */
export const GOES = 0.4;
/**
 * Rings of a swimmer that turned away from them or stopped fade this many times faster. They no longer line up in a V, and
 * would lie there as pale patches.
 */
const HURRIES = { turned: 3, stopped: 3 };
const APART = 0.3;
/** One who stays in place makes a ring every so many seconds. */
const STILL_EVERY = 1.3;
/** The wake is as clear as it gets at this speed, and for a body of this width. */
const FULL = { speed: 2.5, width: 0.7 };

type Swimmer = ReturnType<typeof swimmerIn>;

/** What a swimmer in this place of the list is known by. */
export const swimmerIn = ({ id }: InWater, place: number) => id ?? `place ${place}`;

interface Spreading extends Ring {
  kind: keyof typeof KINDS;
  age: number;
  /** How much of its time is over, from 0 to 1. */
  over: number;
  by: Swimmer;
  /** How clear it is at first. */
  clear: number;
  from: number;
}

interface Known {
  /** Where it made its last ring. */
  x: number;
  z: number;
  pushes: number;
  /** Seconds since its last ring. */
  since: number;
  /** Where it was a moment ago, and which way it went from there. */
  was: { x: number; z: number };
  going: { x: number; z: number };
}

/** The rings that swimmers leave on the water. A wake is made of them too: one after another, they line up in a V. */
export class Ripples {
  readonly #most: number;
  #rings: Spreading[] = [];
  /** What each did up to now. */
  #known = new Map<Swimmer, Known>();

  /** `most` is how many rings there can be at once. */
  constructor(most: number) {
    this.#most = most;
  }

  get rings(): readonly Ring[] {
    return this.#rings;
  }

  /** Lets time pass, in which these were in the water. */
  pass(seconds: number, list: readonly InWater[]) {
    const swimmers = new Map(list.map((one, i) => [swimmerIn(one, i), one]));
    for (const ring of this.#rings) {
      ring.age += seconds;
      ring.over += (seconds * this.#hurry(ring, swimmers)) / KINDS[ring.kind].seconds;
      const { over } = ring;
      ring.radius = ring.from + SPREADS * ring.age;
      ring.strength = ring.clear * Math.max(0, 1 - over) ** 1.5;
      ring.soft = SOFT.first + (SOFT.last - SOFT.first) * Math.min(1, over);
    }
    this.#rings = this.#rings.filter(({ over }) => over < 1);
    for (const by of this.#known.keys()) if (!swimmers.has(by)) this.#known.delete(by);
    for (const [by, swimmer] of swimmers) this.#follow(by, swimmer, seconds);
    // The oldest are the faintest.
    if (this.#rings.length > this.#most) this.#rings.splice(0, this.#rings.length - this.#most);
  }

  /** How many times faster than usual a ring fades. */
  #hurry({ kind, by, going }: Spreading, swimmers: ReadonlyMap<Swimmer, InWater>) {
    const now = this.#known.get(by)?.going;
    const speed = swimmers.get(by)?.speed ?? 0;
    if (kind === 'still') return 1;
    if (!now || speed < GOES) return HURRIES.stopped;
    const same = Math.max(0, now.x * going.x + now.z * going.z);
    return 1 + (HURRIES.turned - 1) * (1 - same);
  }

  #follow(by: Swimmer, swimmer: InWater, seconds: number) {
    const { x, z, speed, pushes } = swimmer;
    const known = this.#known.get(by);
    if (!known) {
      this.#known.set(by, { x, z, pushes, since: 0, was: { x, z }, going: { x: 0, z: 1 } });
      return;
    }
    known.since += seconds;
    const [east, south] = [x - known.was.x, z - known.was.z];
    const far = Math.hypot(east, south);
    if (far > 1e-4) known.going = { x: east / far, z: south / far };
    known.was = { x, z };
    if (Math.floor(pushes) > Math.floor(known.pushes) && speed > GOES)
      this.#begin('push', by, swimmer, known.going);
    known.pushes = pushes;
    const isDue =
      speed > GOES ? Math.hypot(x - known.x, z - known.z) > APART : known.since > STILL_EVERY;
    if (!isDue) return;
    this.#begin(speed > GOES ? 'wake' : 'still', by, swimmer, known.going);
    Object.assign(known, { x, z, since: 0 });
  }

  #begin(
    kind: Spreading['kind'],
    by: Swimmer,
    { x, z, level, speed, width }: InWater,
    going: Ring['going'],
  ) {
    const big = Math.min(1, 0.4 + (0.6 * width) / FULL.width);
    const fast = kind === 'still' ? 1 : Math.min(1, speed / FULL.speed);
    const clear = KINDS[kind].strength * big * fast;
    const from = width * 0.4;
    // The rings of a wake touch each other where they are just as fast this way as the swimmer. There they make the V.
    const seen = {
      wake: { ahead: Math.min(0.9, SPREADS / speed), around: ARMS },
      push: CURL,
      still: { ahead: 0, around: 4 },
    }[kind];
    this.#rings.push({
      ...{ kind, x, z, level, from, going, clear, ...seen },
      ...{ radius: from, strength: clear, soft: SOFT.first, age: 0, over: 0, by },
    });
  }
}
