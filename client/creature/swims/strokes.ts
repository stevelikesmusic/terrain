import { add, type Point } from '@terrain/shared/movement/point.ts';
import type { Volume } from '@terrain/shared/movement/trunk.ts';
import type { Leg } from '../leg.ts';
import { clamp, damp, mix, share, smooth } from '../numbers.ts';
import { between, sweep } from './stroke.ts';
import { tread, TREADS_OFTEN } from './tread.ts';
import type { Swimmer, Way } from './way.ts';
import { wayOf } from './ways.ts';

/** Strokes are as frequent as a way to swim says for legs of this length, in metres. */
const OFTEN_AT_METRES = 0.42;
/** A body that turns this fast steers with all it has, in radians a second, and how eagerly its legs follow. */
const STEERS_AT = 1.6;
const STEERS_EAGER = 5;
/** Legs that step first also let go of the ground first. The others follow when so much of the way is over. */
const FOLLOWS = 0.6;

/** Where the foot of a swimming leg goes, and how the leg is held. */
export interface Held {
  at: Point;
  /** Which way its knee points. */
  bend: Point;
  toes: number;
}

/** How the whole body goes with its strokes, in metres and radians. */
export interface Carried {
  ahead: number;
  up: number;
  yaw: number;
  roll: number;
}

/** The legs of a body as it swims: which way it swims, how far its strokes are, and what they do to the body. */
export class Strokes {
  readonly way: Way;
  readonly #legs: Map<Leg, Swimmer>;
  readonly #long: number;
  #strokes = 0;
  #often = 0;
  #speed = 0;
  #steers = 0;

  /** `wide` is how wide its back is, and `tail` how long its tail, in metres. */
  constructor(legs: readonly Leg[], { wide, tail }: { wide: number; tail: number }) {
    const hips = [...new Set(legs.map(({ hip }) => hip.z))].sort((a, b) => a - b);
    this.#legs = new Map(
      legs.map((leg) => {
        const pair = hips.indexOf(leg.hip.z);
        return [leg, { pair, pairs: hips.length, side: leg.side }];
      }),
    );
    const lengths = (at: number | undefined) =>
      legs.filter(({ hip }) => hip.z === at).map(({ long }) => long);
    const [rear, front] = [Math.max(...lengths(hips[0])), Math.max(...lengths(hips.at(-1)))];
    this.#long = Math.max(...legs.map(({ long }) => long));
    this.way = wayOf({
      pairs: hips.length,
      high: Math.min(...legs.map(({ long }) => long)) / wide,
      tail: tail / wide,
      rear: rear / front,
    });
  }

  /** Lets a short time pass at this speed, in metres a second, turning to its left this fast. */
  go(
    seconds: number,
    { effort, speed, turning }: { effort: number; speed: number; turning: number },
  ) {
    this.#often =
      mix(TREADS_OFTEN, this.way.often, effort) * Math.sqrt(OFTEN_AT_METRES / this.#long);
    this.#strokes += this.#often * seconds;
    this.#speed = speed;
    this.#steers = damp(this.#steers, clamp(turning / STEERS_AT, -1, 1), STEERS_EAGER, seconds);
  }

  /** What the strokes do to the body when it swims with this effort. */
  carries(effort: number): Carried {
    const { surges, turns, rolls, rises } = this.way.body;
    // As long as a foot pushes, the body gains on its place, and then it falls back again.
    const gained = 2 * sweep(share(this.#strokes * surges.times), surges.takes) - 1;
    let aside = 0;
    for (const leg of this.#legs.values()) {
      const pushed = 2 * sweep(share(this.way.clock(leg, this.#strokes)), this.way.pushes) - 1;
      aside += (leg.side === 'left' ? -pushed : pushed) / this.#legs.size;
    }
    return {
      ahead: (gained * surges.far * this.#speed * effort) / (this.#often || 1),
      up: gained * rises * this.#long * effort,
      yaw: aside * turns * effort,
      roll: aside * rolls * effort,
    };
  }

  /** How a leg is held that hangs from this hip, and has its ankle here on land. */
  hold(
    leg: Leg,
    hip: Point,
    onLand: Point,
    { afloat, effort }: { afloat: number; effort: number },
  ): Held {
    const waits = leg.begins * FOLLOWS;
    const free = smooth(waits, waits + 1 - FOLLOWS / 2, afloat);
    const swimmer = this.#legs.get(leg);
    if (free === 0 || !swimmer) return { at: onLand, bend: leg.bend, toes: 0 };
    const now = share(this.way.clock(swimmer, this.#strokes));
    const out = leg.side === 'left' ? 1 : -1;
    const limb = between(tread(now), this.way.limb(swimmer, now, this.#steers * out), effort);
    const from = ({ x, y, z }: Point) => ({ x: x * out, y, z });
    const swims = add(hip, from(limb.foot), leg.long);
    return {
      at: add(onLand, add(swims, onLand, -1), free),
      bend: add(leg.bend, from(limb.knee), free),
      toes: limb.toes * free,
    };
  }
}

/** How wide a back is on average, in metres. */
export const widthOf = (volumes: readonly Volume[]) => {
  const back = volumes.filter(({ of }) => of === 'trunk');
  return back.reduce((sum, one) => sum + one.fromRadius + one.toRadius, 0) / back.length;
};
