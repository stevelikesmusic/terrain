/*
 * What can be browsed: grass, the leafy plants, and the leaves of trees and saplings. Each place is known by a number,
 * a square of ground for grass and the plant's place in its list for the others, so the server and every device agree.
 */
import { pathsOf } from './paths.ts';
import { type Plant, type PlantKind, plantsOf } from './plants.ts';
import { type Sapling, saplingsOf } from './saplings.ts';
import { theValley } from './valley.ts';

export const BROWSE_SOURCES = ['tree', 'sapling', 'shrub', 'fern', 'grass'] as const;
export type BrowseSource = (typeof BROWSE_SOURCES)[number];

export interface BrowseSpot {
  at: number;
  x: number;
  z: number;
  /** How high its lowest leaves are, in metres. */
  low: number;
  /** How far from its middle its leaves come, in metres. */
  out: number;
}

/** The side of a square of grass, in metres. */
export const GRASS_METRES = 1;
/** Nearer to the middle of a path than this, no grass grows. */
const BARE_PATH = 1;

/** How high the lowest leaves of a tree of size 1 are, by its shape. A sapling is a small tree. These are the models'. */
const LOWEST_LEAVES = [3, 2.1] as const;
/** How far out leaves are picked, for a plant of size 1. */
const OUT = { tree: 2.2, sapling: 2.2, shrub: 1, fern: 0.5 };

const worked = new Map<BrowseSource, Map<string, BrowseSpot[]>>();
/** The side of the squares that spots are looked up by. */
const SQUARE = 8;

function bySquare(spots: readonly BrowseSpot[]) {
  const squares = new Map<string, BrowseSpot[]>();
  for (const spot of spots) {
    const key = `${Math.floor(spot.x / SQUARE)},${Math.floor(spot.z / SQUARE)}`;
    const there = squares.get(key);
    if (there) there.push(spot);
    else squares.set(key, [spot]);
  }
  return squares;
}

function plants(of: Exclude<BrowseSource, 'grass'>): BrowseSpot[] {
  const valley = theValley();
  const list: readonly (Plant | Sapling)[] =
    of === 'sapling' ? saplingsOf(valley) : plantsOf(valley, of as PlantKind);
  return list.map(({ x, z, size, shape }, at) => ({
    at,
    x,
    z,
    low: of === 'tree' || of === 'sapling' ? LOWEST_LEAVES[shape] * size : 0,
    out: OUT[of] * size,
  }));
}

let steps: Set<string> | undefined;

/** The squares of grass that a path has worn bare. */
function worn(): Set<string> {
  if (steps) return steps;
  const valley = theValley();
  const found = new Set<string>();
  for (const { x, z } of pathsOf(valley, plantsOf(valley, 'tree')).flat()) {
    for (let east = Math.floor(x - BARE_PATH); east <= x + BARE_PATH; east++)
      for (let south = Math.floor(z - BARE_PATH); south <= z + BARE_PATH; south++)
        if (Math.hypot(east + 0.5 - x, south + 0.5 - z) < BARE_PATH) found.add(`${east},${south}`);
  }
  steps = found;
  return found;
}

const across = () => (theValley().half * 2) / GRASS_METRES;

/** The square of grass with this number, unless there is none: in water, on a path or beyond the valley. */
export function grassAt(at: number): BrowseSpot | undefined {
  const side = across();
  if (!Number.isInteger(at) || at < 0 || at >= side * side) return undefined;
  const { half, waterAt } = theValley();
  const x = -half + ((at % side) + 0.5) * GRASS_METRES;
  const z = -half + (Math.floor(at / side) + 0.5) * GRASS_METRES;
  if (waterAt(x, z) || worn().has(`${Math.floor(x)},${Math.floor(z)}`)) return undefined;
  return { at, x, z, low: 0, out: 0 };
}

/** The number of the square of grass that this place is in. */
export function grassSquare(x: number, z: number): number {
  const { half } = theValley();
  const [column, row] = [x, z].map((v) => Math.floor((v + half) / GRASS_METRES)) as [
    number,
    number,
  ];
  return row * across() + column;
}

const lists = new Map<BrowseSource, readonly BrowseSpot[]>();

function listOf(of: Exclude<BrowseSource, 'grass'>): readonly BrowseSpot[] {
  let list = lists.get(of);
  if (!list) {
    list = plants(of);
    lists.set(of, list);
  }
  return list;
}

/** The place with this number, unless there is none. */
export const browseSpot = (of: BrowseSource, at: number): BrowseSpot | undefined =>
  of === 'grass' ? grassAt(at) : listOf(of)[at];

/** Whether that place is within so many metres of here. */
export function isWithin(
  of: BrowseSource,
  at: number,
  here: { x: number; z: number },
  metres: number,
) {
  const spot = browseSpot(of, at);
  return !!spot && Math.hypot(spot.x - here.x, spot.z - here.z) <= metres;
}

/** How many numbers this source has. */
export function browseCount(of: BrowseSource): number {
  if (of === 'grass') return across() ** 2;
  return listOf(of).length;
}

/** The plants of this source within so many metres of a place, and perhaps a few beyond. */
export function browseNear(
  of: Exclude<BrowseSource, 'grass'>,
  x: number,
  z: number,
  metres: number,
) {
  let squares = worked.get(of);
  if (!squares) {
    squares = bySquare(listOf(of));
    worked.set(of, squares);
  }
  const found: BrowseSpot[] = [];
  for (let east = Math.floor((x - metres) / SQUARE); east <= (x + metres) / SQUARE; east++)
    for (let south = Math.floor((z - metres) / SQUARE); south <= (z + metres) / SQUARE; south++)
      found.push(...(squares.get(`${east},${south}`) ?? []));
  return found;
}
