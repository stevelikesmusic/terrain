import { add, clamp, type Point } from '@terrain/shared/movement/point.ts';
import type { Volume } from '@terrain/shared/movement/trunk.ts';
import type { WalkingLeg } from './feet.ts';
import { dot, minus, size, unit } from './point.ts';
import { turned } from './posing.ts';
import { atLeastUp, type StandingLeg } from './standing.ts';

/** How high the ground is at a place in the creature's own space. */
export type Under = (x: number, z: number) => number;

/** A leg is never quite straight. */
export const STRAIGHT = 0.995;
/**
 * A foot that has to go further out is put there as exactly as this, in metres. Its place comes and goes with every
 * breath, so any coarser it would be seen to jump.
 */
const EXACT = 0.0001;

export interface Leg extends WalkingLeg {
  thigh: number;
  shin: number;
  /** Which way its knee points. */
  bend: Point;
  /** Its pieces as it stands. */
  pieces: { thigh: Volume; shin: Volume; foot: Volume };
  /** The piece of the trunk that it hangs from. */
  piece: number;
  /** Which of the feet that walk is its own, or -1. Then its pair is -1 too. */
  foot: number;
}

/** Where a foot should be, and how the leg to it is held. */
export interface Placed {
  at: Point;
  /** How far the foot is turned to the left, and how far its toes point down, in radians. */
  twist: number;
  toes?: number;
  /** Which way the knee points, if not as it does on land. */
  bend?: Point;
}

/** A leg from its hip to where its foot should be, or as little further out as it takes to keep it off the ground. */
export function reach(body: Leg, hip: Point, foot: Placed, under: Under): Volume[] {
  const leg = foot.bend ? { ...body, bend: foot.bend } : body;
  let best = bent(leg, hip, foot.at, under);
  if (best.deep > 0) {
    const { x, y, z } = minus(foot.at, hip);
    const out = leg.side === 'left' ? 1 : -1;
    const most = Math.sqrt(Math.max(0, (leg.long * STRAIGHT) ** 2 - y ** 2 - z ** 2)) - x * out;
    let [near, far] = [0, Math.max(0, most)];
    while (far - near > EXACT) {
      const metres = (near + far) / 2;
      const { deep } = bent(leg, hip, add(foot.at, { x: out, y: 0, z: 0 }, metres), under);
      if (deep > 0) near = metres;
      else far = metres;
    }
    best = bent(leg, hip, add(foot.at, { x: out, y: 0, z: 0 }, far), under);
  }
  const { knee, ankle } = best;
  const turn = { yaw: foot.twist, pitch: -(foot.toes ?? 0) };
  const { thigh, shin, foot: own } = leg.pieces;
  const sole = (place: Point) => add(ankle, turned(minus(place, leg.ankle), turn));
  return [
    { ...thigh, from: hip, to: knee },
    { ...shin, from: knee, to: ankle },
    {
      ...own,
      from: sole(own.from),
      to: sole(own.to),
      ...(foot.toes && { up: turned({ x: 0, y: 1, z: 0 }, turn) }),
    },
  ];
}

/** The knee and the ankle of a leg that goes from its hip toward a place, and how much too deep they are. */
export function bent(leg: Leg, hip: Point, wish: Point, under: Under) {
  const line = minus(wish, hip);
  const shortest = Math.abs(leg.thigh - leg.shin) * 1.01;
  const reach = clamp(size(line), shortest, leg.long * STRAIGHT);
  const down = unit(line);
  const along = (leg.thigh ** 2 - leg.shin ** 2 + reach ** 2) / (2 * reach);
  const off = Math.sqrt(Math.max(0, leg.thigh ** 2 - along ** 2));
  const bend = unit(add(leg.bend, down, -dot(leg.bend, down)));
  const middle = add(hip, down, along);
  // A knee that would go into the ground turns up.
  const wished = add(middle, bend, off);
  const lowest = under(wished.x, wished.z) + leg.pieces.thigh.toRadius;
  const knee = add(middle, atLeastUp(bend, down, (lowest - middle.y) / (off || 1)), off);
  const ankle = add(hip, down, reach);
  // A leg can only be folded so far. Then its foot ends up below the place where it should be.
  return { knee, ankle, deep: Math.max(lowest - knee.y, wish.y - ankle.y) - 0.001 };
}

export function jointsOf(leg: StandingLeg, by: Point) {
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
