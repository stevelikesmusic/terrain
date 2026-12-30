import type { Trunk } from '../movement/around-trunks.ts';
import { plantsOf } from './plants.ts';
import { saplingsOf } from './saplings.ts';
import map from './valley.json' with { type: 'json' };
import { theValley } from './valley.ts';

/*
 * What of a tree or a sapling stops a creature: a round trunk or stem on the spot where it grows. Bushes, ferns and
 * rocks stop nobody. All of these stand so far apart that the widest creature fits between any two, so only one can
 * be in its way at a time, and nobody can be trapped. The server and every browser work this out alike.
 */

const { cell, stops } = map.plants.tree;

/**
 * A trunk or a stem: where it stands, and how far from there it stops a creature. That is not called `radius`: a
 * browser takes objects with an `x`, a `z` and a `radius` for ponds, and thousands of them with other kinds of numbers
 * make it give up its fast code for the water.
 */
interface Thing {
  x: number;
  z: number;
  thick: number;
}

/** All of them by the square of ground they stand on, so that only those close by are looked at. */
let squares: Map<string, Thing[]> | undefined;

function sorted() {
  const valley = theValley();
  const trees = plantsOf(valley, 'tree').map(({ x, z, size }) => ({ x, z, thick: stops * size }));
  const stems = saplingsOf(valley).map(({ x, z, radius }) => ({ x, z, thick: radius }));
  const found = new Map<string, Thing[]>();
  for (const thing of [...trees, ...stems]) {
    const key = `${Math.floor(thing.x / cell)},${Math.floor(thing.z / cell)}`;
    found.set(key, [...(found.get(key) ?? []), thing]);
  }
  return found;
}

/**
 * Sorts them, which takes a moment, so that the first step need not. Returns how many there are.
 */
export function readyTrunks(): number {
  squares ??= sorted();
  return [...squares.values()].reduce((total, things) => total + things.length, 0);
}

/** The trees and saplings in every square that is at most this far away. */
function thingsBy(x: number, z: number, metres: number) {
  squares ??= sorted();
  const square = (value: number) => Math.floor(value / cell);
  const close: Thing[] = [];
  for (let east = square(x - metres); east <= square(x + metres); east++)
    for (let south = square(z - metres); south <= square(z + metres); south++)
      close.push(...(squares.get(`${east},${south}`) ?? []));
  return close;
}

/** Every trunk that a creature could touch which reaches this far from here. */
export const trunksNear = (x: number, z: number, metres: number): Trunk[] =>
  // Trunks are far thinner than a square is wide.
  thingsBy(x, z, metres + cell)
    .map((one) => ({ x: one.x, z: one.z, keep: one.thick }))
    .filter((trunk) => Math.hypot(trunk.x - x, trunk.z - z) - trunk.keep < metres);

/** The trunk that is nearest to touching a creature of this width here, if one is close by. */
export function nearestTrunk(x: number, z: number, room: number): Trunk | undefined {
  const close = thingsBy(x, z, cell);
  // How wide the creature is does not change which is nearest.
  const gaps = close.map((one) => Math.hypot(x - one.x, z - one.z) - one.thick);
  const one = close[gaps.indexOf(Math.min(...gaps))];
  return one && { x: one.x, z: one.z, keep: one.thick + room };
}
