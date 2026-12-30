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

/** A trunk or a stem: where it stands, and how far from there it stops a creature. */
interface Thing {
  x: number;
  z: number;
  radius: number;
}

/** All of them by the square of ground they stand on, so that only those close by are looked at. */
let squares: Map<string, Thing[]> | undefined;

function sorted() {
  const valley = theValley();
  const trees = plantsOf(valley, 'tree').map(({ x, z, size }) => ({ x, z, radius: stops * size }));
  const found = new Map<string, Thing[]>();
  for (const thing of [...trees, ...saplingsOf(valley)]) {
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

/** The trunk that is nearest to touching a creature of this width here, if one is close by. */
export function nearestTrunk(x: number, z: number, room: number): Trunk | undefined {
  squares ??= sorted();
  const [column, row] = [Math.floor(x / cell), Math.floor(z / cell)];
  const close: Thing[] = [];
  for (let east = column - 1; east <= column + 1; east++)
    for (let south = row - 1; south <= row + 1; south++)
      close.push(...(squares.get(`${east},${south}`) ?? []));
  // How wide the creature is does not change which is nearest.
  const gaps = close.map((one) => Math.hypot(x - one.x, z - one.z) - one.radius);
  const one = close[gaps.indexOf(Math.min(...gaps))];
  return one && { x: one.x, z: one.z, keep: one.radius + room };
}
