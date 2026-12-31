/*
 * Young trees. Each has a thin stem that stops a creature as a trunk does, so the server and every device work out
 * alike where they stand. They grow in groups, but never so close to a tree, to each other or to water that the widest
 * creature could be held between, and never on a path.
 */
import { bedWithin } from './beds.ts';
import { pathsOf } from './paths.ts';
import { type Plant, plantsOf } from './plants.ts';
import map from './valley.json' with { type: 'json' };
import { chance, some, type theValley } from './valley.ts';

type Valley = ReturnType<typeof theValley>;

export interface Sapling {
  x: number;
  z: number;
  /** How large it is beside the tree it is a small one of. */
  size: number;
  /** How far round it is turned, as a share of a whole turn. */
  turn: number;
  /** Which of two looks its whole group has. */
  shape: 0 | 1;
  /** Metres from the middle of its stem to where it stops a creature. */
  radius: number;
}

const kind = map.plants.sapling;
/** As many places are tried for the saplings of a group, since some are too near to a tree or to another. */
const TRIES = 12;
/** The side of the squares that what stands already is looked up by. Nothing keeps further apart than this. */
const SQUARE = 4;

/** A square and the eight round it. */
const AROUND = [-1, 0, 1];

/** Things by the square of ground they are on, so that only those close by are looked at. */
function bySquare<T extends { x: number; z: number }>() {
  const squares = new Map<string, T[]>();
  const square = (value: number) => Math.floor(value / SQUARE);
  return {
    add(thing: T) {
      const key = `${square(thing.x)},${square(thing.z)}`;
      const there = squares.get(key);
      if (there) there.push(thing);
      else squares.set(key, [thing]);
    },
    /** Those in the square of this place and in the squares round it. */
    near(x: number, z: number): T[] {
      return AROUND.flatMap((east) =>
        // Stryker disable next-line ArrayDeclaration,ArithmeticOperator: what is not a thing is neither too near nor on a path, and the squares to both sides are looked at, so counting backwards is the same
        AROUND.flatMap((south) => squares.get(`${square(x) + east},${square(z) + south}`) ?? []),
      );
    },
  };
}

/** The steps of the paths, to the nearest thousandth of a metre, so that no device differs from another in the last figure. */
function pathSteps(trees: readonly Plant[], valley: Valley) {
  const round = (metres: number) => Math.round(metres * 1000) / 1000;
  return pathsOf(valley, trees)
    .flat()
    .map(({ x, z }) => ({ x: round(x), z: round(z) }));
}

const worked = new WeakMap<Valley, readonly Sapling[]>();

/**
 * Every sapling of the valley. Working them out takes a moment, and both the rules and the picture want them, so it is
 * done once.
 */
export function saplingsOf(valley: Valley): readonly Sapling[] {
  const known = worked.get(valley);
  if (known) return known;
  const grown = grow(valley);
  worked.set(valley, grown);
  return grown;
}

function grow(valley: Valley): Sapling[] {
  const { half, zoneAt } = valley;
  const trees = plantsOf(valley, 'tree');
  // How thick a thing is is not called `radius`, for the same reason as in `trunks.ts`.
  const taken = bySquare<{ x: number; z: number; thick: number }>();
  for (const { x, z, size } of trees) taken.add({ x, z, thick: map.plants.tree.stops * size });
  const steps = bySquare<{ x: number; z: number }>();
  for (const step of pathSteps(trees, valley)) steps.add(step);
  const onPath = (x: number, z: number) =>
    // Stryker disable next-line EqualityOperator: no sapling is exactly so far from a step
    steps.near(x, z).some((step) => (x - step.x) ** 2 + (z - step.z) ** 2 < kind.fromPath ** 2);
  const roomFor = (x: number, z: number, radius: number) =>
    taken.near(x, z).every((other) => {
      const apart = radius + other.thick + kind.clear;
      // Stryker disable next-line EqualityOperator: nothing is exactly so far from another
      return (x - other.x) ** 2 + (z - other.z) ** 2 >= apart * apart;
    });

  const across = Math.floor((half * 2) / kind.cell);
  const grown: Sapling[] = [];
  for (const square of Array.from({ length: across * across }).keys()) {
    const [column, row] = [square % across, Math.floor(square / across)];
    // Each square has numbers of its own: up to 64 of them, with room for every sapling of its group.
    const roll = (n: number) => chance(column * 64 + n, row + kind.salt * 1024);
    const x = -half + (column + roll(1)) * kind.cell;
    const z = -half + (row + roll(2)) * kind.cell;
    if (!some(kind.density[zoneAt(x, z)] - roll(0))) continue;
    // Stryker disable next-line EqualityOperator: a number from chance is never exactly a half
    const shape = roll(3) < 0.5 ? 0 : 1;
    const members = kind.fewest + Math.floor(roll(4) * (kind.most - kind.fewest + 1));
    for (let i = 0, placed = 0; i < TRIES && placed < members; i++) {
      const own = (n: number) => roll(5 + i * 4 + n);
      // A square round the middle of the group, which needs no sines: those differ between devices.
      const px = x + (own(0) * 2 - 1) * kind.radius;
      const pz = z + (own(1) * 2 - 1) * kind.radius;
      const size = kind.smallest + own(2) * (kind.largest - kind.smallest);
      const radius = kind.stops * size;
      // Stryker disable next-line EqualityOperator: no sapling is exactly on the edge
      if (Math.abs(px) >= half || Math.abs(pz) >= half) continue;
      // Stryker disable next-line EqualityOperator: no sapling is exactly on the rim
      const atStart = px * px + pz * pz < map.plants.clearing ** 2;
      if (atStart || !roomFor(px, pz, radius)) continue;
      // Room to pass between its stem and any water, which is also more than its leaves reach.
      if (bedWithin(px, pz, radius + kind.clear)) continue;
      if (onPath(px, pz)) continue;
      const sapling = { x: px, z: pz, size, turn: own(3), shape, radius } as const;
      taken.add({ x: px, z: pz, thick: radius });
      grown.push(sapling);
      placed++;
    }
  }
  return grown;
}
