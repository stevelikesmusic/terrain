import { GOES, type InWater, swimmerIn } from './ripples.ts';

/** A drop in the air or a bubble in the water. */
export interface Dot {
  x: number;
  y: number;
  z: number;
  radius: number;
}

interface Moving extends Dot {
  isBubble: boolean;
  /** Where the surface is, at which both are gone. */
  level: number;
  /** In metres a second. */
  speed: { x: number; y: number; z: number };
}

/** Few and small, so that the legs are easy to see. Sizes are in metres, and speeds in metres a second. */
const DROPS = { each: 2, radius: 0.022, up: 1.5, aside: 0.5, fall: 9.81 };
const BUBBLES = { each: 2, radius: 0.02, up: 0.35, aside: 0.05 };
/** A swimmer throws up its biggest drops at this speed, and with a body of this width. */
const FULL = { speed: 2.5, width: 0.7 };
/** Only feet this near to the surface throw up drops, in metres. */
const NEAR = 1;

/** What the feet of swimmers stir up as they push: drops that are thrown up and fall back, and bubbles that rise. */
export class Spray {
  readonly #most: number;
  readonly #random: () => number;
  #dots: Moving[] = [];
  /** How often each had pushed. */
  #pushes = new Map<ReturnType<typeof swimmerIn>, number>();

  /** `most` is how many drops and bubbles there can be at once. */
  constructor(most: number, random = Math.random) {
    this.#most = most;
    this.#random = random;
  }

  get dots(): readonly Dot[] {
    return this.#dots;
  }

  /** Lets time pass, in which these were in the water. */
  pass(seconds: number, swimmers: readonly InWater[]) {
    for (const dot of this.#dots) {
      if (!dot.isBubble) dot.speed.y -= DROPS.fall * seconds;
      for (const way of ['x', 'y', 'z'] as const) dot[way] += dot.speed[way] * seconds;
    }
    this.#dots = this.#dots.filter(({ isBubble, y, level }) => (isBubble ? y < level : y > level));
    for (const [i, swimmer] of swimmers.entries()) {
      if (
        Math.floor(swimmer.pushes) >
        Math.floor(this.#pushes.get(swimmerIn(swimmer, i)) ?? swimmer.pushes)
      )
        this.#stir(swimmer);
    }
    this.#pushes = new Map(swimmers.map((one, i) => [swimmerIn(one, i), one.pushes]));
    if (this.#dots.length > this.#most) this.#dots.splice(0, this.#dots.length - this.#most);
  }

  #stir({ feet, level, speed, width }: InWater) {
    const big = Math.min(1, 0.5 + (0.5 * width) / FULL.width);
    const hard = Math.min(1, speed / FULL.speed);
    for (const { x, y, z } of feet) {
      if (y >= level) continue;
      for (let i = 0; i < BUBBLES.each; i++) {
        const at = {
          x: x + this.#around(0.05),
          y: y + this.#around(0.05),
          z: z + this.#around(0.05),
        };
        this.#add(at, level, big, BUBBLES, true);
      }
      if (speed < GOES || level - y > NEAR) continue;
      for (let i = 0; i < DROPS.each; i++)
        this.#add({ x, y: level + 0.001, z }, level, big * (0.6 + 0.4 * hard), DROPS, false);
    }
  }

  #add(
    at: Omit<Dot, 'radius'>,
    level: number,
    big: number,
    kind: typeof BUBBLES,
    isBubble: boolean,
  ) {
    const size = big * (0.6 + 0.4 * this.#random());
    this.#dots.push({
      ...at,
      ...{ level, isBubble, radius: kind.radius * size },
      speed: {
        x: this.#around(kind.aside),
        y: kind.up * size,
        z: this.#around(kind.aside),
      },
    });
  }

  /** Somewhere between this much less and this much more than nothing. */
  #around(most: number) {
    return (2 * this.#random() - 1) * most;
  }
}
