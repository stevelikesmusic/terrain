import type { Design } from '../design/format.ts';
import { clamp } from './point.ts';
import { type RoomLimits, roomOf } from './room.ts';
import { stanceOf } from './stance.ts';
import { trunkAt } from './trunk.ts';
import type { Place } from './walk.ts';

/**
 * The ground that a body takes up: a strip with round ends along its back, without its tail. A line goes from `behind`
 * its middle to `ahead` of it, and everything within `room` of that line is taken. All in metres.
 */
export interface BodySize {
  behind: number;
  ahead: number;
  room: number;
}

/** Of a body that isn't known. */
export const NO_SIZE: BodySize = { behind: 0, ahead: 0, room: 0 };

/** A body on its spot. */
export type Body = Place & BodySize;

interface Point {
  x: number;
  z: number;
}

/** Worked out from the saved creature, as its room between trees is. A creature is where the middle of its weight is. */
export function sizeOf(design: Design, limits: RoomLimits): BodySize {
  const stance = stanceOf(design);
  const pose = stance.carriedBy === 'legs' ? stance.poses[0] : undefined;
  const { volumes, weightAt } = trunkAt(design, pose?.tilt ?? 0, pose?.height ?? 0);
  const body = volumes.filter(({ of }) => of !== 'tail');
  const back = Math.min(...body.map(({ from, fromRadius }) => from.z - fromRadius));
  const front = Math.max(...body.map(({ to, toRadius, snout }) => to.z + (snout ?? toRadius)));
  const room = roomOf(design, limits);
  return {
    behind: Math.max(0, weightAt.z - back - room),
    ahead: Math.max(0, front - weightAt.z - room),
    room,
  };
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
  const { from, to } = pairs.reduce((best, pair) =>
    distance(pair.from, pair.to) < distance(best.from, best.to) ? pair : best,
  );
  const far = distance(from, to);
  if (far > 0 && !isCrossing(a, b))
    return { x: (to.x - from.x) / far, z: (to.z - from.z) / far, gap: far - rooms };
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

/** Which side of a line a spot is on: above nothing, below it, or right on it. */
const sideOf = ([from, to]: Line, { x, z }: Point) =>
  (to.x - from.x) * (z - from.z) - (to.z - from.z) * (x - from.x);

const isCrossing = (a: Line, b: Line) =>
  sideOf(a, b[0]) * sideOf(a, b[1]) < 0 && sideOf(b, a[0]) * sideOf(b, a[1]) < 0;
