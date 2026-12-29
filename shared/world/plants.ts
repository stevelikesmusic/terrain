import { chance, type theValley } from './valley.ts';
import map from './valley.json' with { type: 'json' };

export type PlantKind = 'tree' | 'shrub';

export interface Plant {
  x: number;
  z: number;
  /** How large it is beside its model. */
  size: number;
  /** How far round it is turned, as a share of a whole turn. */
  turn: number;
  /** Which of its two models. */
  shape: 0 | 1;
  /** Metres from the middle of its trunk to the bark. */
  radius: number;
}

type Valley = ReturnType<typeof theValley>;

const KINDS: PlantKind[] = ['tree', 'shrub'];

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
  const { cell, gap, fromWater, smallest, largest, trunk, density } = map.plants[kind];
  const roll = (n: number) => chance(column * 16 + KINDS.indexOf(kind) * 8 + n, row);
  const x = -half + column * cell + gap / 2 + roll(1) * (cell - gap);
  const z = -half + row * cell + gap / 2 + roll(2) * (cell - gap);
  const { clearing } = map.plants;
  const inClearing = (x - clearing.x) ** 2 + (z - clearing.z) ** 2 < clearing.radius ** 2;
  if (inClearing || roll(0) >= density[zoneAt(x, z)]) return undefined;
  const wet = [-1, 0, 1].some((east) =>
    [-1, 0, 1].some((south) => waterAt(x + east * fromWater, z + south * fromWater)),
  );
  if (wet) return undefined;
  const size = smallest + roll(3) * (largest - smallest);
  const shape = roll(4) < 0.5 ? 0 : 1;
  return { x, z, size, turn: roll(5), shape, radius: trunk * size };
}

/** Every plant of a kind in the valley. */
export function plantsOf(valley: Valley, kind: PlantKind): Plant[] {
  const across = Math.floor((valley.half * 2) / map.plants[kind].cell);
  return Array.from({ length: across * across }, (_, i) =>
    plantIn(valley, kind, i % across, Math.floor(i / across)),
  ).filter((plant) => plant !== undefined);
}
