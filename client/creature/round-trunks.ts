import type { Trunk } from '@terrain/shared/movement/around-trunks.ts';
import { ClearOfTrunks } from './clear-of-trunks.ts';
import type { Pose, Rest } from './posing.ts';
import { SwingAside } from './swing-aside.ts';

/** Bends a creature round trunks. It only changes the picture, and never where a creature is. */
export interface Bender {
  /** How far away a trunk can matter, in metres from the creature's middle. */
  readonly reach: number;
  /** Lets a short time pass. The trunks are where the creature sees them, each by a name of its own. */
  bend(pose: Pose, trunks: ReadonlyMap<string, Trunk>, seconds: number): Pose;
}

/**
 * A body that lies on the ground lies along the way it came, and that already goes round trunks. So it only has to be
 * kept out of those that it winds into. The tail of one on legs swings aside in good time, and then only what a sharp
 * turn at a run still leaves in a trunk is moved out.
 */
export function benderFor(rest: Rest, isOnLegs: boolean): Bender {
  const clear = new ClearOfTrunks(rest, isOnLegs);
  if (!isOnLegs) return clear;
  const swing = new SwingAside(rest);
  return {
    reach: Math.max(swing.reach, clear.reach),
    bend: (pose, trunks, seconds) => clear.bend(swing.bend(pose, trunks, seconds), trunks, seconds),
  };
}
