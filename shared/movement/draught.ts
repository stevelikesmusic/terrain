import type { Design } from '../design/format.ts';
import { stanceOf } from './stance.ts';
import { trunkAt } from './trunk.ts';

export interface FloatTuning {
  swimming: { underShare: number };
}

/**
 * How deep the water has to be to carry this body as it stands, in metres. Then this share of the middle of
 * its back is under water, and the rest of it is out. A creature on long legs needs more water than one that lies on its belly.
 */
export function draughtOf(design: Design, { swimming }: FloatTuning): number {
  const stance = stanceOf(design);
  const pose = stance.carriedBy === 'legs' ? stance.poses[0] : undefined;
  const trunk = trunkAt(design, pose?.tilt ?? 0, pose?.height ?? 0);
  const { at, radius, tall } = trunk.along(0.5);
  // Without legs to stand on, its belly is on the ground.
  const middle = pose ? at.y : radius * tall;
  return middle + (2 * swimming.underShare - 1) * radius * tall;
}
