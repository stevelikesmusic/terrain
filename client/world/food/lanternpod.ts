/* By the water: golden drops that hang from a tall forked stalk, over long teal blades. */
import { FRUIT_PLACES } from '@terrain/shared/world/fruit-places.ts';
import type { FoodModel } from './model.ts';
import { blade, joined, type Point, stem, turned } from './shapes.ts';

const STALK = 0x2f7a63;

const PODS = FRUIT_PLACES.lanternpod;

export function lanternpod(): FoodModel {
  const top: Point = [0, 1.25, 0];
  const plant = joined([
    stem([[0, 0, 0], [0.03, 0.7, 0.02], top, [0, 1.6, 0]], 0.04, STALK),
    // Each pod hangs from an arm that rises and bends over.
    ...PODS.map(([x, y, z]) =>
      stem([top, [x * 0.6, y + 0.52, z * 0.6], [x, y + 0.3, z], [x, y + 0.17, z]], 0.022, STALK),
    ),
    ...Array.from({ length: 7 }, (_, i) =>
      blade(i / 7 + 0.05, { out: 0.45, up: 0.55 + (i % 3) * 0.1, wide: 0.09 }, 0x1d5c50, 0x58c3a0),
    ),
  ]);
  const fruit = turned(
    [0, 0, 0],
    [
      [0, -0.2],
      [0.11, -0.17],
      [0.16, -0.07],
      [0.13, 0.03],
      [0.06, 0.12],
      [0.02, 0.19],
      [0, 0.2],
    ],
    0xff9d00,
    0xffe766,
  );
  return { plant, fruit, fruitAt: PODS };
}
