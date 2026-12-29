import type { Place } from '@terrain/shared/movement/walk.ts';
import { add, clamp, type Point } from '@terrain/shared/movement/point.ts';
import type { Volume } from '@terrain/shared/movement/trunk.ts';
import { Matrix4, Quaternion, Vector3 } from 'three/webgpu';
import { dot, minus, size, unit } from './point.ts';
import type { StandingBody, StandingLeg } from './standing.ts';

export type GroundAt = (x: number, z: number) => { height: number };

/** How eagerly it takes up a new speed, and turns to where it is going, for each second. */
const SPEEDS_UP = 12;
const TURNS = 10;
/** Whoever is further away than this after one frame was put there, and did not walk. */
const FAR_METRES = 2;
/** Slower than this, steps get smaller and smaller until it stands, in metres a second. */
const SMALL_STEPS_BELOW = 0.8;
/** At this speed, for each root of a metre of leg, it takes its longest steps. */
const FULL_STRIDE = 7;
/** The furthest a foot goes over the ground in one step, as a share of the leg's length. */
const LONGEST_STEP = 0.76;
const SHORTEST_STEP = 0.4;
/** Share of the time that a foot is on the ground, walking slowly and at full stride. */
const ON_GROUND = { slow: 0.62, fast: 0.32 };
/** Quicker steps than this are a blur, so a fast creature leaps instead. */
const MOST_STEPS_PER_SECOND = 4.5;
/** Shares of the leg's length: how high a foot is lifted, how far the body sinks to reach out, and how much it bobs. */
const LIFT = 0.22;
const SINK = 0.05;
const BOB = 0.025;
/** A leg is never quite straight. */
const STRAIGHT = 0.995;

interface Leg {
  hip: Point;
  ankle: Point;
  thigh: number;
  shin: number;
  /** Which way its knee points. */
  bend: Point;
  /** Its pieces as it stands. */
  pieces: { thigh: Volume; shin: Volume; foot: Volume };
  walks: boolean;
  /** Where in the rhythm its step begins, from 0 to 1. */
  begins: number;
}

/** What all legs share in one frame. */
interface Step {
  /** How much higher than standing the body is. */
  up: number;
  /** Metres a foot goes back while it is on the ground, and the share of the time that it is. */
  far: number;
  onGround: number;
  /** From 0, standing, to 1 for whole steps. */
  effort: number;
  /** Where the creature goes in its own space, which is not straight ahead while it turns. */
  way: { x: number; z: number };
}

/**
 * A simple walk for any body, until bodies walk in their own way. Legs step in turn, with feet that stay where they are
 * put, and everything follows the ground. Without legs to stand on, a body slides.
 *
 * It gives the pieces of the body in the creature's own space: looking along +z, with the ground under it at 0.
 */
export class Stroll {
  /** Where that space is in the world, and how it is turned: ahead, and to lie along the slope. */
  readonly at = new Vector3();
  readonly turn = new Quaternion();
  volumes: Volume[] = [];
  #trunk: Volume[] = [];
  #legs: Leg[] = [];
  /** Metres from the middle to where the slope is felt. */
  #half = { long: 1, wide: 0.2 };
  /** Of the shortest leg that walks. */
  #legLength = 0;
  #last: Place | undefined;
  #yaw = 0;
  #speed = { x: 0, z: 0 };
  /** How many steps each leg has taken. */
  #rhythm = 0;

  constructor(body: StandingBody) {
    this.take(body);
  }

