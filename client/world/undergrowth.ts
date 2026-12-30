import type { Plant } from '@terrain/shared/world/plants.ts';
import { chance, type theValley, type Zone } from '@terrain/shared/world/valley.ts';

/*
 * What grows low: flowers, big-leaved plants, mushrooms, clover and rocks. They are only scenery, and nothing in
 * the rules knows of them. As in nature they stand in groups, with open ground between.
 */

type Valley = ReturnType<typeof theValley>;

/** How one kind grows. The numbers are in `plant-counts.json`. */
export interface Growth {
  /** A number of its own, so that no two kinds grow in the same places. */
  salt: number;
  /** The side, in metres, of the square of ground that may hold one group. */
  cell: number;
  /** How far from the middle of its group a plant can be. */
  radius: number;
  /** The fewest and the most in a group. */
  count: number[];
  /** The smallest and the largest, beside its model. */
  size: number[];
  /** Where this kind keeps further from where players start than the others. */
  open?: number;
  /** How far its leaves reach from its middle at size 1. None of it hangs over water. */
  spread?: number;
  /** The share of squares with a group, in each zone. */
  density: Record<Zone, number>;
}

export interface Sprig {
  x: number;
  z: number;
  size: number;
  /** How far round it is turned, as a share of a whole turn. */
  turn: number;
  /** Which of two looks its whole group has. */
  shape: 0 | 1;
}

export interface Around {
  /** Nothing grows nearer than this to where players start. */
  open: number;
  trees: readonly Plant[];
  /** How much of the ground here is a path, from 0 to 1. */
  dirtAt: (x: number, z: number) => { dirt: number };
}

/** The side of the squares that trunks are looked up by. No trunk is as thick as this. */
const NEAR_TRUNKS = 4;

function trunks(trees: readonly Plant[]) {
  const squares = new Map<string, Plant[]>();
  for (const tree of trees) {
    const key = `${Math.floor(tree.x / NEAR_TRUNKS)},${Math.floor(tree.z / NEAR_TRUNKS)}`;
    squares.set(key, [...(squares.get(key) ?? []), tree]);
  }
  return (x: number, z: number) => {
    const [column, row] = [Math.floor(x / NEAR_TRUNKS), Math.floor(z / NEAR_TRUNKS)];
    return [-1, 0, 1].some((east) =>
      [-1, 0, 1].some((south) =>
        squares
          .get(`${column + east},${row + south}`)
          ?.some((tree) => Math.hypot(x - tree.x, z - tree.z) < tree.radius + 0.2),
      ),
    );
  };
}

function groups(
  { half, waterAt, zoneAt }: Valley,
  { salt, cell, radius, count, size, density, spread = 0 }: Growth,
  clear: (x: number, z: number) => boolean,
): Sprig[] {
  const across = Math.floor((half * 2) / cell);
  const [fewest = 0, most = 0] = count;
  const [smallest = 0, largest = 0] = size;
  const grown: Sprig[] = [];
  for (let row = 0; row < across; row++)
    for (let column = 0; column < across; column++) {
      // Each square has numbers of its own: up to 64 of them, with room for every plant of its group.
      const roll = (n: number) => chance(column * 64 + n, row + salt * 1024);
      const x = -half + (column + roll(1)) * cell;
      const z = -half + (row + roll(2)) * cell;
      if (roll(0) >= density[zoneAt(x, z)]) continue;
      const shape = roll(3) < 0.5 ? 0 : 1;
      const members = fewest + Math.floor(roll(4) * (most - fewest + 1));
      for (let i = 0; i < members; i++) {
        const own = (n: number) => roll(5 + i * 5 + n);
        const away = radius * Math.sqrt(own(0));
        const angle = own(1) * 2 * Math.PI;
        const px = x + Math.cos(angle) * away;
        const pz = z + Math.sin(angle) * away;
        const scale = smallest + own(2) * (largest - smallest);
        const reach = spread * scale;
        const wet = [
          [0, 0],
          [reach, 0],
          [-reach, 0],
          [0, reach],
          [0, -reach],
        ].some(([east = 0, south = 0]) => waterAt(px + east, pz + south));
        if (Math.abs(px) >= half || Math.abs(pz) >= half || wet || !clear(px, pz)) continue;
        grown.push({ x: px, z: pz, size: scale, turn: own(3), shape });
      }
    }
  return grown;
}

export function undergrowthOf<Kind extends string>(
  valley: Valley,
  kinds: Record<Kind, Growth>,
  { open, trees, dirtAt }: Around,
): Record<Kind, Sprig[]> {
  const inTrunk = trunks(trees);
  const clear = (x: number, z: number) =>
    Math.hypot(x, z) >= open && dirtAt(x, z).dirt === 0 && !inTrunk(x, z);
  return Object.fromEntries(
    Object.entries<Growth>(kinds).map(([kind, growth]) => [
      kind,
      groups(valley, growth, (x, z) => Math.hypot(x, z) >= (growth.open ?? open) && clear(x, z)),
    ]),
  ) as Record<Kind, Sprig[]>;
}
