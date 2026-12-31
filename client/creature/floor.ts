import type { Design } from '@terrain/shared/design/format.ts';
import { draughtOf } from '@terrain/shared/movement/draught.ts';
import { heldBy } from '@terrain/shared/movement/in-water.ts';
import tuningFile from '@terrain/shared/tuning/tuning.json' with { type: 'json' };
import { smooth } from './numbers.ts';
import type { GroundAt } from './strolling.ts';

/** The level of the water at a place, if there is any. */
export type WaterAt = (x: number, z: number) => number | undefined;

const swimming = { underShare: tuningFile.swimming.underShare.value };
/** Feet hang free where the water is this many times as deep as it takes to carry the body. */
const FREE = 1.25;

/** What this body stands on everywhere: the ground, or as deep under the surface as it lies in the water. */
export function floorOf(design: Design, groundAt: GroundAt, waterAt?: WaterAt): GroundAt {
  if (!waterAt) return groundAt;
  const draught = draughtOf(design, { swimming });
  return (x, z) => {
    const surface = waterAt(x, z);
    const bed = groundAt(x, z).height;
    const { height, deep } = heldBy(bed, surface, draught);
    if (surface === undefined) return { height };
    return { height, bed, surface, afloat: smooth(1, FREE, deep) };
  };
}
