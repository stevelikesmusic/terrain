import type { Design } from '@terrain/shared/design/format.ts';
import { add } from '@terrain/shared/movement/point.ts';
import { hipOf, LEG_ENDS, limbsOf } from '@terrain/shared/movement/stance.ts';
import { trunkAt, type Volume } from '@terrain/shared/movement/trunk.ts';

/**
 * The body with its legs straight down, held in the air. No creature stands like this. It is where the grain of the
 * skin is laid on, since it changes evenly with the design, where a way to stand can change all at once.
 */
export function restPose(design: Design): Volume[] {
  const trunk = trunkAt(design, 0, 0);
  const legs = limbsOf(design).flatMap((limb) => {
    const { x, y, z } = hipOf(trunk, limb);
    const { length, radius, foot } = limb;
    return ([1, -1] as const).flatMap((side): Volume[] => {
      const same = { limb: `${limb.id} ${side === 1 ? 'left' : 'right'}`, tall: 1 };
      const hip = { x: x * side, y, z };
      const knee = add(hip, { x: 0, y: -1, z: 0 }, (length * limb.knee) / 100);
      const ankle = add(hip, { x: 0, y: -1, z: 0 }, length);
      const [atKnee, atAnkle] = [radius * LEG_ENDS.knee, radius * LEG_ENDS.ankle];
      const toe = add(ankle, { x: 0, y: 0, z: 1 }, Math.max(0, foot.length - 2 * foot.radius));
      return [
        { ...same, of: 'thigh', from: hip, to: knee, fromRadius: radius, toRadius: atKnee },
        { ...same, of: 'shin', from: knee, to: ankle, fromRadius: atKnee, toRadius: atAnkle },
        {
          ...{ ...same, of: 'foot', from: ankle, to: toe },
          ...{ fromRadius: foot.radius, toRadius: foot.radius, tall: foot.tall },
        },
      ];
    });
  });
  return [...trunk.volumes, ...legs];
}
