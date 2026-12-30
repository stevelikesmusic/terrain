import type { BodySize } from './body-size.ts';
import { clamp } from './point.ts';
import type { Place } from './walk.ts';

/*
 * How far apart bodies on the ground are, and which way leads out of one. Each is a strip with round ends.
 */

/** A body on its spot. */
export type Body = Place & BodySize;

interface Point {
  x: number;
  z: number;
}

/** The spot on the line along a body that is nearest to this one. */
export const nearestSpot = (spot: Point, body: Body): Point => nearestOn(lineOf(body), spot);

/**
 * How far two bodies are from touching, and which way the first has to go to get further from the other, 1 long. Below
 * nothing, they are in each other.
 */
export function between(one: Body, other: Body): Point & { gap: number } {
  const [a, b] = [lineOf(one), lineOf(other)];
  const rooms = one.room + other.room;
  // Lines that don't cross are nearest at one of their ends.
  const pairs = [
    ...a.map((end) => ({ from: nearestOn(b, end), to: end })),
    ...b.map((end) => ({ from: end, to: nearestOn(a, end) })),
  ];
  const far = Math.min(...pairs.map(({ from, to }) => distance(from, to)));
  const nearest = pairs.find(({ from, to }) => distance(from, to) === far);
  if (nearest && far > 0 && !isCrossing(a, b)) {
    const { from, to } = nearest;
    return { x: (to.x - from.x) / far, z: (to.z - from.z) / far, gap: far - rooms };
  }
  // One stands across the other, so it goes to the side that its middle is on, or on ahead.
  const middles = distance(one, other);
  if (middles > 0)
    return { x: (one.x - other.x) / middles, z: (one.z - other.z) / middles, gap: -rooms };
  return { x: Math.sin(one.heading), z: Math.cos(one.heading), gap: -rooms };
}

export const gapBetween = (one: Body, other: Body) => between(one, other).gap;

type Line = readonly [from: Point, to: Point];

function lineOf({ x, z, heading, behind, ahead }: Body): Line {
  const [east, south] = [Math.sin(heading), Math.cos(heading)];
  return [
    { x: x - east * behind, z: z - south * behind },
    { x: x + east * ahead, z: z + south * ahead },
  ];
}

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.z - b.z);

function nearestOn([from, to]: Line, { x, z }: Point): Point {
  const [east, south] = [to.x - from.x, to.z - from.z];
  const long = east ** 2 + south ** 2;
  const share = long > 0 ? ((x - from.x) * east + (z - from.z) * south) / long : 0;
  const part = clamp(share, 0, 1);
  return { x: from.x + east * part, z: from.z + south * part };
}

/** Which side of a line a spot is on: 1, -1, or 0 for right on it. */
const sideOf = ([from, to]: Line, { x, z }: Point) =>
  Math.sign((to.x - from.x) * (z - from.z) - (to.z - from.z) * (x - from.x));

const isCrossing = (a: Line, b: Line) =>
  sideOf(a, b[0]) !== sideOf(a, b[1]) && sideOf(b, a[0]) !== sideOf(b, a[1]);
