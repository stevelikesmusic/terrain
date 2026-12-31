/* The grass as squares of ground, each known by a number, so that the server and every device agree where it is. */
import { pathsOf, type Step } from './paths.ts';
import { plantsOf } from './plants.ts';
import { theValley } from './valley.ts';

/** The side of a square of grass, in metres. */
export const GRASS_METRES = 1;
/** Nearer than this to the middle of a path, no grass grows. */
const BARE_PATH = 1;

/** The squares that these steps of paths have worn bare: those with their middle close to a step. */
export function wornBy(steps: readonly Step[]): Set<string> {
  const found = new Set<string>();
  for (const { x, z } of steps) {
    // Stryker disable next-line EqualityOperator: a square this far on has its middle too far off
    for (let east = Math.floor(x - BARE_PATH); east <= x + BARE_PATH; east++)
      // Stryker disable next-line EqualityOperator: the same
      for (let south = Math.floor(z - BARE_PATH); south <= z + BARE_PATH; south++)
        if (Math.hypot(east + 0.5 - x, south + 0.5 - z) < BARE_PATH) found.add(`${east},${south}`);
  }
  return found;
}

let worked: Set<string> | undefined;

function worn(): Set<string> {
  const valley = theValley();
  worked ??= wornBy(pathsOf(valley, plantsOf(valley, 'tree')).flat());
  return worked;
}

// Stryker disable next-line ArithmeticOperator: a square is a metre, so it is all the same to multiply
const across = () => (theValley().half * 2) / GRASS_METRES;

/** How many numbers the squares have. */
export const grassCount = () => across() ** 2;

/** Where the square with this number is, unless no grass grows there: in water, on a path or beyond the valley. */
export function grassAt(at: number): { x: number; z: number } | undefined {
  if (!Number.isInteger(at) || at < 0 || at >= grassCount()) return undefined;
  const { half, waterAt } = theValley();
  // Stryker disable next-line ArithmeticOperator: a square is a metre, so it is all the same to multiply
  const x = -half + ((at % across()) + 0.5) * GRASS_METRES;
  // Stryker disable next-line ArithmeticOperator: a square is a metre, so it is all the same to multiply
  const z = -half + (Math.floor(at / across()) + 0.5) * GRASS_METRES;
  if (waterAt(x, z) || worn().has(`${Math.floor(x)},${Math.floor(z)}`)) return undefined;
  return { x, z };
}

/** The number of the square that this place is in. */
export function grassSquare(x: number, z: number): number {
  const { half } = theValley();
  // Stryker disable next-line ArithmeticOperator: a square is a metre, so it is all the same to multiply
  const [column, row] = [x, z].map((v) => Math.floor((v + half) / GRASS_METRES)) as [
    number,
    number,
  ];
  return row * across() + column;
}
