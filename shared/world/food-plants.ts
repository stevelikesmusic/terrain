/*
 * The plants that can be eaten. They grow by a shared rule, as trees do, so the server and every device agree where
 * each one is, and it is known by its number in the list. Nobody bumps into them. A new plant is a new entry in the map
 * file, with its model in the client and its worth in the tuning file.
 */
import { plantsOf } from './plants.ts';
import { saplingsOf } from './saplings.ts';
import map from './valley.json' with { type: 'json' };
import { chance, type theValley, type Zone } from './valley.ts';

type Valley = ReturnType<typeof theValley>;

export type FoodKind = keyof typeof map.food;

export const FOOD_KINDS = Object.keys(map.food) as FoodKind[];

export interface FoodPlant {
  kind: FoodKind;
  x: number;
  z: number;
  /** How large it is beside its model. */
  size: number;
  /** How far round it is turned, as a share of a whole turn. */
  turn: number;
}

/** How far from a trunk or a stem a plant stands, so that a creature can get to it. */
const CLEAR_OF_WOOD = 1.2;
/** How far from water a plant stands that is not one of the water's. */
const FROM_WATER = 2;
/** As many places are tried for the plant of a square, since not every one will do. */
const TRIES = 24;

interface Point {
  x: number;
  z: number;
}

/** Ways to look from a point, without sines, which differ between devices. */
const ROUND: readonly Point[] = [
  { x: 1, z: 0 },
  { x: -0.5, z: 0.866 },
  { x: -0.5, z: -0.866 },
];

/** The last dry step from water towards this way, a little further from the water, or undefined if none is near. */
function bankFrom(valley: Valley, from: Point, way: Point): Point | undefined {
  // Stryker disable next-line EqualityOperator: no water is so wide
  for (let out = 0.25; out < 30; out += 0.25)
    if (!valley.waterAt(from.x + way.x * out, from.z + way.z * out))
      return { x: from.x + way.x * (out + 0.7), z: from.z + way.z * (out + 0.7) };
  return undefined;
}

/** Points along a line of water, this far apart, each with the way to one side of it, taking turns. */
function alongLine(line: readonly Point[], apart: number): { from: Point; way: Point }[] {
  const found: { from: Point; way: Point }[] = [];
  let toNext = apart / 2;
  let side = 1;
  for (const [i, b] of line.slice(1).entries()) {
    const a = line[i] as Point;
    const [east, south] = [b.x - a.x, b.z - a.z];
    const length = Math.sqrt(east * east + south * south);
    // Stryker disable next-line EqualityOperator: no point falls exactly on a corner
    for (; toNext < length; toNext += apart) {
      const share = toNext / length;
      found.push({
        from: { x: a.x + east * share, z: a.z + south * share },
        // Stryker disable next-line ArithmeticOperator: a side is 1 or -1, by which it is all the same to divide
        way: { x: (-south / length) * side, z: (east / length) * side },
      });
      side = -side;
    }
    toNext -= length;
  }
  return found;
}

function shore(valley: Valley, apart: number): Point[] {
  const { river, stream, ponds } = map;
  const places = [
    ...alongLine(river.course, apart),
    ...alongLine(stream.points, apart),
    ...ponds.flatMap((pond) => ROUND.map((way) => ({ from: { x: pond.x, z: pond.z }, way }))),
  ];
  // Stryker disable next-line ArrayDeclaration: every such point has a bank
  return places.flatMap(({ from, way }) => bankFrom(valley, from, way) ?? []);
}

/** At most one in each square of ground, on ground of one of these zones. */
function inZones(
  { half, zoneAt }: Valley,
  zones: readonly Zone[],
  cell: number,
  salt: number,
  canStand: (x: number, z: number) => boolean,
): Point[] {
  const across = Math.floor((half * 2) / cell);
  return Array.from({ length: across * across }).flatMap((_, square) => {
    const [column, row] = [square % across, Math.floor(square / across)];
    const roll = (n: number) => chance(column * 64 + n, row + salt * 1024);
    // Stryker disable next-line EqualityOperator: no square takes exactly so many tries
    for (let i = 0; i < TRIES; i++) {
      const x = -half + (column + roll(i * 2)) * cell;
      const z = -half + (row + roll(i * 2 + 1)) * cell;
      if (zones.includes(zoneAt(x, z)) && canStand(x, z)) return [{ x, z }];
    }
    return [];
  });
}

function grow(valley: Valley): FoodPlant[] {
  const wood = [
    ...plantsOf(valley, 'tree').map(({ x, z, radius }) => ({ x, z, radius })),
    ...saplingsOf(valley),
  ];
  const { half, waterAt } = valley;
  // Stryker disable EqualityOperator: no plant is tried exactly on any of these edges
  const isOpen = (x: number, z: number) =>
    Math.abs(x) < half - 10 &&
    Math.abs(z) < half - 10 &&
    Math.sqrt(x * x + z * z) >= map.plants.clearing &&
    !waterAt(x, z) &&
    wood.every((one) => (one.x - x) ** 2 + (one.z - z) ** 2 > (one.radius + CLEAR_OF_WOOD) ** 2);
  // Stryker restore EqualityOperator
  const isDryRound = (x: number, z: number) =>
    // Stryker disable next-line ArithmeticOperator: the ways are the same mirrored, and no plant is that close to water
    ROUND.every((way) => !waterAt(x + way.x * FROM_WATER, z + way.z * FROM_WATER));

  return FOOD_KINDS.flatMap((kind, n) => {
    const where = map.food[kind];
    const places =
      'apart' in where
        ? shore(valley, where.apart).filter(({ x, z }) => isOpen(x, z))
        : inZones(
            valley,
            where.home as Zone[],
            where.cell,
            where.salt,
            (x, z) => isOpen(x, z) && isDryRound(x, z),
          );
    return places.map(({ x, z }, i) => ({
      kind,
      x,
      z,
      size: 0.85 + chance(i, n * 97 + 31) * 0.3,
      turn: chance(i, n * 97 + 32),
    }));
  });
}

const worked = new WeakMap<Valley, readonly FoodPlant[]>();

/** Every plant to eat in the valley. Working them out takes a moment, so it is done once. */
export function foodPlantsOf(valley: Valley): readonly FoodPlant[] {
  const known = worked.get(valley);
  if (known) return known;
  const grown = grow(valley);
  worked.set(valley, grown);
  return grown;
}
