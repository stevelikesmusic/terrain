import map from './valley.json' with { type: 'json' };
import { chance, some, type theValley } from './valley.ts';

export type PlantKind = 'tree' | 'shrub' | 'fern';

export interface Plant {
  x: number;
  z: number;
  /** How large it is beside its model. */
  size: number;
  /** How far round it is turned, as a share of a whole turn. */
  turn: number;
  /** Which of its two models. */
  shape: 0 | 1;
  /** Which of four crowns it wears where there is room to draw them all: one of the two of its shape. */
  crown: 0 | 1 | 2 | 3;
  /** Metres from the middle of its trunk to the bark. */
  radius: number;
}

type Valley = ReturnType<typeof theValley>;

/**
 * The plant of one square of ground, if it has one. A plant keeps half the gap from each side of its square, so
 * that no two are closer than the gap, and each square can be asked about by itself.
 */
export function plantIn(
  { half, waterAt, zoneAt }: Valley,
  kind: PlantKind,
  column: number,
  row: number,
): Plant | undefined {
  const { salt, cell, gap, fromWater, smallest, largest, trunk, density } = map.plants[kind];
  const roll = (n: number) => chance(column * 24 + salt + n, row);
  const x = -half + column * cell + gap / 2 + roll(1) * (cell - gap);
  const z = -half + row * cell + gap / 2 + roll(2) * (cell - gap);
  // Players start in the middle of the valley, and nothing grows close around them.
  const open = some(map.plants.clearing ** 2 - x ** 2 - z ** 2);
  if (open || !some(density[zoneAt(x, z)] - roll(0))) return undefined;
  const wet = [x - fromWater, x, x + fromWater].some((east) =>
    [z - fromWater, z, z + fromWater].some((south) => waterAt(east, south)),
  );
  if (wet) return undefined;
  const size = smallest + roll(3) * (largest - smallest);
  const shape = some(roll(4) - 0.5) ? 1 : 0;
  const crown = (shape + (some(roll(6) - 0.5) ? 2 : 0)) as Plant['crown'];
  return { x, z, size, turn: roll(5), shape, crown, radius: trunk * size };
}

/** Every plant of a kind in the valley. */
export function plantsOf(valley: Valley, kind: PlantKind): Plant[] {
  const across = Math.floor((valley.half * 2) / map.plants[kind].cell);
  return Array.from({ length: across * across }, (_, i) =>
    plantIn(valley, kind, i % across, Math.floor(i / across)),
  ).filter((plant) => plant !== undefined);
}
