import { add, type Point } from '@terrain/shared/movement/point.ts';
import { at, type Pose, type Rest, turned } from './posing.ts';

/** A neck stretches this far at most for its mouth to get to a leaf, as a share of the length of the head. */
const MOST = 1.5;
/** It hardly draws back: that would take the head into the body. In metres. */
const BACK = 0.1;
/** The tip of the mouth stops this far short of the leaf, so that the eyes behind it stay out of the leaves. */
const SHORT_OF = 0.05;

/**
 * The pose with the neck stretched for the mouth to get to this leaf, or as far that way as it goes. `much` is how far
 * into it, from 0 to 1. The joint behind the neck goes half the way, so that it has no kink.
 */
export function stretchedTo<T extends Pick<Pose, 'trunk' | 'head'>>(
  pose: T,
  { headLong }: Rest,
  leaf: Point,
  much: number,
): T {
  const end = pose.trunk.length - 1;
  const mouth = add(at(pose.trunk, end), turned({ x: 0, y: 0, z: headLong }, pose.head));
  const short = add(leaf, mouth, -1);
  short.z = Math.max(short.z - SHORT_OF, -BACK);
  const long = Math.hypot(short.x, short.y, short.z) || 1;
  const goes = much * Math.min(1, (MOST * headLong) / long);
  const trunk = pose.trunk.map((joint, i) =>
    i < end - 1 ? joint : add(joint, short, i === end ? goes : goes / 2),
  );
  return { ...pose, trunk };
}
