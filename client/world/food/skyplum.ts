/* On the meadow and the ridge: blue eggs that stand upright in a star of stiff pale leaves. */
import type { FoodModel } from './model.ts';
import { blade, joined, type Point, stem, turned } from './shapes.ts';

const STALK = 0x7d9a62;
const PLUMS: Point[] = [
  [0.27, 0.86, 0.05],
  [-0.18, 1.05, 0.18],
  [-0.08, 0.76, -0.27],
];
/** How far below the middle of a plum its cup sits. */
const CUP = 0.17;

export function skyplum(): FoodModel {
  const plant = joined([
    ...Array.from({ length: 8 }, (_, i) =>
      blade(
        i / 8,
        { out: 0.66, up: 0.42 + (i % 2) * 0.14, wide: 0.17, arch: 0.08 },
        0x4f7a4a,
        0xc4dc8e,
      ),
    ),
    ...PLUMS.flatMap(([x, y, z]) => [
      stem(
        [
          [0, 0, 0],
          [x * 0.5, y * 0.55, z * 0.5],
          [x, y - CUP, z],
        ],
        0.035,
        STALK,
      ),
      // A cup of four short points that holds the plum, and stays when it is gone.
      ...[0, 0.25, 0.5, 0.75].map((way) =>
        blade(way, { out: 0.15, up: 0.13, wide: 0.1, arch: 0.02 }, 0x6f8f52, 0xd8e89a).translate(
          x,
          y - CUP - 0.02,
          z,
        ),
      ),
    ]),
  ]);
  // A round plum with its own short stalk and leaf, as a picked fruit has, and no flower does.
  const fruit = joined([
    turned(
      [0, 0, 0],
      [
        [0, -0.17],
        [0.1, -0.155],
        [0.165, -0.08],
        [0.18, 0.02],
        [0.14, 0.12],
        [0.07, 0.16],
        [0, 0.14],
      ],
      0x1743c4,
      0x62d4ff,
    ),
    stem(
      [
        [0, 0.12, 0],
        [0, 0.2, 0],
        [0.04, 0.25, 0],
      ],
      0.014,
      0x6a4a2a,
    ),
    blade(0.25, { out: 0.16, up: 0.02, wide: 0.09, arch: 0.05 }, 0x3f9a3a, 0x8fd45a).translate(
      0,
      0.19,
      0,
    ),
  ]);
  return { plant, fruit, fruitAt: PLUMS };
}
