/* In the forest: clusters of big red berries at the ends of arching canes. */
import { FRUIT_PLACES } from '@terrain/shared/world/fruit-places.ts';
import type { FoodModel } from './model.ts';
import { ball, blade, joined, type Point, stem } from './shapes.ts';

const CANE = 0x6a3550;
const BERRIES: Point[] = [
  [0, 0.05, 0],
  [0.11, -0.02, 0.02],
  [-0.1, -0.01, 0.05],
  [0.02, -0.03, -0.11],
  [-0.01, -0.05, 0.11],
  [0.06, -0.12, -0.02],
  [-0.06, -0.11, -0.02],
];

const CLUSTERS = FRUIT_PLACES.rubyberry;

export function rubyberry(): FoodModel {
  const plant = joined([
    ...CLUSTERS.map(([x, y, z]) =>
      stem(
        [
          [0, 0, 0],
          [x * 0.3, y * 0.9, z * 0.3],
          [x * 0.75, y + 0.26, z * 0.75],
          [x, y + 0.08, z],
        ],
        0.03,
        CANE,
      ),
    ),
    ...Array.from({ length: 9 }, (_, i) =>
      blade(
        i / 9 + 0.02,
        { out: 0.68, up: 0.3 + (i % 3) * 0.2, wide: 0.32, arch: 0.32 },
        0x14452c,
        0x3f8a3c,
      ),
    ),
  ]);
  const fruit = joined(BERRIES.map((at) => ball(at, 0.082, 0x9c0a2a, 0xff4a4a)));
  return { plant, fruit, fruitAt: CLUSTERS };
}
