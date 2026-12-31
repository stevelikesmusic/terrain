import type { Design } from '../design/format.ts';
import { legsFromRumpToHead } from '../design/rules.ts';
import { type Pose, stanceOf } from './stance.ts';
import { trunkAt, type Volume } from './trunk.ts';

/** As far as a neck and a head turn up, in radians. */
const NECK_UP = 1;
const HEAD_UP = 0.8;

/**
 * How high above level ground this body gets its mouth, standing with its neck and head up, in metres. The server asks
 * it what is in reach, so it is worked out from the body alone. An aged body can be given too.
 */
export function mouthTop(design: Design): number {
  const stance = stanceOf(design);
  const pose = stance.carriedBy === 'legs' ? (stance.poses[0] as Pose) : undefined;
  const { volumes } = trunkAt(design, pose?.tilt ?? 0, pose?.height ?? 0);
  const trunk = volumes.filter(({ of }) => of === 'trunk');
  const head = volumes.find(({ of }) => of === 'head') as Volume;
  const end = trunk.at(-1) as Volume;
  const lift = (head.to.z - head.from.z) * Math.sin(HEAD_UP);
  // Without legs to stand on, it lies, and its neck lies where its weight lets it.
  if (stance.carriedBy !== 'legs') return end.toRadius * end.tall + lift;
  // Its neck turns where the front legs stand, which arms that hang don't.
  const front = Math.max(
    ...legsFromRumpToHead(design.parts)
      .filter(({ id }) => stance.legs.includes(id))
      .map(({ along }) => along / 100),
  );
  // The rump is at 0.
  const pivot = end.to.z * front;
  // A back that rears over its own legs may have no segment that far forward.
  // Stryker disable next-line EqualityOperator: at a joint, both segments give the same height
  const at = trunk.find(({ to }) => to.z >= pivot) ?? end;
  // Stryker disable next-line LogicalOperator: only a segment that stands dead upright has no length along the ground
  const share = (pivot - at.from.z) / (at.to.z - at.from.z || 1);
  const pivotY = at.from.y + (at.to.y - at.from.y) * share;
  const [ahead, up] = [end.to.z - pivot, end.to.y - pivotY];
  return pivotY + ahead * Math.sin(NECK_UP) + up * Math.cos(NECK_UP) + lift;
}
