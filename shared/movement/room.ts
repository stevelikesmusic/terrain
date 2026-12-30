import type { Design } from '../design/format.ts';
import { clamp } from './point.ts';
import { besideHip, hipOf, limbsOf, stanceOf } from './stance.ts';
import { trunkAt } from './trunk.ts';

export interface RoomLimits {
  leastRoomMetres: number;
  mostRoomMetres: number;
}

/**
 * How far round its middle a body needs, to pass between tree trunks: half its width, to the outside of its back or
 * of its feet. Worked out from the saved creature, so no device can say that it is thinner than it is.
 */
export function roomOf(design: Design, { leastRoomMetres, mostRoomMetres }: RoomLimits): number {
  const stance = stanceOf(design);
  const onLegs = stance.carriedBy === 'legs' ? stance.poses[0] : undefined;
  // As it stands: that decides how far its legs go out to the side.
  const trunk = trunkAt(design, onLegs?.tilt ?? 0, onLegs?.height ?? 0);
  const back = trunk.widest(Number.NEGATIVE_INFINITY, Number.POSITIVE_INFINITY);
  const feet = onLegs
    ? limbsOf(design).map((limb) => besideHip(limb, hipOf(trunk, limb)).x + limb.foot.width / 2)
    : [];
  return clamp(Math.max(back, ...feet), leastRoomMetres, mostRoomMetres);
}
