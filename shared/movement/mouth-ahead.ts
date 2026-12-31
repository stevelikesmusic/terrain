import type { Design } from '../design/format.ts';
import { type Pose, stanceOf } from './stance.ts';
import { trunkAt, type Volume } from './trunk.ts';

/**
 * How far in front of its middle the tip of this body's mouth is, standing with its head level, in metres. That is where
 * it gets to leaves: its neck turns and its head tips up or down, and neither takes it much further or less far.
 */
export function mouthAhead(design: Design): number {
  const stance = stanceOf(design);
  const tilt = stance.carriedBy === 'legs' ? (stance.poses[0] as Pose).tilt : 0;
  // How high it stands makes no difference to how far ahead anything is.
  const { volumes, weightAt } = trunkAt(design, tilt, 0);
  const head = volumes.find(({ of }) => of === 'head') as Volume;
  return head.to.z - weightAt.z;
}