  /** Goes on from here with another body, or in another pose. */
  take({ volumes, legs, carriedBy, weightAt }: StandingBody) {
    // The server's place for a creature is where its weight is.
    const middle = { x: 0, y: 0, z: -weightAt.z };
    const moved = volumes.map((one) => shifted(one, middle));
    this.#trunk = moved.filter(({ limb }) => limb === undefined);
    const pairs = [...new Set(legs.map(({ id }) => id))];
    this.#legs = legs.map((leg) => {
      const pieces = moved.filter(({ limb }) => limb === `${leg.id} ${leg.side}`);
      const isOdd = (pairs.indexOf(leg.id) + (leg.side === 'left' ? 0 : 1)) % 2 === 1;
      return {
        ...jointsOf(leg, middle),
        pieces: Object.fromEntries(pieces.map((one) => [one.of, one])) as unknown as Leg['pieces'],
        walks: carriedBy === 'legs' && leg.onGround,
        // Each leg takes turns with the one across from it and with its neighbors.
        begins: isOdd ? 0.5 : 0,
      };
    });
    const back = this.#trunk.filter(({ of }) => of === 'trunk');
    const ends = back.flatMap(({ from, to }) => [Math.abs(from.z), Math.abs(to.z)]);
    this.#half = {
      long: Math.max(0.1, ...ends),
      wide: Math.max(0.1, ...this.#legs.map(({ ankle }) => Math.abs(ankle.x))),
    };
    const lengths = this.#legs.filter(({ walks }) => walks).map(({ thigh, shin }) => thigh + shin);
    this.#legLength = lengths.length > 0 ? Math.min(...lengths) : 0;
    this.#last = undefined;
  }

  /** Lets time pass, in which it came here. Returns whether anything about it changed. */
  go(seconds: number, place: Place, groundAt: GroundAt): boolean {
    const last = this.#last;
    this.#last = place;
    const [x, z] = last ? [place.x - last.x, place.z - last.z] : [0, 0];
    if (!last) this.#yaw = place.heading;
    if (seconds > 0 && Math.hypot(x, z) < FAR_METRES) {
      const share = 1 - Math.exp(-SPEEDS_UP * seconds);
      this.#speed.x += (x / seconds - this.#speed.x) * share;
      this.#speed.z += (z / seconds - this.#speed.z) * share;
    }
    const turn = place.heading - this.#yaw;
    const shortWay = Math.atan2(Math.sin(turn), Math.cos(turn));
    this.#yaw += shortWay * (1 - Math.exp(-TURNS * seconds));
    const speed = Math.hypot(this.#speed.x, this.#speed.z);
    if (last && x === 0 && z === 0 && speed < 0.001 && Math.abs(shortWay) < 0.001) return false;

    const groundUnder = this.#lieAlong(place, groundAt);
    const lifted = (volume: Volume): Volume => {
      const { of, from, to } = volume;
      const up = groundUnder(0, from.z);
      // The head keeps its shape, and turns with the neck.
      return raised(volume, up, of === 'head' ? up : groundUnder(0, to.z));
    };
    const step = this.#step(seconds, speed);
    this.volumes = this.#trunk
      .map(lifted)
      .map((one) => shifted(one, { x: 0, y: step.up, z: 0 }))
      .concat(this.#legs.flatMap((leg) => this.#place(leg, step, groundUnder)));
    return true;
  }

  /**
   * Puts its space on the ground, along the slope between its ends and between its sides. Returns how high the ground
   * is at a place in that space, since the real ground is not flat.
   */
  #lieAlong({ x, z }: Place, groundAt: GroundAt): (x: number, z: number) => number {
    const [sin, cos] = [Math.sin(this.#yaw), Math.cos(this.#yaw)];
    const height = (left: number, ahead: number) =>
      groundAt(x + cos * left + sin * ahead, z - sin * left + cos * ahead).height;
    const { long, wide } = this.#half;
    const slopeAhead = (height(0, long) - height(0, -long)) / (2 * long);
    const slopeLeft = (height(wide, 0) - height(-wide, 0)) / (2 * wide);
    const ahead = new Vector3(sin, slopeAhead, cos).normalize();
    const up = ahead
      .clone()
      .cross(new Vector3(cos, slopeLeft, -sin))
      .normalize();
    const left = up.clone().cross(ahead);
    this.at.set(x, groundAt(x, z).height, z);
    this.turn.setFromRotationMatrix(new Matrix4().makeBasis(left, up, ahead));
    return (toLeft, toFront) => {
      const spot = this.at.clone().addScaledVector(left, toLeft).addScaledVector(ahead, toFront);
      return (groundAt(spot.x, spot.z).height - spot.y) * up.y;
    };
  }

  /** The rhythm of all legs together at this speed. */
  #step(seconds: number, speed: number): Step {
    const length = this.#legLength;
    if (length === 0) return { up: 0, far: 0, onGround: 1, effort: 0, way: { x: 0, z: 1 } };
    const stride = Math.min(1, speed / (FULL_STRIDE * Math.sqrt(length)));
    const effort = Math.min(1, speed / SMALL_STEPS_BELOW);
    const longest = LONGEST_STEP * (SHORTEST_STEP + (1 - SHORTEST_STEP) * stride);
    const far = length * longest * effort;
    let onGround = ON_GROUND.slow + (ON_GROUND.fast - ON_GROUND.slow) * stride;
    // A foot stays in its place when it goes back exactly as fast as the body goes on.
    let perSecond = far > 0 ? (onGround * speed) / far : 0;
    if (perSecond > MOST_STEPS_PER_SECOND) {
      onGround *= MOST_STEPS_PER_SECOND / perSecond;
      perSecond = MOST_STEPS_PER_SECOND;
    }
    this.#rhythm += perSecond * seconds;
    const bob = Math.sin(this.#rhythm * 4 * Math.PI) * BOB;
    const [sin, cos] = [Math.sin(this.#yaw), Math.cos(this.#yaw)];
    const { x, z } = this.#speed;
    return {
      up: (bob - SINK) * length * effort * (0.3 + 0.7 * stride),
      far,
      onGround,
      effort,
      way: { x: (x * cos - z * sin) / (speed || 1), z: (x * sin + z * cos) / (speed || 1) },
    };
  }

  #place(
    leg: Leg,
    { up, far, onGround, effort, way }: Step,
    groundUnder: (x: number, z: number) => number,
  ): Volume[] {
    const hip = { ...leg.hip, y: leg.hip.y + groundUnder(0, leg.hip.z) + up };
    if (!leg.walks) {
      const by = minus(hip, leg.hip);
      return Object.values(leg.pieces).map((one) => shifted(one, by));
    }
    const now = (this.#rhythm + leg.begins) % 1;
    const inAir = Math.max(0, (now - onGround) / (1 - onGround));
    // From half a step ahead to half a step behind, and back through the air.
    const ahead = far * (now < onGround ? 0.5 - now / onGround : smooth(inAir) - 0.5);
    const lift = Math.sin(inAir * Math.PI) * LIFT * (leg.thigh + leg.shin) * effort;
    const [x, z] = [leg.ankle.x + way.x * ahead, leg.ankle.z + way.z * ahead];
    const wish = { x, y: leg.ankle.y + groundUnder(x, z) + lift, z };
    const line = minus(wish, hip);
    const [least, most] = [
      Math.abs(leg.thigh - leg.shin) * 1.01,
      (leg.thigh + leg.shin) * STRAIGHT,
    ];
    const reach = clamp(size(line), least, most);
    const down = unit(line);
    const ankle = add(hip, down, reach);
    const along = (leg.thigh ** 2 - leg.shin ** 2 + reach ** 2) / (2 * reach);
    const off = Math.sqrt(Math.max(0, leg.thigh ** 2 - along ** 2));
    const bend = unit(add(leg.bend, down, -dot(leg.bend, down)));
    const knee = add(add(hip, down, along), bend, off);
    const { thigh, shin, foot } = leg.pieces;
    return [
      { ...thigh, from: hip, to: knee },
      { ...shin, from: knee, to: ankle },
      shifted(foot, minus(ankle, leg.ankle)),
    ];
  }
}

function jointsOf(leg: StandingLeg, by: Point) {
  const [hip, knee, ankle] = [leg.hip, leg.knee, leg.ankle].map((one) => add(one, by)) as [
    Point,
    Point,
    Point,
  ];
  const down = unit(minus(ankle, hip));
  const toKnee = minus(knee, hip);
  const bend = add(toKnee, down, -dot(toKnee, down));
  return {
    hip,
    ankle,
    thigh: size(toKnee),
    shin: size(minus(ankle, knee)),
    // A straight leg shows no way to bend, and then its knee goes ahead.
    bend: size(bend) > 1e-4 ? unit(bend) : { x: 0, y: 0, z: 1 },
  };
}

const shifted = (one: Volume, by: Point): Volume => ({
  ...one,
  from: add(one.from, by),
  to: add(one.to, by),
});
const raised = (one: Volume, fromUp: number, toUp: number): Volume => ({
  ...one,
  from: { ...one.from, y: one.from.y + fromUp },
  to: { ...one.to, y: one.to.y + toUp },
});
const smooth = (share: number) => share * share * (3 - 2 * share);
