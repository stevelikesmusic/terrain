import type { theValley, Zone } from '@terrain/shared/world/valley.ts';

/** How much of the grass grows in each zone. */
const SHARE: Record<Zone, number> = {
  'deep water': 0,
  riverbank: 1,
  'forest floor': 0.65,
  ridge: 0.35,
};

/** For each point of the grid, row by row: the height of the ground, and how much grass grows there. */
export function grassGround(valley: ReturnType<typeof theValley>): {
  side: number;
  data: Float32Array;
} {
  const { half, spacing, waterAt, zoneAt } = valley;
  const heights = valley.heights();
  const side = Math.sqrt(heights.length);
  const data = new Float32Array(heights.length * 2);
  heights.forEach((height, i) => {
    const x = (i % side) * spacing - half;
    const z = Math.floor(i / side) * spacing - half;
    data[i * 2] = height;
    data[i * 2 + 1] = waterAt(x, z) ? 0 : SHARE[zoneAt(x, z)];
  });
  return { side, data };
}
