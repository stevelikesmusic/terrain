import type { Design } from '../design/format.ts';
import { legsFromRumpToHead } from '../design/rules.ts';
import { type Pose, stanceOf } from './stance.ts';
import { trunkAt } from './trunk.ts';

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
  const head = volumes.find(({ of }) => of === 'head');
  const rump = trunk[0]?.from;
  const neck = trunk.at(-1)?.to;
  if (!head || !rump || !neck) return 0;
  const lift = (head.to.z - head.from.z) * Math.sin(HEAD_UP);
  // Without legs to stand on, it lies, and its neck lies where its weight lets it.
  if (!pose) return (trunk.at(-1)?.toRadius ?? 0) * (trunk.at(-1)?.tall ?? 1) + lift;
  // Its neck turns where the front legs stand.
  const front = Math.max(
    ...legsFromRumpToHead(design.parts)
      .filter(({ id }) => stance.carriedBy === 'legs' && stance.legs.includes(id))
      .map(({ along }) => along / 100),
  );
  const pivot = rump.z + (neck.z - rump.z) * front;
  const at = trunk.find(({ to }) => to.z >= pivot) ?? trunk.at(-1);
  if (!at) return 0;
  const share = (pivot - at.from.z) / (at.to.z - at.from.z || 1);
  const pivotY = at.from.y + (at.to.y - at.from.y) * share;
  const [ahead, up] = [neck.z - pivot, neck.y - pivotY];
  return pivotY + ahead * Math.sin(NECK_UP) + up * Math.cos(NECK_UP) + lift;
}
