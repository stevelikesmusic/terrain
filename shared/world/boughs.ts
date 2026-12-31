/*
 * The low branch that many trees have, with a bunch of leaves at its end that a tall creature reaches.
 */
import type { LeafyPlant } from './browse.ts';
import { plantsOf } from './plants.ts';
import map from './valley.json' with { type: 'json' };
import { chance, some, theValley } from './valley.ts';

export interface Bough extends LeafyPlant {
  /** Which way it grows from its trunk, one metre long over the ground. */
  way: { x: number; z: number };
}

const { share, salt, out, wide, lowest, highest } = map.plants.tree.bough;

const CORNER = Math.SQRT1_2;
/** Eight ways round, written out since sines differ between devices. */
const WAYS = [
  [1, 0],
  [CORNER, CORNER],
  [0, 1],
  [-CORNER, CORNER],
  [-1, 0],
  [-CORNER, -CORNER],
  [0, -1],
  [CORNER, -CORNER],
] as const;

function grow(): ReadonlyMap<number, Bough> {
  const grown = new Map<number, Bough>();
  for (const [at, tree] of plantsOf(theValley(), 'tree').entries()) {
    // Stryker disable next-line ArithmeticOperator: other numbers from chance would scatter them as well
    const roll = (n: number) => chance(at, salt + n);
    if (!some(share - roll(0))) continue;
    const [east, south] = WAYS[Math.floor(roll(1) * WAYS.length)] as (typeof WAYS)[number];
    grown.set(at, {
      at,
      x: tree.x + east * out,
      z: tree.z + south * out,
      low: lowest + roll(2) * (highest - lowest),
      out: wide,
      way: { x: east, z: south },
      kind: 'bough',
      size: 1,
      // Its model grows along x.
      turn: Math.atan2(-south, east),
      lift: lowest + roll(2) * (highest - lowest),
    });
  }
  return grown;
}

let grown: ReadonlyMap<number, Bough> | undefined;

function all() {
  // Stryker disable next-line LogicalOperator,AssignmentOperator: working them out again gives the same
  grown ??= grow();
  return grown;
}

/** The low branch of the tree with this number, if it has one. */
export function boughOf(tree: number): Bough | undefined {
  return all().get(tree);
}

/** Every low branch in the valley. */
export function boughs(): readonly Bough[] {
  return [...all().values()];
}
