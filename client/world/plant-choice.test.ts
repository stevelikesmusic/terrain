import { describe, expect, it } from 'vitest';
import { chosen, type View } from './plant-choice.ts';

/** Looking north from the middle. */
const view: View = { x: 0, z: 0, ahead: { x: 0, z: -1 }, widest: Math.cos(Math.PI / 4) };
const at = (x: number, z: number) => ({ x, z });
const reach = { near: 20, far: 100 };

describe('which plants are drawn', () => {
  it('draws those ahead in full up close and simply further off', () => {
    const plants = [at(0, -10), at(0, -50), at(0, -150)];
    expect(chosen(plants, view, reach)).toEqual({ near: [0], far: [1] });
  });

  it('leaves out what is behind or far to the side', () => {
    const plants = [at(0, 50), at(60, -10), at(-60, -10), at(30, -50)];
    expect(chosen(plants, view, reach)).toEqual({ near: [], far: [3] });
  });

  it('keeps what stands right beside the eye, whichever way it looks', () => {
    // Its leaves reach into the view although its trunk is behind.
    const plants = [at(0, 6), at(7, 0)];
    expect(chosen(plants, view, reach)).toEqual({ near: [0, 1], far: [] });
  });

  it('follows the eye', () => {
    const plants = [at(100, 100)];
    expect(chosen(plants, { ...view, x: 100, z: 110 }, reach)).toEqual({ near: [0], far: [] });
  });
});
