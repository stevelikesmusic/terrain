import type { Design } from '../design/format.ts';
import { stanceOf } from './stance.ts';
import { trunkAt, type Volume } from './trunk.ts';

export interface FloatTuning {
  swimming: { underShare: number };
}

/**
 * How deep the water has to be to carry this body as it stands, in metres. Then this much of its back is under water,
 * and the rest of it is out. A creature on long legs needs more water than one that lies on its belly.
 */
export function draughtOf(design: Design, { swimming }: FloatTuning): number {
  const stance = stanceOf(design);
  const pose = stance.carriedBy === 'legs' ? stance.poses[0] : undefined;
  const { volumes, weightAt } = trunkAt(design, pose?.tilt ?? 0, pose?.height ?? 0);
  // Water carries it by the part of its back that its weight is in.
  const fromWeight = ({ from, to }: Volume) => Math.abs((from.z + to.z) / 2 - weightAt.z);
  const { from, to, fromRadius, toRadius, tall } = volumes
    .filter(({ of }) => of === 'trunk')
    .reduce((a, b) => (fromWeight(b) < fromWeight(a) ? b : a));
  const thick = (fromRadius + toRadius) * tall;
  // Without legs to stand on, its belly is on the ground.
  const belly = pose ? (from.y + to.y - thick) / 2 : 0;
  return belly + swimming.underShare * thick;
}
