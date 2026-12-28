import type { Place } from '@terrain/shared/movement/walk.ts';

/** The place part of the way from one to another, turning the short way round. */
export function between(from: Place, to: Place, part: number): Place {
  const turn = to.heading - from.heading;
  const shortTurn = Math.atan2(Math.sin(turn), Math.cos(turn));
  return {
    x: from.x + (to.x - from.x) * part,
    z: from.z + (to.z - from.z) * part,
    heading: from.heading + shortTurn * part,
  };
}
