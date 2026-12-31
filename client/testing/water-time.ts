/*
 * Prints how many milliseconds it takes to build the water, in a Node of its own. With `ready`, the trunks are got
 * ready first, as when the game opens.
 */
import { readyTrunks } from '@terrain/shared/world/trunks.ts';
import { theValley } from '@terrain/shared/world/valley.ts';
import { waterMesh } from '../world/meshes.ts';

const valley = theValley();
if (process.argv[2] === 'ready') readyTrunks();
valley.heights();

const times = Array.from({ length: 4 }, () => {
  const from = performance.now();
  for (let row = 0; row < 5; row++)
    for (let column = 0; column < 5; column++)
      waterMesh(valley, { column: column * 50, row: row * 50, squares: 50 });
  return performance.now() - from;
});
// The quickest of them, so that a busy computer does not count.
console.log(Math.min(...times));
