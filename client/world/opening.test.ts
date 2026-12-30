import { readyTrunks } from '@terrain/shared/world/trunks.ts';
import { theValley } from '@terrain/shared/world/valley.ts';
import { expect, test } from 'vitest';
import { waterMesh } from './meshes.ts';

/*
 * Opening the game gets the trunks ready and then builds the picture. A browser gives up its fast code for the water
 * when objects shaped like the ponds are made with other kinds of numbers, and then the whole page stands still.
 */

const valley = theValley();

/** The quickest of a few goes, so that a busy computer does not count. */
function millisecondsForTheWater() {
  const times = Array.from({ length: 4 }, () => {
    const from = performance.now();
    for (let row = 0; row < 5; row++)
      for (let column = 0; column < 5; column++)
        waterMesh(valley, { column: column * 50, row: row * 50, squares: 50 });
    return performance.now() - from;
  });
  return Math.min(...times);
}

test('getting the trunks ready leaves the water as quick to draw as before', () => {
  valley.heights();
  const before = millisecondsForTheWater();
  readyTrunks();
  // It takes three times as long when the fast code is lost.
  expect(millisecondsForTheWater()).toBeLessThan(2 * before);
});
