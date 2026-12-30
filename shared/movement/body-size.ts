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

/** How far two bodies are from touching. Below nothing, they are in each other. */
export function gapBetween(one: Body, other: Body): number {
  const [a, b] = [lineOf(one), lineOf(other)];
  const rooms = one.room + other.room;
  if (isCrossing(a, b)) return -rooms;
  // Lines that don't cross are nearest at one of their ends.
  const gaps = [
    ...a.map((end) => distance(end, nearestOn(b, end))),
    ...b.map((end) => distance(end, nearestOn(a, end))),
  ];
  return Math.min(...gaps) - rooms;
}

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
