import type { Trunk } from '../movement/around-trunks.ts';
import { type Plant, plantsOf } from './plants.ts';
import map from './valley.json' with { type: 'json' };
import { theValley } from './valley.ts';

/*
 * What of a tree stops a creature: a round trunk on the spot where it grows. Bushes, ferns and rocks stop nobody.
 * Trees stand so far apart that the widest creature fits between any two, so only one can be in its way at a time,
 * and nobody can be trapped. The server and every browser work this out alike.
 */

const { cell, stops } = map.plants.tree;

/** The trees by the square of ground they stand on, so that only those close by are looked at. */
let squares: Map<string, Plant[]> | undefined;

function sorted() {
  const found = new Map<string, Plant[]>();
  for (const tree of plantsOf(theValley(), 'tree')) {
    const key = `${Math.floor(tree.x / cell)},${Math.floor(tree.z / cell)}`;
    found.set(key, [...(found.get(key) ?? []), tree]);
  }
  return found;
}

/**
 * Sorts the trees, which takes a moment, so that the first step need not. Returns how many there are.
 */
export function readyTrunks(): number {
  squares ??= sorted();
  return [...squares.values()].reduce((total, trees) => total + trees.length, 0);
}

/** The trunk that is nearest to touching a creature of this width here, if one is close by. */
export function nearestTrunk(x: number, z: number, room: number): Trunk | undefined {
  squares ??= sorted();
  const [column, row] = [Math.floor(x / cell), Math.floor(z / cell)];
  const close: Plant[] = [];
  for (let east = column - 1; east <= column + 1; east++)
    for (let south = row - 1; south <= row + 1; south++)
      close.push(...(squares.get(`${east},${south}`) ?? []));
  // How wide the creature is does not change which is nearest.
  const gaps = close.map((tree) => Math.hypot(x - tree.x, z - tree.z) - stops * tree.size);
  const tree = close[gaps.indexOf(Math.min(...gaps))];
  return tree && { x: tree.x, z: tree.z, keep: stops * tree.size + room };
}
