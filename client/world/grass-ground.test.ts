import { theValley } from '@terrain/shared/world/valley.ts';
import { describe, expect, it } from 'vitest';
import { grassGround } from './grass-ground.ts';

const valley = theValley();
const ground = grassGround(valley);

/** What the grass is told about the grid point nearest to here. */
function at(x: number, z: number) {
  const [column, row] = [x, z].map((p) => Math.round((p + valley.half) / valley.spacing));
  const i = ((row ?? 0) * ground.side + (column ?? 0)) * 2;
  return { height: ground.data[i], share: ground.data[i + 1] };
}

describe('the ground as the grass sees it', () => {
  it('has the height of the ground', () => {
    expect(at(-60, 20).height).toBeCloseTo(valley.groundAt(-60, 20).height, 4);
    expect(at(-204, -40).height).toBeCloseTo(valley.groundAt(-204, -40).height, 4);
  });

  it('grows most by the river, less in the forest and least on the ridge', () => {
    const riverbank = at(8, -60).share ?? 0;
    const forest = at(-60, 60).share ?? 0;
    const ridge = at(-204, -40).share ?? 0;
    expect(riverbank).toBeGreaterThan(forest);
    expect(forest).toBeGreaterThan(ridge);
    expect(ridge).toBeGreaterThan(0);
  });

  it('grows nothing under water', () => {
    expect(at(40, 0).share).toBe(0);
  });
});
