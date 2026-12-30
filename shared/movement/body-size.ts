import type { Design } from '../design/format.ts';
import { type RoomLimits, roomOf } from './room.ts';
import { type Pose, stanceOf } from './stance.ts';
import { trunkAt } from './trunk.ts';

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

/** Worked out from the saved creature, as its room between trees is. A creature is where the middle of its weight is. */
export function sizeOf(design: Design, limits: RoomLimits): BodySize {
  const stance = stanceOf(design);
  const tilt = stance.carriedBy === 'legs' ? (stance.poses[0] as Pose).tilt : 0;
  // How high it stands makes no difference to the ground under it.
  const { volumes, weightAt } = trunkAt(design, tilt, 0);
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
