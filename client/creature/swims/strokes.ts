import { add, type Point } from '@terrain/shared/movement/point.ts';
import type { Volume } from '@terrain/shared/movement/trunk.ts';
import { type Leg, reach } from '../leg.ts';
import { clamp, damp, mix, share, smooth, soft } from '../numbers.ts';
import { turned } from '../posing.ts';
import { freedomOf } from './freedom.ts';
import { between, sweep } from './stroke.ts';
import { TREADS_OFTEN, tread } from './tread.ts';
import type { Swimmer, Way } from './way.ts';
import { wayOf } from './ways.ts';

/** Strokes are as frequent as a way to swim says for legs of this length, in metres. */
const OFTEN_AT_METRES = 0.42;
/** A body that turns this fast steers with all it has, in radians a second, and how eagerly its legs follow. */
const STEERS_AT = 1.6;
const STEERS_EAGER = 5;
/** The water holds legs back in a turn: how eagerly they follow, and how far behind they get at most, in radians. */
const TRAILS_EAGER = 8;
const TRAILS_MOST = 0.1;
/** Legs that step first also let go of the ground first. The others follow when so much of the way is over. */
const FOLLOWS = 0.6;

/** How far under the surface a swimming ankle stays at least, and how softly it is kept there, in leg lengths. */
const UNDER = 0.2;
const SOFT = 0.1;

/** The water where a body is now. */
export interface Water {
  /** How far it carries the body, from 0 to 1. */
  afloat: number;
  /** The height of the surface in the creature's own space. */
  surface: number;
}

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
  /** How far its legs are still behind its turn, in radians. */
  #trails = 0;

  /**
   * `back` are the pieces of its back at rest, `tail` is how long its tail is, in metres, and `lay` where a hip is
   * when the body lies in the water with its nose up by so much.
   */
  constructor(
    legs: readonly Leg[],
    {
      back,
      tail,
      lay,
    }: { back: readonly Volume[]; tail: number; lay: (hip: Point, nose: number) => Point },
  ) {
    const wide = widthOf(back);
    const hips = [...new Set(legs.map(({ hip }) => hip.z))].sort((a, b) => a - b);
    this.#legs = new Map(
      legs.map((leg) => {
        const pair = hips.indexOf(leg.hip.z);
        const beside = bulge(leg, back);
        return [leg, { pair, pairs: hips.length, side: leg.side, free: 1, beside }];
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
    this.#setFree((hip) => lay(hip, this.way.body.nose));
  }

  /** Finds out how freely these legs can stroke, before anyone sees them. */
  #setFree(lay: (hip: Point) => Point) {
    const side = [...this.#legs].filter(([leg]) => leg.side === 'left');
    if (side.length < 2) return;
    side.sort(([, a], [, b]) => a.pair - b.pair);
    const free = freedomOf((strokes, free) =>
      side.map(([leg, swimmer]) => {
        const now = share(this.way.clock({ ...swimmer, free }, strokes));
        const { foot, knee, toes } = this.way.limb({ ...swimmer, free }, now, 0);
        const hip = lay(leg.hip);
        const held = {
          at: add(hip, foot, leg.long),
          bend: add(knee, leg.bend, free),
          toes,
          twist: 0,
        };
        return reach(leg, hip, held, () => Number.NEGATIVE_INFINITY);
      }),
    );
    for (const swimmer of this.#legs.values()) swimmer.free = free;
  }

  /** How often it has pushed until now. */
  get pushes() {
    return this.#strokes * this.way.body.surges.times;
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
    this.#trails = damp(this.#trails - turning * seconds, 0, TRAILS_EAGER, seconds);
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
    { afloat, surface, effort }: Water & { effort: number },
  ): Held {
    const waits = leg.begins * FOLLOWS;
    const free = smooth(waits, waits + 1 - FOLLOWS / 2, afloat);
    const swimmer = this.#legs.get(leg);
    if (free === 0 || !swimmer) return { at: onLand, bend: leg.bend, toes: 0 };
    const now = share(this.way.clock(swimmer, this.#strokes));
    const out = leg.side === 'left' ? 1 : -1;
    const limb = between(tread(now), this.way.limb(swimmer, now, this.#steers * out), effort);
    const from = ({ x, y, z }: Point) => ({ x: x * out, y, z });
    const trails = { yaw: soft(this.#trails, TRAILS_MOST), pitch: 0 };
    const wished = add(hip, turned(from(limb.foot), trails), leg.long);
    const swims = {
      ...wished,
      y: softLeast(wished.y, surface - UNDER * leg.long, SOFT * leg.long),
    };
    return {
      at: add(onLand, add(swims, onLand, -1), free),
      // Knees that bend against each other on land all point the same way where legs are close together.
      bend: add(leg.bend, add(from(limb.knee), leg.bend, swimmer.free - 1), free),
      toes: limb.toes * free,
    };
  }
}

/** How wide a back is on average, in metres. */
const widthOf = (back: readonly Volume[]) =>
  back.reduce((sum, one) => sum + one.fromRadius + one.toRadius, 0) / back.length;

/** How far the back beside a leg that lies along it reaches out further than its hip, in lengths of the leg. */
function bulge({ hip, long, pieces }: Leg, back: readonly Volume[]) {
  const beside = back.filter(({ from, to }) => to.z > hip.z - long && from.z < hip.z);
  const widest = Math.max(0, ...beside.flatMap((one) => [one.fromRadius, one.toRadius]));
  return (widest + pieces.foot.fromRadius - Math.abs(hip.x)) / long;
}

/** The lower of two heights, without a corner where one takes over from the other. */
const softLeast = (a: number, b: number, softly: number) => (a + b - Math.hypot(a - b, softly)) / 2;
