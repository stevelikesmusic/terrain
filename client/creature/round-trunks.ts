import type { Trunk } from '@terrain/shared/movement/around-trunks.ts';
import { ClearOfTrunks } from './clear-of-trunks.ts';
import type { Pose, Rest } from './posing.ts';
import { SwingAside } from './swing-aside.ts';

/** Bends a creature round trunks. It only changes the picture, and never where a creature is. */
export interface Bender {
  /** How far away a trunk can matter, in metres from the creature's middle. */
  readonly reach: number;
  /**
   * Lets a short time pass. The trunks are where the creature sees them, each by a name of its own, and `turnRate` is how
   * fast it turns, in radians a second.
   */
  bend(pose: Pose, trunks: ReadonlyMap<string, Trunk>, seconds: number, turnRate: number): Pose;
}

/**
 * A body that lies on the ground lies along the way it came, and that already goes round trunks. So it only has to be
 * kept out of those that it winds into. The tail of one on legs swings aside in good time.
 */
export const benderFor = (rest: Rest, isOnLegs: boolean): Bender =>
  isOnLegs ? new SwingAside(rest) : new ClearOfTrunks(rest);
