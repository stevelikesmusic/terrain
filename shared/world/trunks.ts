import { type Plant, plantIn } from './plants.ts';
import map from './valley.json' with { type: 'json' };
import { theValley } from './valley.ts';

/*
 * What of a tree stops a creature: a round trunk on the spot where it grows. Bushes, ferns and rocks stop nobody.
 * Trees stand so far apart that the widest creature fits between any two, so only one can be in its way at a time,
 * and nobody can be trapped. The server and every browser work this out alike.
 */

const { cell, stops } = map.plants.tree;

export interface Trunk {
  x: number;
  z: number;
  /** How near to its middle the middle of a creature of this width can come, in metres. */
  keep: number;
}

/** The squares already asked about, so that each is worked out once. */
const known = new Map<number, Plant | undefined>();

function treeIn(column: number, row: number): Plant | undefined {
  const valley = theValley();
  const across = Math.floor((valley.half * 2) / cell);
  if (column < 0 || row < 0 || column >= across || row >= across) return undefined;
  const key = row * across + column;
  if (!known.has(key)) known.set(key, plantIn(valley, 'tree', column, row));
  return known.get(key);
}

/** The trunk that is nearest to touching a creature of this width here. Only those close by are looked at. */
export function nearestTrunk(x: number, z: number, room: number): Trunk | undefined {
  const { half } = theValley();
  const [column, row] = [Math.floor((x + half) / cell), Math.floor((z + half) / cell)];
  let nearest: Trunk | undefined;
  let least = Number.POSITIVE_INFINITY;
  for (let east = -1; east <= 1; east++)
    for (let south = -1; south <= 1; south++) {
      const tree = treeIn(column + east, row + south);
      if (!tree) continue;
      const keep = stops * tree.size + room;
      const gap = Math.hypot(x - tree.x, z - tree.z) - keep;
      if (gap >= least) continue;
      least = gap;
      nearest = { x: tree.x, z: tree.z, keep };
    }
  return nearest;
}
